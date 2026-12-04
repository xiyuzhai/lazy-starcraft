import {travel,lineOfSight,separate,halt,floorFor,reservePositions,setTraffic,nearestOpen,staticIndex,invalidate} from './terrain.js';
import {HOME,WORLD,basePosition,bounds,SpatialIndex} from './geometry.js';
import {prepareWeapon,launch,stepProjectiles} from './combat.js';
import {CAPTAINS,armyMembers,policy} from './strategy.js';
import {stepWorkers} from './workers.js';
export const UNIT_LIMIT=12;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearest=(a,items)=>items.reduce((b,u)=>!b||dist(a,u)<dist(a,b)?u:b,null);
const stations=new WeakMap();
function station(l,u,r,retreat=false){const floor=floorFor(r),target=retreat?basePosition(r):l.order?.point||{x:basePosition(r).x+260,y:basePosition(r).y+80},key=[floor,l.order?.serial,retreat,target.x,target.y];let caches=stations.get(r);if(!caches){caches=new Map();stations.set(r,caches);}const name=l.id+':'+retreat;let cached=caches.get(name);if(!cached||cached.floor!==floor||cached.serial!==key[1]||cached.x!==target.x||cached.y!==target.y){const points=Array.from({length:13},(_,i)=>({x:target.x+(retreat?140:0)+(i%4-1.5)*48,y:target.y+l.id*150+(Math.floor(i/4)-1)*48}));cached={floor,serial:key[1],x:target.x,y:target.y,points:reservePositions(points,r,null,44)};caches.set(name,cached);}return cached.points[u.kind==='hero'?12:u.slot];}
export function soldier(s,l,i,hp=1,hero=false){const max=hero?[220,340,170][l.id]:l.id===1?55:40;return{id:++s.serial,slot:hero?12:i,kind:hero?'hero':'infantry',heroType:hero?l.id:undefined,name:hero?CAPTAINS[l.id].hero:undefined,gait:i*.17,x:HOME.x+200+(i%4)*36,y:HOME.y+l.id*150+Math.floor(i/4)*36,hp:max*hp,max,facing:2,angle:Math.PI/2,moving:false,retreat:false,cooldown:0,think:i*.037,mode:'驻守',shotAt:-10,abilityAt:0};}
export function summarize(l){l.units=l.units.filter(u=>u.hp>0);const alive=armyMembers(l);l.strength=l.units.reduce((n,u)=>n+u.hp/u.max,0)/UNIT_LIMIT*100;if(alive.length){l.x=alive.reduce((n,u)=>n+u.x,0)/alive.length;l.y=alive.reduce((n,u)=>n+u.y,0)/alive.length;}l.status=alive.some(u=>u.mode==='交战')?'交战':alive.some(u=>u.moving)?'推进':l.goal==='guard'?'驻守':'就位';l.recovering=alive.length>0&&alive.every(u=>u.retreat);}
export function normalizeArmies(s){for(const l of s.legions){l.strategy={...CAPTAINS[l.id].defaults,...l.strategy};if(!Array.isArray(l.units))l.units=Array.from({length:UNIT_LIMIT},(_,i)=>soldier(s,l,i));for(const u of l.units)u.kind='infantry';if(l.hero===undefined)l.hero=soldier(s,l,12,1,true);summarize(l);}}
export function deploy(s,l,region){const r=s.regions[region],base=basePosition(r),placed=[...s.legions.filter(other=>other!==l&&other.target===region).flatMap(armyMembers),...(r.workers||[])];for(const u of armyMembers(l)){const p=nearestOpen(r,u,base.x+180+(u.slot%4)*42,base.y+l.id*140+Math.floor(u.slot/4)*42,placed);if(p)Object.assign(u,p);u.flanked=false;u.targetId=null;u.think=0;u.speed=0;placed.push(u);}}
export function healLegion(l,fraction){for(const u of armyMembers(l))u.hp=Math.min(u.max,u.hp+u.max*fraction);summarize(l);}
function shoot(s,l,u,target,isNest,r,dt){u.mode='交战';if(!prepareWeapon(u,target,dt)||u.cooldown>0)return;if(!u.burstLeft){u.burstLeft=u.kind==='hero'&&l.id===2?1:3;u.burstTick=0;}u.burstTick-=dt;if(u.burstTick>0)return;const hero=u.kind==='hero',damage=(hero?(l.id===2?16:7):(isNest?1.4:2.8))*(1+s.tech.weapons*.18)*(s.surge>0?1.5:1)/(hero&&l.id===2?1:3);launch(s,r,u,target,damage,'rifle',{nest:isNest});u.burstLeft--;u.burstTick=.085;if(!u.burstLeft)u.cooldown=hero?.7:1.05;}
function advance(s,l,u,target,r,dt,isNest){const range=u.kind==='hero'&&l.id===2?220:l.id===1?110:124,preferred=range*(.76+(u.slot%4)*.05),key=isNest?'nest-'+r.nests.indexOf(target):target.id;if(dist(u,target)<=(u.firingTarget===key?range+6:preferred)&&lineOfSight(u,target,r,null,isNest?70:5)){u.firingTarget=key;shoot(s,l,u,target,isNest,r,dt);return;}u.firingTarget=null;const a=Math.atan2(u.y-target.y,u.x-target.x)+(u.slot%3-1)*.2;travel(u,target.x+Math.cos(a)*preferred,target.y+Math.sin(a)*preferred,dt,policy(l).speed,r);u.mode='移动';}
function heroAbility(s,l,r,units){const h=l.hero;if(!h||h.hp<=0||s.time<h.abilityAt)return;if(l.id===1){const hurt=units.filter(u=>dist(h,u)<150&&u.hp/u.max<.8);if(hurt.length){hurt.forEach(u=>u.hp=Math.min(u.max,u.hp+28));h.abilityAt=s.time+12;r.effects.push({type:'ionHit',x:h.x,y:h.y-10,life:.6,total:.6});}}else{const e=nearest(h,r.raiders.filter(e=>e.hp>0&&dist(h,e)<(l.id===2?230:155)));if(e){launch(s,r,h,e,l.id===2?25:18,l.id===2?'ion':'shell');h.abilityAt=s.time+(l.id===2?9:11);}}}
export function stepBattle(s,r,ls,info,dt){
 const units=ls.flatMap(armyMembers),actors=[...units,...r.raiders.filter(u=>u.hp>0),...(r.workers||[])],before=new Map(actors.map(u=>[u,{x:u.x,y:u.y,gait:u.gait||0,settle:u.settle||0}]));actors.forEach(u=>{u.needsMove=false;u.moving=false;});setTraffic(r,actors);r.metrics={towerCandidates:0,activeUnits:actors.length};
 stepWorkers(r,dt);
 const enemies=new SpatialIndex(128);r.raiders.forEach(e=>enemies.insert(e));
 for(const l of ls){const p=policy(l);for(const u of armyMembers(l)){u.cooldown=Math.max(0,(u.cooldown||0)-dt);u.think-=dt;if(u.hp/u.max<p.retreat)u.retreat=true;if(u.retreat&&u.hp/u.max>.86)u.retreat=false;if(u.retreat){const q=station(l,u,r,true);travel(u,q.x,q.y,dt,58,r);u.mode='整备';if(dist(u,q)<28)u.hp=Math.min(u.max,u.hp+dt*(4+s.tech.armor));continue;}
  if(u.think<=0){let candidates=enemies.near(u.x,u.y,p.engage).filter(e=>e.hp>0&&dist(u,e)<p.engage);const explicit=l.order?.targetId&&r.raiders.find(e=>e.id===l.order.targetId&&e.hp>0);const e=explicit||candidates.find(e=>e.id===u.targetId)||nearest(u,candidates);u.targetId=e?.id??null;u.think=.25+(u.slot%5)*.05;}
  const e=r.raiders.find(e=>e.id===u.targetId&&e.hp>0);if(e){advance(s,l,u,e,r,dt,false);continue;}
  const explicitNest=l.order?.nestIndex!==undefined?r.nests[l.order.nestIndex]:null,alive=r.nests.filter(n=>n.hp>0),point=l.order?.point;
  let nest=explicitNest?.hp>0?explicitNest:null;if(!nest&&l.goal!=='guard')nest=point?nearest(u,alive.filter(n=>dist(n,point)<150||dist(n,u)<170)):l.goal==='harass'?alive.at(-1):alive[0];
  if(nest){if(l.goal==='harass'&&!u.flanked){const q={x:Math.max(220,nest.x-350),y:l.strategy.flank==='north'?200:WORLD.height-180};if(dist(u,q)<80)u.flanked=true;else{travel(u,q.x,q.y,dt,p.speed,r);u.mode='移动';continue;}}advance(s,l,u,nest,r,dt,true);}
  else{const q=station(l,u,r);travel(u,q.x,q.y,dt,p.speed,r);u.mode=u.moving||u.turning?'移动':'驻守';}
 }heroAbility(s,l,r,units);}
 for(const e of r.raiders){if(e.hp<=0)continue;e.kind='creature';e.cooldown=Math.max(0,(e.cooldown||0)-dt);const target=nearest(e,units.filter(u=>u.hp>0&&dist(e,u)<220));if(target){if(dist(e,target)>29)travel(e,target.x,target.y,dt,48,r);else if(prepareWeapon(e,target,dt)&&!e.cooldown){target.hp-=Math.max(.4,(3+info.difficulty*.3)*(1-s.tech.armor*.12));target.hitAt=s.time;e.shotAt=s.time;e.cooldown=.9;}}else{const base=basePosition(r);travel(e,base.x+90,base.y,dt,44,r);if(dist(e,base)<145&&!r.shield)r.hp=Math.max(0,r.hp-dt*2);}}
 // Query defensive buildings from the bounded set of enemies. Idle towers do no
 // frame-by-frame scanning, regardless of total buildings or map dimensions.
 const candidates=new Set();if(r.raiders.length){const index=staticIndex(r).towers;for(const e of r.raiders)for(const b of index.near(e.x,e.y,370))candidates.add(b);}
 r.metrics.towerCandidates=candidates.size;
 for(const b of candidates){if(s.time<(b.nextShot||0))continue;const range=b.type==='ion'?360:270,target=nearest(b,r.raiders.filter(e=>e.hp>0&&dist(e,b)<range));if(target&&lineOfSight(b,target,r,null,5)){launch(s,r,b,target,(b.type==='ion'?25+b.level*5:10+b.level*3)*(1+s.tech.weapons*.18),b.type==='ion'?'ion':'shell');b.nextShot=s.time+(b.type==='ion'?1.1:.85);}}
 for(const n of r.nests.filter(n=>n.hp>0)){const t=nearest(n,units.filter(u=>u.hp>0&&dist(n,u)<170));if(t&&s.time>=(n.nextShot||0)&&lineOfSight(t,n,r,null,70)){launch(s,r,n,t,4+info.difficulty,'acid');n.nextShot=s.time+1.7;}}
 stepProjectiles(s,r,dt,units);
 for(const u of units.filter(u=>u.hp<=0&&!u.deadRecorded)){u.deadRecorded=true;r.effects.push({type:'casualty',x:u.x,y:u.y,facing:u.facing,life:4,total:4});}
 for(const n of r.nests)if(n.hp<=0&&!n.cleared){n.cleared=true;invalidate(r);}
 separate(actors.filter(u=>u.hp>0),r,null,dt);
 for(const u of actors){const old=before.get(u),d=Math.hypot(u.x-old.x,u.y-old.y);if(!u.needsMove||!Number.isFinite(u.progressX)||Math.hypot(u.x-u.progressX,u.y-u.progressY)>3){u.progressX=u.x;u.progressY=u.y;u.blockedTime=0;}else u.blockedTime=(u.blockedTime||0)+dt;u.moving=d>.03;u.settle=u.moving?.12:Math.max(0,old.settle-dt);u.gait=old.gait+(u.moving?d:0)/25+(u.turning?(u.turnAmount||0)*.21:0);if(!u.moving&&!u.turning&&u.settle>0)u.gait+=(Math.round(u.gait*2)/2-u.gait)*Math.min(1,dt*16);}
 r.raiders=r.raiders.filter(e=>e.hp>0);ls.forEach(summarize);
 if(!r.owned&&r.nests.every(n=>n.hp<=0)&&units.some(u=>!u.retreat&&u.hp>0))r.capture=Math.min(100,r.capture+dt*8);
}
