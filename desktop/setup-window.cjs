'use strict';
const {BrowserWindow,session,ipcMain,clipboard}=require('electron');
const fs=require('node:fs/promises');
const path=require('node:path');
const {completeSetup}=require('./local-config.cjs');

const origin='mdl-setup://local';
const url=origin+'/';
const resources=new Map([
  [url,['setup.html','text/html; charset=utf-8']],
  [origin+'/setup.css',['setup.css','text/css; charset=utf-8']],
  [origin+'/setup-renderer.js',['setup-renderer.js','text/javascript; charset=utf-8']],
  [origin+'/welcome.js',['welcome.js','text/javascript; charset=utf-8']],
  [origin+'/logo.png',['logo.png','image/png']]
]);
const channels=['mdl-setup:key','mdl-setup:copy','mdl-setup:submit'];

function openSetup({config,save,smoke,smokeIdentity,testProfile,onWindow}){
  const ses=session.fromPartition('mdl-initial-setup');
  ses.protocol.handle('mdl-setup',async request=>{
    const resource=resources.get(request.url);
    if(request.method!=='GET'||!resource)return new Response(null,{status:404});
    return new Response(await fs.readFile(path.join(__dirname,resource[0])),{headers:{
      'Content-Type':resource[1],'X-Content-Type-Options':'nosniff','Cache-Control':'no-store',
      'Content-Security-Policy':"default-src 'none'; img-src 'self'; script-src 'self'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
    }});
  });
  ses.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!resources.has(d.url)}));
  ses.setPermissionCheckHandler(()=>false);
  ses.setPermissionRequestHandler((_wc,_permission,callback)=>callback(false));
  const win=new BrowserWindow({
    title:testProfile?'Configuración inicial · PRUEBAS':'Minimarket Don Lucho · Configuración inicial',
    icon:path.join(__dirname,'icon.ico'),
    width:860,height:830,minWidth:680,minHeight:600,show:false,autoHideMenuBar:true,backgroundColor:'#f7f7f8',
    webPreferences:{session:ses,preload:path.join(__dirname,'setup-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,devTools:false}
  });
  onWindow(win);
  const wc=win.webContents;
  wc.setWindowOpenHandler(()=>({action:'deny'}));
  wc.on('will-navigate',e=>e.preventDefault());
  wc.on('will-redirect',e=>e.preventDefault());
  wc.on('will-attach-webview',e=>e.preventDefault());
  const allowed=e=>!win.isDestroyed() && e.sender===wc && e.senderFrame && e.senderFrame===wc.mainFrame && e.senderFrame.url===url;
  let busy=false,completed=false;
  return new Promise((resolve,reject)=>{
    const release=()=>{for(const channel of channels)ipcMain.removeHandler(channel);};
    win.once('closed',()=>{release();ses.protocol.unhandle('mdl-setup');if(!completed)resolve(null);});
    ipcMain.handle(channels[0],e=>allowed(e)&&!completed?config.recoveryKey:null);
    ipcMain.handle(channels[1],e=>{
      if(!allowed(e)||completed)return false;
      clipboard.writeText(config.recoveryKey);return true;
    });
    ipcMain.handle(channels[2],async(e,input)=>{
      if(!allowed(e)||completed||busy)return {ok:false,message:'La configuración no está disponible.'};
      busy=true;
      try{
        let next;
        try{next=completeSetup(config,input);}catch(error){return {ok:false,message:error.message};}
        // Do not start PostgreSQL until the chosen identity has been durably encrypted.
        try{await save(next);}catch{return {ok:false,message:'No se pudo guardar la configuración de forma segura. No se creó la base de datos; vuelve a intentar.'};}
        completed=true;release();resolve(next);return {ok:true};
      }finally{busy=false;}
    });
    win.once('ready-to-show',()=>{if(!smoke){win.show();win.focus();}});
    win.loadURL(url).then(async()=>{
      if(smoke){
        const result=await wc.executeJavaScript(`(async()=>{const data=${JSON.stringify(smokeIdentity)}; for(const [id,value] of Object.entries(data))document.getElementById(id).value=value; document.getElementById('confirmation').value=data.password; document.getElementById('savedRecovery').checked=true; return await window.initialSetup.submit({...data,confirmation:data.password,savedRecovery:true});})()`);
        if(!result?.ok)throw Error('La configuración inicial de prueba fue rechazada.');
      }
    }).catch(error=>{release();if(!completed)reject(error);});
  });
}
module.exports={openSetup};
