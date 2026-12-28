'use strict';
const {app,BrowserWindow,dialog,session,safeStorage,Menu,protocol,ipcMain,nativeTheme}=require('electron');
const fs=require('node:fs/promises');
const fss=require('node:fs');
const path=require('node:path');
const net=require('node:net');
const os=require('node:os');
const http=require('node:http');
const {spawn}=require('node:child_process');
const crypto=require('node:crypto');
const {secret,digest,localUrl,rendererUrl,headersFor}=require('./security.cjs');
const {createConfigStore,newPendingConfig,finishSetup,ownerOf}=require('./local-config.cjs');
const {createUpdater}=require('./updater.cjs');
const {createSync}=require('./sync.cjs');
const {createThemeStore}=require('./theme.cjs');
const {openSetup}=require('./setup-window.cjs');
const {createWindowsCrypto}=require('./windows-crypto.cjs');
const {runLocal,sanitize}=require('./process-runner.cjs');
if(process.platform!=='win32'){app.whenReady().then(()=>{dialog.showErrorBox('Minimarket Don Lucho','Esta compilación requiere Windows.');app.quit();});}
else{
  const smoke=process.argv.includes('--smoke-test') && process.env.MDL_CI_SMOKE==='1';
  const testProfile=!smoke && process.argv.includes('--test-profile');
  const sharedSmoke=smoke && process.env.MDL_SMOKE_PROFILE;
  const smokeDir=smoke?(sharedSmoke?path.resolve(sharedSmoke):fss.mkdtempSync(path.join(os.tmpdir(),'mdl-smoke-'))):null;
  if(smoke)process.on('uncaughtException',()=>{console.error('Error de arranque del proceso principal de prueba.');app.exit(1);});
  if(sharedSmoke){
    const canonical=p=>fss.realpathSync.native(p).toLowerCase();
    if(canonical(path.dirname(smokeDir))!==canonical(os.tmpdir()) || !/^mdl-smoke-[a-f0-9-]+$/i.test(path.basename(smokeDir)))throw Error('Perfil de pruebas inválido.');
  }
  // Fix the profile before taking the lock or initializing Chromium storage.
  const profileDir=smokeDir||path.join(process.env.LOCALAPPDATA||app.getPath('appData'),testProfile?'MinimarketDonLuchoDesktop-Test':'MinimarketDonLuchoDesktop');
  fss.mkdirSync(profileDir,{recursive:true});
  if(smoke)fss.appendFileSync(path.join(profileDir,'startup.log'),new Date().toISOString()+' Proceso principal: inicio\n');
  app.setPath('userData',profileDir);
  if(!app.requestSingleInstanceLock()){app.quit();}
  else{
  protocol.registerSchemesAsPrivileged([{scheme:'mdl-setup',privileges:{standard:true,secure:true}}]);
  app.commandLine.appendSwitch('disable-background-networking');
  app.commandLine.appendSwitch('disable-component-update');
  app.commandLine.appendSwitch('disable-sync');
  app.commandLine.appendSwitch('no-pings');
  const base=app.getPath('userData');
  const rt=app.isPackaged?path.join(process.resourcesPath,'runtime'):path.resolve(__dirname,'../.desktop-stage');
  const source=path.join(rt,'app');
  function readEnvFile(file){
    if(!fss.existsSync(file))return {};
    const result={};
    for(const line of fss.readFileSync(file,'utf8').split(/\r?\n/)){
      const match=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if(!match)continue;
      let value=match[2].trim();
      if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
      result[match[1]]=value;
    }
    return result;
  }
  const desktopEnv=readEnvFile(path.join(source,'.env'));
  for(const [name,value] of Object.entries(desktopEnv))if(process.env[name]===undefined)process.env[name]=value;
  const pg=path.join(rt,'pgsql','bin');
  const node=path.join(rt,'node.exe');
  const data=path.join(base,'database');
  const config=path.join(base,'local-config.bin');
  let win,setupWindow,server,pgRunning=false,closing=false,started=false,booting,exitCode=0,updater=null,syncEngine=null,pendingUpdateInstall=false;
  const smokeIdentity=smoke?{name:'Administrador de prueba',email:'admin.prueba@minimarket.local',password:'Aa1!'+digest(smokeDir).slice(0,24)}:null;
  const mark=phase=>{try{fss.appendFileSync(path.join(base,'startup.log'),new Date().toISOString()+' '+phase+'\n');}catch{}};
  function verifyRuntimeIntegrity(){
    const manifestPath=path.join(rt,'integrity-manifest.json');
    const signaturePath=path.join(rt,'integrity-manifest.sig');
    const publicKeyPath=path.join(rt,'integrity-public-key.pem');
    if(!fss.existsSync(manifestPath)||!fss.existsSync(signaturePath)||!fss.existsSync(publicKeyPath))return 'unsigned';
    const manifestBytes=fss.readFileSync(manifestPath);
    const publicKey=fss.readFileSync(publicKeyPath);
    const signature=fss.readFileSync(signaturePath);
    if(!crypto.verify(null,manifestBytes,publicKey,signature))throw Error('El manifiesto de integridad no es válido.');
    const manifest=JSON.parse(manifestBytes.toString('utf8'));
    if(manifest.algorithm!=='sha256'||!manifest.files||typeof manifest.files!=='object')throw Error('Manifiesto de integridad inválido.');
    for(const [rel,expected] of Object.entries(manifest.files)){
      if(!/^[^<>:"|?*\x00]+$/.test(rel)||rel.includes('..'))throw Error('Entrada de integridad inválida.');
      const file=path.join(rt,...rel.split('/'));
      if(!fss.existsSync(file)||crypto.createHash('sha256').update(fss.readFileSync(file)).digest('hex')!==expected)throw Error(`Integridad alterada: ${rel}`);
    }
    return 'verified';
  }
  const bin=n=>path.join(pg,n+'.exe');
  const run=async(file,args,opts={})=>{
    try{return await runLocal(file,args,opts);}
    catch(e){
      throw Object.assign(new Error(`${path.basename(file)}: operación local fallida (${e.code??e.exitCode??'error'}).`),{
        code:e.code||e.exitCode,
        syscall:e.syscall,
        executable:file,
        stage:opts.stage,
        stdout:sanitize(e.stdout||''),
        stderr:sanitize(e.stderr||'')
      });
    }
  };
  const port=()=>new Promise((resolve,reject)=>{const s=net.createServer();s.once('error',reject);s.listen(0,'127.0.0.1',()=>{const n=s.address().port;s.close(()=>resolve(n));});});
  const store=createConfigStore({safeStorage:createWindowsCrypto({legacySafeStorage:safeStorage}),config,data,makeConfig:newPendingConfig});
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
    const integrityStatus=verifyRuntimeIntegrity();
    process.env.MDL_INTEGRITY_STATUS=integrityStatus;
    const reopening=smoke && process.argv.includes('--smoke-reopen');
    if(reopening && (!fss.existsSync(config)||!fss.existsSync(path.join(data,'PG_VERSION'))))throw Error('No se conservó la configuración o base entre arranques.');
    mark('Configuración cifrada: lectura');
    let c=await load();
    mark('Configuración cifrada: lista');
    if(!c.backupKey){
      c={...c,backupKey:secret()};
      await save(c);
    }
    if(reopening && (!c.seeded || ownerOf(c)!==smokeIdentity.email))throw Error('El perfil de prueba no conservó su inicialización.');
    if(c.setupPending){
      c=await openSetup({config:c,save,smoke,smokeIdentity,testProfile,onWindow:window=>{setupWindow=window;}});
      if(!c){app.quit();return;}
      mark('Configuración inicial: administrador guardado de forma cifrada');
    }
    if(closing)return;
    const ownerEmail=ownerOf(c);
    if(!/^[a-f0-9]{64}$/.test(c.adminDb)||!/^[a-f0-9]{64}$/.test(c.appDb))throw Error('Configuración local inválida.');
    mark('PostgreSQL: inicio');
    const dbPort=await port();await startPg(c,dbPort);mark('PostgreSQL: listo');const appPort=await port(),origin=`http://127.0.0.1:${appPort}`,token=secret();
    const env={...process.env,NODE_ENV:'production',NEXT_PUBLIC_MDL_DESKTOP:'1',NEXT_TELEMETRY_DISABLED:'1',TZ:'America/Lima',DATABASE_URL:`postgresql://mdl_app:${c.appDb}@127.0.0.1:${dbPort}/minimarket?schema=public`,APP_URL:origin,AUTH_SECRET:c.auth,MDL_DESKTOP_MODE:'1',MDL_INTEGRITY_STATUS:integrityStatus,MDL_BACKUP_KEY:c.backupKey,MDL_DESKTOP_TOKEN:token,MDL_SYNC_DEVICE_ID:c.sync?.deviceId||'',MDL_SYNC_INSTALLATION_ID:c.sync?.installationId||'',MDL_OWNER_EMAIL:ownerEmail,MDL_SYNC_CODE_NAMESPACE:digest(c.auth).slice(0,12),MDL_RECOVERY_HASH:c.recoveryHash,MDL_PG_DUMP:bin('pg_dump'),BREVO_API_KEY:'',BREVO_SENDER_EMAIL:'',CLOUDINARY_CLOUD_NAME:'',CLOUDINARY_API_KEY:'',CLOUDINARY_API_SECRET:'',ENDPOINT_PE_API_KEY:'',PRIVATE_NETWORK_MODE:'off',PRIVATE_DEVICE_MODE:'off',VERCEL:'0',MAX_UPLOAD_MB:'5'};
    for(const name of ['NODE_OPTIONS','ELECTRON_RUN_AS_NODE','HTTP_PROXY','HTTPS_PROXY','ALL_PROXY','http_proxy','https_proxy','all_proxy','NODE_USE_ENV_PROXY','PGOPTIONS','PGSERVICE','PGSERVICEFILE','PGSSLMODE','PGPASSFILE'])delete env[name];
    const engineDir=path.join(base,'prisma-engines');
    await fs.mkdir(engineDir,{recursive:true});
    const packagedEngines=path.join(source,'node_modules','@prisma','engines');
    for(const name of ['schema-engine-windows.exe','query_engine-windows.dll.node']){
      const from=path.join(packagedEngines,name);
      if(fss.existsSync(from))await fs.copyFile(from,path.join(engineDir,name));
    }
    const schemaEngine=path.join(engineDir,'schema-engine-windows.exe');
    if(fss.existsSync(schemaEngine))env.PRISMA_SCHEMA_ENGINE_BINARY=schemaEngine;
    const queryEngine=path.join(engineDir,'query_engine-windows.dll.node');
    if(fss.existsSync(queryEngine))env.PRISMA_QUERY_ENGINE_LIBRARY=queryEngine;
    env.PRISMA_CLI_QUERY_ENGINE_TYPE='binary';
    const opts={cwd:source,env};
    const backupDir=path.join(base,'backups');
    await fs.mkdir(backupDir,{recursive:true});
    const backupRaw=path.join(backupDir,'pre-migration.dump');
    const backupEncrypted=path.join(backupDir,'pre-migration.dump.enc');
    await fs.rm(backupRaw,{force:true});await fs.rm(backupEncrypted,{force:true});
    const dumpEnv={...env,PGHOST:'127.0.0.1',PGPORT:String(dbPort),PGUSER:'mdl_app',PGPASSWORD:c.appDb,PGDATABASE:'minimarket'};
    await run(bin('pg_dump'),['-h','127.0.0.1','-p',String(dbPort),'-U','mdl_app','-d','minimarket','-Fc','-f',backupRaw],{env:dumpEnv,stage:'respaldo-pre-migracion'});
    const key=crypto.createHash('sha256').update(c.backupKey).digest();
    const iv=crypto.randomBytes(12);
    const cipher=crypto.createCipheriv('aes-256-gcm',key,iv);
    const encrypted=Buffer.concat([cipher.update(await fs.readFile(backupRaw)),cipher.final()]);
    await fs.writeFile(backupEncrypted,Buffer.concat([iv,cipher.getAuthTag(),encrypted]),{mode:0o600});
    await fs.rm(backupRaw,{force:true});
    const payload=await fs.readFile(backupEncrypted);
    const verifyIv=payload.subarray(0,12),tag=payload.subarray(12,28),body=payload.subarray(28);
    const decipher=crypto.createDecipheriv('aes-256-gcm',key,verifyIv);decipher.setAuthTag(tag);
    await fs.writeFile(backupRaw,Buffer.concat([decipher.update(body),decipher.final()]),{mode:0o600});
    await run(bin('pg_restore'),['--list',backupRaw],{env:dumpEnv,stage:'verificacion-respaldo'});
    await fs.rm(backupRaw,{force:true});
    mark('Migraciones: inicio');
    await run(node,[path.join(source,'node_modules','prisma','build','index.js'),'migrate','deploy'],{...opts,stage:'migraciones',retryTransient:true});
    mark('Migraciones: listas');
    if(!c.seeded){
      mark('Administrador y catálogos: creación');
      await run(node,['--import','tsx','prisma/seed.ts'],{...opts,stage:'seed-administrador',retryTransient:true,env:{...env,ADMIN_NAME:c.adminName||'Administrador',ADMIN_EMAIL:ownerEmail,ADMIN_PASSWORD:c.initialPassword}});
      if(!smoke && !c.adminEmail)await dialog.showMessageBox({type:'info',title:testProfile?'Credenciales iniciales (perfil de prueba)':'Credenciales iniciales',message:'Guarda estos datos en un lugar privado antes de continuar.',detail:`Correo: ${ownerEmail}\nContraseña inicial: ${c.initialPassword}\nClave de recuperación: ${c.recoveryKey}\n\nCambia la contraseña desde Perfil. No compartas la clave de recuperación.`});
      c=finishSetup(c);await save(c);
      mark('Administrador y catálogos: listos');
    }
    if(closing)return;
    const log=fss.openSync(path.join(base,'app.log'),'a');
    try{server=spawn(node,[path.join(source,'node_modules','next','dist','bin','next'),'start','--hostname','127.0.0.1','--port',String(appPort)],{cwd:source,env,windowsHide:true,stdio:['ignore',log,log]});}finally{fss.closeSync(log);}
    server.on('error',()=>{if(!closing){exitCode=1;if(!smoke)dialog.showErrorBox('Error local','No se pudo iniciar el proceso del sistema.');app.quit();}});
    server.on('exit',()=>{if(started&&!closing){exitCode=1;if(!smoke)dialog.showErrorBox('Sistema detenido','El proceso local se cerró inesperadamente.');app.quit();}});
    mark('Servidor local: inicio');
    await ready(origin,token);
    mark('Servidor local: listo');
    const status=await new Promise((resolve,reject)=>{const req=http.get(origin+'/login',res=>{res.resume();resolve(res.statusCode);});req.setTimeout(3000,()=>req.destroy(Error('Tiempo de acceso local agotado')));req.on('error',reject);});
    if(status!==403)throw Error('El acceso sin token no fue rechazado.');

    if(closing)return;
    const ses=session.fromPartition('mdl-desktop'); // session in memory, no persistent cookies
    ses.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!rendererUrl(d.url,origin)}));
    ses.webRequest.onBeforeSendHeaders((d,cb)=>cb({requestHeaders:headersFor(d.url,origin,d.requestHeaders,token)}));
    ses.setPermissionCheckHandler((_wc,permission,requestingOrigin,details)=>permission==='media'&&localUrl(requestingOrigin,origin)&&details?.mediaType!=='audio');
    ses.setPermissionRequestHandler((_wc,permission,callback,details)=>callback(permission==='media'&&localUrl(details.requestingUrl||'',origin)&&Array.isArray(details.mediaTypes)&&details.mediaTypes.length>0&&details.mediaTypes.every(v=>v==='video')));
    const preferences={session:ses,preload:path.join(__dirname,'app-preload.cjs'),nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,devTools:false};
    const guard=wc=>{wc.on('will-navigate',(event,url)=>{if(!rendererUrl(url,origin))event.preventDefault();});wc.on('will-redirect',(event,url)=>{if(!rendererUrl(url,origin))event.preventDefault();});wc.setWindowOpenHandler(({url})=>rendererUrl(url,origin)?{action:'allow',overrideBrowserWindowOptions:{autoHideMenuBar:true,webPreferences:preferences}}:{action:'deny'});wc.on('did-create-window',child=>guard(child.webContents));};
    Menu.setApplicationMenu(null);
    // Keep Chromium's prefers-color-scheme tied to Windows, even when the
    // renderer chooses a manual theme through next-themes.
    nativeTheme.themeSource='system';
    const themeStore=createThemeStore(base);
    const trustedThemeSender=e=>e.sender===win?.webContents&&e.senderFrame?.parent===null&&localUrl(e.senderFrame.url,origin);
    ipcMain.on('mdl:theme:get',e=>{e.returnValue=trustedThemeSender(e)?themeStore.load():null;});
    ipcMain.handle('mdl:theme:load',e=>trustedThemeSender(e)?themeStore.load():null);
    ipcMain.handle('mdl:theme:save',(e,theme)=>trustedThemeSender(e)&&themeStore.save(theme));
    win=new BrowserWindow({title:testProfile?'Minimarket Don Lucho · PRUEBAS':'Minimarket Don Lucho',icon:path.join(__dirname,'icon.ico'),width:1440,height:900,minWidth:1000,minHeight:650,show:false,autoHideMenuBar:true,backgroundColor:'#111827',webPreferences:preferences});
    guard(win.webContents);win.once('ready-to-show',()=>{if(!smoke){win.maximize();win.show();}});
    // Simulate Windows dark mode on first smoke launch, and Windows light
    // mode on reopen to check that a manual dark selection persists.
    if(smoke)nativeTheme.themeSource=reopening?'light':'dark';
    await win.loadURL(origin+'/login');started=true;
    ipcMain.handle('mdl:app:version',e=>e.sender===win.webContents&&e.senderFrame?.url?.startsWith(origin+'/')?app.getVersion():null);
    updater=createUpdater({getWindow:()=>win,onInstall:()=>{pendingUpdateInstall=true;app.quit();},allowedOrigin:origin,mark});
    updater.start();
    syncEngine=createSync({app,getWindow:()=>win,origin,token,c,save,mark,ownerEmail});
    syncEngine.start();
    mark('Ventana de acceso: lista');
    if(setupWindow&&!setupWindow.isDestroyed())setupWindow.close();
    if(smoke){
      const loaded=await win.webContents.executeJavaScript("Boolean(document.querySelector('input[type=password]'))");
      if(!loaded)throw Error('No se encontró el formulario de inicio de sesión.');
      // Verify the actual local administrator on both launches, without logging credentials.
      const identity=JSON.stringify(smokeIdentity);
      await win.webContents.executeJavaScript(`(()=>{const identity=${identity}; const email=document.querySelector('input[name=email]'),password=document.querySelector('input[name=password]'); if(!email||!password||!password.form)return false; const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; for(const [el,value] of [[email,identity.email],[password,identity.password]]){setter.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));}password.form.requestSubmit();return true;})()`);
      const deadline=Date.now()+45000;
      while(Date.now()<deadline && !win.webContents.getURL().startsWith(origin+'/dashboard'))await new Promise(resolve=>setTimeout(resolve,250));
      if(!win.webContents.getURL().startsWith(origin+'/dashboard'))throw Error('El administrador de prueba no pudo iniciar sesión.');
      const expectedTheme=reopening?'dark':'system';
      const themeDeadline=Date.now()+10000;
      let appliedTheme=false;
      while(Date.now()<themeDeadline){
        appliedTheme=await win.webContents.executeJavaScript(`localStorage.getItem('theme')===${JSON.stringify(expectedTheme)} && document.documentElement.classList.contains('dark')`);
        if(appliedTheme)break;
        await new Promise(resolve=>setTimeout(resolve,200));
      }
      if(!appliedTheme)throw Error('El tema del sistema o la preferencia guardada no se aplicó.');
      if(!reopening && !await win.webContents.executeJavaScript("window.mdlDesktop.theme.save('dark')"))throw Error('No se guardó la preferencia de tema.');
      nativeTheme.themeSource='system';
      mark('Tema de prueba: comprobado');
      mark('Administrador de prueba: sesión comprobada');
      setImmediate(()=>app.quit());
    }
  }
  app.on('second-instance',()=>{const current=win||setupWindow;if(current&&!current.isDestroyed()){if(current.isMinimized())current.restore();current.focus();}});
  app.whenReady().then(()=>{booting=boot().catch(e=>{
    if(!closing){
      exitCode=1;
      const detail={stage:e.stage||'inicio',code:e.code||e.exitCode||null,syscall:e.syscall||null,executable:e.executable||null,stdout:e.stdout||sanitize(e.stderr||''),stderr:e.stderr||''};
      try{fss.appendFileSync(path.join(base,'startup.log'),`${new Date().toISOString()} Inicio: error ${JSON.stringify(detail)}\n`);}catch{}
      mark('Inicio: error');
      if(smoke){console.error(String(e.message).split('\n')[0]);}else dialog.showErrorBox('No se pudo iniciar',`${String(e.message).split('\n')[0].slice(0,300)}\nConsulta los archivos de registro en %LOCALAPPDATA%\\MinimarketDonLuchoDesktop.`);app.quit();
    }
  });});
  app.on('window-all-closed',()=>{if(!closing)app.quit();});
  app.on('before-quit',event=>{
    if(closing){if(pendingUpdateInstall)return;event.preventDefault();return;}
    event.preventDefault();closing=true;
    if(setupWindow&&!setupWindow.isDestroyed())setupWindow.destroy();
    (async()=>{
      try{
        if(booting)await booting;
        if(server&&server.exitCode===null){server.kill();await new Promise(resolve=>{server.once('exit',resolve);setTimeout(resolve,3000);});}
        await stopPg();
      }catch{}
      finally{
        if(smokeDir&&!sharedSmoke&&exitCode===0)await fs.rm(smokeDir,{recursive:true,force:true}).catch(()=>{});
        if(pendingUpdateInstall&&updater?.isDownloaded())updater.install();
        else app.exit(exitCode);
      }
    })();
  });
}
}
