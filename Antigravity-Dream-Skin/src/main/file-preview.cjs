// Ported from Monokumakuki/Antigravity-Star-Suite@90c27e9e (Antigravity-Dream-Skin/src/main/file-preview.cjs) under MIT License.
const electronModule=require("electron");
const fs=require("node:fs");
const path=require("node:path");
const {fileURLToPath}=require("node:url");
const {randomUUID}=require("node:crypto");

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
    async handle({action,uri}){
      if(action!=="preview"&&action!=="reveal")return;
      try{
        const file=localPath(uri);
        const stat=fs.statSync(file);
        if(action==="reveal"){
          if(!stat.isFile()&&!stat.isDirectory())throw Error("找不到此文件或目录。");
          shell.showItemInFolder(file);
          return;
        }
        if(action!=="preview"||!stat.isFile()||!/\.html?$/i.test(file))return;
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
      }
    },
    close(){entry=null;if(window&&!window.isDestroyed())window.close();}
  };
}

module.exports={parseLocalFileUrl,localPath,createFileActions};
