'use strict';
const {contextBridge,ipcRenderer}=require('electron');
// Seed next-themes before its inline bootstrap script executes. The main
// process only returns preferences to the trusted local top-level document.
if(process.isMainFrame){
  try{
    const theme=ipcRenderer.sendSync('mdl:theme:get');
    if(['light','dark','system'].includes(theme))localStorage.setItem('theme',theme);
  }catch{}
}
contextBridge.exposeInMainWorld('mdlDesktop',Object.freeze({
  theme:Object.freeze({load:()=>ipcRenderer.invoke('mdl:theme:load'),save:theme=>ipcRenderer.invoke('mdl:theme:save',theme)}),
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
