/**
 * @file Remediated Hakimi 3D Skeletal Engine (Three.js r187 consumer, pooled math, external prop PNGs, blep, lowGpuIdle, context recovery).
 * Adapted from yuhaojie217/antigravity-community-kit under MIT License.
 */
(function(){
"use strict";
var yh={L:[[159.5,164.25],[162.25,160.75],[166.25,157.75],[170.25,156],[175.25,155.25],[179,156],[181.75,159.5],[182.75,164.75],[182,168.25],[179.25,171],[174,172.75],[167.25,171.5],[162.5,169]],R:[[204.75,158.75],[206.5,155.5],[210.5,153],[215,151.75],[219.25,152.5],[223.75,154.25],[226.5,157],[226,162.5],[223.75,166.5],[220,169],[214.75,170.5],[210,169.25],[206.5,166.5]]};
var vh=["mane","legL","legR","charm","coat","lap","bodice","face","irisL","irisR","eyeliner","lidL","lidR","tassel","armL","armR","handL","handR"],yM=new Set(["idle","think","type","lift"]),Eh=5.4;
function vM(i){
  let e=atob(i),t=new Uint8Array(e.length);
  for(let n=0;n<e.length;n+=1)t[n]=e.charCodeAt(n);
  return t.buffer;
}
function EM(i,e={}){
  const {Ai,An,Bt,Ei,Ft,Ge,Ir,Is,Le,Ml,Ti,U,Un,Vt,Wd,Wo,_o,ci,lt,mt,ot,tc,ur,wi,wt,xl,ye}=window.__HAKIMI_THREE_VENDOR__||{};
  const propsBase=String(e.propsBaseUrl||"../assets/props").replace(/\/+$/,"");
  const Sh={writing:propsBase+"/writing.png",resting:propsBase+"/resting.png",keys:propsBase+"/keys.png",lid:propsBase+"/lid.png",sleeve:propsBase+"/sleeve.png",hem:propsBase+"/hem.png"};
  const propTextures=[];
  let t=new ur,n=new ci(-2,2,3.5,-.3,.01,40);
  n.position.z=8;
  let s=new _o({canvas:i,alpha:!0,antialias:!0,stencil:!0,premultipliedAlpha:!0,preserveDrawingBuffer:!!e.preserveDrawingBuffer});
  s.setClearColor(0,0);
  s.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  let r={},a={},o=[],c=Wd(t),l={},h=[];
  let u=new U(0,0,1),d=new U(1,0,0),yAxis=new U(0,1,0);
  let _vp=0,_qp=0,_mp=0,_m3p=0;
  const _vPool=Array.from({length:64},()=>new U());
  const _qPool=Array.from({length:32},()=>new ot());
  const _m4Pool=Array.from({length:8},()=>new Ge());
  const _m3Pool=Array.from({length:8},()=>new Le());
  const f=(b=0,k=0,N=0)=>{const v=_vPool[_vp++%64];v.set(b,k,N);return v;};
  const qp=()=>{const qq=_qPool[_qp++%32];qq.identity();return qq;};
  const m4p=()=>{const mm=_m4Pool[_mp++%8];mm.identity();return mm;};
  const m3p=()=>{const mm=_m3Pool[_m3p++%8];mm.identity();return mm;};
  let g=b=>b.getWorldPosition(f());
  let y=Ft.degToRad,p=Ft.lerp,m=(b,k,N)=>Ft.smootherstep(b,k,N);
  let E=null,w=!1,v=!1,I=null,C=!1,x=!1,T=0,Y="idle",F=0,B=0,V=null;
  let X={seat:0,work:0,mode:"think",lift:0,lean:0,attention:0,screen:0};
  let D=0,Z=0,_=null,K=!1,ce=!1,hovered=!1;
  let q={gx:0,gy:0,vx:0,vy:0};
  let ae=new U(),oe=0;let lowGpuIdle=Boolean(e.lowGpuIdle);
  let Ae=Number.isFinite(e.cameraWidth)?e.cameraWidth:3.25;
  let ke=Number.isFinite(e.cameraMinHeight)?e.cameraMinHeight:3.85;
  let te=Number.isFinite(e.cameraCenterX)?e.cameraCenterX:.12;
  let ge=Number.isFinite(e.cameraCenterY)?e.cameraCenterY:1.72;

  // --- Organic spring & liveliness state ---
  function mkSpring(val=0){return{v:val,vel:0};}
  function stepSpring(sp,target,k,damp,dt,lim=null){
    let acc=(target-sp.v)*k-sp.vel*damp;
    sp.vel+=acc*dt;
    sp.v+=sp.vel*dt;
    if(lim!==null){
      if(sp.v>lim){sp.v=lim;if(sp.vel>0)sp.vel*=0.2;}
      else if(sp.v<-lim){sp.v=-lim;if(sp.vel<0)sp.vel*=0.2;}
    }
    return sp.v;
  }

  let spGazeX=mkSpring(0),spGazeY=mkSpring(0);
  let spHeadX=mkSpring(0),spHeadY=mkSpring(0);
  let spSwayY=mkSpring(0);
  let spSquash=mkSpring(0);
  let spPokeX=mkSpring(0);
  let spHair=mkSpring(0),spHairTip=mkSpring(0),spFringe=mkSpring(0);
  let spTail=mkSpring(0),spTailTip=mkSpring(0);

  // Smooth blend envelopes for reactions, cheer, speaking, hover
  let reactBlend=0,activeReactKey=null,reactTime=0;
  let cheerBlend=0,speakBlend=0,hoverBlend=0;

  // Organic randomized blink scheduler
  let blinkState={nextAt:1.6+Math.random()*2.4,t:-1,doubleQueued:!1,durClose:.065,durHold:.025,durOpen:.13};
  function triggerBlink(allowDouble=!1){
    if(blinkState.t<0){
      blinkState.t=0;
      blinkState.doubleQueued=allowDouble&&Math.random()<.25;
    }
  }
  function evalBlink(dt){
    if(blinkState.t>=0){
      blinkState.t+=dt;
      let tc0=blinkState.durClose,th0=tc0+blinkState.durHold,to0=th0+blinkState.durOpen;
      if(blinkState.t>=to0){
        blinkState.t=-1;
        if(blinkState.doubleQueued){
          blinkState.doubleQueued=!1;
          blinkState.nextAt=B+.14;
        }else{
          blinkState.nextAt=B+2.1+Math.random()*3.5;
        }
        return 0;
      }
      if(blinkState.t<tc0)return m(blinkState.t,0,tc0);
      if(blinkState.t<th0)return 1;
      return 1-m(blinkState.t,th0,to0);
    }
    if(B>=blinkState.nextAt){
      triggerBlink(!0);
    }
    return 0;
  }

  // Autonomous idle micro-habits (gives life when sitting/standing idle)
  const HABITS=["curiousTilt","happySway","lookAround","stretchBreath","tailPlay"];
  let habit={name:null,t:0,dur:1.8,dir:1,nextAt:2.8+Math.random()*2.5,lastIdx:-1};
  function stepHabit(dt,canRun){
    if(!canRun){
      habit.name=null;
      habit.t=0;
      return{tilt:0,sway:0,lookX:0,lookY:0,sigh:0,tailBoost:0,shoulder:0};
    }
    if(!habit.name&&B>=habit.nextAt){
      let idx=Math.floor(Math.random()*HABITS.length);
      if(idx===habit.lastIdx)idx=(idx+1)%HABITS.length;
      habit.lastIdx=idx;
      habit.name=HABITS[idx];
      habit.t=0;
      habit.dir=Math.random()<.5?-1:1;
      habit.dur=habit.name==="tailPlay"?2.4:habit.name==="stretchBreath"?3.2:2.8+Math.random()*.8;
      if(habit.name==="curiousTilt"||habit.name==="lookAround")triggerBlink(!1);
    }
    let out={tilt:0,sway:0,lookX:0,lookY:0,sigh:0,tailBoost:0,shoulder:0};
    if(habit.name){
      habit.t+=dt;
      let u0=habit.t/habit.dur;
      if(u0>=1){
        habit.name=null;
        habit.nextAt=B+3.2+Math.random()*4.0;
      }else{
        let env=m(u0,0,.22)*(1-m(u0,.72,1));
        if(habit.name==="curiousTilt"){
          out.tilt=habit.dir*3.2*env;
          out.shoulder=habit.dir*1.2*env;
          out.tailBoost=.55*env;
        }else if(habit.name==="happySway"){
          let w0=Math.sin(u0*Math.PI*2)*env;
          out.sway=habit.dir*w0;
          out.tilt=habit.dir*4.2*w0;
          out.tailBoost=.9*env;
        }else if(habit.name==="lookAround"){
          let w0=Math.sin(u0*Math.PI*2)*env;
          out.lookX=habit.dir*.72*w0;
          out.lookY=.15*Math.sin(u0*Math.PI)*env;
          out.tilt=habit.dir*3.2*w0;
        }else if(habit.name==="stretchBreath"){
          let s0=Math.sin(u0*Math.PI);
          out.sigh=s0;
          out.shoulder=2.0*s0;
        }else if(habit.name==="tailPlay"){
          out.tailBoost=1.5*env;
          out.tilt=Math.sin(u0*Math.PI*3)*2.6*env;
        }
      }
    }
    return out;
  }

  // Subtle idle eye micro-saccade when cursor is stationary
  let lastGazeMoveAt=0,saccadeX=0,saccadeY=0,nextSaccadeAt=2.2;
  let lastRawGx=0,lastRawGy=0,prevHeadAngle=0;

  function ve(){
    let b=i.getBoundingClientRect(),k=Math.max(1,Math.round(b.width||i.clientWidth||168)),N=Math.max(1,Math.round(b.height||i.clientHeight||196));
    s.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
    s.setSize(k,N,!1);
    let W=Math.max(ke,Ae*N/k),$=W*k/N;
    n.left=te-$/2;n.right=te+$/2;n.top=ge+W/2;n.bottom=ge-W/2;
    n.updateProjectionMatrix();
  }
  function Ce(b,k,N){
    if(!b||Math.abs(N)<1e-5)return;
    let W=k.clone().applyQuaternion(b.getWorldQuaternion(new ot).invert());
    b.rotateOnAxis(W,y(N));
    b.updateWorldMatrix(!1,!0);
  }
  function pe(b,k){
    b.position.copy(b.parent.worldToLocal(k));
    b.updateWorldMatrix(!1,!0);
  }
  function Ue(b){
    return g(r["Palm"+b]).lerp(g(r["Fore"+b]),.27);
  }
  function pt(b,k){
    let N=r["Upper"+b],W=r["Fore"+b],$=r["Palm"+b],H=g(N),O=g(W),se=g($);
    let A=Math.hypot(O.x-H.x,O.y-H.y),j=.73*Math.hypot(se.x-O.x,se.y-O.y);
    let G=k.x-H.x,ne=k.y-H.y;
    let ie=Ft.clamp(Math.hypot(G,ne),Math.abs(A-j)+2e-4,A+j-2e-4);
    let ee=Math.atan2(ne,G),le=Math.acos(Ft.clamp((A*A+ie*ie-j*j)/(2*A*ie),-1,1));
    let Te=ee+(b==="L"?-le:le);
    Ce(N,u,Ft.radToDeg(Te-Math.atan2(O.y-H.y,O.x-H.x)));
    let re=g(W),me=g($);
    Ce(W,u,Ft.radToDeg(Math.atan2(H.y+ie*Math.sin(ee)-re.y,H.x+ie*Math.cos(ee)-re.x)-Math.atan2(me.y-re.y,me.x-re.x)));
  }
  function De(b,k,N){
    if(N<=0)return;
    let W=r["Upper"+b],$=r["Fore"+b],H=g(W),O=g($),se=Ue(b),A=b==="L"?-1:1;
    let j=H.distanceTo(O),G=se.distanceTo(O),ne=A*.21;
    let ie=H.clone().add(f(ne,-Math.sqrt(Math.max(1e-4,j**2-ne**2-.055**2)),.055));
    let ee=(Ee,he,ze)=>{
      let Xe=g(Ee),It=he.sub(Xe).normalize(),on=ze.clone().sub(Xe).normalize();
      let Dn=qp().setFromUnitVectors(It,on);
      let Vn=Ee.parent.getWorldQuaternion(new ot).invert().multiply(Dn).multiply(Ee.getWorldQuaternion(new ot));
      Ee.quaternion.slerp(Vn,N);
      Ee.updateWorldMatrix(!1,!0);
    };
    ee(W,O,ie);
    let le=g($),Te=k.x-le.x,re=k.y-le.y,me=Math.sqrt(Math.max(1e-4,G**2-Te*Te-re*re));
    ee($,Ue(b),f(k.x,k.y,le.z+me));
  }
  function _e(b,k,N){
    let W=r["Thigh"+b],$=r["Shin"+b],H=r["Foot"+b],O=g(W),se=g($),A=g(H),j=b==="L"?-1:1;
    let G=O.distanceTo(se),ne=se.distanceTo(A),ie=H.getWorldQuaternion(new ot),ee=m(k,.3,.98);
    let le=A.clone().add(f(j*(.055*k+.43*m(k,.56,.98)),.61*k-.088*ee,.02*ee));
    let Te=le.clone().sub(O).normalize();
    let re=Ft.clamp(le.distanceTo(O),Math.abs(G-ne)+1e-5,G+ne-1e-5);
    let me=O.clone().addScaledVector(Te,re);
    let Ee=p(se.x,O.x+j*.052,k);
    let he=Math.sqrt(Math.max(1e-6,G**2-(Ee-O.x)**2));
    let ze=Math.sqrt(Math.max(1e-6,ne**2-(me.x-Ee)**2));
    let Xe=f(0,me.y-O.y,me.z-O.z),It=Xe.length();
    Xe.normalize();
    let on=Ft.clamp((he**2-ze**2+It**2)/(2*Math.max(1e-5,It)),-he,he);
    let Dn=O.clone().addScaledVector(Xe,on).addScaledVector(f(0,Xe.z,-Xe.y),Math.sqrt(Math.max(0,he**2-on**2)));
    Dn.x=Ee;
    let Vn=(Ne,St,Pt)=>{
      let jn=g(Ne),cn=qp().setFromUnitVectors(g(St).sub(jn).normalize(),Pt.clone().sub(jn).normalize());
      Ne.quaternion.copy(Ne.parent.getWorldQuaternion(new ot).invert().multiply(cn).multiply(Ne.getWorldQuaternion(new ot)));
      Ne.updateWorldMatrix(!1,!0);
    };
    if(k>1e-4){
      Vn(W,$,Dn);
      Vn($,H,O.clone().addScaledVector(Te,re));
      ie.premultiply(qp().setFromAxisAngle(u,y(j*57*m(k,.64,1))));
      H.quaternion.copy($.getWorldQuaternion(new ot).invert().multiply(ie));
      H.updateWorldMatrix(!1,!0);
    }
    if(N>1e-4){
      // Lively dangling leg kicks + pendulum trail when lifted
      let kickPhase=B*6.4+(b==="L"?0:Math.PI);
      let kickAmp=1+Math.min(1.4,Math.abs(D)*1.2+Math.abs(spSwayY.v)*.8);
      let kick=Math.sin(kickPhase)*4.2*kickAmp;
      let shinKick=Math.sin(kickPhase-.65)*6.5*kickAmp;
      let footKick=Math.sin(kickPhase-1.2)*4.0*kickAmp;
      Ce(W,d,(8+kick)*N);
      Ce($,d,(-13+shinKick)*N);
      Ce(H,d,(5+footKick)*N);
      Ce(W,u,(j*3.8+D*7.5+Math.sin(kickPhase)*2.4)*N);
      Ce($,u,(D*4.2+Math.sin(kickPhase-.5)*2.0)*N);
    }
  }
  function qe(b,k,N,W){
    let $=new Ai().load(Sh[b==="typingL"||b==="typingR"?"keys":b]);propTextures.push($);
    $.colorSpace=lt;
    let H=new Bt({map:$,transparent:!0,depthTest:!1,depthWrite:!1,toneMapped:!1}),O;
    if(b==="lid")O=new wt(new An(k,N),H);
    else{
      let se=new An(k,N,27,16);
      O=new Ti(se,H);
      let A=new Un;
      A.name=b+"Wrist";O.add(A);
      let j=[.16,.37,.57].map((ee,le)=>{
        let Te=new Un;
        Te.name=b+["Index","Middle","Ring"][le];
        Te.position.set((ee-.5)*k,.015,0);
        A.add(Te);
        return Te;
      }),G=se.getAttribute("uv"),ne=[],ie=[];
      for(let ee=0;ee<G.count;ee+=1){
        let le=G.getX(ee),Te=G.getY(ee);
        let re=j.map((he,ze)=>Math.exp(-Math.pow((le-[.16,.37,.57][ze])/.118,2)));
        let me=re.reduce((he,ze)=>he+ze,0);
        let Ee=(1-m(Te,.12,.67))*Math.min(1,me);
        ne.push(0,1,2,3);
        ie.push(1-Ee,...re.map(he=>me?Ee*he/me:0));
      }
      se.setAttribute("skinIndex",new Ei(ne,4));
      se.setAttribute("skinWeight",new mt(ie,4));
      O.bind(new wi([A,...j]));
      O.userData.fingers=j;
      O.frustumCulled=!1;
    }
    O.renderOrder=W;t.add(O);c[b]=O;
  }
  qe("writing",.24,.35,20);qe("resting",.23,.13,20);qe("typingL",.18,.13,20);qe("typingR",.18,.13,20);qe("lid",1.32,.66,22);

  function He(b,k,N,W=1,$=0,H=!1){
    let O=c[b];
    if(!O||(O.visible=W>.005,!O.visible))return;
    let se=f(H?-W:W,W,1),A=qp().setFromAxisAngle(u,$);
    O.isSkinnedMesh?m4p().compose(f(k,N,0),A,se).premultiply(O.parent.matrixWorld.clone().invert()).decompose(O.position,O.quaternion,O.scale):(O.position.set(k,N,0),O.quaternion.copy(A),O.scale.copy(se));
  }
  function gt(b,k=null){
    let N=b.geometry,W=N.getAttribute("position"),$=[];
    for(let H=0;H<W.count;H+=1){
      let O=194+100*W.getX(H),se=365-100*W.getY(H),A=O<192?"L":"R";
      let G=yh[A].slice(0,A==="L"?8:7),ne=G[0][0],ie=G[G.length-1][0];
      let ee=Math.min(ie,Math.max(ne,O)),le=1;
      for(;le<G.length-1&&G[le][0]<ee;)le+=1;
      let[Te,re]=G[le-1],[me,Ee]=G[le],he=p(re,Ee,(ee-Te)/(me-Te)),ze=se-he;
      let Xe=ze<0?m(ze,-7,0):1-m(ze,0,15);
      let It=Math.max(0,Math.sin(Math.PI*(ee-ne)/(ie-ne)));
      let on=f(0,-.125*It*Xe,0);
      k&&on.applyMatrix3(m3p().setFromMatrix4(k));
      $.push(...on.toArray());
    }
    N.morphTargetsRelative=!0;
    N.morphAttributes.position=[new mt($,3)];
    b.updateMorphTargets();
    h.push(b);
  }
  function kt(){
    let b=r.Head,k=a.face.skeleton,N=k.boneInverses[k.bones.indexOf(b)];
    gt(a.face);gt(a.eyeliner);
    for(let[W,$]of["L","R"].entries()){
      let H=new Is(yh[$].map(([ne,ie])=>new ye((ne-194)/100,(365-ie)/100)));
      let O=new Ir(H);
      let se=new wt(O,new Bt({colorWrite:!1,depthWrite:!1,depthTest:!1,transparent:!0,side:Vt,stencilWrite:!0,stencilRef:W+1,stencilFunc:Wo,stencilZPass:xl}));
      gt(se);O.applyMatrix4(N);
      let A=O.morphAttributes.position[0],j=m3p().setFromMatrix4(N);
      for(let ne=0;ne<A.count;ne+=1){
        let ie=f().fromBufferAttribute(A,ne).applyMatrix3(j);
        A.setXYZ(ne,ie.x,ie.y,ie.z);
      }
      se.frustumCulled=!1;se.renderOrder=vh.indexOf("irisL")-.5;b.add(se);
      let G=a["iris"+$].material;
      G.stencilWrite=!0;G.stencilWriteMask=0;G.stencilRef=W+1;G.stencilFunc=Ml;
    }
  }
  function ct(){
    let b=new Ai().load(Sh.sleeve);propTextures.push(b);
    b.colorSpace=lt;
    for(let k of["L","R"]){
      let N=k==="L"?-1:1,W=new An(1,1,18,22),$=W.attributes.uv,H=W.attributes.position,O=[],se=[];
      let A=(ee,le)=>f(N*(ee-407)*.0025,(217-le)*.0023,0);
      let j=[[414,51],[499,245],[407,217]].map(([ee,le])=>A(ee,le));
      for(let ee=0;ee<$.count;ee+=1){
        let le=316+222*$.getX(ee),Te=327-289*$.getY(ee),re=A(le,Te);
        H.setXYZ(ee,re.x,re.y,0);
        let me=1-m(Te,68,202),Ee=m(le,409,495);
        O.push(0,1,2,0);se.push(me,(1-me)*Ee,(1-me)*(1-Ee),0);
      }
      W.setAttribute("skinIndex",new Ei(O,4));
      W.setAttribute("skinWeight",new mt(se,4));
      let G=new Bt({map:b,transparent:!0,side:Vt,depthTest:!1,depthWrite:!1,toneMapped:!1});
      let ne=new Ti(W,G);
      let ie=j.map(ee=>{let le=new Un;le.position.copy(ee);ne.add(le);return le;});
      ne.bind(new wi(ie));ne.frustumCulled=!1;ne.renderOrder=18;t.add(ne);
      l[k]={m:ne,drivers:ie};
    }
  }
  function an(b){
    if(!V)return X;
    let{from:k,to:N,duration:W}=V,$=Math.min(1,b/W);
    let H=p(k.seat,N.seat,m($,.1,.9));
    let O=Math.max(0,k.seat-N.seat);
    let se=p(k.attention,N.seat,m($,N.seat?.015:.12,N.seat?.46:.74));
    let A=p(k.screen,+(N.mode==="type"),m($,.18,.62));
    return{
      seat:H,
      attention:se,
      screen:A,
      mode:N.seat?N.mode:k.mode,
      work:H>=.78?1:0,
      lift:p(k.lift,N.lift,m($,.02,.88)),
      lean:k.lean*(1-m($,0,.22))+O*(m($,.03,.28)-m($,.45,.9))
    };
  }
  function vt(scanOffsetX=0,lookAddX=0,lookAddY=0){
    let{attention:b,screen:k}=X;
    let N=c.writing,W=N.visible?N.localToWorld(f(.108,-.162,0)):f(-.13,.62,0);
    let $=c.lid.visible?c.lid.localToWorld(f(-.31+scanOffsetX,.07,0)):f(-.32+scanOffsetX,.8,0);
    ae=W.lerp($,k);
    let O=r.Head.getWorldQuaternion(new ot);
    let se=g(r.EyeL).lerp(g(r.EyeR),.5);
    let A=1-b;
    let effGx=Ft.clamp(spGazeX.v+saccadeX+lookAddX,-1.1,1.1);
    let effGy=Ft.clamp(spGazeY.v+saccadeY+lookAddY,-1.1,1.1);
    for(let j of["L","R"]){
      let G=r["Eye"+j],ne=g(G),ie=r["lidVisibility"+j],ee=g(ie);
      let le=ae.clone().sub(se.clone().lerp(ne,.14)).applyQuaternion(O.clone().invert());
      let Te=.032*Math.tanh(le.x*2.4)*b;
      let re=-p(.024,.017,k)*Math.tanh(Math.max(0,-le.y)*1.8)*b;
      let me=.025*effGx*(A+.14*b);
      let Ee=.016*effGy*(A+.1*b);
      pe(G,ne.add(f(Te+me,re+Ee,0).applyQuaternion(O)));
      pe(ie,ee);
    }
  }
  function _t(b,{immediate:k=!1}={}){
    if(!yM.has(b)||(b===Y&&!k))return;
    let prevState=Y;
    let N=b==="think"||b==="type";
    let W={seat:+N,lift:+(b==="lift"),work:+N,mode:N?b:X.mode,attention:+N,screen:+(b==="type"),lean:0};
    Y=b;
    if(k){
      V=null;X={...W};F=0;
    }else{
      V={
        from:{...X},
        to:{seat:+N,lift:+(b==="lift"),work:+N,mode:N?b:X.mode},
        duration:b==="lift"?.34:prevState==="lift"?.42:1.05
      };
      F=0;
      // Tactile impulses on state transitions
      if(b==="lift"){
        spSquash.vel+=2.4;
        triggerBlink(!1);
      }else if(prevState==="lift"){
        spSquash.vel-=3.1;
        spHair.vel+=2.5;
        spTail.vel+=3.2;
        triggerBlink(!1);
      }else{
        spSquash.vel-=1.2;
      }
    }
    w&&C&&Ht(1/60);
  }

  function Ht(dt=1/60){
    _vp=0;_qp=0;_mp=0;_m3p=0;
    if(!E)return;
    for(let[Ne,St,Pt,jn]of o){
      Ne.position.copy(St);Ne.quaternion.copy(Pt);Ne.scale.copy(jn);
    }
    for(let Ne of Object.values(c))Ne.visible=!1;
    for(let Ne of Object.values(a))Ne.visible=vh.includes(Ne.name);
    E.updateMatrixWorld(!0);
    X=an(F);

    let{seat:b,work:k,mode:N,lift:W,lean:$}=X;
    let H=B*2*Math.PI/Eh;
    // Asymmetric organic breathing (0..1, quicker inhale, softer exhale)
    let breathRaw=.5-.5*Math.cos(H);
    let breath=Math.pow(breathRaw,1.35);
    let O=Math.sin(H);
    let O2=Math.sin(H*1.63+.9);

    // Smooth envelopes
    let reactTarget=_&&k<.25&&W<.25?1:0;
    if(_&&k<.25&&W<.25){
      if(activeReactKey!==_){
        activeReactKey=_;
        reactTime=0;
        spSquash.vel-=0.95;
        triggerBlink(!1);
      }
      reactTime+=dt;
    }
    reactBlend+=((reactTarget-reactBlend)*Math.min(1,dt*6.2));
    if(reactBlend<.01&&!reactTarget)activeReactKey=null;
    cheerBlend+=(((K&&k<.25&&W<.25?1:0)-cheerBlend)*Math.min(1,dt*5.5));
    speakBlend+=(((ce?1:0)-speakBlend)*Math.min(1,dt*14));
    hoverBlend+=(((hovered&&W<.2?1:0)-hoverBlend)*Math.min(1,dt*5.5));

    // Idle micro-habits
    let canHabit=k<.15&&W<.15&&reactBlend<.15&&cheerBlend<.15;
    let hb=stepHabit(dt,canHabit);

    // Idle micro-saccade if cursor hasn't moved recently
    if(Math.abs(q.gx-lastRawGx)>.015||Math.abs(q.gy-lastRawGy)>.015){
      lastRawGx=q.gx;lastRawGy=q.gy;lastGazeMoveAt=B;
      saccadeX*=.85;saccadeY*=.85;
    }else if(B-lastGazeMoveAt>2.2&&B>=nextSaccadeAt&&k<.2&&W<.2){
      saccadeX=(Math.random()-.5)*.45;
      saccadeY=(Math.random()-.4)*.24;
      nextSaccadeAt=B+1.4+Math.random()*2.6;
    }
    stepSpring(spGazeX,q.gx,92,14,dt,1.2);
    stepSpring(spGazeY,q.gy,92,14,dt,1.2);
    let headTrackWeight=(1-X.attention*.82)*(1-W*.55);
    stepSpring(spHeadX,(spGazeX.v+hb.lookX)*headTrackWeight,20,7.2,dt,1.0);
    stepSpring(spHeadY,(spGazeY.v+hb.lookY)*headTrackWeight,20,7.2,dt,1.0);
    stepSpring(spSwayY,0,46,6.2,dt,1.0);
    stepSpring(spSquash,0,88,11.5,dt,.08);
    stepSpring(spPokeX,0,90,9.5,dt,1.0);

    // Slow, silky, boundary-locked chibi reactions (strictly within calibrated natural range!)
    let reactRoll=0,reactPitch=0,reactUpper=0,reactForeCurl=0,reactForeWave=0,reactPalmTilt=0,reactShoulder=0,reactHop=0,reactSquash=0,reactHappyEyes=0,reactTailBoost=0;
    if(reactBlend>.005&&activeReactKey){
      if(activeReactKey==="cover"){
        let uC=Math.min(1,reactTime/1.15);
        let envC=m(uC,0,.28)*(1-m(uC,.72,1));
        reactHop=Math.sin(uC*Math.PI)*.024*reactBlend;
        reactSquash=Math.sin(uC*Math.PI*2)*.016*envC*reactBlend;
        reactPitch=3.4*envC*reactBlend;
        reactRoll=Math.sin(uC*Math.PI*2)*2.6*envC*reactBlend;
        reactUpper=6.0*envC*reactBlend;
        reactForeCurl=14.0*envC*reactBlend;
        reactPalmTilt=11.0*envC*reactBlend;
        reactShoulder=1.8*envC*reactBlend;
        reactHappyEyes=envC*reactBlend;
        reactTailBoost=1.2*envC*reactBlend;
      }else if(activeReactKey==="nose_fan"){
        let uN=Math.min(1,reactTime/1.15);
        let envN=m(uN,0,.24)*(1-m(uN,.76,1));
        let waveN=Math.sin(uN*Math.PI*2);
        reactHop=Math.sin(uN*Math.PI)*.032*reactBlend;
        reactSquash=waveN*.018*envN*reactBlend;
        reactRoll=waveN*3.0*envN*reactBlend;
        reactPitch=1.6*envN*reactBlend;
        reactUpper=4.5*envN*reactBlend;
        reactForeCurl=11.0*envN*reactBlend;
        reactForeWave=waveN*5.5*envN*reactBlend;
        reactPalmTilt=8.5*envN*reactBlend;
        reactShoulder=1.5*envN*reactBlend;
        reactHappyEyes=envN*reactBlend;
        reactTailBoost=1.4*envN*reactBlend;
      }else if(activeReactKey==="blep"){
        let uB=Math.min(1,reactTime/.62);
        let envB=m(uB,0,.22)*(1-m(uB,.72,1));
        reactHop=Math.sin(uB*Math.PI)*.026*reactBlend;
        reactSquash=Math.sin(uB*Math.PI*2)*.014*envB*reactBlend;
        reactRoll=Math.sin(uB*Math.PI)*3.8*envB*reactBlend;
        reactPitch=-2.2*envB*reactBlend;
        reactUpper=3.8*envB*reactBlend;
        reactForeCurl=9.5*envB*reactBlend;
        reactPalmTilt=7.5*envB*reactBlend;
        reactShoulder=1.4*envB*reactBlend;
        reactHappyEyes=envB*reactBlend;
        reactTailBoost=1.3*envB*reactBlend;
      }
    }

    // Cheer hop bounce
    let cheerHop=cheerBlend>0.01?Math.abs(Math.sin(B*4.8))*0.55*cheerBlend:0;
    let cheerSquash=cheerBlend>0.01?Math.cos(B*9.6)*0.022*cheerBlend:0;
    let speakBob=speakBlend>0.01?Math.sin(B*14.5)*0.012*speakBlend:0;

    // Grounded Root position + volume-preserving squash-and-stretch
    let se=g(r.Root);
    let breathY=(.013*breath+.016*hb.sigh)*(1-W*.6);
    let swayXShift=hb.sway*.024*(1-k)*(1-W)+spPokeX.v*.014;
    se.x+=swayXShift;
    se.y+=-.61*b+.18*W+breathY+cheerHop*.09+reactHop+speakBob+spSwayY.v*.045*W;
    pe(r.Root,se);

    let sy=Ft.clamp(1+spSquash.v+cheerSquash+reactSquash+.008*hoverBlend+.01*hb.sigh,.88,1.12);
    let sx=1/Math.sqrt(sy);
    r.Root.scale.set(r.Root.scale.x*sx,r.Root.scale.y*sy,r.Root.scale.z);
    r.Root.updateWorldMatrix(!1,!0);

    let A=(Ne,St)=>Ce(r[Ne],u,St);
    let j=X.attention,G=X.screen;

    // Work cadence modulation (natural bursts & pauses instead of robotic loops)
    let thinkCycle=(B%4.8)/4.8;
    let ponderFactor=m(thinkCycle,.68,.78)*(1-m(thinkCycle,.88,.97));
    let writeActive=1-ponderFactor;

    let typeCycle=(B%4.2)/4.2;
    let readPause=m(typeCycle,.74,.82)*(1-m(typeCycle,.90,.98));
    let typeActive=1-readPause;
    let typeGroove=k*G*typeActive*Math.sin(B*13.8);
    let screenScan=k*G*readPause*Math.sin((typeCycle-.74)*Math.PI*6)*.18;

    let ne=Math.sin(H*2-.5)*.65+Math.sin(H+.4)*.35;
    let ie=j*((1-G)*(8.8-3.4*ponderFactor)+G*(4.8-1.2*readPause)+1.2*ne);

    let cheerRoll=cheerBlend*Math.sin(B*4.8)*3.5;
    let speakRoll=speakBlend*Math.sin(B*6.8)*3.8;
    let speakPitch=speakBlend*Math.sin(B*13.6)*2.4;

    // Layered torso / neck / head follow-through
    let gazeHeadRoll=-spHeadX.v*3.2;
    let gazeHeadPitch=-spHeadY.v*4.2;
    let gazeHeadYaw=spHeadX.v*4.2;
    let gazeChestRoll=-spHeadX.v*1.9;
    let gazeChestYaw=spHeadX.v*2.2;

    // Pelvis subtle weight shift
    if(r.Pelvis){
      A("Pelvis",hb.sway*2.2*(1-k)*(1-W)+D*1.8*W+spPokeX.v*2.0);
    }

    // Chest breathing, gaze follow, typing groove, lift sway
    let chestPitch=6*$+1.4*j-1.4*breath-2.2*hb.sigh-1.6*hoverBlend+typeGroove*.65;
    let chestRoll=1.4*O+.45*O2+.9*k+D*3.4*W+gazeChestRoll+hb.sway*2.4+spPokeX.v*3.2+cheerRoll*.28;
    Ce(r.Chest,d,chestPitch);
    Ce(r.Chest,yAxis,gazeChestYaw);
    A("Chest",chestRoll);
    let chestBreathScale=1+.012*breath+.016*hb.sigh;
    r.Chest.scale.set(r.Chest.scale.x*chestBreathScale,r.Chest.scale.y*(1+.008*breath),r.Chest.scale.z);
    r.Chest.updateWorldMatrix(!1,!0);

    // Neck & Head
    let headPitchTotal=ie+reactPitch+gazeHeadPitch+speakPitch-2.5*ponderFactor*j*(1-G)-2.2*hoverBlend-3.0*cheerHop;
    let headRollTotal=1.35*Math.sin(H-.25)+.4*O2-2.3*k-1.4*$+reactRoll+cheerRoll+speakRoll+hb.tilt+gazeHeadRoll+D*5.4*W+spPokeX.v*1.6+ponderFactor*4.8*j*(1-G)+typeGroove*.9;
    Ce(r.Neck,d,4*$+headPitchTotal*.35);
    Ce(r.Head,d,headPitchTotal*.65);
    Ce(r.Head,yAxis,gazeHeadYaw);
    A("Neck",headRollTotal*.24);
    A("Head",headRollTotal*.76);

    let Te=g(r.Head);
    Te.x+=spHeadX.v*.016*headTrackWeight;
    Te.y-=j*p(.019,.01,G)-spHeadY.v*.01*headTrackWeight;
    pe(r.Head,Te);

    // Compute head angular velocity to drive hair/fringe secondary motion!
    let headAngVel=Ft.clamp((headRollTotal-prevHeadAngle)/Math.max(.008,dt),-240,240);
    prevHeadAngle=headRollTotal;

    // Update secondary physics springs (hair, hair tips, fringe, tail, tail tip)
    let hairTarget=-headAngVel*.045-D*5.8*W-spPokeX.v*4.5-hb.sway*2.5;
    stepSpring(spHair,hairTarget,48,5.4,dt,14);
    stepSpring(spHairTip,spHair.v*1.35-spHair.vel*.06,34,4.2,dt,18);
    stepSpring(spFringe,-headAngVel*.032-D*3.2*W-spPokeX.v*2.8,56,6.0,dt,10);

    let tailEnergy=1+hoverBlend*.45+cheerBlend*1.4+reactTailBoost*.65+hb.tailBoost*.7+speakBlend*.35+k*G*typeActive*.4;
    let tailFreq=1+hoverBlend*.2+cheerBlend*.8+reactTailBoost*.25+hb.tailBoost*.3;
    let tailBaseWave=Math.sin(B*1.35*tailFreq-.4)*3.8*tailEnergy+Math.sin(B*2.3*tailFreq)*1.1*tailEnergy;
    let tailTarget=tailBaseWave-D*8.5*W-spPokeX.v*6.0;
    stepSpring(spTail,tailTarget,44,5.0,dt,22);
    stepSpring(spTailTip,spTail.v*1.45-spTail.vel*.085,28,3.6,dt,28);

    // Legs, Shoulders, Hair & Tips
    for(let Ne of["L","R"]){
      let St=Ne==="L"?-1:1;
      _e(Ne,b,W);
      let shBreath=1.3*breath+hb.shoulder*.75+reactShoulder*.8+cheerHop*3.8+typeGroove*St*.9;
      A("Shoulder"+Ne,St*(2.5*k+2.6*W+shBreath)+hb.sway*1.4);
      A("Hair"+Ne,1.4*Math.sin(H-.4)+W*2.4+D*4.2*W+spHair.v);
      A("Tip"+Ne,2.1*Math.sin(H-.85)+D*3.0*W+spHairTip.v);
    }
    A("Tail",spTail.v);
    if(r.TailTip)A("TailTip",spTailTip.v);
    A("FringeDrop",2.0*Math.sin(H-.6)+D*2.2*W+spFringe.v);

    // Sitting/standing cloud transition & clothing visibility
    let re=m(b,.015,.27)*(1-m(b,.73,.985)),me=b>=.5;
    r.LapRoot.scale.x*=.895;
    for(let Ne of["lap","bodice"])a[Ne].visible=me;
    for(let Ne of["legL","legR","coat","charm"])a[Ne].visible=!me;
    He("changingCloud",.035*Math.sin(b*Math.PI*2),.29+.105*re+.18*W,re);
    c.changingCloud.material.opacity=m(re,.02,.7);

    // Desk props
    let Ee=.68,he=k===1;
    He("cloud",0,Ee-.048,he?1:0);
    c.cloud.renderOrder=15.7;
    He("book",0,Ee,he&&N==="think"?1:0);
    let ze=-.015,Xe=Ee+.16,It=he&&N==="type"?1:0;
    He("keyboard",ze,Xe,It);
    He("lid",ze,Xe,It);

    // Arms & Hands: Clean FK when standing/reacting/lifted (no awkward IK elbow kinks!), IK only for sitting/desk work
    for(let Ne of["L","R"]){
      let St=Ne==="L",Pt=St?-1:1;
      let Vs=B*1.12,di=Vs%1,_i=Math.floor(Vs)+m(di,0,.84);
      let Xr=.026*m(di,.76,.88)*(1-m(di,.93,1))*writeActive;
      let typeSpeed=typeActive>.3?2.65:1.1;
      let Pi=(B*typeSpeed+(St?.18:.68))%1;
      let Zr=(Math.sin(Math.PI*m(Pi,.05,.72))**2)*typeActive;

      if(b<.005&&k<.005){
        // Calibrated natural range [0deg .. subtle peak]: slow, silky elbow-led forearm motion!
        let upperTuck=-4.5*(1-W*.85);
        let upperIdle=1.2*breath+0.6*O+hoverBlend*1.6+hb.sigh*2.0;
        let upperCheer=cheerBlend*(4.5+Math.sin(B*4.8+(St?0:Math.PI))*2.0);
        let upperLift=W*(8.5+spSwayY.v*3.5);

        let foreOutSway=(5.5+4.5*Math.sin(H-.65)+2.2*breath+hoverBlend*3.8+hb.sway*Pt*4.0)*(1-reactBlend)*(1-cheerBlend)*(1-W*.85);
        let foreCheer=cheerBlend*(11.0+Math.sin(B*4.8+(St?0:Math.PI))*4.5);
        let foreReact=reactForeCurl+(St?reactForeWave:-reactForeWave);
        let foreInTotal=Ft.clamp((foreCheer+foreReact)*(1-W*.8),0,22);

        let palmCounter=(foreInTotal*.5-foreOutSway*.25+reactPalmTilt*.35+2.2*Math.sin(H-1.1))*(1-W*.8);

        let upperDeg=Pt*(upperTuck+Ft.clamp(upperIdle+reactUpper+upperCheer,0,9.5)+upperLift)+W*D*11.0+spPokeX.v*0.9;
        let foreDeg=Pt*(foreOutSway-foreInTotal+W*3.5)+W*D*9.5;
        let palmDeg=Pt*palmCounter+W*D*6.5;

        Ce(r["Upper"+Ne],u,upperDeg);
        Ce(r["Fore"+Ne],u,foreDeg);
        Ce(r["Palm"+Ne],u,palmDeg);
      }else{
        let cn=Ue(Ne).clone();
        cn.x+=Pt*(.02*O+.03*W);
        cn.y+=.012*breath-.045*W;
        let js=(St?.44:.76)+.028*Math.sin(H*2.2+Pt)*typeActive;
        let Qs=St?.68:.55;
        let sc=ze+(22+209*js+195*Qs-240)*1.32/480;
        let rc=Xe+(120-(184+21*js-69*Qs))*.66/240;

        let writeX=-.22+(.064*Math.sin(_i*2*Math.PI)+.042*Math.sin(H))*writeActive+.025*ponderFactor;
        let writeY=Ee+.101+.013*Math.sin(_i*4*Math.PI)*writeActive+Xr+.032*ponderFactor;
        let ac=N==="think"?(St?writeX:.31):sc+Pt*.108;
        let _r=N==="think"?(St?writeY:Ee+.052+.008*breath):rc+.083+.016*(1-Zr);

        let S=b*(1-k)*(1-W);
        cn.lerp(f(Pt*.31,.6+.07*(1-b),0),S);
        cn.x+=.065*D*W;
        cn.lerp(f(ac,_r,0),k);
        cn.y+=.08*Math.sin(Math.PI*k);
        pt(Ne,cn);
        De(Ne,cn,m(k,.12,.93));
      }

      let P=Ue(Ne),Q=k>.54;
      a["hand"+Ne].visible=!Q;
      let z=l[Ne];
      z.m.visible=Q;
      a["arm"+Ne].visible=!Q;
      if(Q){
        let J=[g(r["Upper"+Ne]),g(r["Fore"+Ne]),P];
        z.drivers.forEach((ue,Se)=>ue.position.copy(J[Se]));
        if(N==="think"&&St){
          He("writing",P.x+.056,P.y+.024,1,.04*Math.sin(_i*2*Math.PI)*writeActive+.08*ponderFactor);
        }else if(N==="think"){
          He("resting",P.x-.1,P.y-.037);
        }else{
          let ue=c["typing"+Ne];
          for(let[Se,de]of ue.userData.fingers.entries()){
            let xe=(B*typeSpeed+(St?.18:.68)+Se*.33)%1;
            let we=(Math.sin(Math.PI*m(xe,.05,.62))**2)*typeActive;
            de.rotation.x=y(16-32*we);
            de.rotation.z=y((2-8*we)*(St?-1:1));
          }
          He("typing"+Ne,P.x-Pt*.067,P.y-.04,1,Pt*.055*Zr,St);
        }
      }
    }

    // Gaze & eyes
    vt(screenScan,hb.lookX,hb.lookY);



    // Organic eyelids & blinking (with soft sigh squint and smooth cover close)
    let blinkVal=evalBlink(dt);
    let coverLid=reactHappyEyes*.96;
    let sighLid=hb.sigh*.38;
    let on=Math.max(blinkVal,coverLid);
    let Dn=j*(p(.33,.22,G)+.045*ne)+.02*(1+O)+sighLid-hoverBlend*.04;
    Dn=Ft.clamp(Dn,0,.85);
    for(let Ne of h)Ne.morphTargetInfluences[0]=p(Dn,.91,on);
    let Vn=on>.82;
    for(let Ne of["L","R"]){
      a["lid"+Ne].visible=Vn;
      a["iris"+Ne].visible=!Vn;
    }

    s.render(t,n);
    T+=1;
    x=!0;
  }

  function $t(b){
    let minStep=(lowGpuIdle&&Y==="idle"&&!K&&!ce&&!hovered&&!activeReactKey&&!V)?65:15.5;if(!C||!w||(oe&&b-oe<minStep))return;
    let k=oe?Math.min(.05,Math.max(.001,(b-oe)/1e3)):1/60;
    oe=b;
    // Juicier under-damped pendulum spring for lift/drag sway
    Z+=(-52*D-5.8*Z)*k;
    D=Ft.clamp(D+Z*k,-1.25,1.25);
    F+=k;
    B+=k;
    if(V&&F>=V.duration){
      X=an(V.duration);V=null;F=0;
    }else if(!V&&F>=Eh){
      F%=Eh;
    }
    Ht(k);
  }

  async function L(b){
    if(w)return!0;
    try{
      E=(await new tc().parseAsync(b,"")).scene;
      t.add(E);
      E.traverse(N=>{
        if(N.isBone){
          r[N.name]=N;
          o.push([N,N.position.clone(),N.quaternion.clone(),N.scale.clone()]);
        }
        if(N.isSkinnedMesh){
          a[N.name]=N;
          N.frustumCulled=!1;
          N.renderOrder=vh.indexOf(N.name);
          N.material=new Bt({map:N.material.map,transparent:!0,side:Vt,depthWrite:!1,depthTest:!1,toneMapped:!1});
        }
      });
      for(let[N]of o){
        if(N.name.includes("Visibility")){
          let W=o.find($=>$[0]===N);
          W&&W[3].setScalar(1);
        }
      }
      for(let[N,W]of Object.entries({writing:"L",resting:"R",typingL:"L",typingR:"R"})){
        r["Palm"+W].attach(c[N]);
      }
      a.armL.renderOrder=18;a.armR.renderOrder=18.1;
      ve();ct();kt();
      w=!0;v=!1;I=null;
      return!0;
    }catch(k){
      v=!0;I=k&&k.message?k.message:String(k);
      return!1;
    }
  }
  async function en(b){
    return!b||typeof b!="string"?(v=!0,I="empty-glb-base64",!1):L(vM(b));
  }
  function rt(){
    return w?(C||(C=!0,oe=performance.now(),ve(),Ht(1/60),s.setAnimationLoop($t)),x):!1;
  }
  function nt(){
    C&&(C=!1,s.setAnimationLoop(null));
    x=!1;D=0;Z=0;hovered=!1;
    s.clear();
  }
  function fe(b){
    if(!b)return;
    q.gx=Number.isFinite(b.gx)?Ft.clamp(b.gx,-1,1):0;
    q.gy=Number.isFinite(b.gy)?Ft.clamp(b.gy,-1,1):0;
    q.vx=Number.isFinite(b.vx)?b.vx:0;
    q.vy=Number.isFinite(b.vy)?b.vy:0;
    if(Y==="lift"){
      if(Math.abs(q.vx)>.18)Z+=Ft.clamp(-q.vx*.065,-2.2,2.2);
      if(Math.abs(q.vy)>.18)spSwayY.vel+=Ft.clamp(q.vy*.05,-1.8,1.8);
    }
  }
  function Mt(b){_=b||null;}
  function Pe(b){
    let next=!!b;
    if(next&&!K){spSquash.vel+=1.8;spTail.vel+=4.5;}
    K=next;
  }
  function Oe(b){
    let next=!!b;
    if(next&&!ce){spSquash.vel+=1.0;}
    ce=next;
  }
  function setHover(flag){
    let next=!!flag;
    if(next&&!hovered&&Y!=="lift"){
      spSquash.vel+=1.15;
      spTail.vel+=2.8;
    }
    hovered=next;
  }
  function triggerPoke(nx=0,ny=0){
    spSquash.vel-=1.05;
    spPokeX.vel+=Ft.clamp(-nx*3.8,-3.5,3.5);
    spHair.vel+=Ft.clamp(-nx*4.2, -5, 5);
    spTail.vel+=3.8;
    triggerBlink(!1);
  }
  function onCtxLost(ev){if(ev&&ev.preventDefault)ev.preventDefault();C=!1;s.setAnimationLoop(null);}
  function onCtxRestored(){if(w){C=!0;oe=performance.now();ve();Ht(1/60);s.setAnimationLoop($t);}}
  if(i&&typeof i.addEventListener==="function"){
    i.addEventListener("webglcontextlost",onCtxLost,!1);
    i.addEventListener("webglcontextrestored",onCtxRestored,!1);
  }
  function setLowGpuIdle(flag){lowGpuIdle=Boolean(flag);}
  function R(){
    return{loaded:w,loadFailed:v,lastError:I,running:C,presented:x,frameCount:T,state:Y,lowGpuIdle,pose:{...X},reactionKey:_,cheerActive:K};
  }
  function M(){
    nt();
    if(i&&typeof i.removeEventListener==="function"){
      i.removeEventListener("webglcontextlost",onCtxLost,!1);
      i.removeEventListener("webglcontextrestored",onCtxRestored,!1);
    }
    try{
      for(const tex of propTextures){tex&&tex.dispose&&tex.dispose();}
      t.traverse(obj=>{
        if(obj.geometry&&obj.geometry.dispose)obj.geometry.dispose();
        const mats=Array.isArray(obj.material)?obj.material:(obj.material?[obj.material]:[]);
        for(const mat of mats){
          if(!mat)continue;
          if(mat.map&&mat.map.dispose)mat.map.dispose();
          if(mat.dispose)mat.dispose();
        }
      });
    }catch{}
    s.dispose();
  }
  return{
    loadFromArrayBuffer:L,
    loadFromBase64:en,
    setState:_t,
    setGaze:fe,
    setReaction:Mt,
    setCheer:Pe,
    setSpeaking:Oe,
    setHover:setHover,
    triggerPoke:triggerPoke,
    start:rt,
    stop:nt,
    resize:ve,
    setLowGpuIdle:setLowGpuIdle,
    getStatus:R,
    destroy:M
  };
}
typeof window<"u"&&(window.Hakimi3DEngine={createPet3DController:EM});

})();
