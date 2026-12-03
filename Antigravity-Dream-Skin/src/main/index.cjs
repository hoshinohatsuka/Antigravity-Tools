const{app,BrowserWindow,ipcMain,Tray,Menu,nativeImage,dialog}=require("electron"),path=require("node:path"),os=require("node:os"),{pathToFileURL}=require("node:url");
const{DreamSkinSettings,DEFAULT_SETTINGS}=require("../domain/settings.cjs"),{DreamSkinThemeLoader}=require("../domain/theme-loader.cjs"),{HostController}=require("../domain/host-controller.cjs"),{HostGuard}=require("../../../shared/host-guard.cjs"),{launchSuiteTarget,resolveSuiteRoot,updateSuiteConfig}=require("../../../shared/suite-coordinator.cjs");
const dataDir=process.argv.find(a=>a.startsWith("--data-dir="))?.slice(11)||path.join(os.homedir(),".antigravity-dream-skin");
app.setPath("userData",path.join(dataDir,"runtime"));app.setName("Gemini · Dream Skin");
if(!app.requestSingleInstanceLock())app.quit();
else if(process.argv.includes("--quit"))app.quit();
else{
 let win,tray,quitting=false;
 const settings=new DreamSkinSettings(path.join(dataDir,"settings.json")),loader=new DreamSkinThemeLoader();
 if(process.argv.includes("--enable"))settings.update({enabled:true});
 if(process.argv.includes("--disable"))settings.update({enabled:false});
 // Host updates can reset the launch entry and drop the debug connection; keep it repaired.
 const hostGuard=new HostGuard({onEvent:()=>{try{controller.tick();}catch{}}});
 const controller=new HostController(loader,()=>{if(win&&!win.isDestroyed())win.webContents.send("dream:state",snapshot());},{hint:()=>hostGuard.hint,onRotate:activeWallpaper=>{settings.update({activeWallpaper});}});
 const snapshot=()=>{
  const s=settings.getAll();
  let wallpaper=null,wallpaperError=null,previewUrl=null,activeResolvedId="builtin",fallbackWarning=null;
  try{
   const resolved=loader.resolveActive(s);
   wallpaper=resolved.name;activeResolvedId=resolved.id;fallbackWarning=resolved.fallbackWarning;previewUrl=pathToFileURL(resolved.file).href;
  }catch(error){wallpaperError=error.message;}
  const wallpapers=[
   {id:"builtin",label:"Gemini 角色设定集（内置）",exists:!wallpaperError,builtin:true},
   ...(s.customWallpapers||[]).map(p=>({id:p,label:path.basename(p),path:p,exists:loader.inspectLocalImage(p).ok,builtin:false}))
  ];
  return{settings:s,defaults:DEFAULT_SETTINGS,status:controller.status,wallpaper,wallpaperError,previewUrl,activeResolvedId,fallbackWarning,wallpapers};
 };
 function show(){
  if(win&&!win.isDestroyed()){win.show();win.focus();return;}
  win=new BrowserWindow({width:1240,height:850,minWidth:880,minHeight:650,autoHideMenuBar:true,title:"Gemini · Dream Skin",backgroundColor:"#f6f3fb",webPreferences:{preload:path.join(__dirname,"preload.cjs"),contextIsolation:true,nodeIntegration:false,sandbox:true}});
  win.loadFile(path.join(__dirname,"../renderer/index.html"));win.webContents.setWindowOpenHandler(()=>({action:"deny"}));
  win.webContents.on("will-navigate",e=>e.preventDefault());
  win.on("close",e=>{if(!quitting&&settings.get("enabled")){e.preventDefault();win.hide();}});win.on("closed",()=>{win=null;if(!settings.get("enabled"))app.quit();});
 }
 async function addWallpapers(rawInput){
  const res=loader.resolveInputPaths(rawInput);
  if(res.added.length){
   const cur=settings.getAll();
   const next=settings.update({customWallpapers:[...(cur.customWallpapers||[]),...res.added],activeWallpaper:res.added[0]});
   await controller.update(next);
  }
  return{...snapshot(),importResult:res};
 }
 const trusted=e=>win&&!win.isDestroyed()&&e.sender===win.webContents;
 ipcMain.handle("dream:get",e=>trusted(e)?snapshot():null);
 ipcMain.handle("dream:save",async(e,partial)=>{if(!trusted(e))return null;const allowed=Object.fromEntries(Object.entries(partial||{}).filter(([k])=>["outputMode","enabled","fit","scrim","opacity","positionX","positionY","zoom","customWallpapers","activeWallpaper","includeBuiltinInRotation","rotationEnabled","rotationIntervalMinutes","rotationOrder"].includes(k)));settings.update(allowed);await controller.update(settings.getAll());return snapshot();});
 ipcMain.handle("dream:import-path",async(e,rawPath)=>trusted(e)?addWallpapers(rawPath):null);
 ipcMain.handle("dream:pick-files",async e=>{if(!trusted(e))return null;const out=await dialog.showOpenDialog(win,{properties:["openFile","multiSelections"],filters:[{name:"Images",extensions:["png","jpg","jpeg","webp","gif"]}]});return out.canceled||!out.filePaths.length?{...snapshot(),importResult:{added:[],skipped:[]}}:addWallpapers(out.filePaths);});
 ipcMain.handle("dream:pick-folder",async e=>{if(!trusted(e))return null;const out=await dialog.showOpenDialog(win,{properties:["openDirectory"]});return out.canceled||!out.filePaths.length?{...snapshot(),importResult:{added:[],skipped:[]}}:addWallpapers(out.filePaths);});
 ipcMain.handle("dream:remove-wallpaper",async(e,id)=>{if(!trusted(e))return null;const cur=settings.getAll(),customWallpapers=(cur.customWallpapers||[]).filter(p=>p!==id),activeWallpaper=cur.activeWallpaper===id?(customWallpapers[0]||"builtin"):cur.activeWallpaper;await controller.update(settings.update({customWallpapers,activeWallpaper}));return snapshot();});
 ipcMain.handle("dream:step-wallpaper",async(e,dir)=>{if(!trusted(e))return null;const cur=settings.getAll(),nextId=loader.nextWallpaper(cur,Number(dir)<0?-1:1);await controller.update(settings.update({activeWallpaper:nextId}));return snapshot();});
 ipcMain.handle("dream:refresh",async e=>{if(!trusted(e))return null;await controller.tick();return snapshot();});
 ipcMain.on("dream:quit",e=>{if(trusted(e))app.quit();});
 app.on("second-instance",(_event,args)=>{if(args.includes("--quit")){app.quit();return;}if(args.includes("--enable")||args.includes("--disable")){settings.update({enabled:args.includes("--enable")});controller.update(settings.getAll());}if(!args.includes("--background"))show();});
 app.whenReady().then(()=>{
  const suiteRoot=resolveSuiteRoot(path.resolve(__dirname,"../../.."));if(suiteRoot)updateSuiteConfig({suiteRoot});
  if(!process.argv.includes("--background"))show();tray=new Tray(nativeImage.createFromPath(path.join(__dirname,"../../assets/app-icon.ico")));tray.setToolTip("Dream Skin");
  tray.setContextMenu(Menu.buildFromTemplate([{label:"打开皮肤设置",click:show},{label:"关闭皮肤并恢复原样",click:async()=>{settings.update({enabled:false});await controller.update(settings.getAll());}},{type:"separator"},{label:"启动星语猫娘挂件",enabled:Boolean(suiteRoot),click:()=>{launchSuiteTarget("widget",{suiteRoot}).catch(()=>{});}},{label:"启动哈基米桌宠",enabled:Boolean(suiteRoot),click:()=>{launchSuiteTarget("hachimi",{suiteRoot}).catch(()=>{});}},{type:"separator"},{label:"退出并恢复原样",click:()=>app.quit()}]));tray.on("double-click",show);hostGuard.start();controller.start(settings.getAll());
 });
 app.on("before-quit",e=>{if(quitting)return;e.preventDefault();quitting=true;hostGuard.stop();controller.stop().finally(()=>{tray?.destroy();app.quit();});});
 app.on("window-all-closed",()=>{if(!settings.get("enabled"))app.quit();});
}
