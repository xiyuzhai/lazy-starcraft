import {BUILDINGS,regionInfo} from './game.js';
import {WORLD,HOME,NESTS,FOOTPRINTS,buildBounds,bounds,overlaps,basePosition} from './geometry.js';
import {armyMembers} from './strategy.js';
import {staticIndex} from './terrain.js';
import {SpriteAtlas} from './sprites.js';

const SOURCES={forest:'assets/terrain-verdant-v6.png',ember:'assets/terrain-ember-v6.png',structures:'assets/structures-v3.png',units:'assets/units-v3.png',walk:'assets/infantry-actions-v5.png',fire:'assets/infantry-fire-v5.png',creature:'assets/creature-actions-v5.png',death:'assets/infantry-death-source-v5.png',worker:'assets/worker-directions-v5.png',fx:'assets/weapon-fx-v5.png',hero0:'assets/hero-assault-v6.png',hero1:'assets/hero-bastion-v6.png',hero2:'assets/hero-scout-v6.png'};
const STRUCTURE_INDEX={core:0,mine:1,barracks:2,tower:3,ion:4,nest:5};
// Actual atlas orientations, clockwise from screen north. Never mirror lighting.
const STRUCTURE_COLUMNS=[[0,416],[416,368],[784,400],[1184,352]];

export class Renderer {
  constructor(canvas,minimap){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.minimap=minimap;
    this.images={};this.frames={};this.loaded=false;this.error=null;
    this.camera=null;
    this.ready=Promise.all(Object.entries(SOURCES).map(([key,src])=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>{this.images[key]=img;resolve();};
      img.onerror=()=>reject(Error(`无法加载美术素材 ${src}`));img.src=src;
    }))).then(()=>{this.prepareAtlas('structures',8);this.prepareAtlas('units',16);this.atlases={walk:new SpriteAtlas(this.images.walk,8,8),fire:new SpriteAtlas(this.images.fire,4,8),creature:new SpriteAtlas(this.images.creature,8,8),death:new SpriteAtlas(this.images.death,8,8,{deathColumn:7}),fx:new SpriteAtlas(this.images.fx,8,4,{ground:false})};this.heroAtlases=[0,1,2].map(i=>new SpriteAtlas(this.images['hero'+i],8,8));this.prepareWorker();this.loaded=true;}).catch(e=>this.error=e.message);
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
  viewScale(){const box=this.canvas.getBoundingClientRect();return Math.max(.65,Math.min(1.6,box.height/640))*(this.zoom||1);}
  setCamera(x,y){this.camera={x,y};}
  pan(dx,dy){const p=this.viewGeometry();this.setCamera(p.cx+dx,p.cy+dy);}
  viewGeometry(){const box=this.canvas.getBoundingClientRect(),scale=this.viewScale(),halfX=box.width/scale/2,halfY=box.height/scale/2,desired=this.camera||{x:HOME.x+180,y:HOME.y+80},cx=Math.max(halfX,Math.min(WORLD.width-halfX,desired.x)),cy=Math.max(halfY,Math.min(WORLD.height-halfY,desired.y));return {scale,cx,cy,ox:box.width/2-cx*scale,oy:box.height/2-cy*scale,halfX,halfY};}
  screenToWorld(x,y){const r=this.canvas.getBoundingClientRect(),v=this.viewGeometry();return{x:Math.max(0,Math.min(WORLD.width,(x-r.left-v.ox)/v.scale)),y:Math.max(0,Math.min(WORLD.height,(y-r.top-v.oy)/v.scale))};}
  miniToWorld(x,y){const r=this.minimap.getBoundingClientRect();return{x:Math.max(0,Math.min(WORLD.width,(x-r.left)/r.width*WORLD.width)),y:Math.max(0,Math.min(WORLD.height,(y-r.top)/r.height*WORLD.height))};}
  zoomAt(factor,x,y){const p=this.screenToWorld(x,y);this.zoom=Math.max(.6,Math.min(2.4,(this.zoom||1)*factor));const q=this.screenToWorld(x,y),v=this.viewGeometry();this.setCamera(v.cx+p.x-q.x,v.cy+p.y-q.y);}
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
    let atlas=kind==='hero'?this.heroAtlases[u.heroType]:this.atlases[kind==='creature'?'creature':'walk'],column=moving?1+Math.floor((u.gait||0)*6)%6:0;
    if(kind==='hero'&&!moving&&u.mode==='交战')column=7;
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
  building(b,state,selected){const c=this.ctx,f=FOOTPRINTS[b.type];this.body('structures',STRUCTURE_INDEX[b.type],b.x,b.y,f.width,f.ry*1.2);if(selected)this.label(BUILDINGS[b.type].name,b.x,b.y+f.ry+14,'#c8d3c2',11);if(b.type==='barracks'&&state.time-(b.producedAt??-10)<.7)this.atlases.fx.effect(c,0,5,b.x+56,b.y+32,18);}
  draw(state,selectedBuilding=null,interaction=null){
    const c=this.prepare(),r=state.regions[state.view],info=regionInfo(state.view),t=state.time,v=this.viewGeometry();
    if(!this.loaded){c.fillStyle='#11191d';c.fillRect(0,0,WORLD.width,WORLD.height);return;}
    const visible={x0:v.cx-v.halfX-160,y0:v.cy-v.halfY-160,x1:v.cx+v.halfX+160,y1:v.cy+v.halfY+160};
    const terrain=this.images[info.planet==='ember'?'ember':'forest'];c.drawImage(terrain,0,0,WORLD.width,WORLD.height);
    const entities=[],add=(y,shadow,draw)=>entities.push({y,shadow,draw}),shown=staticIndex(r).index.query(visible).filter(b=>overlaps(bounds(b,120),visible));this.visibleBuildings=shown.length;
    for(const b of shown){const f=FOOTPRINTS[b.type];if(b.type==='nest'){const n=r.nests.find(n=>n.id===b.id);if(!n||n.hp<=0)continue;add(b.y,()=>this.shadow('structures',5,b.x,b.y,f.width,f.ry*1.2),()=>{this.body('structures',5,b.x,b.y,f.width,f.ry*1.2);if(n.hp<n.max){c.fillStyle='#211711';c.fillRect(b.x-25,b.y+39,50,3);c.fillStyle='#ba8062';c.fillRect(b.x-25,b.y+39,50*n.hp/n.max,3);}});continue;}
      const selected=b.id===selectedBuilding||b.id===this.hovered;if(selected)this.ring(b.x,b.y,f.rx+6,f.ry+4,'#c8d3c2',.8);add(b.y,()=>this.shadow('structures',STRUCTURE_INDEX[b.type],b.x,b.y,f.width,f.ry*1.2),()=>this.building(b,state,selected));
    }
    for(const worker of r.workers||[]){if(!overlaps(bounds(worker,35),visible))continue;add(worker.y,()=>this.contact(worker.x,worker.y,23),()=>{const f=this.workerFrames[worker.facing??2],scale=30/Math.max(f.w,f.h);c.drawImage(f.canvas,f.x0,f.y0,f.w,f.h,worker.x-f.w*scale/2,worker.y-f.h*scale+5,f.w*scale,f.h*scale);});}
    for(const enemy of r.raiders){if(!overlaps(bounds(enemy,35),visible))continue;add(enemy.y,()=>this.contact(enemy.x,enemy.y,19),()=>this.actor(enemy,t,'creature',25));}
    for(const l of state.legions.filter(l=>l.target===state.view))for(const u of armyMembers(l)){if(!overlaps(bounds(u,40),visible))continue;if(l.id===state.selected)this.ring(u.x,u.y,u.kind==='hero'?12:8,u.kind==='hero'?8:5,l.color,.55);add(u.y,()=>this.contact(u.x,u.y,u.kind==='hero'?24:17),()=>{this.actor(u,t,u.kind,u.kind==='hero'?35:27);if(u.kind==='hero'){this.label(l.symbol,u.x,u.y-39,l.color,10);if(u.hp<u.max){c.fillStyle='#131a17';c.fillRect(u.x-15,u.y-34,30,2);c.fillStyle=l.color;c.fillRect(u.x-15,u.y-34,30*u.hp/u.max,2);}}});}
    for(const e of r.effects.filter(e=>e.type==='casualty'))if(e.x>visible.x0&&e.x<visible.x1&&e.y>visible.y0&&e.y<visible.y1)add(e.y,()=>{},()=>this.effect(e));
    entities.forEach(e=>e.shadow());entities.sort((a,b)=>a.y-b.y).forEach(e=>e.draw());for(const p of r.projectiles)c.save(),this.projectile(p),c.restore();for(const e of r.effects)if(e.type!=='casualty')this.effect(e);
    if(r.shield>0){const p=basePosition(r);this.ring(p.x,p.y,160,110,'#91bfc8',.35);}
    for(const e of r.effects)if(e.type==='strike')for(const n of r.nests){const p=1-e.life/1.3;this.atlases.fx.effect(c,3,Math.min(7,Math.floor(p*8)),n.x,n.y-15,110,0,1-p*.5);}
    const l=state.legions[state.selected],order=l.planned||l.order;if(l.target===state.view&&order?.point)this.targetMarker(order.point,l.color,16);
    if(interaction?.point){if(interaction.kind==='build'){const p=interaction.point,f=FOOTPRINTS[interaction.type],rect=buildBounds(interaction.type,p);c.save();c.globalAlpha=.62;this.body('structures',STRUCTURE_INDEX[interaction.type],p.x,p.y,f.width,f.ry*1.2);c.restore();c.save();c.strokeStyle=interaction.error?'#d98a70':'#9ccd98';c.fillStyle=interaction.error?'#c7654b20':'#9ccd9815';c.lineWidth=1.3;c.fillRect(rect.x0,rect.y0,rect.x1-rect.x0,rect.y1-rect.y0);c.strokeRect(rect.x0,rect.y0,rect.x1-rect.x0,rect.y1-rect.y0);c.restore();}else this.targetMarker(interaction.point,'#e4b27d',20);}
    this.drawMini(state,interaction);
  }
  targetMarker(p,color,size){const c=this.ctx;c.save();c.strokeStyle=color;c.lineWidth=1.2;for(const [x,y] of [[-1,-1],[1,-1],[-1,1],[1,1]]){c.beginPath();c.moveTo(p.x+x*size,p.y+y*(size-6));c.lineTo(p.x+x*size,p.y+y*size);c.lineTo(p.x+x*(size-6),p.y+y*size);c.stroke();}c.restore();}
  drawMini(state,interaction){if(!this.minimap||!this.loaded)return;const c=this.minimap.getContext('2d'),r=state.regions[state.view],w=this.minimap.width,h=this.minimap.height;const key=state.view+':'+r.geometryRevision;if(this.miniKey!==key){this.miniKey=key;this.miniBase=document.createElement('canvas');this.miniBase.width=w;this.miniBase.height=h;const m=this.miniBase.getContext('2d');m.drawImage(this.images[r.terrain==='ember'?'ember':'forest'],0,0,w,h);m.fillStyle='#0a101b33';m.fillRect(0,0,w,h);m.fillStyle='#b9c2b0';for(const b of r.buildings)m.fillRect(b.x/WORLD.width*w-1,b.y/WORLD.height*h-1,2,2);}
    c.drawImage(this.miniBase,0,0);c.fillStyle='#d28567';for(const n of r.nests)if(n.hp>0)c.fillRect(n.x/WORLD.width*w-2,n.y/WORLD.height*h-2,4,4);for(const e of r.raiders)c.fillRect(e.x/WORLD.width*w-1,e.y/WORLD.height*h-1,2,2);
    for(const l of state.legions)if(l.target===state.view){c.fillStyle=l.color;for(const u of armyMembers(l))c.fillRect(u.x/WORLD.width*w-1,u.y/WORLD.height*h-1,2,2);const p=l.order?.point;if(p){c.strokeStyle=l.color;c.strokeRect(p.x/WORLD.width*w-3,p.y/WORLD.height*h-3,6,6);}}
    const v=this.viewGeometry();c.strokeStyle='#e2dfb7';c.lineWidth=.8;c.strokeRect((v.cx-v.halfX)/WORLD.width*w,(v.cy-v.halfY)/WORLD.height*h,v.halfX*2/WORLD.width*w,v.halfY*2/WORLD.height*h);
  }
  hit(clientX,clientY,state){if(!this.loaded)return null;const p=this.screenToWorld(clientX,clientY);return staticIndex(state.regions[state.view]).index.near(p.x,p.y,160).filter(b=>b.type!=='nest').sort((a,b)=>b.y-a.y).find(b=>{const f=FOOTPRINTS[b.type],{h}=this.dimensions('structures',STRUCTURE_INDEX[b.type],f.width);return Math.abs(b.x-p.x)<f.width/2&&p.y>b.y+f.ry*.6-h&&p.y<b.y+f.ry*.6;})?.id??null;}
  targetAt(p,state){const r=state.regions[state.view],enemy=r.raiders.find(e=>Math.hypot(e.x-p.x,e.y-p.y)<28);if(enemy)return{point:{x:enemy.x,y:enemy.y},targetId:enemy.id};const nestIndex=r.nests.findIndex(n=>n.hp>0&&Math.abs(n.x-p.x)<60&&Math.abs(n.y-p.y)<50);return nestIndex>=0?{point:{x:r.nests[nestIndex].x,y:r.nests[nestIndex].y},nestIndex}:{point:p};}
}
