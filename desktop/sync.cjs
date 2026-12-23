'use strict';
const {ipcMain}=require('electron');
const {randomUUID}=require('node:crypto');

function createSync({app,getWindow,origin,token,c,save,ownerEmail,mark=()=>{}}){
  const channels={status:'mdl:sync:status',link:'mdl:sync:link',sync:'mdl:sync:sync'};
  let running=false,linking=false,localRegistered=false;
  let status={ownerEmail,needsRelink:false,syncNotice:null,linked:Boolean(c.sync?.deviceId&&c.sync?.credential),running:false,cloudConnected:false,localConnected:false,device:c.sync?.deviceId||null,pendingUpload:0,pendingApply:0,conflicts:0,lastSync:c.sync?.lastSync||null,lastError:null,history:[]};
  const centralUrl=()=>{
    const raw=String(process.env.MDL_SYNC_API_URL||c.sync?.apiUrl||'https://minimarketdonlucho.vercel.app');
    const url=new URL(raw);
    if(url.protocol!=='https:'||url.username||url.password||url.pathname!=='/'||url.search||url.hash)throw Error('La URL central debe ser un origen HTTPS válido.');
    return url.origin;
  };
  const deviceAuthorization=()=>`Device ${c.sync.credential}`;
  const allowed=e=>{
    const win=getWindow();
    return !!win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame===win.webContents.mainFrame&&e.senderFrame?.url?.startsWith(origin+'/');
  };
  const send=()=>{const win=getWindow();if(win&&!win.isDestroyed())win.webContents.send('mdl:sync:status',status);};
  async function json(url,options={}){const response=await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(15000),headers:{accept:'application/json',...(options.headers||{})}});const body=await response.json().catch(()=>null);if(!response.ok)throw Object.assign(Error(body?.error?.message||body?.message||`Error HTTP ${response.status}`),{code:body?.code,status:response.status});return body;}
  async function localStatus(){
    const data=await json(origin+'/api/desktop-sync/status',{headers:{'X-MDL-Desktop':token}});
    return data.data||data;
  }
  async function authorizeRenderer(event,action){
    if(!allowed(event))throw Error('Origen no permitido.');
    const cookies=await event.sender.session.cookies.get({url:origin,name:'mdl_session'});
    const cookie=cookies[0]?.value;
    if(!cookie||! /^[A-Za-z0-9_-]{43}$/.test(cookie))throw Error('Debes iniciar sesión.');
    await json(origin+'/api/desktop-sync/authorize',{method:'POST',headers:{'X-MDL-Desktop':token,'content-type':'application/json',cookie:`mdl_session=${cookie}`},body:JSON.stringify({action})});
  }
  async function registerLocal(){
    if(localRegistered)return;
    await json(origin+'/api/desktop-sync/link',{method:'POST',headers:{'X-MDL-Desktop':token,'content-type':'application/json'},body:JSON.stringify({deviceId:c.sync.deviceId,installationId:c.sync.installationId,appVersion:app.getVersion()})});
    localRegistered=true;
  }
  async function refresh(){
    try{const local=await localStatus();status={...status,...local,localConnected:Boolean(local.localConnected),lastError:null};}
    catch(error){status={...status,localConnected:false,lastError:error.message};}
    if(!c.sync?.credential){status.cloudConnected=false;send();return status;}
    try{
      const url=centralUrl();
      if(c.sync.apiUrl && new URL(c.sync.apiUrl).origin!==url)throw Object.assign(Error('La dirección central cambió. Vincula nuevamente este equipo.'),{code:'OWNER_MISMATCH'});
      const data=await json(`${url}/api/v1/sync/status`,{headers:{authorization:deviceAuthorization()}});
      if(!data.data?.ownerEmail)throw Error('Actualiza primero la versión web: el servidor no confirma el correo del administrador.');
      if(data.data.ownerEmail.toLowerCase()!==ownerEmail.toLowerCase())throw Object.assign(Error('La cuenta web vinculada no coincide con el administrador inicial del equipo. Verifica la cuenta y genera un nuevo código.'),{code:'OWNER_MISMATCH'});
      status={...status,cloudConnected:true,linked:true,needsRelink:false,device:c.sync.deviceId,serverCursor:data.data?.serverCursor||'0',conflicts:Number(data.data?.conflicts||0)};
      // A previous local registration may have failed after the cloud issued the token.
      if(status.localConnected){
        try{await registerLocal();}catch(error){status={...status,lastError:'Vinculación local: '+error.message};}
      }
    }catch(error){
      status={...status,cloudConnected:false,lastError:error.message,needsRelink:['DEVICE_UNAUTHORIZED','DEVICE_OWNER_FORBIDDEN','USER_REVOKED','DEVICE_WITHOUT_USER','OWNER_MISMATCH','DEVICE_OWNER_MISMATCH'].includes(error.code)};
    }
    send();
    return status;
  }
  async function link(pairingCode){
    if(linking||running)throw Error('Hay otra operación en curso.');
    linking=true;
    try{
      const url=centralUrl();
      if(!/^\d{8}$/.test(pairingCode))throw Error('El código debe tener 8 dígitos.');
      const installationId=c.sync?.installationId||randomUUID();
      const data=await json(`${url}/api/v1/sync/devices/link`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pairingCode,ownerEmail,installationId,name:'Minimarket Don Lucho',platform:'WINDOWS',deviceType:'DESKTOP',appVersion:app.getVersion(),protocolVersion:1})});
      if(data.data?.ownerEmail?.toLowerCase()!==ownerEmail.toLowerCase())throw Error('La nube no confirmó la identidad del administrador.');
      const next={installationId,apiUrl:url,deviceId:data.data.deviceId,credential:data.data.token,credentialExpiresAt:data.data.expiresAt,lastSync:c.sync?.lastSync||null};
      await save({...c,sync:next});
      c.sync=next;
      localRegistered=false;
      status={...status,linked:true,needsRelink:false,device:next.deviceId,lastError:null};
      return await refresh();
    }finally{linking=false;}
  }
  async function syncNow(){
    if(running||linking)return status;
    running=true;status={...status,running:true,lastError:null};send();
    try{
      await refresh();
      if(!status.linked||!status.cloudConnected||!status.localConnected||status.lastError)throw Error(status.lastError||'El equipo todavía no está vinculado o no tiene conexión con ambas bases.');
      const url=centralUrl();
      const outbox=await json(origin+'/api/desktop-sync/outbox',{headers:{'X-MDL-Desktop':token}});
      const operations=(outbox.data||[]).map(event=>{
        const payload=event.payload||{};
        return payload.kind?payload:{kind:'SALE_CREATE',operationId:event.operationId,entityId:event.entityId||event.operationId,createdAt:new Date().toISOString(),payload};
      }).filter(operation=>operation.kind==='SALE_CREATE');
      if(operations.length){
        const pushed=await json(`${url}/api/v1/sync/push`,{method:'POST',headers:{authorization:deviceAuthorization(),'content-type':'application/json'},body:JSON.stringify({protocolVersion:1,operations})});
        const acknowledged=(pushed.data?.results||[]).filter(result=>result.status==='ACKNOWLEDGED').map(result=>result.operationId);
        if(acknowledged.length)await json(origin+'/api/desktop-sync/outbox/ack',{method:'POST',headers:{'X-MDL-Desktop':token,'content-type':'application/json'},body:JSON.stringify({operationIds:acknowledged})});
      }
      // The old pull endpoint only recorded a log, without applying business rows.
      // Never acknowledge a cloud cursor as applied until a real applier exists.
      await refresh();
      status={...status,syncNotice:'Conexión comprobada. El envío admite ventas; la aplicación de cambios de la nube en PostgreSQL local aún requiere implementación.'};
      mark('Sincronización: comunicación comprobada');
    }catch(error){status={...status,lastError:error.message};status.history=[{at:new Date().toISOString(),message:error.message},...status.history].slice(0,20);send();}
    finally{running=false;status={...status,running:false};send();}
    return status;
  }
  ipcMain.handle(channels.status,e=>allowed(e)?status:null);
  ipcMain.handle(channels.link,async(e,code)=>{await authorizeRenderer(e,'link');return link(code);});
  ipcMain.handle(channels.sync,async e=>{await authorizeRenderer(e,'sync');return syncNow();});
  ipcMain.on('mdl:sync:offline',e=>{if(allowed(e)&&!running&&!linking)void refresh();});
  return {refresh,syncNow,link,getState:()=>status,start:()=>{void refresh();const timer=setInterval(()=>{if(!running&&!linking)void refresh();},60*1000);timer.unref?.();return timer;}};
}
module.exports={createSync};
