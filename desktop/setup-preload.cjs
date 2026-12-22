'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('initialSetup',Object.freeze({
  getRecoveryKey:()=>ipcRenderer.invoke('mdl-setup:key'),
  copyRecoveryKey:()=>ipcRenderer.invoke('mdl-setup:copy'),
  submit:input=>ipcRenderer.invoke('mdl-setup:submit',input)
}));
