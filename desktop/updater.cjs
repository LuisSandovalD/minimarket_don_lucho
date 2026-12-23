'use strict';
const {app,ipcMain}=require('electron');
const {autoUpdater,CancellationToken}=require('electron-updater');

function createUpdater({getWindow,onInstall,allowedOrigin,mark=()=>{}}){
  const channels={status:'mdl:update:status',check:'mdl:update:check',download:'mdl:update:download',postpone:'mdl:update:postpone',install:'mdl:update:install'};
  let checking=false;
  let downloading=false;
  let downloaded=false;
  let postponed=false;
  let available=null;
  let progress=null;
  let timer=null;
  let cancellation=null;
  const state=()=>({available:available?.version||null,downloaded,downloading,postponed,checking,progress});
  const allowed=e=>{
    const win=getWindow();
    return !!win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame?.url?.startsWith(allowedOrigin+'/');
  };
  const send=()=>{
    const win=getWindow();
    if(win&&!win.isDestroyed())win.webContents.send(channels.status,state());
  };
  autoUpdater.autoDownload=false;
  autoUpdater.autoInstallOnAppQuit=false;
  autoUpdater.allowDowngrade=false;
  autoUpdater.allowPrerelease=false;
  autoUpdater.on('checking-for-update',()=>{checking=true;mark('Actualizaciones: comprobando');send();});
  autoUpdater.on('update-not-available',()=>{checking=false;available=null;postponed=false;mark('Actualizaciones: aplicativo actualizado');send();});
  autoUpdater.on('update-available',info=>{checking=false;available=info;postponed=false;mark(`Actualizaciones: versión ${info.version} disponible`);send();});
  autoUpdater.on('download-progress',p=>{
    progress={percent:Math.max(0,Math.min(100,p.percent||0)),transferred:p.transferred,total:p.total,bytesPerSecond:p.bytesPerSecond};
    const win=getWindow();
    if(win&&!win.isDestroyed())win.setProgressBar((progress.percent||0)/100);
    send();
  });
  autoUpdater.on('update-downloaded',info=>{
    downloading=false;
    downloaded=true;
    progress={percent:100,transferred:progress?.total||0,total:progress?.total||0,bytesPerSecond:0};
    const win=getWindow();
    if(win&&!win.isDestroyed())win.setProgressBar(-1);
    available=info;
    mark(`Actualizaciones: versión ${info.version} descargada`);
    send();
  });
  autoUpdater.on('error',error=>{
    checking=false;
    downloading=false;
    const win=getWindow();
    if(win&&!win.isDestroyed())win.setProgressBar(-1);
    mark(`Actualizaciones: ${error?.message||'servicio no disponible'}`);
    send();
  });
  async function check(){
    if(!app.isPackaged||checking||downloading||downloaded)return state();
    try{checking=true;send();await autoUpdater.checkForUpdates();}catch{}finally{checking=false;send();}
    return state();
  }
  async function download(){
    if(!available||downloading||downloaded)return state();
    postponed=false;
    downloading=true;
    cancellation=new CancellationToken();
    send();
    try{await autoUpdater.downloadUpdate(cancellation);}catch{downloading=false;}finally{send();}
    return state();
  }
  async function checkHandler(e){if(!allowed(e))throw Error('Origen no permitido');return check();}
  async function downloadHandler(e){if(!allowed(e))throw Error('Origen no permitido');return download();}
  ipcMain.handle(channels.status,e=>allowed(e)?state():null);
  ipcMain.handle(channels.check,checkHandler);
  ipcMain.handle(channels.download,downloadHandler);
  ipcMain.handle(channels.postpone,e=>{
    if(!allowed(e))throw Error('Origen no permitido');
    postponed=true;
    if(downloading)cancellation?.cancel();
    send();
    return state();
  });
  ipcMain.handle(channels.install,e=>{
    if(!allowed(e)||!downloaded)throw Error('Actualización no disponible');
    onInstall();
    return state();
  });
  function start(){
    if(!app.isPackaged||timer)return;
    void check();
    timer=setInterval(()=>{void check();},30*60*1000);
    timer.unref?.();
  }
  function stop(){if(timer)clearInterval(timer);timer=null;}
  function install(){if(downloaded)autoUpdater.quitAndInstall(false,true);}
  return {start,stop,check,download,install,isDownloaded:()=>downloaded,getState:state};
}
module.exports={createUpdater};
