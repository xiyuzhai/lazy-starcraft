import {travel,lineOfSight,separate,SLOTS,halt,floorFor,reservePositions,setTraffic} from './terrain.js';
import {prepareWeapon,launch,stepProjectiles} from './combat.js';
export const UNIT_LIMIT=12;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearest=(from,items)=>items.reduce((best,item)=>!best||dist(from,item)<dist(from,best)?item:best,null);
const rally=(l,i)=>({x:223+(i%4)*17,y:315+l.id*38+Math.floor(i/4)*17});
const stations=new WeakMap();
function station(l,i,r,retreat=false){
  const floor=floorFor(r,SLOTS);let cached=stations.get(r);
  if(cached?.floor!==floor){
    const guard=[],rear=[];
    for(let id=0;id<3;id++)for(let slot=0;slot<UNIT_LIMIT;slot++){
      guard.push({x:250+(slot%4)*20,y:264+id*66+Math.floor(slot/4)*22});
      rear.push(rally({id},slot));
    }
    cached={floor,points:reservePositions([...guard,...rear],r,SLOTS)};stations.set(r,cached);
  }
  return cached.points[(retreat?3*UNIT_LIMIT:0)+l.id*UNIT_LIMIT+i];
}
export function soldier(s,l,i,hp=1){const max=l.id===1?55:l.id===2?32:40,p=rally(l,i);return {id:++s.serial,slot:i,kind:'infantry',gait:i*.17,...p,hp:max*hp,max,facing:2,moving:false,retreat:false,cooldown:(i%5)*.17,think:i*.037,mode:'驻守',shotAt:-10,flanked:false};}
export function summarize(l){
  const alive=l.units.filter(u=>u.hp>0);l.units=alive;
  l.strength=alive.reduce((n,u)=>n+u.hp/u.max,0)/UNIT_LIMIT*100;
  if(alive.length){l.x=alive.reduce((n,u)=>n+u.x,0)/alive.length;l.y=alive.reduce((n,u)=>n+u.y,0)/alive.length;}
  l.status=alive.some(u=>u.mode==='交战')?'交战':alive.some(u=>u.moving)?'移动':l.goal==='guard'?'驻守':'待命';
  l.recovering=alive.length>0&&alive.every(u=>u.retreat);
}
export function normalizeArmies(s){
  for(const l of s.legions){if(!Array.isArray(l.units)){
    const health=Math.max(.15,Math.min(1,l.strength/100));l.units=Array.from({length:UNIT_LIMIT},(_,i)=>soldier(s,l,i,health));l.reserve=0;
  }summarize(l);}
}
export function deploy(s,l){for(const u of l.units){Object.assign(u,rally(l,u.slot));u.flanked=false;u.targetId=null;u.think=0;u.mode='移动';}}
export function reinforce(s,l,points,dt){
  let health=points*UNIT_LIMIT/100;
  const waiting=l.units.filter(u=>u.hp<u.max&&dist(u,{x:238,y:365})<150).sort((a,b)=>a.hp/a.max-b.hp/b.max);
  for(const u of waiting){const heal=Math.min(health,1-u.hp/u.max);u.hp+=heal*u.max;health-=heal;}
  l.reserve=Math.min(1,(l.reserve||0)+health);
  if(l.units.length<UNIT_LIMIT&&l.reserve>=1){
    const r=s.regions[l.target],factory=r.buildings.find(b=>b.type==='barracks'&&b.owner===l.id)||r.buildings.find(b=>b.type==='barracks');
    if(factory){const slot=Array.from({length:UNIT_LIMIT},(_,i)=>i).find(i=>!l.units.some(u=>u.slot===i)),u=soldier(s,l,slot),p=SLOTS[factory.slot];
      l.productionSlot=factory.slot;u.x=p.x+42;u.y=p.y+29;u.facing=3;u.angle=3*Math.PI/4;u.born=s.time;l.units.push(u);l.reserve-=1;factory.producedAt=s.time;
      r.effects.push({type:'deploy',life:.65,total:.65,x:u.x,y:u.y});
    }
  }
  for(const u of l.units)if(u.retreat&&dist(u,station(l,u.slot,s.regions[l.target],true))<24)u.hp=Math.min(u.max,u.hp+dt*2.5);
  summarize(l);
}
export function healLegion(l,fraction){for(const u of l.units)u.hp=Math.min(u.max,u.hp+u.max*fraction);summarize(l);}
function shoot(s,l,u,target,isNest,r,dt){
  u.mode='交战';
  if(!prepareWeapon(u,target,dt)||u.cooldown>0)return;
  if(!u.burstLeft){u.burstLeft=3;u.burstTick=0;}
  u.burstTick-=dt;if(u.burstTick>0)return;
  const damage=(isNest?(l.goal==='harass'?.68:1.05):(l.id===1?3.5:2.4))*(s.surge>0?1.5:1)/3;
  launch(s,r,u,target,damage,'rifle',{nest:isNest});u.burstLeft--;u.burstTick=.085;
  if(!u.burstLeft)u.cooldown=(l.id===1?.85:1.12)+(u.slot%3)*.08;
}
function advance(s,u,target,l,r,dt,isNest){
  const range=l.id===1?96:l.id===2?112:104,preferred=range*(.7+((u.slot*7)%11)/11*.24);
  const targetKey=isNest?'nest-'+r.nests.indexOf(target):target.id;
  if(dist(u,target)<=(u.firingTarget===targetKey?range+4:preferred+4)&&lineOfSight(u,target,r,SLOTS,isNest?57:5)){u.firingTarget=targetKey;shoot(s,l,u,target,isNest,r,dt);return;}
  u.firingTarget=null;
  // Each soldier chooses an independent firing position. The legion has no moving body.
  const angle=isNest?Math.PI+(((u.slot*7)%12)-5.5)*.135:Math.atan2(u.y-target.y,u.x-target.x)+(u.slot%3-1)*.15;
  const point={x:target.x+Math.cos(angle)*preferred,y:target.y+Math.sin(angle)*preferred};
  travel(u,point.x,point.y,dt,(l.id===2?56:46)*(1+(u.slot%4-1.5)*.045),r,SLOTS);u.mode='移动';
}
export function stepBattle(s,r,ls,info,dt){
  const living=()=>ls.flatMap(l=>l.units.filter(u=>u.hp>0));
  const actors=[...living(),...r.raiders.filter(u=>u.hp>0)],before=new Map(actors.map(u=>[u,{x:u.x,y:u.y,gait:u.gait||0,settle:u.settle||0}]));
  actors.forEach(u=>u.needsMove=false);
  setTraffic(r,actors);
  for(const l of ls){
    for(const u of l.units){
      if(u.hp<=0)continue;u.kind='infantry';u.cooldown=Math.max(0,u.cooldown-dt);u.think-=dt;u.moving=false;
      if(u.hp/u.max<.3)u.retreat=true;if(u.retreat&&u.hp/u.max>.85)u.retreat=false;
      if(u.retreat){const p=station(l,u.slot,r,true);travel(u,p.x,p.y,dt,53,r,SLOTS);u.mode='整备';continue;}
      if(u.think<=0){const candidates=r.raiders.filter(e=>e.hp>0&&dist(u,e)<(l.goal==='guard'?235:130)),enemy=candidates.find(e=>e.id===u.targetId)||nearest(u,candidates);u.targetId=enemy?.id??null;u.think=.22+(u.slot%5)*.067;}
      const enemy=r.raiders.find(e=>e.id===u.targetId&&e.hp>0);
      if(enemy){advance(s,u,enemy,l,r,dt,false);continue;}
      if(l.goal==='guard'||r.owned){u.firingTarget=null;const p=station(l,u.slot,r);travel(u,p.x,p.y,dt,42,r,SLOTS);u.mode=u.moving||u.turning?'移动':'驻守';continue;}
      const nests=r.nests.filter(n=>n.hp>0),nest=l.goal==='harass'?nests.at(-1):nests[0];
      if(nest){
        if(l.goal==='harass'&&!u.flanked){const p={x:552+(u.slot%3)*15,y:521+(u.slot%2)*8};if(u.x>540)u.flanked=true;else{travel(u,p.x,p.y,dt,56,r,SLOTS);u.mode='移动';continue;}}
        advance(s,u,nest,l,r,dt,true);
      }else{travel(u,604+(u.slot%4)*20,310+Math.floor(u.slot/4)*24,dt,46,r,SLOTS);u.mode='控制';}
    }
  }
  const units=living();
  for(const enemy of r.raiders){
    if(enemy.hp<=0)continue;enemy.kind='creature';const target=nearest(enemy,units.filter(u=>dist(u,enemy)<140));
    enemy.cooldown=Math.max(0,(enemy.cooldown||0)-dt);
    if(target){if(dist(enemy,target)>17)travel(enemy,target.x,target.y,dt,info.biome==='lava'?30:38,r,SLOTS);else{halt(enemy,dt);if(prepareWeapon(enemy,target,dt)&&!enemy.cooldown){target.hp-=2.5+info.difficulty*.4;target.hitAt=s.time;enemy.shotAt=s.time;enemy.cooldown=.8;r.effects.push({type:'organicHit',x:target.x,y:target.y-10,life:.28,total:.28});}}}
    else{travel(enemy,225+(enemy.id%3)*9,315+(enemy.id%5)*14,dt,32,r,SLOTS);if(dist(enemy,{x:155,y:345})<105&&!r.shield)r.hp=Math.max(0,r.hp-dt*2.8);}
  }
  for(const b of r.buildings.filter(b=>b.type==='tower'||b.type==='ion')){
    b.cooldown=Math.max(0,(b.cooldown||0)-dt);if(b.cooldown)continue;
    const p=SLOTS[b.slot],range=b.type==='ion'?360:260,target=nearest(p,r.raiders.filter(e=>e.hp>0&&dist(p,e)<range));
    if(target&&lineOfSight({...p,x:p.x+30},target,r,SLOTS,5)){
      launch(s,r,{...p,id:'tower-'+b.slot},target,b.type==='ion'?30+b.level*5:10+b.level*3,b.type==='ion'?'ion':'shell');b.cooldown=b.type==='ion'?1.1:.85;b.shotAt=s.time;b.aim=Math.atan2(target.x-p.x,p.y-target.y);
    }
  }
  for(const n of r.nests.filter(n=>n.hp>0)){
    n.cooldown=Math.max(0,(n.cooldown||0)-dt);const target=nearest(n,units.filter(u=>dist(n,u)<140));
    if(target&&!n.cooldown&&lineOfSight(target,n,r,SLOTS,57)){launch(s,r,n,target,4+info.difficulty,'acid');n.cooldown=1.7;}
  }
  stepProjectiles(s,r,dt,units);
  for(const u of units.filter(u=>u.hp<=0&&!u.deadRecorded)){u.deadRecorded=true;r.effects.push({type:'casualty',x:u.x,y:u.y,facing:u.facing,life:4,total:4});}
  for(const e of r.raiders.filter(e=>e.hp<=0))r.effects.push({type:'organicHit',x:e.x,y:e.y,life:.6,total:.6});
  separate([...units,...r.raiders.filter(e=>e.hp>0)],r,SLOTS,dt);
  for(const u of actors){
    const old=before.get(u),distance=Math.hypot(u.x-old.x,u.y-old.y);
    if(!u.needsMove||!Number.isFinite(u.progressX)||Math.hypot(u.x-u.progressX,u.y-u.progressY)>3){u.progressX=u.x;u.progressY=u.y;u.blockedTime=0;}
    else u.blockedTime=(u.blockedTime||0)+dt;
    // Resolve avoidance before choosing the walk frame. An attempted step that
    // was fully cancelled must not make a stationary soldier march in place.
    u.moving=distance>.03;u.settle=u.moving?.12:Math.max(0,old.settle-dt);
    u.gait=old.gait+(u.moving?distance:0)/(u.kind==='creature'?24:25)+(u.turning?(u.turnAmount||0)*.21:0);
    if(!u.moving&&!u.turning&&u.settle>0)u.gait+=(Math.round(u.gait*2)/2-u.gait)*Math.min(1,dt*16);
    if(u.mode==='移动'&&!u.moving&&!u.turning)u.mode='驻守';
  }
  r.raiders=r.raiders.filter(e=>e.hp>0);ls.forEach(summarize);
  if(!r.owned&&r.nests.every(n=>n.hp<=0)){
    const occupying=ls.filter(l=>l.goal!=='guard').flatMap(l=>l.units).filter(u=>!u.retreat&&dist(u,{x:640,y:340})<130);
    if(occupying.length)r.capture=Math.min(100,r.capture+dt*Math.min(10,occupying.length*.8));
  }
}
