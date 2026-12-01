'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('host', {
  isElectron: true,
  openDialog: () => ipcRenderer.invoke('file:openDialog'),
  readFile: (p) => ipcRenderer.invoke('file:read', p),
  save: (opts) => ipcRenderer.invoke('file:save', opts),
  pickMedia: (kind) => ipcRenderer.invoke('file:pickImages', kind),
  exportPdf: (opts) => ipcRenderer.invoke('file:exportPdf', opts),
  exportImages: (opts) => ipcRenderer.invoke('file:exportImages', opts),
  capture: (rect) => ipcRenderer.invoke('app:capture', rect),
  recent: () => ipcRenderer.invoke('app:recent'),
  removeRecent: (p) => ipcRenderer.invoke('app:removeRecent', p),
  confirmClose: (o) => ipcRenderer.invoke('app:confirmClose', o),
  forceClose: () => ipcRenderer.invoke('app:forceClose'),
  fullscreen: (on) => ipcRenderer.invoke('app:fullscreen', on),
  newWindow: () => ipcRenderer.invoke('app:newWindow'),
  openExternal: (u) => ipcRenderer.invoke('app:openExternal', u),
  showItem: (p) => ipcRenderer.invoke('app:showItem', p),
  print: () => ipcRenderer.invoke('app:print'),
  minimize: () => ipcRenderer.invoke('win:minimize'),
  maximize: () => ipcRenderer.invoke('win:maximize'),
  closeWindow: () => ipcRenderer.invoke('win:close'),
  on: (ch, fn) => {
    if (!['file:opened', 'app:requestClose'].includes(ch)) return;
    ipcRenderer.on(ch, (_e, d) => fn(d));
  },
});
