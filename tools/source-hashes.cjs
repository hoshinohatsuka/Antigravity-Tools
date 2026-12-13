const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
function sourceHashes(root){
 const result={};
 function walk(relative){
  const absolute=path.join(root,relative);
  if(fs.statSync(absolute).isDirectory()){
   for(const name of fs.readdirSync(absolute).sort())walk(relative+"/"+name);
  }else result[relative]=crypto.createHash("sha256").update(fs.readFileSync(absolute)).digest("hex");
 }
 for(const project of ["Antigravity-Cat-Widget","Antigravity-Dream-Skin"]){
  for(const item of ["src","package.json","assets"])walk(project+"/"+item);
 }
 for(const item of ["shared","tools","package.json","package-lock.json","启动星语挂件.cmd","启动星语皮肤.cmd"])walk(item);
 for(const opt of ["src-hub","src-labs","assets/brand","assets/fonts","assets/vendor","Antigravity-Hachimi-Pet/plugin/plugin.json","Antigravity-Hachimi-Pet/src-app/electron","Antigravity-Hachimi-Pet/plugin/app/electron","Antigravity-Hakimi3D-Pet/src","Antigravity-Hakimi3D-Pet/electron","Antigravity-Hakimi3D-Pet/renderer","Antigravity-HakimiLoop-Pet/src","Antigravity-HakimiLoop-Pet/electron","Antigravity-HakimiLoop-Pet/renderer","Antigravity-MischiefCat-Pet/src","Antigravity-MischiefCat-Pet/electron","Antigravity-MischiefCat-Pet/renderer","Antigravity-MischiefCat-Pet/manifest.json","启动 Antigravity-tools.cmd","启动哈基米桌宠.cmd","一键安装哈基米插件.cmd"]){
  if(fs.existsSync(path.join(root,opt)))walk(opt);
 }
 return result;
}
module.exports={sourceHashes};
