'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('mdlDesktop',Object.freeze({
  update:Object.freeze({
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
