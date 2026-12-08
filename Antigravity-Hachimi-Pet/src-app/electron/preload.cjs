const { contextBridge, ipcRenderer } = require('electron');

let lastCaptureVal = null;
let lastCaptureAt = 0;
let lastFpsVal = 0;

contextBridge.exposeInMainWorld('petHost', {
  bridgePort: Number(process.env.HACHIMI_PET_PORT || process.env.AGY_WHALE_PORT || 17890),
  setMouseCapture(capture) {
    const want = !!capture;
    const now = Date.now();
    if (want === lastCaptureVal && (!want || now - lastCaptureAt < 650)) return;
    lastCaptureVal = want;
    lastCaptureAt = now;
    ipcRenderer.send('petHost:mouseCapture', want);
  },
  setFrameRate(fps) {
    const n = Math.max(1, Math.min(60, Math.round(Number(fps) || 24)));
    if (n === lastFpsVal) return;
    lastFpsVal = n;
    ipcRenderer.send('petHost:frameRate', n);
  },
  focusWindow() {
    ipcRenderer.send('petHost:focusWindow');
  },
  blurWindow() {
    ipcRenderer.send('petHost:blurWindow');
  },
  openExternal(url) {
    ipcRenderer.send('petHost:openExternal', url);
  },
  quitApp() {
    ipcRenderer.send('petHost:quit');
  },
  pickDirectory() {
    return ipcRenderer.invoke('petHost:pickDirectory');
  },
  onCursor(callback) {
    const listener = (_event, pt) => callback(pt);
    ipcRenderer.on('petHost:cursor', listener);
    return () => ipcRenderer.removeListener('petHost:cursor', listener);
  },
  onCommand(callback) {
    const listener = (_event, cmd) => callback(cmd);
    ipcRenderer.on('petHost:command', listener);
    return () => ipcRenderer.removeListener('petHost:command', listener);
  },
});
