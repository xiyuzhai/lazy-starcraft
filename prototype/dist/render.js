import {SLOTS,NESTS,BUILDINGS,regionInfo} from './game.js';
import {FOOTPRINTS,travel} from './terrain.js';

const SOURCES={forest:'assets/terrain-verdant-v4.png',ember:'assets/terrain-ember-v4.png',structures:'assets/structures-v3.png',units:'assets/units-v3.png'};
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
    }))).then(()=>{this.prepareAtlas('structures',8);this.prepareAtlas('units',16);this.loaded=true;}).catch(e=>this.error=e.message);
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
  viewScale(){const box=this.canvas.getBoundingClientRect();return Math.max(box.width/960,box.height/640);}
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
  laser(x1,y1,x2,y2,color,width=1){
    const c=this.ctx;c.save();c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=3;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.fillStyle='#fff3c2';c.fillRect(x1-1,y1-1,2,2);c.fillRect(x2-1,y2-1,2,2);c.restore();
  }
  building(b,state,selected){
    const p=SLOTS[b.slot],foot=FOOTPRINTS[b.type],owner=state.legions[b.owner],index=STRUCTURE_INDEX[b.type];
    this.body('structures',index,p.x,p.y,foot.width,foot.ry*1.7);
    if(selected)this.label(`${BUILDINGS[b.type].name} · Lv.${b.level}`,p.x,p.y+foot.ry+13,owner.color,11);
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
    const entities=[],shots=[];
    const add=(y,shadow,draw)=>entities.push({y,shadow,draw});
    for(const b of r.buildings){
      const p=SLOTS[b.slot],f=FOOTPRINTS[b.type],selected=selectedBuilding===b.slot;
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
    if(!this.workers.has(state.view))this.workers.set(state.view,Array.from({length:6},(_,i)=>({x:210+i*6,y:375+i*9,outbound:i%2===0,pause:i*.3,facing:2})));
    for(const [i,worker] of this.workers.get(state.view).entries()){
      const oreY=[185,235,280,340,385,280][i],destination=worker.outbound?{x:81,y:oreY}:{x:198,y:386};
      worker.pause=Math.max(0,worker.pause-dt);
      if(!worker.pause){const distance=travel(worker,destination.x,destination.y,dt,29,r,SLOTS);if(distance<12){worker.outbound=!worker.outbound;worker.pause=1.3+i*.15;}}
      add(worker.y,()=>this.shadow('structures',7,worker.x,worker.y,26,0),()=>this.body('structures',7,worker.x,worker.y,26));
      if(worker.pause>.4&&!worker.outbound&&Math.floor(t*9+i)%3===0){c.fillStyle='#e4bc6a';c.fillRect(worker.x-9,worker.y-3,1.5,1.5);}
    }
    for(const enemy of r.raiders){
      const brute=enemy.max>65,direction=Math.floor(((enemy.facing??6)+1)%8/2),index=(brute?12:8)+direction,height=brute?27:18;
      add(enemy.y,()=>this.shadow('units',index,enemy.x,enemy.y,height,0,true),()=>{
        this.body('units',index,enemy.x,enemy.y,height,0,true);
        if(enemy.hp<enemy.max){c.fillStyle='#1b1312';c.fillRect(enemy.x-10,enemy.y-height-4,20,2);c.fillStyle='#b46e56';c.fillRect(enemy.x-10,enemy.y-height-4,20*enemy.hp/enemy.max,2);}
      });
      if(t-enemy.shot<.3&&Math.floor(t*10)%3===0){const b=r.buildings.find(b=>(b.type==='tower'||b.type==='ion')&&Math.hypot(SLOTS[b.slot].x-enemy.x,SLOTS[b.slot].y-enemy.y)<(b.type==='ion'?420:280));if(b){const p=SLOTS[b.slot];shots.push([p.x+7,p.y-28,enemy.x,enemy.y-7,b.type==='ion'?'#8bbfdb':'#d4bd79']);}}
    }
    for(const l of state.legions.filter(l=>l.target===state.view)){
      for(const u of l.units){
        const index=MARINE_DIRECTION[u.facing??2],height=l.id===1?23:21;
        if(l.id===state.selected)this.ring(u.x,u.y,7,3.5,l.color,.55);
        add(u.y,()=>this.shadow('units',index,u.x,u.y,height,0,true),()=>{
          this.body('units',index,u.x,u.y+(u.moving?Math.sin(t*15+u.id)*.32:0),height,0,true);
          if(u.hp<u.max*.98){c.fillStyle='#131a13';c.fillRect(u.x-8,u.y-height-3,16,2);c.fillStyle=u.retreat?'#c78b62':'#92b77e';c.fillRect(u.x-8,u.y-height-3,16*u.hp/u.max,2);}
        });
        if(t-u.shotAt<.1)shots.push([u.x+4,u.y-12,u.shotX,u.shotY-10,l.id===2?'#aec3d2':'#e1cc95']);
      }
    }
    for(const n of r.nests)if(n.shotAt&&t-n.shotAt<.16)shots.push([n.x,n.y-28,n.shotX,n.shotY-10,'#a5ae66',1.4]);
    for(const entity of entities)entity.shadow();
    entities.sort((a,b)=>a.y-b.y).forEach(entity=>entity.draw());
    for(const shot of shots)this.laser(...shot);
    if(r.shield>0){
      c.save();const g=c.createRadialGradient(155,320,30,155,320,143);g.addColorStop(0,'#8ac8d000');g.addColorStop(.9,'#8ac8d00b');g.addColorStop(1,'#91bfc84c');c.fillStyle=g;c.beginPath();c.ellipse(155,320,143,108,0,0,Math.PI*2);c.fill();c.restore();
    }
    for(const effect of r.effects){
      if(effect.type==='strike')for(const n of NESTS){
        c.save();const a=Math.min(1,effect.life),radius=Math.max(3,72*(1.5-effect.life)),g=c.createRadialGradient(n.x,n.y,1,n.x,n.y,radius);
        g.addColorStop(0,`rgba(255,242,191,${a})`);g.addColorStop(.25,`rgba(255,159,62,${a*.7})`);g.addColorStop(1,'#e19a3100');c.fillStyle=g;c.fillRect(n.x-100,n.y-100,200,200);
        c.strokeStyle=`rgba(255,239,184,${a})`;c.lineWidth=3*effect.life;c.beginPath();c.moveTo(n.x-80,-50);c.lineTo(n.x,n.y);c.stroke();c.restore();
      }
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
