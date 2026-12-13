// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/main/file-preview.cjs) under MIT License.
const electronModule=require("electron");
const {execFile}=require("node:child_process");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {fileURLToPath,pathToFileURL}=require("node:url");
const {randomUUID}=require("node:crypto");

const BLOCKED_EXECUTABLE_EXTS = Object.freeze(new Set([
  ".exe", ".bat", ".cmd", ".com", ".msi", ".msp", ".ps1", ".psm1", ".psd1",
  ".vbs", ".vbe", ".js", ".jse", ".wsf", ".wsh", ".scr", ".pif", ".lnk",
  ".url", ".reg", ".hta", ".cpl", ".msc", ".jar", ".sh", ".bash", ".zsh",
  ".command", ".appimage", ".desktop", ".dll", ".sys",
]));

function isBlockedExecutablePath(filePath) {
  const clean = String(filePath || "").trim();
  if (!clean || /^(\\\\|\/\/)/.test(clean)) return true;
  const ext = path.extname(clean).toLowerCase();
  return BLOCKED_EXECUTABLE_EXTS.has(ext);
}

function isContainedInside(rootReal, targetReal) {
  const rel = path.relative(rootReal, targetReal);
  return Boolean(rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel)));
}

function resolveArtifactInBrain(rawTitle, rawConvId = "", customBrainDir = "") {
  const needle = String(rawTitle || "").trim().replace(/\s+/g, " ").toLowerCase();
  if (!needle) return { ok: false, path: "", uri: "", isDir: false };
  const brainBase = path.resolve(customBrainDir || path.join(os.homedir(), ".gemini", "antigravity", "brain"));
  let brainReal = "";
  try {
    brainReal = fs.realpathSync(brainBase);
    if (!fs.statSync(brainReal).isDirectory()) return { ok: false, path: "", uri: "", isDir: false };
  } catch {
    return { ok: false, path: "", uri: "", isDir: false };
  }

  const candidateConvs = [];
  const convClean = String(rawConvId || "").trim();
  if (convClean && /^[a-z0-9._-]{4,128}$/i.test(convClean) && !convClean.includes("..")) {
    candidateConvs.push(path.join(brainReal, convClean));
  }
  try {
    const dirs = fs.readdirSync(brainReal, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith("."))
      .map((d) => {
        const full = path.join(brainReal, d.name);
        let mtimeMs = 0;
        try { mtimeMs = fs.statSync(full).mtimeMs; } catch {}
        return { full, mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs)
      .slice(0, 24);
    for (const d of dirs) {
      if (!candidateConvs.includes(d.full)) candidateConvs.push(d.full);
    }
  } catch {}

  for (const convDir of candidateConvs) {
    let convReal = "";
    try {
      convReal = fs.realpathSync(convDir);
      if (!isContainedInside(brainReal, convReal) || !fs.statSync(convReal).isDirectory()) continue;
    } catch { continue; }
    let entries = [];
    try { entries = fs.readdirSync(convReal, { withFileTypes: true }); } catch { continue; }
    for (const ent of entries) {
      if (!ent.isFile() || ent.name.startsWith(".")) continue;
      if (ent.name.endsWith(".metadata.json") || ent.name.endsWith(".resolved")) continue;
      const base = path.basename(ent.name, path.extname(ent.name)).toLowerCase();
      const fullName = ent.name.toLowerCase();
      if (fullName === needle || base === needle) {
        try {
          const hitReal = fs.realpathSync(path.join(convReal, ent.name));
          if (!isContainedInside(convReal, hitReal)) continue;
          return { ok: true, path: hitReal, uri: pathToFileURL(hitReal).href, isDir: false };
        } catch {}
      }
    }
    for (const ent of entries) {
      if (!ent.isFile() || !ent.name.endsWith(".metadata.json")) continue;
      try {
        const metaReal = fs.realpathSync(path.join(convReal, ent.name));
        if (!isContainedInside(convReal, metaReal)) continue;
        const meta = JSON.parse(fs.readFileSync(metaReal, "utf8"));
        const summary = String(meta?.summary || meta?.title || "").toLowerCase();
        if (summary && (summary === needle || summary.includes(needle))) {
          const baseName = ent.name.slice(0, -".metadata.json".length);
          const artReal = fs.realpathSync(path.join(convReal, baseName));
          if (isContainedInside(convReal, artReal) && fs.statSync(artReal).isFile()) {
            return { ok: true, path: artReal, uri: pathToFileURL(artReal).href, isDir: false };
          }
        }
      } catch {}
    }
  }
  return { ok: false, path: "", uri: "", isDir: false };
}

function getElectronApi(overrideApi) {
  if (overrideApi && typeof overrideApi === "object") return overrideApi;
  if (electronModule && typeof electronModule === "object") return electronModule;
  return null;
}

function parseLocalFileUrl(uri) {
  if(typeof uri!=="string"||!uri.trim())throw Error("请选择本机文件。");
  if(!/^file:\/\/\//i.test(uri)||/^file:\/\/\/\/+/i.test(uri))throw Error("请选择本机文件。");
  const url=new URL(uri);
  if(url.protocol!=="file:"||url.hostname||url.username||url.password)throw Error("请选择本机文件。");
  const file=fileURLToPath(url);
  if(!path.isAbsolute(file)||/^(\\\\|\/\/)/.test(file))throw Error("请选择本机文件。");
  return file;
}

function localPath(uri) {
  return fs.realpathSync(parseLocalFileUrl(uri));
}

function createFileActions(electronApiOverride) {
  const api = getElectronApi(electronApiOverride);
  if (!api || !api.BrowserWindow || !api.screen || !api.session || !api.shell || !api.dialog) {
    throw Error("Electron 预览环境不可用");
  }
  const { BrowserWindow, screen, session, shell, dialog } = api;
  let window,entry;
  const previewSession=session.fromPartition("star-file-preview-"+randomUUID());
  previewSession.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  previewSession.setPermissionCheckHandler(()=>false);
  previewSession.on("will-download",event=>event.preventDefault());
  previewSession.webRequest.onBeforeRequest((request,callback)=>{
    let allow=/^(data:|blob:|about:blank$)/.test(request.url);
    if(entry&&request.url.startsWith("file:")){
      try{
        const file=localPath(request.url);
        const relative=path.relative(path.dirname(entry),file);
        allow=!!relative&&!path.isAbsolute(relative)&&relative!==".."&&!relative.startsWith(".."+path.sep);
      }catch{}
    }
    callback({cancel:!allow});
  });
  return {
    async handle({action,uri,title,convId,brainDir}){
      if(action==="resolve-artifact"){
        return resolveArtifactInBrain(title,convId,brainDir);
      }
      if(!["preview","reveal","open","open-with"].includes(action))return {ok:false,error:"不支持的操作"};
      try{
        const file=localPath(uri);
        const stat=fs.statSync(file);
        if(action==="reveal"){
          if(!stat.isFile()&&!stat.isDirectory())throw Error("找不到此文件或目录。");
          shell.showItemInFolder(file);
          return {ok:true,path:file};
        }
        if(action==="open"||action==="open-with"){
          if(!stat.isFile()&&!stat.isDirectory())throw Error("找不到此文件或目录。");
          if(stat.isFile()&&isBlockedExecutablePath(file)){
            return {ok:false,blocked:true,error:`安全策略拦截：禁止直接启动可执行或脚本文件 (${path.extname(file)||path.basename(file)})`};
          }
          if(action==="open-with"&&process.platform==="win32"&&stat.isFile()){
            execFile("rundll32.exe",["shell32.dll,OpenAs_RunDLL",file],{shell:false},()=>{});
            return {ok:true,path:file};
          }
          const errStr=await shell.openPath(file);
          return errStr?{ok:false,error:errStr}:{ok:true,path:file};
        }
        if(action!=="preview"||!stat.isFile()||!/\.html?$/i.test(file))return {ok:false};
        entry=file;
        if(!window||window.isDestroyed()){
          const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;
          const width=Math.min(850,Math.round(area.width*.52));
          window=new BrowserWindow({
            x:area.x+area.width-width,y:area.y,width,height:area.height,show:false,
            title:"星语 · 网页预览",backgroundColor:"#fff",autoHideMenuBar:true,
            webPreferences:{session:previewSession,sandbox:true,nodeIntegration:false,contextIsolation:true,webSecurity:true}
          });
          window.webContents.setWindowOpenHandler(()=>({action:"deny"}));
          window.webContents.on("will-navigate",event=>event.preventDefault());
          window.webContents.on("will-frame-navigate",event=>event.preventDefault());
          window.on("page-title-updated",event=>event.preventDefault());
        }
        const current=window;
        await current.loadFile(file);
        if(current===window&&entry===file&&!current.isDestroyed()){
          current.setTitle(path.basename(file)+" · 星语网页预览");
          current.show();
        }
      }catch(error){
        if(error.code!=="ERR_ABORTED")await dialog.showMessageBox({type:"warning",title:"星语 · 文件操作",message:"无法打开文件",detail:error.message});
        return {ok:false,error:error.message};
      }
      return {ok:true};
    },
    close(){entry=null;if(window&&!window.isDestroyed())window.close();}
  };
}

module.exports={
  BLOCKED_EXECUTABLE_EXTS,
  isBlockedExecutablePath,
  resolveArtifactInBrain,
  parseLocalFileUrl,
  localPath,
  createFileActions,
};
