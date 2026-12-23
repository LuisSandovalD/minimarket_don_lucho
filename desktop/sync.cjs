'use strict';
const {ipcMain}=require('electron');
const {randomUUID}=require('node:crypto');

function createSync({app,getWindow,origin,token,c,save,mark=()=>{}}){
  const channels={status:'mdl:sync:status',link:'mdl:sync:link',sync:'mdl:sync:sync'};
  let running=false;
  let status={linked:Boolean(c.sync?.deviceId&&c.sync?.credential),running:false,cloudConnected:false,localConnected:false,device:c.sync?.deviceId||null,pendingUpload:0,pendingApply:0,conflicts:0,lastSync:c.sync?.lastSync||null,lastError:null,history:[]};
  const centralUrl=()=>String(process.env.MDL_SYNC_API_URL||c.sync?.apiUrl||'').replace(/\/+$/,'');
  const deviceAuthorization=()=>`Device ${c.sync.credential}`;
  const allowed=e=>{
    const win=getWindow();
    return !!win&&!win.isDestroyed()&&e.sender===win.webContents&&e.senderFrame?.url?.startsWith(origin+'/');
  };
  const send=()=>{const win=getWindow();if(win&&!win.isDestroyed())win.webContents.send('mdl:sync:status',status);};
  async function json(url,options={}){const response=await fetch(url,{...options,headers:{accept:'application/json',...(options.headers||{})}});const body=await response.json().catch(()=>null);if(!response.ok)throw Error(body?.error?.message||body?.message||`Error HTTP ${response.status}`);return body;}
  async function localStatus(){
    const data=await json(origin+'/api/desktop-sync/status',{headers:{'X-MDL-Desktop':token}});
    return data.data||data;
  }
  async function refresh(){
    try{const local=await localStatus();status={...status,...local,localConnected:true,lastError:null};}
    catch(error){status={...status,localConnected:false,lastError:error.message};}
    const url=centralUrl();
    if(!url||!c.sync?.credential){status.cloudConnected=false;send();return status;}
    try{
      const data=await json(`${url}/api/v1/sync/status`,{headers:{authorization:deviceAuthorization()}});
      status={...status,cloudConnected:true,linked:true,device:c.sync.deviceId,serverCursor:data.data?.serverCursor||'0',conflicts:Number(data.data?.conflicts||0)};
    }catch(error){status={...status,cloudConnected:false,lastError:error.message};}
    send();
    return status;
  }
  async function link(pairingCode){
    const url=centralUrl();
    if(!url)throw Error('No hay una URL central configurada.');
    if(!/^\d{8}$/.test(pairingCode))throw Error('El código debe tener 8 dígitos.');
    const installationId=c.sync?.installationId||randomUUID();
    const data=await json(`${url}/api/v1/sync/devices/link`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({pairingCode,installationId,name:'Minimarket Don Lucho',platform:'WINDOWS',deviceType:'DESKTOP',appVersion:app.getVersion(),protocolVersion:1})});
    c.sync={installationId,apiUrl:url,deviceId:data.data.deviceId,credential:data.data.token,credentialExpiresAt:data.data.expiresAt,lastSync:null};
    await save(c);
    await json(origin+'/api/desktop-sync/link',{method:'POST',headers:{'X-MDL-Desktop':token,'content-type':'application/json'},body:JSON.stringify({deviceId:data.data.deviceId,installationId})});
    status={...status,linked:true,device:data.data.deviceId,lastError:null};
    send();
    await refresh();
    return status;
  }
  async function syncNow(){
    if(running)return status;
    running=true;status={...status,running:true,lastError:null};send();
    try{
      await refresh();
      if(!status.linked||!status.cloudConnected)return status;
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
      const cursor=status.serverCursor||'0';
      const pulled=await json(`${url}/api/v1/sync/pull?cursor=${encodeURIComponent(cursor)}&limit=200`,{headers:{authorization:deviceAuthorization()}});
      if(pulled.data?.changes?.length)await json(origin+'/api/desktop-sync/pull',{method:'POST',headers:{'X-MDL-Desktop':token,'content-type':'application/json'},body:JSON.stringify({changes:pulled.data.changes})});
      if(pulled.data?.nextCursor)await json(`${url}/api/v1/sync/ack`,{method:'POST',headers:{authorization:deviceAuthorization(),'content-type':'application/json'},body:JSON.stringify({cursor:pulled.data.nextCursor})});
      status={...status,lastSync:new Date().toISOString()};
      c.sync={...c.sync,lastSync:status.lastSync};await save(c);
      mark('Sincronización: comprobada');
      await refresh();
    }catch(error){status={...status,lastError:error.message};status.history=[{at:new Date().toISOString(),message:error.message},...status.history].slice(0,20);send();}
    finally{running=false;status={...status,running:false};send();}
    return status;
  }
  ipcMain.handle(channels.status,e=>allowed(e)?status:null);
  ipcMain.handle(channels.link,(e,code)=>{if(!allowed(e))throw Error('Origen no permitido');return link(code);});
  ipcMain.handle(channels.sync,e=>{if(!allowed(e))throw Error('Origen no permitido');return syncNow();});
  ipcMain.on('mdl:sync:offline',()=>{void refresh();});
  return {refresh,syncNow,link,getState:()=>status,start:()=>{void refresh();const timer=setInterval(()=>{if(!running&&!app.isPackaged)void refresh();},60*1000);timer.unref?.();return timer;}};
}
module.exports={createSync};
