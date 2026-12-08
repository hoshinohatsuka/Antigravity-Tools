const{contextBridge,ipcRenderer}=require("electron");
contextBridge.exposeInMainWorld("widgetApi",{
 get:()=>ipcRenderer.invoke("widget:get"),save:v=>ipcRenderer.invoke("widget:settings",v),
 command:v=>ipcRenderer.send("widget:command",v),pointer:v=>ipcRenderer.invoke("widget:pointer",v),
 hit:v=>ipcRenderer.send("widget:hit",v),hitRegions:regions=>ipcRenderer.send("widget:hit-regions",regions),audio:v=>ipcRenderer.invoke("widget:audio",v),
 copyCompact:()=>ipcRenderer.invoke("widget:copy-compact"),
 onCursorHit:callback=>{const h=(_event,point)=>callback(point);ipcRenderer.on("widget:cursor-hit",h);return()=>ipcRenderer.removeListener("widget:cursor-hit",h);},
 onPointerReset:callback=>{const h=()=>callback();ipcRenderer.on("widget:pointer-reset",h);return()=>ipcRenderer.removeListener("widget:pointer-reset",h);},
 onSyncPointer:callback=>{const h=()=>callback();ipcRenderer.on("widget:sync-pointer",h);return()=>ipcRenderer.removeListener("widget:sync-pointer",h);},
 subscribe:callback=>{const h=(_e,data)=>callback(data);ipcRenderer.on("widget:snapshot",h);return()=>ipcRenderer.removeListener("widget:snapshot",h);},
 onPose:callback=>{const h=(_e,data)=>callback(data);ipcRenderer.on("widget:pose",h);return()=>ipcRenderer.removeListener("widget:pose",h);},
 onStep:callback=>{const h=(_e,data)=>callback(data);ipcRenderer.on("widget:step",h);return()=>ipcRenderer.removeListener("widget:step",h);},
 onReaction:callback=>{const h=()=>callback();ipcRenderer.on("widget:reaction",h);return()=>ipcRenderer.removeListener("widget:reaction",h);},
 onComicBubble:callback=>{const h=(_e,data)=>callback(data);ipcRenderer.on("widget:comic-bubble",h);return()=>ipcRenderer.removeListener("widget:comic-bubble",h);},
 onScreenChat:callback=>{const h=(_e,data)=>callback(data);ipcRenderer.on("widget:screen-chat",h);return()=>ipcRenderer.removeListener("widget:screen-chat",h);},
 screenChatReply:text=>ipcRenderer.send("widget:command",{type:"screen-chat-reply",text}),
 screenChatDismiss:()=>ipcRenderer.send("widget:command",{type:"screen-chat-dismiss"}),
 onPreloadFrames:callback=>{const h=()=>callback();ipcRenderer.on("widget:preload-frames",h);return()=>ipcRenderer.removeListener("widget:preload-frames",h);},
 onForceRepaint:callback=>{const h=()=>callback();ipcRenderer.on("widget:force-repaint",h);return()=>ipcRenderer.removeListener("widget:force-repaint",h);}
});
