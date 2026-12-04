const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("rtsApi", {
  getState: () => ipcRenderer.invoke("rts:get"),
  setExpanded: (expanded) => ipcRenderer.invoke("rts:set-expanded", Boolean(expanded)),
  rescan: () => ipcRenderer.invoke("rts:rescan"),
  pickWorkspace: () => ipcRenderer.invoke("rts:pick-workspace"),
  openHubDispatch: (districtId) => ipcRenderer.invoke("rts:open-hub-dispatch", districtId),
  closeWindow: () => ipcRenderer.invoke("rts:close"),
  onState: (cb) => {
    const fn = (_e, data) => cb(data);
    ipcRenderer.on("rts:state", fn);
    return () => ipcRenderer.removeListener("rts:state", fn);
  },
  onLiveEvent: (cb) => {
    const fn = (_e, ev) => cb(ev);
    ipcRenderer.on("rts:event", fn);
    return () => ipcRenderer.removeListener("rts:event", fn);
  },
});
