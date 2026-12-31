const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

contextBridge.exposeInMainWorld('daytrace', {
  getSnapshot: () => ipcRenderer.invoke('snapshot:get'),
  getTimerSnapshot: () => ipcRenderer.invoke('timer:get'),
  getLog: (date) => ipcRenderer.invoke('log:get', date),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),
  setTracking: (enabled) => ipcRenderer.invoke('tracking:set', enabled),
  timerAction: (action) => ipcRenderer.invoke('timer:action', action),
  openDataFolder: () => ipcRenderer.invoke('data:open'),
  requestActivityPermission: () => ipcRenderer.invoke('activity-permission:request'),
  openActivityPermissionSettings: () => ipcRenderer.invoke('activity-permission:open'),
  hideFloat: () => ipcRenderer.invoke('float:hide'),
  floatControl: (action, value) => ipcRenderer.invoke('float:control', action, value),
  getLlmModels: (config) => ipcRenderer.invoke('llm:models', config),
  refreshDailyQuote: () => ipcRenderer.invoke('daily-quote:refresh'),
  generateAnalysis: (kind) => ipcRenderer.invoke('analysis:generate', kind),
  windowControl: (action) => ipcRenderer.invoke('window:control', action),
  onSnapshot: (callback) => subscribe('snapshot:update', callback),
  onActivitySnapshot: (callback) => subscribe('activity:update', callback),
  onTimerSnapshot: (callback) => subscribe('timer:update', callback),
});
