'use strict';
const {app,BrowserWindow,dialog,session,safeStorage,Menu}=require('electron');
const fs=require('node:fs/promises');
const fss=require('node:fs');
const path=require('node:path');
const net=require('node:net');
const os=require('node:os');
const http=require('node:http');
const {spawn,execFile}=require('node:child_process');
const {promisify}=require('node:util');
const {secret,digest,localUrl,rendererUrl,headersFor}=require('./security.cjs');
const {createConfigStore}=require('./local-config.cjs');
const exec=promisify(execFile);
if(process.platform!=='win32'){app.whenReady().then(()=>{dialog.showErrorBox('Minimarket Don Lucho','Esta compilación requiere Windows.');app.quit();});}
else{
  const smoke=process.argv.includes('--smoke-test') && process.env.MDL_CI_SMOKE==='1';
  const testProfile=!smoke && process.argv.includes('--test-profile');
  const sharedSmoke=smoke && process.env.MDL_SMOKE_PROFILE;
  const smokeDir=smoke?(sharedSmoke?path.resolve(sharedSmoke):fss.mkdtempSync(path.join(os.tmpdir(),'mdl-smoke-'))):null;
  if(sharedSmoke && (path.dirname(smokeDir).toLowerCase()!==path.resolve(os.tmpdir()).toLowerCase() || !/^mdl-smoke-[a-f0-9-]+$/i.test(path.basename(smokeDir))))throw Error('Perfil de pruebas inválido.');
  // Fix the profile before taking the lock or initializing Chromium storage.
  const profileDir=smokeDir||path.join(process.env.LOCALAPPDATA||app.getPath('appData'),testProfile?'MinimarketDonLuchoDesktop-Test':'MinimarketDonLuchoDesktop');
  fss.mkdirSync(profileDir,{recursive:true});
  app.setPath('userData',profileDir);
  if(!app.requestSingleInstanceLock()){app.quit();}
  else{
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  app.commandLine.appendSwitch('disable-sync');
  app.commandLine.appendSwitch('no-pings');
  const base=app.getPath('userData');
  const rt=app.isPackaged?path.join(process.resourcesPath,'runtime'):path.resolve(__dirname,'../.desktop-stage');
  const source=path.join(rt,'app');
  const pg=path.join(rt,'pgsql','bin');
  const node=path.join(rt,'node.exe');
  const data=path.join(base,'database');
  const config=path.join(base,'local-config.bin');
  const ownerEmail='administrador@minimarket.local';
  let win,server,pgRunning=false,closing=false,started=false,booting,exitCode=0;
  const bin=n=>path.join(pg,n+'.exe');
  const run=async(file,args,opts={})=>{try{return await exec(file,args,{windowsHide:true,timeout:180000,maxBuffer:4*1024*1024,...opts});}catch(e){throw Error(`${path.basename(file)}: operación local fallida (${e.code??'error'}).`);}};
  const port=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>resolve(n));});});
  const store=createConfigStore({safeStorage,config,data,makeConfig:()=>{
    const key=secret();
    return {adminDb:secret(),appDb:secret(),auth:secret(),initialPassword:'Aa1!'+secret().slice(0,24),recoveryKey:key,recoveryHash:digest(key),seeded:false};
  }});
  const {load,save}=store;
  async function stopPg(){if(!pgRunning)return;try{await run(bin('pg_ctl'),['-D',data,'-m','fast','-w','-t','30','stop'],{timeout:40000});}finally{pgRunning=false;}}
  async function startPg(c,p){
    if(!fss.existsSync(path.join(data,'PG_VERSION'))){
      await fs.mkdir(data,{recursive:true});const pw=path.join(base,'init-password.tmp');await fs.writeFile(pw,c.adminDb+'\n');
      try{await run(bin('initdb'),['-D',data,'-U','mdl_admin','--auth=scram-sha-256','--encoding=UTF8','--locale=C','--pwfile='+pw]);}
      finally{await fs.rm(pw,{force:true});}
    }
    // Recover a cluster left running by an abnormal termination, only this app's data directory.
    let active=false;try{await run(bin('pg_ctl'),['-D',data,'status']);active=true;}catch{}
    if(active){pgRunning=true;await stopPg();}
    await run(bin('pg_ctl'),['-D',data,'-l',path.join(base,'postgres.log'),'-o',`-h 127.0.0.1 -p ${p} -c password_encryption=scram-sha-256`,'-w','-t','60','start']);pgRunning=true;
    const env={...process.env,PGHOST:'127.0.0.1',PGPORT:String(p),PGUSER:'mdl_admin',PGPASSWORD:c.adminDb,PGDATABASE:'postgres'};
    const sql=async(q)=>run(bin('psql'),['-X','-v','ON_ERROR_STOP=1','-At','-c',q],{env});
    if((await sql("SELECT 1 FROM pg_roles WHERE rolname='mdl_app'")).stdout.trim()!=='1')await sql(`CREATE ROLE mdl_app LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '${c.appDb}'`);
    if((await sql("SELECT 1 FROM pg_database WHERE datname='minimarket'")).stdout.trim()!=='1')await sql('CREATE DATABASE minimarket OWNER mdl_app');
  }
  async function ready(origin,token){
    const until=Date.now()+90000;
    while(Date.now()<until){if(server.exitCode!==null)throw Error('El proceso del sistema se cerró durante el inicio.');
      const status=await new Promise(resolve=>{const r=http.get(origin+'/login',{headers:{'X-MDL-Desktop':token}},res=>{res.resume();resolve(res.statusCode)});r.setTimeout(1200,()=>r.destroy());r.on('error',()=>resolve(0));});
      if(status===200)return;
      await new Promise(r=>setTimeout(r,350));
    }throw Error('El sistema local no respondió.');
  }
  async function boot(){
    await fs.mkdir(base,{recursive:true});
    const reopening=smoke && process.argv.includes('--smoke-reopen');
    if(reopening && (!fss.existsSync(config)||!fss.existsSync(path.join(data,'PG_VERSION'))))throw Error('No se conservó la configuración o base entre arranques.');
    const c=await load();
    if(reopening && !c.seeded)throw Error('El perfil de prueba no conservó su inicialización.');
    if(!/^[a-f0-9]{64}$/.test(c.adminDb)||!/^[a-f0-9]{64}$/.test(c.appDb))throw Error('Configuración local inválida.');
    const dbPort=await port();await startPg(c,dbPort);const appPort=await port(),origin=`http://127.0.0.1:${appPort}`,token=secret();
    const env={...process.env,NODE_ENV:'production',NEXT_PUBLIC_MDL_DESKTOP:'1',NEXT_TELEMETRY_DISABLED:'1',TZ:'America/Lima',DATABASE_URL:`postgresql://mdl_app:${c.appDb}@127.0.0.1:${dbPort}/minimarket?schema=public`,APP_URL:origin,AUTH_SECRET:c.auth,MDL_DESKTOP_MODE:'1',MDL_DESKTOP_TOKEN:token,MDL_OWNER_EMAIL:ownerEmail,MDL_RECOVERY_HASH:c.recoveryHash,MDL_PG_DUMP:bin('pg_dump'),BREVO_API_KEY:'',BREVO_SENDER_EMAIL:'',CLOUDINARY_CLOUD_NAME:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',ENDPOINT_PE_API_KEY:'',PRIVATE_NETWORK_MODE:'off',PRIVATE_DEVICE_MODE:'off',VERCEL:'0',MAX_UPLOAD_MB:'5'};
    for(const name of ['NODE_OPTIONS','ELECTRON_RUN_AS_NODE','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy','NODE_USE_ENV_PROXY','PGOPTIONS','PGSERVICE','PGSERVICEFILE','PGSSLMODE','PGPASSFILE'])delete env[name];
    const opts={cwd:source,env};
    await run(node,[path.join(source,'node_modules','prisma','build','index.js'),'migrate','deploy'],opts);
    if(!c.seeded){
      await run(node,['--import','tsx','prisma/seed.ts'],{...opts,env:{...env,ADMIN_NAME:'Administrador',ADMIN_EMAIL:ownerEmail,ADMIN_PASSWORD:c.initialPassword}});
      if(!smoke)await dialog.showMessageBox({type:'info',title:testProfile?'Credenciales iniciales (perfil de prueba)':'Credenciales iniciales',message:'Guarda estos datos en un lugar privado antes de continuar.',detail:`Correo: ${ownerEmail}\nContraseña inicial: ${c.initialPassword}\nClave de recuperación: ${c.recoveryKey}\n\nCambia la contraseña desde Perfil. No compartas la clave de recuperación.`});
      c.seeded=true;delete c.initialPassword;delete c.recoveryKey;await save(c);
    }
    if(closing)return;
    const log=fss.openSync(path.join(base,'app.log'),'a');
    try{server=spawn(node,[path.join(source,'node_modules','next','dist','bin','next'),'start','--hostname','127.0.0.1','--port',String(appPort)],{cwd:source,env,windowsHide:true,stdio:['ignore',log,log]});}finally{fss.closeSync(log);}
    server.on('error',()=>{if(!closing){exitCode=1;if(!smoke)dialog.showErrorBox('Error local','No se pudo iniciar el proceso del sistema.');app.quit();}});
    server.on('exit',()=>{if(started&&!closing){exitCode=1;if(!smoke)dialog.showErrorBox('Sistema detenido','El proceso local se cerró inesperadamente.');app.quit();}});
    await ready(origin,token);
    const status=await new Promise((resolve,reject)=>{const req=http.get(origin+'/login',res=>{res.resume();resolve(res.statusCode);});req.setTimeout(3000,()=>req.destroy(Error('Tiempo de acceso local agotado')));req.on('error',reject);});
    if(status!==403)throw Error('El acceso sin token no fue rechazado.');

    if(closing)return;
    const ses=session.fromPartition('mdl-desktop'); // session in memory, no persistent cookies
    ses.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!rendererUrl(d.url,origin)}));
    ses.webRequest.onBeforeSendHeaders((d,cb)=>cb({requestHeaders:headersFor(d.url,origin,d.requestHeaders,token)}));
    ses.setPermissionCheckHandler((_wc,permission,requestingOrigin,details)=>permission==='media'&&localUrl(requestingOrigin,origin)&&details?.mediaType!=='audio');
    ses.setPermissionRequestHandler((_wc,permission,callback,details)=>callback(permission==='media'&&localUrl(details.requestingUrl||'',origin)&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length>0&&details.mediaTypes.every(v=>v==='video')));
    const preferences={session:ses,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,devTools:false};
    const guard=wc=>{wc.on('will-navigate',(event,url)=>{if(!rendererUrl(url,origin))event.preventDefault();});wc.on('will-redirect',(event,url)=>{if(!rendererUrl(url,origin))event.preventDefault();});wc.setWindowOpenHandler(({url})=>rendererUrl(url,origin)?{action:'allow',overrideBrowserWindowOptions:{autoHideMenuBar:true,webPreferences:preferences}}:{action:'deny'});wc.on('did-create-window',child=>guard(child.webContents));};
    Menu.setApplicationMenu(null);
    win=new BrowserWindow({title:testProfile?'Minimarket Don Lucho · PRUEBAS':'Minimarket Don Lucho',width:1440,height:900,minWidth:1000,minHeight:650,show:false,autoHideMenuBar:true,backgroundColor:'#111827',webPreferences:preferences});
    guard(win.webContents);win.once('ready-to-show',()=>{if(!smoke){win.maximize();win.show();}});
    await win.loadURL(origin+'/login');started=true;
    if(smoke){
      const loaded=await win.webContents.executeJavaScript("Boolean(document.querySelector('input[type=password]'))");
      if(!loaded)throw Error('No se encontró el formulario de inicio de sesión.');
      setImmediate(()=>app.quit());
    }
  }
  app.on('second-instance',()=>{if(win){if(win.isMinimized())win.restore();win.focus();}});
  app.whenReady().then(()=>{booting=boot().catch(e=>{if(!closing){exitCode=1;if(smoke){console.error(String(e.message).split('\n')[0]);}else dialog.showErrorBox('No se pudo iniciar',`${String(e.message).split('\n')[0].slice(0,300)}\nConsulta los archivos de registro en %LOCALAPPDATA%\\MinimarketDonLuchoDesktop.`);app.quit();}});});
  app.on('window-all-closed',()=>app.quit());
  app.on('before-quit',event=>{if(closing)return;event.preventDefault();closing=true;(async()=>{try{if(booting)await booting;if(server&&server.exitCode===null){server.kill();await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,3000);});}await stopPg();}catch{}finally{if(smokeDir&&!sharedSmoke&&exitCode===0)await fs.rm(smokeDir,{recursive:true,force:true}).catch(()=>{});app.exit(exitCode);}})();});
}
}
