'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('mdlDesktop',Object.freeze({
  sync:Object.freeze({
    getStatus:()=>ipcRenderer.invoke('mdl:sync:status'),
    link:pairingCode=>ipcRenderer.invoke('mdl:sync:link',pairingCode),
    syncNow:()=>ipcRenderer.invoke('mdl:sync:sync'),
    onStatus:listener=>{
      const channel='mdl:sync:status';
      const handler=(_event,status)=>listener(status);
      ipcRenderer.on(channel,handler);
      return ()=>ipcRenderer.removeListener(channel,handler);
    }
  }),
  update:Object.freeze({
    getVersion:()=>ipcRenderer.invoke('mdl:app:version'),
    getStatus:()=>ipcRenderer.invoke('mdl:update:status'),
    check:()=>ipcRenderer.invoke('mdl:update:check'),
    download:()=>ipcRenderer.invoke('mdl:update:download'),
    postpone:()=>ipcRenderer.invoke('mdl:update:postpone'),
    install:()=>ipcRenderer.invoke('mdl:update:install'),
    onStatus:listener=>{
      const channel='mdl:update:status';
      const handler=(_event,status)=>listener(status);
      ipcRenderer.on(channel,handler);
      return ()=>ipcRenderer.removeListener(channel,handler);
    }
  })
}));
