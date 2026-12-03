import { SLOTS,NESTS,BUILDINGS,regionInfo } from './game.js';
const SOURCES={forest:'assets/terrain-verdant-v2.png',ember:'assets/terrain-ember-v2.png',structures:'assets/structures-v2.png',units:'assets/units-v2.png'};
const STRUCTURE_INDEX={core:0,mine:1,barracks:2,tower:3,ion:4,nest:5};
const SIZE={core:150,mine:130,barracks:145,tower:106,ion:116,nest:153};
export class Renderer {
  constructor(canvas,minimap){
    this.canvas=canvas;this.ctx=canvas.getContext('2d');this.minimap=minimap;this.images={};this.loaded=false;this.error=null;this.previousPositions=new Map();
    this.ready=Promise.all(Object.entries(SOURCES).map(([key,src])=>new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>{this.images[key]=img;resolve();};img.onerror=()=>reject(Error(`无法加载美术素材 ${src}`));img.src=src;}))).then(()=>this.loaded=true).catch(e=>{this.error=e.message;});
  }
  prepare(){
    const box=this.canvas.getBoundingClientRect(),dpr=Math.min(2,window.devicePixelRatio||1),width=Math.round(box.width*dpr),height=Math.round(box.height*dpr);
    if(this.canvas.width!==width||this.canvas.height!==height){this.canvas.width=width;this.canvas.height=height;}
    const scale=Math.max(width/960,height/640),ox=(width-960*scale)/2,oy=(height-640*scale)/2;
    this.ctx.setTransform(scale,0,0,scale,ox,oy);this.ctx.imageSmoothingEnabled=true;this.ctx.imageSmoothingQuality='high';return this.ctx;
  }
  sprite(sheet,index,x,y,size,opts={}){
    const c=this.ctx,img=this.images[sheet];if(!img)return;
    const cw=img.width/3,ch=img.height/2,sx=index%3*cw,sy=Math.floor(index/3)*ch;
    c.save();c.translate(x,y);if(opts.flip)c.scale(-1,1);if(opts.alpha!==undefined)c.globalAlpha=opts.alpha;if(opts.glow){c.shadowColor=opts.glow;c.shadowBlur=9;}
    c.drawImage(img,sx,sy,cw,ch,-size*.5,-size*.76,size,size);c.restore();
  }
  label(text,x,y,color='#d9dfcd',size=12){
    const c=this.ctx;c.save();c.font=`500 ${size}px "PingFang SC",system-ui,sans-serif`;c.textAlign='center';const w=c.measureText(text).width;
    c.fillStyle='#080f13cf';c.fillRect(x-w/2-6,y-size-2,w+12,size+8);c.fillStyle=color;c.shadowColor='#000';c.shadowBlur=2;c.fillText(text,x,y);c.restore();
  }
  ring(x,y,r,color,selected=false){const c=this.ctx;c.save();c.strokeStyle=color;c.lineWidth=selected?1.6:1;c.globalAlpha=selected?.85:.35;c.beginPath();c.ellipse(x,y,r,r*.4,0,0,Math.PI*2);c.stroke();if(selected){c.beginPath();c.ellipse(x,y,r+4,(r+4)*.4,0,0,Math.PI*2);c.stroke();}c.restore();}
  laser(x1,y1,x2,y2,color,width=1.5){const c=this.ctx;c.save();c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=7;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.fillStyle='#fff3cc';c.beginPath();c.arc(x2,y2,3,0,7);c.fill();c.restore();}
  drawBuilding(b,state,selected){
    const c=this.ctx,p=SLOTS[b.slot],owner=state.legions[b.owner],size=SIZE[b.type];
    if(selected){this.ring(p.x,p.y+14,size*.47,owner.color,true);if(b.type==='tower'||b.type==='ion'){c.save();c.strokeStyle=owner.color;c.globalAlpha=.13;c.setLineDash([6,7]);c.beginPath();c.ellipse(p.x,p.y,b.type==='ion'?420:280,(b.type==='ion'?420:280)*.7,0,0,7);c.stroke();c.restore();}}
    this.sprite('structures',STRUCTURE_INDEX[b.type],p.x,p.y,size);
    c.save();c.fillStyle=owner.color;c.shadowColor=owner.color;c.shadowBlur=7;c.fillRect(p.x-2,p.y+size*.16,4,3);c.restore();
    const labelY=p.y+size*.24+13;
    if(selected||b.type==='core')this.label(`${BUILDINGS[b.type].name}  Lv.${b.level}`,p.x,labelY,selected?owner.color:'#d8d7b8',12);
    else{c.fillStyle='#b8c7a8';for(let i=0;i<b.level;i++)c.fillRect(p.x-b.level*3+i*6,labelY-7,3,2);}
  }
  draw(state,selectedBuilding=null){
    const c=this.prepare(),info=regionInfo(state.view),r=state.regions[state.view],t=state.time;
    if(!this.loaded){c.fillStyle='#111c21';c.fillRect(0,0,960,640);c.fillStyle='#bfcdb7';c.font='18px system-ui';c.textAlign='center';c.fillText(this.error||'正在准备远征地貌…',480,320);return;}
    c.drawImage(this.images[info.planet==='ember'?'ember':'forest'],0,0,960,640);
    if(info.biome==='mist'){c.fillStyle='#bad0db12';c.fillRect(0,0,960,640);}
    if(info.biome==='coast'){c.fillStyle='#83c3db08';c.fillRect(0,0,960,640);}
    if(info.biome==='lava'){const g=c.createRadialGradient(880,330,30,880,330,300);g.addColorStop(0,'#e576261b');g.addColorStop(1,'#e5762600');c.fillStyle=g;c.fillRect(0,0,960,640);}
    for(let i=1;i<SLOTS.length;i++)if(!r.buildings.some(b=>b.slot===i)){const p=SLOTS[i];c.save();c.strokeStyle='#b8c8a24c';c.lineWidth=1;for(const [dx,dy]of[[-1,-1],[1,-1],[-1,1],[1,1]]){c.beginPath();c.moveTo(p.x+dx*26,p.y+dy*13);c.lineTo(p.x+dx*26,p.y+dy*8);c.moveTo(p.x+dx*26,p.y+dy*13);c.lineTo(p.x+dx*18,p.y+dy*13);c.stroke();}c.restore();}
    c.save();c.strokeStyle='#9aaf7c38';c.lineWidth=1;c.setLineDash([3,11]);c.beginPath();c.ellipse(170,345,160,207,0,0,7);c.stroke();c.restore();
    const entities=[];
    for(const b of r.buildings)entities.push({y:SLOTS[b.slot].y,draw:()=>this.drawBuilding(b,state,selectedBuilding===b.slot)});
    for(let i=0;i<r.nests.length;i++){
      const n=r.nests[i];if(n.hp<=0){if(!r.owned)this.sprite('structures',5,n.x,n.y,100,{alpha:.18});continue;}
      entities.push({y:n.y,draw:()=>{this.sprite('structures',5,n.x,n.y,SIZE.nest+Math.sin(t*.8+i)*1.2);const yy=n.y-110;c.fillStyle='#140e0bd9';c.fillRect(n.x-34,yy,68,4);c.fillStyle='#c77d57';c.fillRect(n.x-34,yy,68*n.hp/n.max,4);this.label(['外围巢穴','兽群聚落','原生核心'][i],n.x,n.y+47,'#e0c3a1',12);}});
    }
    for(let i=0;i<6;i++){const a=t*.34+i*Math.PI/3,x=130+Math.cos(a)*43,y=285+Math.sin(a)*58;entities.push({y,draw:()=>this.sprite('units',5,x,y,28,{flip:Math.cos(a)<0})});}
    for(const enemy of r.raiders){const brute=enemy.max>65,w=brute?68:49,x=enemy.x,y=enemy.y;entities.push({y,draw:()=>{this.sprite('units',brute?4:3,x,y+Math.sin(t*8+enemy.id)*1.4,w);if(enemy.hp<enemy.max){c.fillStyle='#1a1010b0';c.fillRect(x-17,y-w*.65,34,3);c.fillStyle='#ce8e71';c.fillRect(x-17,y-w*.65,34*enemy.hp/enemy.max,3);}}});
      if(t-enemy.shot<.3&&Math.floor(t*9)%3===0){const b=r.buildings.find(b=>(b.type==='tower'||b.type==='ion')&&Math.hypot(SLOTS[b.slot].x-x,SLOTS[b.slot].y-y)<(b.type==='ion'?420:280));if(b){const p=SLOTS[b.slot];this.laser(p.x+SIZE[b.type]*.3,p.y-SIZE[b.type]*.4,x,y-10,b.type==='ion'?'#a899ee':'#e6d4a0');}}
    }
    for(const l of state.legions.filter(l=>l.target===state.view)){
      const previous=this.previousPositions.get(l.id)||{x:l.x,y:l.y},moving=Math.hypot(l.x-previous.x,l.y-previous.y)>.08;this.previousPositions.set(l.id,{x:l.x,y:l.y});this.ring(l.x,l.y+12,40,l.color,l.id===state.selected);
      const count=Math.max(2,Math.ceil(l.strength/20));
      for(let i=0;i<count;i++){const x=l.x+(i%3-1)*23,y=l.y+Math.floor(i/3)*21;entities.push({y,draw:()=>this.sprite('units',l.id,x,y+(moving?Math.sin(t*12+i)*1.3:0),l.id===1?43:39,{flip:moving&&l.x<previous.x})});}
      const target=l.goal==='guard'?r.raiders[0]:r.nests.find(n=>n.hp>0);
      if(t-l.shots<.15&&target&&Math.floor(t*12+l.id)%3===0){this.laser(l.x+13,l.y-14,target.x-8,target.y-12,l.id===2?'#bcb4f6':'#f2dca3',1);c.save();c.fillStyle='#ffe3a0';c.shadowColor='#f6b55b';c.shadowBlur=12;c.beginPath();c.arc(l.x+13,l.y-14,3,0,7);c.fill();c.restore();}
    }
    entities.sort((a,b)=>a.y-b.y).forEach(e=>e.draw());
    for(const l of state.legions.filter(l=>l.target===state.view))this.label(`${l.symbol} ${l.name}`,l.x,l.y-42,l.color,12);
    if(r.shield>0){c.save();const glow=c.createRadialGradient(165,320,30,165,330,190);glow.addColorStop(0,'#8ccfe008');glow.addColorStop(.85,'#7bdfdc15');glow.addColorStop(1,'#a7e8e072');c.fillStyle=glow;c.beginPath();c.ellipse(165,330,170,170,0,0,7);c.fill();c.strokeStyle='#bde9ed99';c.lineWidth=1.4;c.stroke();c.restore();}
    for(const e of r.effects){
      if(e.type==='strike'){for(const n of NESTS){c.save();const a=Math.min(1,e.life),g=c.createRadialGradient(n.x,n.y,1,n.x,n.y,85*(1.5-e.life));g.addColorStop(0,`rgba(255,242,191,${a})`);g.addColorStop(.3,`rgba(255,159,62,${a*.7})`);g.addColorStop(1,'#e19a3100');c.fillStyle=g;c.fillRect(n.x-100,n.y-100,200,200);c.strokeStyle=`rgba(255,239,184,${a})`;c.shadowColor='#ffbf63';c.shadowBlur=16;c.lineWidth=5*e.life;c.beginPath();c.moveTo(n.x-80,-50);c.lineTo(n.x,n.y);c.stroke();c.restore();}}
      if(e.type==='capture'){c.save();c.strokeStyle=`rgba(166,224,180,${e.life/3})`;c.lineWidth=2;c.beginPath();c.ellipse(e.x,e.y,(3-e.life)*170,(3-e.life)*100,0,0,7);c.stroke();c.restore();}
    }
    c.save();for(let i=0;i<22;i++){const x=(i*137+t*(info.planet==='ember'?5:2))%960,y=130+((i*73+t*1.2)%380);c.globalAlpha=.12+.12*Math.sin(t+i);c.fillStyle=info.planet==='ember'?'#ffb976':'#e4e8c7';c.fillRect(x,y,1.5,1.5);}c.restore();this.drawMini(state);
  }
  drawMini(state){if(!this.minimap||!this.loaded)return;const c=this.minimap.getContext('2d'),info=regionInfo(state.view),r=state.regions[state.view],w=this.minimap.width,h=this.minimap.height;c.drawImage(this.images[info.planet==='ember'?'ember':'forest'],0,0,w,h);c.fillStyle='#07101466';c.fillRect(0,0,w,h);for(const b of r.buildings){const p=SLOTS[b.slot];c.fillStyle=state.legions[b.owner].color;c.fillRect(p.x/960*w-2,p.y/640*h-2,4,4);}for(const n of r.nests)if(n.hp>0){c.fillStyle='#e88567';c.fillRect(n.x/960*w-2,n.y/640*h-2,4,4);}for(const l of state.legions)if(l.target===state.view){c.fillStyle=l.color;c.beginPath();c.arc(l.x/960*w,l.y/640*h,2,0,7);c.fill();}c.strokeStyle='#c9d2b780';c.lineWidth=1;c.strokeRect(1,1,w-2,h-2);}
  hit(clientX,clientY,state){const r=this.canvas.getBoundingClientRect(),scale=Math.max(r.width/960,r.height/640),ox=(r.width-960*scale)/2,oy=(r.height-640*scale)/2,x=(clientX-r.left-ox)/scale,y=(clientY-r.top-oy)/scale;return [...state.regions[state.view].buildings].reverse().find(b=>Math.abs(SLOTS[b.slot].x-x)<SIZE[b.type]*.45&&y>SLOTS[b.slot].y-SIZE[b.type]*.65&&y<SLOTS[b.slot].y+SIZE[b.type]*.24)?.slot??null;}
}
