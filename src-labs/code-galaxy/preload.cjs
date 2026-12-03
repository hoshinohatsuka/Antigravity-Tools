const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("galaxyApi", {
  getState: () => ipcRenderer.invoke("galaxy:get"),
  rescan: () => ipcRenderer.invoke("galaxy:rescan"),
  pickWorkspace: () => ipcRenderer.invoke("galaxy:pick-workspace"),
  saveVideoBuffer: (bytes, ext) => ipcRenderer.invoke("galaxy:save-video", bytes, ext),
  closeWindow: () => ipcRenderer.invoke("galaxy:close"),
  onState: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("galaxy:state", fn);
    return () => ipcRenderer.removeListener("galaxy:state", fn);
  },
  onLiveEvent: (cb) => {
    const fn = (_e, ev) => cb(ev);
    ipcRenderer.on("galaxy:event", fn);
    return () => ipcRenderer.removeListener("galaxy:event", fn);
  },
});
