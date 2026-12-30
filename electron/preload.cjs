const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('daytrace', {
  getSnapshot: () => ipcRenderer.invoke('snapshot:get'),
  getLog: (date) => ipcRenderer.invoke('log:get', date),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  setTracking: (enabled) => ipcRenderer.invoke('tracking:set', enabled),
  timerAction: (action) => ipcRenderer.invoke('timer:action', action),
  openDataFolder: () => ipcRenderer.invoke('data:open'),
  hideFloat: () => ipcRenderer.invoke('float:hide'),
  floatControl: (action, value) => ipcRenderer.invoke('float:control', action, value),
  getLlmModels: (config) => ipcRenderer.invoke('llm:models', config),
  generateAnalysis: (kind) => ipcRenderer.invoke('analysis:generate', kind),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onSnapshot: (callback) => {
    const listener = (_event, snapshot) => callback(snapshot);
    ipcRenderer.on('snapshot:update', listener);
    return () => ipcRenderer.removeListener('snapshot:update', listener);
  },
});
