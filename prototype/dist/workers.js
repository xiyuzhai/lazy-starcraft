import {nearestOpen,travel,halt} from './terrain.js';
import {armyMembers} from './strategy.js';

// Fixed base staff. No worker production or player worker orders.
export function ensureWorkers(s,r,id){
 const core=r.buildings.find(b=>b.type==='core');r.workers??=[];
 if(!core)return;
 const occupied=[...s.legions.filter(l=>l.target===id).flatMap(armyMembers),...r.raiders,...r.workers];
 while(r.workers.length<6){const i=r.workers.length,w={id:++s.serial,kind:'worker',slot:i,hp:1,max:1,x:core.x-85,y:core.y+65+i*28,facing:4,angle:Math.PI,leg:0,wait:i*.35};const p=nearestOpen(r,w,w.x,w.y,occupied);if(!p)break;Object.assign(w,p);r.workers.push(w);occupied.push(w);}
}
const routes=new WeakMap();
export function stepWorkers(r,dt){
 const core=r.buildings.find(b=>b.type==='core'),mine=r.buildings.find(b=>b.type==='mine');if(!core)return;
 for(const w of r.workers||[]){if(!mine){halt(w,dt);continue;}let route=routes.get(w);
  if(!route||route.revision!==r.geometryRevision){const a=nearestOpen(r,w,core.x-88,core.y+60+w.slot*28),b=nearestOpen(r,w,mine.x-82,mine.y+50+w.slot*28);route={revision:r.geometryRevision,points:[a,b]};routes.set(w,route);}
  if(w.wait>0){w.wait=Math.max(0,w.wait-dt);halt(w,dt);continue;}
  const p=route.points[w.leg||0];if(!p){halt(w,dt);continue;}
  if(travel(w,p.x,p.y,dt,34,r)<3){w.leg=1-(w.leg||0);w.wait=1.4;halt(w,dt);}
 }
}
