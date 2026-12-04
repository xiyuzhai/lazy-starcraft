// World pixels follow StarCraft 1 unit dimensions at 1:1 scale.
// BWAPI UnitType.cpp: left/up/right/down are inclusive pixel extents.
export const WORLD={width:3072,height:2048};
export const LEGACY_SLOTS=[{x:155,y:345},{x:114,y:219},{x:116,y:449},{x:275,y:295},{x:267,y:421},{x:209,y:166},{x:218,y:494},{x:275,y:195},{x:286,y:490}];
export const HOME={x:448,y:1024};
export const NESTS=[{x:2512,y:448},{x:2640,y:1056},{x:2400,y:1632}];
const box=(left,up,right,down)=>({left,up,right:right+1,down:down+1});
export const COLLIDERS={infantry:box(8,9,8,10),worker:box(11,11,11,11),creature:box(8,4,7,11),hero:box(11,11,11,11)};
export const FOOTPRINTS={
 core:{width:136,rx:59,ry:42,tiles:[4,3],...box(58,41,58,41)},
 mine:{width:118,rx:57,ry:32,tiles:[4,2],...box(56,32,56,31)},
 barracks:{width:126,rx:53,ry:37,tiles:[4,3],...box(48,40,56,32)},
 tower:{width:55,rx:17,ry:25,tiles:[2,2],...box(16,32,16,16)},
 ion:{width:68,rx:21,ry:17,tiles:[2,2],...box(20,16,20,16)},
 nest:{width:116,rx:50,ry:33,tiles:[4,3],...box(49,32,49,32)}
};
export const bodyOf=u=>u.type?FOOTPRINTS[u.type]:(COLLIDERS[u.kind]||COLLIDERS.infantry);
export const bounds=(u,pad=0)=>{const b=bodyOf(u);return {x0:u.x-b.left-pad,y0:u.y-b.up-pad,x1:u.x+b.right+pad,y1:u.y+b.down+pad};};
export const overlaps=(a,b)=>a.x0<b.x1&&a.x1>b.x0&&a.y0<b.y1&&a.y1>b.y0;
export const pointIn=(x,y,r)=>x>=r.x0&&x<r.x1&&y>=r.y0&&y<r.y1;
export const buildingPosition=b=>Number.isFinite(b.x)?b:LEGACY_SLOTS[b.slot];
export const basePosition=r=>r.buildings.find(b=>b.type==='core')||HOME;
export const buildBounds=(type,p)=>{const [w,h]=FOOTPRINTS[type].tiles;return {x0:p.x-w*16,y0:p.y-h*16,x1:p.x+w*16,y1:p.y+h*16};};
export function snapBuild(type,x,y){const [w,h]=FOOTPRINTS[type].tiles;return {x:Math.round((x-w*16)/32)*32+w*16,y:Math.round((y-h*16)/32)*32+h*16};}
export class SpatialIndex{
 constructor(size=128){this.size=size;this.cells=new Map();}
 insert(item,rect=bounds(item)){const z=this.size;for(let y=Math.floor(rect.y0/z);y<=Math.floor(rect.y1/z);y++)for(let x=Math.floor(rect.x0/z);x<=Math.floor(rect.x1/z);x++){const key=x+','+y;if(!this.cells.has(key))this.cells.set(key,[]);this.cells.get(key).push(item);}return this;}
 query(rect){const found=new Set(),z=this.size;for(let y=Math.floor(rect.y0/z);y<=Math.floor(rect.y1/z);y++)for(let x=Math.floor(rect.x0/z);x<=Math.floor(rect.x1/z);x++)for(const item of this.cells.get(x+','+y)||[])found.add(item);return [...found];}
 near(x,y,r){return this.query({x0:x-r,y0:y-r,x1:x+r,y1:y+r});}
}
export class MinHeap{
 constructor(){this.items=[];}
 get size(){return this.items.length;}
 push(value){const a=this.items;a.push(value);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].score<=value.score)break;a[i]=a[p];i=p;}a[i]=value;}
 pop(){const a=this.items,first=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let n=i*2+1;if(n+1<a.length&&a[n+1].score<a[n].score)n++;if(a[n].score>=last.score)break;a[i]=a[n];i=n;}a[i]=last;}return first;}
}
