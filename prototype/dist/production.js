import {soldier,UNIT_LIMIT,summarize} from './battle.js';
import {armyMembers,policy} from './strategy.js';
import {nearestOpen} from './terrain.js';
const cache=new WeakMap();
export function factories(r){let c=cache.get(r);if(!c||c.revision!==r.geometryRevision){c={revision:r.geometryRevision,items:r.buildings.filter(b=>b.type==='barracks')};cache.set(r,c);}return c.items;}
export function stepProduction(s,dt){
 const regions=new Set(s.legions.map(l=>l.target));
 for(const [id,r] of Object.entries(s.regions)){const fs=factories(r);if(!fs.length)continue;const local=s.legions.filter(l=>l.target===id),occupied=[...local.flatMap(armyMembers),...r.raiders,...(r.workers||[])];
  for(const b of fs){if(!b.job)continue;const l=s.legions[b.job.legionId];if(!l||l.target!==id){s.ore+=b.job.cost;b.job=null;continue;}b.job.remaining=Math.max(0,b.job.remaining-dt*(s.surge>0?2:1)*(1+s.tech.fabrication*.2));if(b.job.remaining>0)continue;
   const hero=b.job.kind==='hero';if(hero&&l.hero?.hp>0||!hero&&l.units.length>=UNIT_LIMIT){s.ore+=b.job.cost;b.job=null;continue;}
   const slot=hero?12:Array.from({length:UNIT_LIMIT},(_,i)=>i).find(i=>!l.units.some(u=>u.slot===i));const u=soldier(s,l,slot,1,hero),p=nearestOpen(r,u,b.x+65,b.y+52,occupied);if(!p){s.serial--;continue;}Object.assign(u,p,{facing:3,angle:Math.PI*3/4,born:s.time});if(hero)l.hero=u;else l.units.push(u);occupied.push(u);b.producedAt=s.time;b.job=null;r.effects.push({type:'deploy',x:p.x,y:p.y,life:.65,total:.65});summarize(l);
  }
  if(!regions.has(id))continue;
  for(const b of fs){if(b.job)continue;for(let offset=1;offset<=s.legions.length;offset++){const lid=((r.productionCursor??-1)+offset)%s.legions.length,l=s.legions[lid];if(l.target!==id)continue;const jobs=fs.filter(f=>f.job?.legionId===lid).map(f=>f.job),needHero=!(l.hero?.hp>0)&&!jobs.some(j=>j.kind==='hero'),missing=UNIT_LIMIT-l.units.length-jobs.filter(j=>j.kind==='infantry').length;if(!needHero&&missing<=0)continue;const kind=needHero?'hero':'infantry',cost=needHero?25:5;if(s.ore-cost<policy(l).reserve)continue;s.ore-=cost;const total=(needHero?12:5)/(1+(b.level-1)*.12);b.job={legionId:lid,kind,cost,total,remaining:total};r.productionCursor=lid;r.productionHistory??=[];r.productionHistory.push(lid);r.productionHistory=r.productionHistory.slice(-60);break;}}
 }
}
