import {turnToward,halt} from './terrain.js';
export const MUZZLES=[[2,-21],[8,-18],[12,-13],[10,-10],[3,-9],[-8,-10],[-12,-14],[-8,-20]];
export function prepareWeapon(actor,target,dt){
  halt(actor,dt);
  const error=turnToward(actor,Math.atan2(target.x-actor.x,actor.y-target.y),dt,5.6);
  if(error>.16||actor.speed>2){actor.aimTime=0;return false;}
  actor.aimTime=(actor.aimTime||0)+dt;
  return actor.aimTime>.18;
}
export function launch(s,r,source,target,damage,kind='rifle',options={}){
  const offset=kind==='rifle'?MUZZLES[source.facing??2]:[0,kind==='acid'?-22:-27];
  const x=source.x+offset[0],y=source.y+offset[1],tx=target.x,ty=target.y-(options.nest?14:10);
  const distance=Math.hypot(tx-x,ty-y),duration=distance/(kind==='rifle'?640:kind==='acid'?190:kind==='shell'?290:430);
  r.projectiles??=[];
  r.projectiles.push({id:++s.serial,kind,x,y,tx,ty,age:0,duration:Math.max(.08,duration),damage,targetId:target.id,nestIndex:options.nest?r.nests.indexOf(target):-1,sourceId:source.id});
  source.shotAt=s.time;source.shotX=tx;source.shotY=ty;source.burstSerial=(source.burstSerial||0)+1;
  r.effects.push({type:'muzzle',x,y,angle:Math.atan2(ty-y,tx-x),life:.12,total:.12,kind});
}
export function stepProjectiles(s,r,dt,units){
  r.projectiles??=[];
  for(const p of r.projectiles){
    p.age+=dt;if(p.age<p.duration||p.hit)continue;p.hit=true;
    const target=p.nestIndex>=0?r.nests[p.nestIndex]:[...r.raiders,...units].find(u=>u.id===p.targetId);
    if(target&&target.hp>0){target.hp=Math.max(0,target.hp-p.damage);target.hitAt=s.time;}
    const type=p.kind==='acid'?'acidHit':p.kind==='shell'?'explosion':p.kind==='ion'?'ionHit':p.nestIndex>=0?'organicHit':'impact';
    r.effects.push({type,x:p.tx,y:p.ty,life:type==='explosion'?.65:.36,total:type==='explosion'?.65:.36,seed:p.id});
  }
  r.projectiles=r.projectiles.filter(p=>!p.hit);
}
