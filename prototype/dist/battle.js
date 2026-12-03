import {travel,lineOfSight,separate,SLOTS} from './terrain.js';
export const UNIT_LIMIT=12;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const nearest=(from,items)=>items.reduce((best,item)=>!best||dist(from,item)<dist(from,best)?item:best,null);
const rally=(l,i)=>({x:223+(i%4)*17,y:315+l.id*38+Math.floor(i/4)*17});
function soldier(s,l,i,hp=1){const max=l.id===1?55:l.id===2?32:40,p=rally(l,i);return {id:++s.serial,slot:i,...p,hp:max*hp,max,facing:2,moving:false,retreat:false,cooldown:(i%5)*.17,think:i*.037,mode:'驻守',shotAt:-10,flanked:false};}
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
  if(l.units.length<UNIT_LIMIT&&l.reserve>=1){const slot=Array.from({length:UNIT_LIMIT},(_,i)=>i).find(i=>!l.units.some(u=>u.slot===i));l.units.push(soldier(s,l,slot));l.reserve-=1;}
  for(const u of l.units)if(u.retreat&&dist(u,rally(l,u.slot))<24)u.hp=Math.min(u.max,u.hp+dt*2.5);
  summarize(l);
}
export function healLegion(l,fraction){for(const u of l.units)u.hp=Math.min(u.max,u.hp+u.max*fraction);summarize(l);}
function aim(u,target){u.facing=(Math.round(Math.atan2(target.x-u.x,u.y-target.y)/(Math.PI/4))+8)%8;}
function shoot(s,l,u,target,isNest){
  aim(u,target);u.moving=false;u.mode='交战';
  if(u.cooldown>0)return;
  const damage=(isNest?(l.goal==='harass'?.68:1.05):(l.id===1?3.5:2.4))*(s.surge>0?1.5:1);
  target.hp=Math.max(0,target.hp-damage);u.cooldown=(l.id===1?.95:1.2)+(u.slot%3)*.08;u.shotAt=s.time;u.shotX=target.x;u.shotY=target.y;
}
function advance(s,u,target,l,r,dt,isNest){
  const range=l.id===1?96:l.id===2?112:104,preferred=range*(.7+((u.slot*7)%11)/11*.24);
  if(dist(u,target)<=preferred+4&&lineOfSight(u,target,r,SLOTS,isNest?57:5)){shoot(s,l,u,target,isNest);return;}
  // Each soldier chooses an independent firing position. The legion has no moving body.
  const angle=isNest?Math.PI+(((u.slot*7)%12)-5.5)*.135:Math.atan2(u.y-target.y,u.x-target.x)+(u.slot%3-1)*.15;
  const point={x:target.x+Math.cos(angle)*preferred,y:target.y+Math.sin(angle)*preferred};
  travel(u,point.x,point.y,dt,(l.id===2?56:46)*(1+(u.slot%4-1.5)*.045),r,SLOTS);u.mode='移动';
}
export function stepBattle(s,r,ls,info,dt){
  const living=()=>ls.flatMap(l=>l.units.filter(u=>u.hp>0));
  for(const l of ls){
    for(const u of l.units){
      if(u.hp<=0)continue;u.cooldown=Math.max(0,u.cooldown-dt);u.think-=dt;u.moving=false;
      if(u.hp/u.max<.3)u.retreat=true;if(u.retreat&&u.hp/u.max>.85)u.retreat=false;
      if(u.retreat){const p=rally(l,u.slot);travel(u,p.x,p.y,dt,53,r,SLOTS);u.mode='整备';continue;}
      if(u.think<=0){const enemy=nearest(u,r.raiders.filter(e=>e.hp>0&&dist(u,e)<(l.goal==='guard'?235:130)));u.targetId=enemy?.id??null;u.think=.22+(u.slot%5)*.067;}
      const enemy=r.raiders.find(e=>e.id===u.targetId&&e.hp>0);
      if(enemy){advance(s,u,enemy,l,r,dt,false);continue;}
      if(l.goal==='guard'||r.owned){const p={x:250+(u.slot%4)*20,y:274+l.id*43+Math.floor(u.slot/4)*22};travel(u,p.x,p.y,dt,42,r,SLOTS);u.mode=u.moving?'移动':'驻守';continue;}
      const nests=r.nests.filter(n=>n.hp>0),nest=l.goal==='harass'?nests.at(-1):nests[0];
      if(nest){
        if(l.goal==='harass'&&!u.flanked){const p={x:552+(u.slot%3)*15,y:521+(u.slot%2)*8};if(u.x>540)u.flanked=true;else{travel(u,p.x,p.y,dt,56,r,SLOTS);u.mode='移动';continue;}}
        advance(s,u,nest,l,r,dt,true);
      }else{travel(u,604+(u.slot%4)*20,310+Math.floor(u.slot/4)*24,dt,46,r,SLOTS);u.mode='控制';}
    }
  }
  const units=living();
  for(const enemy of r.raiders){
    if(enemy.hp<=0)continue;const target=nearest(enemy,units.filter(u=>dist(u,enemy)<140));
    enemy.cooldown=Math.max(0,(enemy.cooldown||0)-dt);
    if(target){if(dist(enemy,target)>17)travel(enemy,target.x,target.y,dt,info.biome==='lava'?30:38,r,SLOTS);else{enemy.moving=false;aim(enemy,target);if(!enemy.cooldown){target.hp-=2.5+info.difficulty*.4;enemy.cooldown=.8;}}}
    else{travel(enemy,225+(enemy.id%3)*9,315+(enemy.id%5)*14,dt,32,r,SLOTS);if(dist(enemy,{x:155,y:345})<105&&!r.shield)r.hp=Math.max(0,r.hp-dt*2.8);}
    for(const b of r.buildings.filter(b=>b.type==='tower'||b.type==='ion')){const p=SLOTS[b.slot],range=b.type==='ion'?420:280;if(dist(enemy,p)<range&&lineOfSight({...p,x:p.x+30},enemy,r,SLOTS,5)){enemy.hp-=dt*(b.type==='ion'?22+b.level*5:10+b.level*3);enemy.shot=s.time;}}
  }
  for(const n of r.nests.filter(n=>n.hp>0)){
    n.cooldown=Math.max(0,(n.cooldown||0)-dt);const target=nearest(n,units.filter(u=>dist(n,u)<140));
    if(target&&!n.cooldown&&lineOfSight(target,n,r,SLOTS,57)){target.hp-=4+info.difficulty;n.cooldown=1.7;n.shotAt=s.time;n.shotX=target.x;n.shotY=target.y;}
  }
  separate([...units,...r.raiders.filter(e=>e.hp>0)],r,SLOTS,dt);
  r.raiders=r.raiders.filter(e=>e.hp>0);ls.forEach(summarize);
  if(!r.owned&&r.nests.every(n=>n.hp<=0)){
    const occupying=ls.filter(l=>l.goal!=='guard').flatMap(l=>l.units).filter(u=>!u.retreat&&dist(u,{x:640,y:340})<130);
    if(occupying.length)r.capture=Math.min(100,r.capture+dt*Math.min(10,occupying.length*.8));
  }
}
