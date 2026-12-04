import {SLOTS,NESTS,BUILDINGS,regionInfo} from './game.js';
import {FOOTPRINTS,travel} from './terrain.js';
import {SpriteAtlas} from './sprites.js';

const SOURCES={forest:'assets/terrain-verdant-v4.png',ember:'assets/terrain-ember-v4.png',structures:'assets/structures-v3.png',units:'assets/units-v3.png',walk:'assets/infantry-actions-v5.png',fire:'assets/infantry-fire-v5.png',creature:'assets/creature-actions-v5.png',death:'assets/infantry-death-source-v5.png',worker:'assets/worker-directions-v5.png',fx:'assets/weapon-fx-v5.png'};
const STRUCTURE_INDEX={core:0,mine:1,barracks:2,tower:3,ion:4,nest:5};
// Actual atlas orientations, clockwise from screen north. Never mirror lighting.
const MARINE_DIRECTION=[4,3,2,1,0,7,6,5];
const STRUCTURE_COLUMNS=[[0,416],[416,368],[784,400],[1184,352]];

export class Renderer {
  constructor(canvas,minimap){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.minimap=minimap;
    this.images={};this.frames={};this.loaded=false;this.error=null;
    this.camera=null;this.workers=new Map();this.lastTime=0;this.lastView=null;
    this.ready=Promise.all(Object.entries(SOURCES).map(([key,src])=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>{this.images[key]=img;resolve();};
      img.onerror=()=>reject(Error(`无法加载美术素材 ${src}`));img.src=src;
    }))).then(()=>{this.prepareAtlas('structures',8);this.prepareAtlas('units',16);this.atlases={walk:new SpriteAtlas(this.images.walk,8,8),fire:new SpriteAtlas(this.images.fire,4,8),creature:new SpriteAtlas(this.images.creature,8,8),death:new SpriteAtlas(this.images.death,8,8,{deathColumn:7}),fx:new SpriteAtlas(this.images.fx,8,4,{ground:false})};this.prepareWorker();this.loaded=true;}).catch(e=>this.error=e.message);
  }
  prepareAtlas(name,count){
    const image=this.images[name],rows=name==='units'?4:2,cw=image.width/4,ch=image.height/rows;
    for(let index=0;index<count;index++){
      const column=index%4,row=Math.floor(index/4);
      const [start,width]=name==='structures'?STRUCTURE_COLUMNS[column]:[column*cw,cw];
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=ch;
      const context=canvas.getContext('2d',{willReadFrequently:true});
      context.drawImage(image,start,row*ch,width,ch,0,0,width,ch);
      const pixels=context.getImageData(0,0,width,ch).data;
      let x0=width,y0=ch,x1=0,y1=0;
      for(let y=0;y<ch;y++)for(let x=0;x<width;x++)if(pixels[(y*width+x)*4+3]>210){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
      if(x0>x1){x0=0;y0=0;x1=width-1;y1=ch-1;}
      x0=Math.max(0,x0-2);y0=Math.max(0,y0-2);x1=Math.min(width-1,x1+2);y1=Math.min(ch-1,y1+2);
      const body=document.createElement('canvas');body.width=x1-x0+1;body.height=y1-y0+1;
      body.getContext('2d').drawImage(canvas,x0,y0,body.width,body.height,0,0,body.width,body.height);
      const shadow=document.createElement('canvas');shadow.width=body.width;shadow.height=body.height;
      const sc=shadow.getContext('2d');sc.drawImage(body,0,0);sc.globalCompositeOperation='source-in';sc.fillStyle='#060a10';sc.fillRect(0,0,shadow.width,shadow.height);
      this.frames[`${name}:${index}`]={body,shadow,width:body.width,height:body.height};
    }
  }
  viewScale(){const box=this.canvas.getBoundingClientRect();return Math.max(box.width/960,box.height/640)*(this.zoom||1);}
  setCamera(x,y){this.camera={x,y};}
  pan(dx,dy){const p=this.viewGeometry();this.setCamera(p.cx+dx,p.cy+dy);}
  viewGeometry(){
    const box=this.canvas.getBoundingClientRect(),scale=this.viewScale(),halfX=box.width/scale/2,halfY=box.height/scale/2;
    const desired=this.camera||{x:box.width/box.height<1.2?250:480,y:320},cx=Math.max(halfX,Math.min(960-halfX,desired.x)),cy=Math.max(halfY,Math.min(640-halfY,desired.y));
    if(this.camera)this.camera={x:cx,y:cy};return {scale,cx,cy,ox:box.width/2-cx*scale,oy:box.height/2-cy*scale,halfX,halfY};
  }
  prepare(){
    const box=this.canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1);
    const width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
    if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}
    const view=this.viewGeometry(),scale=view.scale*dpr,ox=view.ox*dpr,oy=view.oy*dpr;
    this.ctx.setTransform(scale,0,0,scale,ox,oy);this.ctx.imageSmoothingEnabled=true;this.ctx.imageSmoothingQuality='high';return this.ctx;
  }
  dimensions(sheet,index,size,byHeight=false){
    const frame=this.frames[`${sheet}:${index}`];
    return {frame,w:byHeight?size*frame.width/frame.height:size,h:byHeight?size:size*frame.height/frame.width};
  }
  body(sheet,index,x,groundY,size,depth=0,byHeight=false){
    const {frame,w,h}=this.dimensions(sheet,index,size,byHeight);
    this.ctx.drawImage(frame.body,x-w/2,groundY+depth/2-h,w,h);
  }
  shadow(sheet,index,x,groundY,size,depth=0,byHeight=false){
    const {frame,w,h}=this.dimensions(sheet,index,size,byHeight),c=this.ctx;
    c.save();c.globalCompositeOperation='multiply';c.globalAlpha=.38;
    // Roof and body silhouettes project onto the same ground plane as terrain.
    c.transform(.86,.03,-.53,-.29,x,groundY+depth*.3);
    c.drawImage(frame.shadow,-w/2,-h,w,h);c.restore();
    c.save();const rx=w*.42,ry=Math.max(2,depth*.37||w*.14);
    c.translate(x,groundY);c.scale(1,ry/rx);
    // Gradient coordinates are local so contact stays directly under foundations.
    const contact=c.createRadialGradient(0,0,0,0,0,rx);contact.addColorStop(0,'#05090960');contact.addColorStop(.65,'#05090938');contact.addColorStop(1,'#05090900');
    c.fillStyle=contact;c.beginPath();c.arc(0,0,rx,0,Math.PI*2);c.fill();c.restore();
  }
  label(text,x,y,color='#d6d9c6',size=10){
    const c=this.ctx;c.save();c.font=`600 ${size}px "PingFang SC",system-ui,sans-serif`;c.textAlign='center';
    c.shadowColor='#060a0e';c.shadowBlur=3;c.strokeStyle='#10151bdc';c.lineWidth=3;c.strokeText(text,x,y);c.fillStyle=color;c.fillText(text,x,y);c.restore();
  }
  ring(x,y,rx,ry,color,alpha=.65){
    const c=this.ctx;c.save();c.strokeStyle=color;c.globalAlpha=alpha;c.lineWidth=.8;c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.stroke();c.restore();
  }
  prepareWorker(){
    const img=this.images.worker,w=img.width/3,h=img.height/3;this.workerFrames=[];
    for(const index of [1,2,5,8,7,6,3,0]){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const c=canvas.getContext('2d',{willReadFrequently:true});c.drawImage(img,index%3*w,Math.floor(index/3)*h,w,h,0,0,w,h);
      const pixels=c.getImageData(0,0,w,h).data;let x0=w,x1=0,y0=h,y1=0;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]>220){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
      this.workerFrames.push({canvas,x0,y0,w:x1-x0+1,h:y1-y0+1});
    }
  }
  contact(x,y,width=13){const c=this.ctx;c.save();c.translate(x,y);c.scale(1,.4);const g=c.createRadialGradient(0,0,1,0,0,width/2);g.addColorStop(0,'#05080788');g.addColorStop(1,'#05080700');c.fillStyle=g;c.beginPath();c.arc(0,0,width/2,0,Math.PI*2);c.fill();c.restore();}
  actor(u,t,kind='infantry',height=27){
    const direction=u.facing??2,moving=u.moving||u.turning||u.settle>0;
    let atlas=this.atlases[kind==='creature'?'creature':'walk'],column=moving?1+Math.floor((u.gait||0)*6)%6:0;
    if(kind==='infantry'&&!moving&&u.mode==='交战'&&u.aimTime>.1){atlas=this.atlases.fire;const age=t-(u.shotAt??-10);column=age<.09?1:age<.17?2:0;}
    if(kind==='infantry'&&t-(u.hitAt??-10)<.14){atlas=this.atlases.fire;column=3;}
    if(kind==='creature'&&t-(u.shotAt??-10)<.2)column=7;
    atlas.draw(this.ctx,direction,column,u.x,u.y,height);
  }
  projectile(p){
    const c=this.ctx,k=Math.min(1,p.age/p.duration),dx=p.tx-p.x,dy=p.ty-p.y,d=Math.hypot(dx,dy),angle=Math.atan2(dy,dx);
    const arc=p.kind==='acid'?Math.sin(k*Math.PI)*20:p.kind==='shell'?Math.sin(k*Math.PI)*13:0,x=p.x+dx*k,y=p.y+dy*k-arc;
    c.save();c.translate(x,y);c.rotate(angle);
    if(p.kind==='rifle'){
      const tail=Math.min(7,d*k),g=c.createLinearGradient(-tail,0,2,0);g.addColorStop(0,'#e8c68100');g.addColorStop(.8,'#e5c682b0');g.addColorStop(1,'#fff4cf');c.fillStyle=g;c.fillRect(-tail,-.45,tail+1,.9);
    }else{const radius=p.kind==='acid'?2.8:p.kind==='ion'?2.5:1.6,g=c.createRadialGradient(0,0,0,0,0,radius*2);g.addColorStop(0,p.kind==='acid'?'#d3bd7f':p.kind==='ion'?'#e3effa':'#ffe2a0');g.addColorStop(.4,p.kind==='acid'?'#8d8d49':p.kind==='ion'?'#82bed5':'#bca064');g.addColorStop(1,'#00000000');c.fillStyle=g;c.fillRect(-radius*2,-radius*2,radius*4,radius*4);}
    c.restore();
  }
  effect(e){
    const c=this.ctx,progress=1-e.life/(e.total||e.life),frame=Math.min(7,Math.floor(progress*8));
    if(e.type==='casualty'){this.atlases.death.draw(c,e.facing??2,7,e.x,e.y,27,Math.min(1,e.life));return;}
    if(e.type==='deploy'){this.atlases.fx.effect(c,1,Math.min(7,4+Math.floor(progress*4)),e.x,e.y,29,0,(1-progress)*.35);return;}
    const config={muzzle:[0,e.kind==='rifle'?12:20,e.angle||0],impact:[1,20,0],organicHit:[2,22,0],acidHit:[2,27,0],ionHit:[1,30,0],explosion:[3,42,0]};
    if(config[e.type]){const [row,size,angle]=config[e.type];this.atlases.fx.effect(c,row,frame,e.x,e.y,size,angle,1-progress*.5);}
  }
  building(b,state,selected){
    const c=this.ctx,p=SLOTS[b.slot],foot=FOOTPRINTS[b.type],owner=state.legions[b.owner],index=STRUCTURE_INDEX[b.type];
    this.body('structures',index,p.x,p.y,foot.width,foot.ry*1.7);
    if(selected)this.label(`${BUILDINGS[b.type].name} · ${owner.symbol}`,p.x,p.y+foot.ry+13,owner.color,11);
    if(b.type==='barracks'&&state.time-(b.producedAt??-10)<.7){c.save();c.globalAlpha=.3;this.atlases.fx.effect(c,0,5,p.x+39,p.y+20,19);c.restore();}
    if(selected||b.type==='core'){
      const c=this.ctx,w=foot.rx*1.6,hp=b.type==='core'?state.regions[state.view].hp/800:1;
      if(selected||hp<.99){c.fillStyle='#090e12';c.fillRect(p.x-w/2,p.y+foot.ry+4,w,3);c.fillStyle=hp>.4?'#73a777':'#bd664b';c.fillRect(p.x-w/2,p.y+foot.ry+4,w*hp,3);}
    }
  }
  draw(state,selectedBuilding=null){
    const c=this.prepare(),info=regionInfo(state.view),r=state.regions[state.view],t=state.time;
    if(!this.loaded){c.fillStyle='#11191d';c.fillRect(0,0,960,640);c.fillStyle='#c4cbb8';c.font='16px system-ui';c.textAlign='center';c.fillText(this.error||'正在准备远征地貌…',480,320);return;}
    const dt=this.lastView===state.view?Math.min(.12,Math.max(0,t-this.lastTime)):0;this.lastTime=t;this.lastView=state.view;
    c.drawImage(this.images[info.planet==='ember'?'ember':'forest'],0,0,960,640);
    const entities=[];
    const add=(y,shadow,draw)=>entities.push({y,shadow,draw});
    for(const b of r.buildings){
      const p=SLOTS[b.slot],f=FOOTPRINTS[b.type],selected=selectedBuilding===b.slot||this.hovered===b.slot;
      if(selected)this.ring(p.x,p.y,f.rx+6,f.ry+4,state.legions[b.owner].color,.85);
      add(p.y,()=>this.shadow('structures',STRUCTURE_INDEX[b.type],p.x,p.y,f.width,f.ry*1.7),()=>this.building(b,state,selected));
    }
    for(const n of r.nests){
      if(n.hp<=0)continue;const f=FOOTPRINTS.nest;
      add(n.y,()=>this.shadow('structures',5,n.x,n.y,f.width,f.ry*1.7),()=>{
        this.body('structures',5,n.x,n.y,f.width,f.ry*1.7);
        if(n.hp<n.max){c.fillStyle='#1c1114';c.fillRect(n.x-26,n.y+31,52,3);c.fillStyle='#aa795b';c.fillRect(n.x-26,n.y+31,52*n.hp/n.max,3);}
      });
    }
    if(!this.workers.has(state.view))this.workers.set(state.view,Array.from({length:6},(_,i)=>({kind:'worker',x:210+i*6,y:375+i*9,outbound:i%2===0,pause:i*.3,facing:2,gait:i*.13})));
    for(const [i,worker] of this.workers.get(state.view).entries()){
      const oreY=[185,235,280,340,385,280][i],destination=worker.outbound?{x:81,y:oreY}:{x:198,y:386};
      worker.pause=Math.max(0,worker.pause-dt);
      if(!worker.pause){const distance=travel(worker,destination.x,destination.y,dt,29,r,SLOTS);if(distance<12){worker.outbound=!worker.outbound;worker.pause=1.3+i*.15;}}
      if(worker.pause>0){worker.moving=false;worker.turning=false;}
      add(worker.y,()=>this.contact(worker.x,worker.y,23),()=>{const f=this.workerFrames[worker.facing??2],scale=30/Math.max(f.w,f.h);c.drawImage(f.canvas,f.x0,f.y0,f.w,f.h,worker.x-f.w*scale/2,worker.y-f.h*scale+5,f.w*scale,f.h*scale);});
      if(worker.moving)this.atlases.fx.effect(c,1,5+Math.floor((worker.gait||0)*4)%3,worker.x-Math.sin(worker.angle||0)*11,worker.y+Math.cos(worker.angle||0)*8,16,0,.14);
      if(worker.pause>.4&&!worker.outbound&&Math.floor(t*9+i)%3===0){c.fillStyle='#e4bc6a';c.fillRect(worker.x-9,worker.y-3,1.5,1.5);}
    }
    for(const enemy of r.raiders){
      const height=enemy.max>65?27:23;
      add(enemy.y,()=>this.contact(enemy.x,enemy.y,19),()=>this.actor(enemy,t,'creature',height));
    }
    for(const l of state.legions.filter(l=>l.target===state.view))for(const u of l.units){
      if(l.id===state.selected)this.ring(u.x,u.y,6,3,l.color,.38);
      add(u.y,()=>this.contact(u.x,u.y,12),()=>this.actor(u,t,'infantry',l.id===1?28:26));
    }
    for(const e of r.effects.filter(e=>e.type==='casualty'))add(e.y,()=>{},()=>this.effect(e));
    for(const entity of entities)entity.shadow();
    entities.sort((a,b)=>a.y-b.y).forEach(entity=>entity.draw());
    for(const p of r.projectiles||[])this.projectile(p);
    for(const e of r.effects)if(e.type!=='casualty')this.effect(e);
    if(r.shield>0){
      c.save();const g=c.createRadialGradient(155,320,30,155,320,143);g.addColorStop(0,'#8ac8d000');g.addColorStop(.9,'#8ac8d00b');g.addColorStop(1,'#91bfc84c');c.fillStyle=g;c.beginPath();c.ellipse(155,320,143,108,0,0,Math.PI*2);c.fill();c.restore();
    }
    for(const effect of r.effects){
      if(effect.type==='strike')for(const n of NESTS){const p=1-effect.life/1.3;this.atlases.fx.effect(c,3,Math.min(7,Math.floor(p*8)),n.x,n.y-15,110,0,1-p*.5);}
      if(effect.type==='capture')this.ring(effect.x,effect.y,(3-effect.life)*150,(3-effect.life)*65,'#aacb9b',effect.life/3);
    }
    this.drawMini(state);
  }
  drawMini(state){
    if(!this.minimap||!this.loaded)return;const c=this.minimap.getContext('2d'),info=regionInfo(state.view),r=state.regions[state.view],w=this.minimap.width,h=this.minimap.height;
    c.drawImage(this.images[info.planet==='ember'?'ember':'forest'],0,0,w,h);c.fillStyle='#07101444';c.fillRect(0,0,w,h);
    for(const b of r.buildings){const p=SLOTS[b.slot];c.fillStyle=state.legions[b.owner].color;c.fillRect(p.x/960*w-2,p.y/640*h-2,4,4);}
    for(const n of r.nests)if(n.hp>0){c.fillStyle='#d7765f';c.fillRect(n.x/960*w-2,n.y/640*h-2,4,4);}
    for(const l of state.legions)if(l.target===state.view){c.fillStyle=l.color;for(const u of l.units)c.fillRect(u.x/960*w-1,u.y/640*h-1,2,2);}
    const view=this.viewGeometry();c.strokeStyle='#e2dfb7';c.lineWidth=.7;c.strokeRect((view.cx-view.halfX)/960*w,(view.cy-view.halfY)/640*h,view.halfX*2/960*w,view.halfY*2/640*h);
  }
  hit(clientX,clientY,state){
    if(!this.loaded)return null;const r=this.canvas.getBoundingClientRect(),{scale,ox,oy}=this.viewGeometry(),x=(clientX-r.left-ox)/scale,y=(clientY-r.top-oy)/scale;
    return [...state.regions[state.view].buildings].sort((a,b)=>SLOTS[b.slot].y-SLOTS[a.slot].y).find(b=>{
      const p=SLOTS[b.slot],f=FOOTPRINTS[b.type],{h}=this.dimensions('structures',STRUCTURE_INDEX[b.type],f.width);
      return Math.abs(p.x-x)<f.width/2&&y>p.y+f.ry*.85-h&&y<p.y+f.ry*.85;
    })?.slot??null;
  }
}
