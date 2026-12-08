using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

internal static class SetupProgram {
 static string DefaultRoot {get{return Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","AntigravityTools");}}

 static void CopyDirectory(string sourceDir,string destDir){
  Directory.CreateDirectory(destDir);
  foreach(string file in Directory.GetFiles(sourceDir)){
   File.Copy(file,Path.Combine(destDir,Path.GetFileName(file)),true);
  }
  foreach(string sub in Directory.GetDirectories(sourceDir)){
   CopyDirectory(sub,Path.Combine(destDir,Path.GetFileName(sub)));
  }
 }

 static void StopRunningHachimiBridge(){
  try{
   var req=(HttpWebRequest)WebRequest.Create("http://127.0.0.1:17890/api/quit");
   req.Method="POST";req.ContentLength=0;req.Timeout=800;req.Proxy=null;
   using(var resp=req.GetResponse()){}
   Thread.Sleep(500);
  }catch{}
 }

 static void SyncHachimiPluginFromInstall(string root){
  string src=Path.Combine(root,"resources","app","Antigravity-Hachimi-Pet","plugin");
  if(!File.Exists(Path.Combine(src,"plugin.json")))return;
  string dest=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),".gemini","config","plugins","hachimi-pet");
  StopRunningHachimiBridge();
  try{if(Directory.Exists(dest))Directory.Delete(dest,true);}catch{}
  CopyDirectory(src,dest);
 }

 static void WriteInitialHubPreferences(bool enableSkin,bool enableDualPets){
  try{
   string dataRoot=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),".antigravity-tools");
   Directory.CreateDirectory(dataRoot);
   string hubPath=Path.Combine(dataRoot,"hub.json");
   if(!File.Exists(hubPath)){
    string json=String.Format("{{\n  \"skinEnabled\": {0},\n  \"catPetEnabled\": {1},\n  \"hachimiPetEnabled\": {1},\n  \"activeTab\": \"wallpaper\",\n  \"autoOpenHubOnLaunch\": true\n}}\n",
     enableSkin?"true":"false",enableDualPets?"true":"false");
    File.WriteAllText(hubPath,json);
   }
  }catch{}
 }

 static void Install(string destination,bool enableSkin,bool enableDualPets,bool syncPlugin,bool auto,bool link,bool sandbox,Action<int> progress){
  if(!Environment.Is64BitOperatingSystem)throw new Exception("此安装包需要 64 位 Windows 系统。");
  string root=Path.GetFullPath(destination).TrimEnd(Path.DirectorySeparatorChar);
  if(root.Length<12||root==Path.GetPathRoot(root)||String.Equals(root,Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),StringComparison.OrdinalIgnoreCase))throw new Exception("请选择独立的安装文件夹。");
  string marker=Path.Combine(root,StartupSettings.MarkerFile);
  if(Directory.Exists(root)&&Directory.GetFileSystemEntries(root).Length>0&&(!File.Exists(marker)||File.ReadAllText(marker).Trim()!=StartupSettings.Kind))throw new Exception("此目录已有其他文件，请选择空文件夹或原 Antigravity-tools 安装目录。");
  string existing=Path.Combine(root,StartupSettings.AppExe);
  if(File.Exists(existing)){
   try{using(var p=Process.Start(new ProcessStartInfo(existing,"--quit"){UseShellExecute=false,CreateNoWindow=true}))p.WaitForExit(5000);}catch{}
   Thread.Sleep(2200);
  }
  Directory.CreateDirectory(root);
  string tempDir=Path.Combine(Path.GetTempPath(),"agy-setup-"+Guid.NewGuid().ToString("N"));
  Directory.CreateDirectory(tempDir);
  try{
   string sevenZrPath=Path.Combine(tempDir,"7zr.exe");
   string payloadPath=Path.Combine(tempDir,"payload.7z");
   var asm=Assembly.GetExecutingAssembly();
   using(var s7=asm.GetManifestResourceStream("7zr.exe")){
    if(s7==null)throw new Exception("安装包缺少内置解压组件 (7zr.exe)。");
    using(var f7=File.Create(sevenZrPath))s7.CopyTo(f7);
   }
   progress(5);
   using(var sp=asm.GetManifestResourceStream("payload.7z")){
    if(sp==null)throw new Exception("安装包缺少主程序归档 (payload.7z)。");
    using(var fp=File.Create(payloadPath))sp.CopyTo(fp);
   }
   progress(18);
   var psi=new ProcessStartInfo(sevenZrPath,"x -y -bsp1 "+StartupSettings.Quote("-o"+root)+" "+StartupSettings.Quote(payloadPath)){
    UseShellExecute=false,
    CreateNoWindow=true,
    RedirectStandardOutput=true,
    RedirectStandardError=true
   };
   var pctRe=new Regex(@"(\d{1,3})%");
   using(var proc=new Process{StartInfo=psi}){
    string errText="";
    proc.OutputDataReceived+=(sender,ev)=>{
     if(String.IsNullOrEmpty(ev.Data))return;
     var m=pctRe.Match(ev.Data);
     int pVal;
     if(m.Success&&Int32.TryParse(m.Groups[1].Value,out pVal)){
      progress(18+Math.Min(80,pVal*80/100));
     }
    };
    proc.ErrorDataReceived+=(sender,ev)=>{if(!String.IsNullOrEmpty(ev.Data))errText+=ev.Data+"\n";};
    proc.Start();
    proc.BeginOutputReadLine();
    proc.BeginErrorReadLine();
    proc.WaitForExit();
    if(proc.ExitCode!=0)throw new Exception("LZMA 归档解压失败 (exit "+proc.ExitCode+")："+errText.Trim());
   }
   if(!File.Exists(Path.Combine(root,StartupSettings.AppExe)))throw new Exception("解压后未检测到主程序文件。");
   progress(100);
  }finally{
   try{if(Directory.Exists(tempDir))Directory.Delete(tempDir,true);}catch{}
  }
  File.WriteAllText(marker,StartupSettings.Kind);
  StartupSettings.Root=root;
  if(sandbox)return;
  WriteInitialHubPreferences(enableSkin,enableDualPets);
  if(syncPlugin)SyncHachimiPluginFromInstall(root);
  StartupSettings.Shortcuts(true);StartupSettings.SetFlags(auto,link);
  using(var r=Registry.CurrentUser.CreateSubKey(StartupSettings.UninstallKey)){
   r.SetValue("DisplayName",StartupSettings.Title);
   r.SetValue("DisplayVersion",StartupSettings.AppVersion);
   r.SetValue("Publisher","Antigravity-tools community");
   r.SetValue("InstallLocation",root);
   r.SetValue("DisplayIcon",Path.Combine(root,"app-icon.ico"));
   r.SetValue("UninstallString",StartupSettings.Quote(Path.Combine(root,"StartupSettings.exe"))+" --uninstall");
   r.SetValue("NoModify",1);r.SetValue("NoRepair",1);
  }
  if(auto||link)Process.Start(new ProcessStartInfo(Path.Combine(root,"StartupSettings.exe"),"--watch"){UseShellExecute=false,CreateNoWindow=true});
 }

 [STAThread] public static void Main(string[] args){
  Application.EnableVisualStyles();
  if(args.Length>=2&&args[0]=="--sandbox-install"){
   try{Install(args[1],true,true,false,false,false,true,x=>{});}catch(Exception e){File.WriteAllText(args[1]+"-error.txt",e.ToString());Environment.ExitCode=1;}return;
  }
  var form=new Form{Text=StartupSettings.Title+" v"+StartupSettings.AppVersion+" · 一体化安装",Width=650,Height=495,StartPosition=FormStartPosition.CenterScreen,FormBorderStyle=FormBorderStyle.FixedDialog,MaximizeBox=false};
  var intro=new Label{Text="一站式安装：共享单份运行环境（无需 Node.js / Python），同时包含界面与动态壁纸改造、双桌宠同屏与统一总控菜单。",Left=24,Top=18,Width=590,Height=36};
  var location=new TextBox{Text=DefaultRoot,Left=24,Top=62,Width=475};
  var browse=new Button{Text="选择目录",Left=509,Top=59,Width=100};browse.Click+=(s,e)=>{using(var picker=new FolderBrowserDialog{Description="选择 Antigravity-tools 安装目录",SelectedPath=location.Text})if(picker.ShowDialog()==DialogResult.OK)location.Text=picker.SelectedPath;};
  var optSkin=new CheckBox{Text="默认启用界面改造模块（多格式壁纸/视频轮播、深浅色同步、UI拾色器、欢迎语）",Left=24,Top=104,Width=590,Checked=true};
  var optPets=new CheckBox{Text="默认开启双桌宠同屏共存（星语猫娘 + 哈基米桌宠，单托盘统一控制）",Left=24,Top=136,Width=590,Checked=true};
  var optPlugin=new CheckBox{Text="同时安装 Antigravity 哈基米插件（写入 ~/.gemini/config/plugins/hachimi-pet）",Left=24,Top=168,Width=590,Checked=true};
  var auto=new CheckBox{Text="开机登录后自动后台启动（可选）",Left=24,Top=206,Width=590,Checked=StartupSettings.Flag("AutoStart")};
  var link=new CheckBox{Text="打开 Antigravity 时联动启动（推荐，后台轻量检测）",Left=24,Top=238,Width=590,Checked=true};
  var connect=new CheckBox{Text="安装后自动配置 Antigravity 本机连接并启动主控台（推荐）",Left=24,Top=270,Width=590,Checked=true};
  var notice=new Label{Text="首次连接可能需要保存任务后正常重启宿主一次；原有配置与用量会自动无损迁移至 ~/.antigravity-tools。",Left=24,Top=306,Width=590,Height=38};
  var progress=new ProgressBar{Left=24,Top=354,Width=585,Height=22};
  var install=new Button{Text="一键安装 Antigravity-tools",Left=399,Top=398,Width=210,Height=36};
  bool installing=false;form.FormClosing+=(s,e)=>{if(installing)e.Cancel=true;};
  install.Click+=async(s,e)=>{
   installing=true;install.Enabled=browse.Enabled=location.Enabled=optSkin.Enabled=optPets.Enabled=optPlugin.Enabled=auto.Enabled=link.Enabled=connect.Enabled=false;
   string dest=location.Text;bool sk=optSkin.Checked,dp=optPets.Checked,pl=optPlugin.Checked,a=auto.Checked,l=link.Checked;
   try{
    await Task.Run(()=>Install(dest,sk,dp,pl,a,l,false,x=>form.Invoke(new Action(()=>progress.Value=Math.Min(100,x)))));
    progress.Value=100;installing=false;
    StartupSettings.Root=Path.GetFullPath(dest);
    if(connect.Checked){HostConnection.Connect();}
    else{StartupSettings.StartApp(false);MessageBox.Show("安装完成！Antigravity-tools 主控台与双桌宠已启动。",StartupSettings.Title);}
    form.Close();
   }catch(Exception error){
    installing=false;MessageBox.Show("安装未完成："+error.Message+"\n若已解压完成，可在开始菜单启动设置中重试连接。",StartupSettings.Title);
    install.Enabled=browse.Enabled=location.Enabled=optSkin.Enabled=optPets.Enabled=optPlugin.Enabled=auto.Enabled=link.Enabled=connect.Enabled=true;
   }
  };
  form.Controls.AddRange(new Control[]{intro,location,browse,optSkin,optPets,optPlugin,auto,link,connect,notice,progress,install});Application.Run(form);
 }
}
