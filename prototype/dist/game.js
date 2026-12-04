import {SLOTS,NESTS} from './terrain.js';
import {normalizeArmies,deploy,reinforce,healLegion,stepBattle} from './battle.js';
export {SLOTS,NESTS} from './terrain.js';
export const SAVE_KEY = 'lazy-starcraft-v1';
export const PLANETS = [
  { id: 'verdant', name: '青岚 IV', subtitle: '森林海洋行星', color: '#78e6bb', unlock: 0, trait: '丰饶生态 · 自动采矿 +20%', continents: ['翡翠海岸', '雾隐高原'] },
  { id: 'ember', name: '烬沙 II', subtitle: '火山荒漠行星', color: '#f4b06b', unlock: 4, trait: '古代矿藏 · 晶体收益 +50%', continents: ['赤铜盆地', '黑曜裂谷'] }
];
const names = [['曙光港', '孢子林地', '翡翠滩头', '雾原哨站', '巨木圣所', '风暴之眼'], ['余烬登陆场', '赤铜矿脉', '熔岩兽巢', '黑曜前哨', '遗忘熔炉', '裂谷之心']];
const traits = [['稳定殖民地', '孢子兽群', '潮汐甲壳兽', '迷雾猎手', '古树守卫', '雷暴兽王'], ['游荡沙兽', '富晶矿区', '熔岩甲虫', '黑曜巨蝎', '古代机械', '裂谷巨兽']];
export const REGIONS = PLANETS.flatMap((p, pi) => names[pi].map((name, i) => ({
  id: `${p.id}-${i}`, name, planet: p.id, continent: Math.floor(i / 3), index: i,
  difficulty: pi * 2 + Math.floor(i / 2) + 1, trait: traits[pi][i],
  biome: pi ? ['dune', 'dune', 'lava', 'basalt', 'basalt', 'lava'][i] : ['forest', 'forest', 'coast', 'mist', 'forest', 'mist'][i],
  color: p.color, reward: 90 + i * 25 + pi * 60, crystal: Math.round((18 + i * 5) * (pi ? 1.5 : 1)),
  description: pi ? ['散落的硅砂兽正穿越赤色荒原。', '这里的矿脉蕴藏着大量星辉晶体。', '高温甲虫守护着深处的熔岩结晶。', '巨蝎潜伏在黑曜岩柱之间。', '沉睡的机器仍在执行古老的守护协议。', '巨兽盘踞裂谷，准备一次协同远征。'][i] : ['你的第一块永久领地。生产和防御已自动运转。', '小型孢子兽在林间游荡，适合第一次军团远征。', '潮汐带来甲壳兽群，也露出了珍贵矿脉。', '浓雾遮蔽了猎手。骚扰军团能为进攻创造机会。', '古树根系深处藏着充满能量的种子。', '强大的雷暴生物占据高原中心。配合英雄技能突破。'][i]
})));
export const BUILDINGS = {
  core: { name: '指挥中心', cost: 0, crystal: 0, description: '固定 6 名工人 · 自动修复基地' },
  mine: { name: '采矿站', cost: 40, crystal: 0, description: '自动开采 · 持续增加合金产出' },
  barracks: { name: '兵营', cost: 55, crystal: 0, description: '自动训练增援；所属军团优先，剩余产能共享' },
  tower: { name: '哨戒塔', cost: 25, crystal: 0, description: '自动迎敌 · 免费自动升级' },
  ion: { name: '离子塔', cost: 110, crystal: 30, description: '强力区域防御 · 消耗合金与晶体' }
};
export const SKILLS = {
  strike: {name:'轨道打击', cost:40, cooldown:24, key:'Q', description:'对当前区域所有巢穴造成 100 伤害，清除游荡兽群。'},
  shield: {name:'庇护力场', cost:25, cooldown:18, key:'E', description:'修复当前基地与驻地军团，并提供 15 秒护盾。'},
  surge: {name:'生产过载', cost:30, cooldown:30, key:'R', description:'全境产出翻倍，军团火力提升 50%，持续 20 秒。'}
};
export const GOALS = {attack:'进攻', guard:'守卫', harass:'骚扰'};
const clamp = (v,a,b) => Math.min(b,Math.max(a,v));
export const regionInfo = id => REGIONS.find(r=>r.id===id);
export const ownedCount = s => Object.values(s.regions).filter(r=>r.owned).length;
export const unlocked = (s,p) => ownedCount(s) >= PLANETS.find(x=>x.id===p).unlock;
export function log(s,text,type='info') { s.log.unshift({id:++s.serial,text,type,time:s.time}); s.log=s.log.slice(0,40); }
function building(type,slot,owner=0) { return {type,slot,owner,level:1,age:0,auto:true,alloc:[0,0,0]}; }
export function freshState() {
  const s={version:1,time:0,ore:200,crystal:45,energy:100,xp:0,level:1,view:'verdant-0',selected:0,speed:1,paused:false,serial:0,log:[],cooldowns:{strike:0,shield:0,surge:0},surge:0,conquests:0,skillsUsed:0,built:0,assigned:0,savedAt:Date.now(),regions:{},legions:[]};
  for(const info of REGIONS) {
    const home=info.id==='verdant-0';
    s.regions[info.id]={owned:home,visited:home,level:1,development:0,hp:800,shield:0,capture:home?100:0,raid:home?28:32,raiders:[],nests:NESTS.map((p,i)=>({...p,hp:home?0:100+info.difficulty*45+i*15,max:100+info.difficulty*45+i*15})),buildings:home?[building('core',0),building('mine',1),building('barracks',2),building('tower',3,1)]:[building('core',0)],effects:[]};
  }
  s.legions=[
    {id:0,name:'猎隼军团',commander:'伊岚',role:'突击',symbol:'Ⅰ',color:'#7ee9c1',strength:90,goal:'guard',target:'verdant-0',x:230,y:290,status:'守卫巡逻',request:0,supply:0,recovering:false,shots:0},
    {id:1,name:'磐石军团',commander:'诺瓦',role:'防御',symbol:'Ⅱ',color:'#f5c67a',strength:100,goal:'guard',target:'verdant-0',x:240,y:390,status:'守卫巡逻',request:0,supply:0,recovering:false,shots:0},
    {id:2,name:'幽影军团',commander:'赛恩',role:'游击',symbol:'Ⅲ',color:'#b6a1ff',strength:85,goal:'guard',target:'verdant-0',x:200,y:450,status:'守卫巡逻',request:0,supply:0,recovering:false,shots:0}
  ];
  log(s,'曙光港已建立。6 名工人自动采矿，兵营开始自动训练增援。','success');
  normalizeArmies(s);return s;
}
export function income(s) {
  let ore=0,crystal=0;
  for(const info of REGIONS) {
    const r=s.regions[info.id]; if(!r.owned) continue;
    ore += (0.3+r.level*0.09+r.buildings.filter(b=>b.type==='mine').reduce((n,b)=>n+0.35+b.level*0.12,0))*(info.planet==='verdant'?1.2:1);
    crystal += (0.025+r.level*0.008)*(info.planet==='ember'?1.5:1);
  }
  const mult=s.surge>0?2:1;
  return {ore:ore*mult, crystal:crystal*mult};
}
export function visit(s,id) {
  const info=regionInfo(id); if(!info || !unlocked(s,info.planet)) return false;
  s.view=id; s.regions[id].visited=true; return true;
}
export function assign(s,legionId,goal,target=s.view) {
  const l=s.legions[legionId]; if(!l || !GOALS[goal] || !regionInfo(target) || !unlocked(s,regionInfo(target).planet)) return false;
  if(l.target!==target)deploy(s,l);
  if(l.goal!==goal)for(const u of l.units){u.flanked=false;u.think=0;}
  l.goal=goal;l.target=target;l.recovering=l.strength<25;l.status='接收任务';s.regions[target].visited=true;s.assigned++;
  log(s,`${l.name} · ${GOALS[goal]}${regionInfo(target).name}`); return true;
}
export function build(s,type) {
  const def=BUILDINGS[type], r=s.regions[s.view];
  if(!def || type==='core') return '无法建造该设施';
  if(r.buildings.length>=SLOTS.length) return '当前基地的建设位置已用满';
  if(s.ore<def.cost || s.crystal<def.crystal) return '资源不足，自动生产会持续补充';
  const slot=SLOTS.findIndex((_,i)=>!r.buildings.some(b=>b.slot===i));
  r.buildings.push(building(type,slot,s.selected));s.ore-=def.cost;s.crystal-=def.crystal;s.built++;
  log(s,`${regionInfo(s.view).name}建成${def.name}，归属${s.legions[s.selected].name}。`,'success');return null;
}
export function cast(s,id) {
  const def=SKILLS[id],r=s.regions[s.view];
  if(!def)return '未知技能';
  if(s.cooldowns[id]>0)return '技能正在冷却';
  if(s.energy<def.cost)return '指挥能量不足';
  if(id==='strike' && r.owned && !r.raiders.length)return '当前区域没有可打击的敌人';
  s.energy-=def.cost;s.cooldowns[id]=def.cooldown;s.skillsUsed++;
  if(id==='strike') {r.nests.forEach(n=>n.hp=Math.max(0,n.hp-100));r.raiders=[];r.effects.push({type:'strike',life:1.3,x:730,y:330});}
  if(id==='shield') {r.hp=800;r.shield=15;s.legions.filter(l=>l.target===s.view).forEach(l=>healLegion(l,.4));r.effects.push({type:'shield',life:1.4,x:155,y:345});}
  if(id==='surge')s.surge=20;
  log(s,`${def.name}已启动${id==='surge'?' · 全境生效':` · ${regionInfo(s.view).name}`}`,'skill');return null;
}
export function supply(s,dt) {
  for(const l of s.legions) {
    const localDamage=l.units.filter(u=>Math.hypot(u.x-238,u.y-365)<150).reduce((n,u)=>n+1-u.hp/u.max,0);
    const hasBarracks=s.regions[l.target].buildings.some(b=>b.type==='barracks');
    const missing=hasBarracks?Math.max(0,12-l.units.length-(l.reserve||0)):0;
    l.request=Math.min(l.goal==='guard'?.7:1.2,(localDamage+missing)/12*100/dt);l.supply=0;
  }
  for(const r of Object.values(s.regions)) {
    const active=r.owned||s.legions.some(l=>s.regions[l.target]===r);
    for(const b of r.buildings) {
      b.alloc=[0,0,0];if(b.type!=='barracks'||!active)continue;
      let capacity=(1.1+b.level*.28)*(s.surge>0?2:1);
      const owner=s.legions[b.owner];
      const want=l=>Math.max(0,l.request-l.supply);
      const first=Math.min(capacity,want(owner));b.alloc[owner.id]=first;owner.supply+=first;capacity-=first;
      const others=s.legions.filter(l=>l.id!==b.owner),total=others.reduce((n,l)=>n+want(l),0);
      for(const l of others){const amount=total?Math.min(want(l),capacity*want(l)/total):0;b.alloc[l.id]+=amount;l.supply+=amount;}
    }
  }
  for(const l of s.legions)reinforce(s,l,l.supply*dt,dt);
}
function capture(s,id) {
  const r=s.regions[id],info=regionInfo(id);s.lastConquest=id;r.owned=true;r.capture=100;r.hp=800;r.raiders=[];r.raid=55;s.conquests++;s.ore+=info.reward;s.crystal+=info.crystal;s.xp+=80+info.difficulty*20;
  if(!r.buildings.some(b=>b.type==='mine')){const slot=SLOTS.findIndex((_,i)=>!r.buildings.some(b=>b.slot===i));if(slot>=0)r.buildings.push(building('mine',slot));}
  log(s,`${info.name}已成为永久领地！+${info.reward} 合金 · +${info.crystal} 晶体。自动发展已开启。`,'conquest');
  r.effects.push({type:'capture',life:3,x:480,y:280});
  for(const l of s.legions.filter(l=>l.target===id)){l.goal='guard';l.status='领地已稳固';}
  if(ownedCount(s)===4)log(s,'星际航路已建立：烬沙 II 开放远征。','conquest');
}
export function tick(s,dt) {
  if(s.paused || dt<=0)return;
  dt=Math.min(dt,0.25);s.time+=dt;s.energy=clamp(s.energy+dt*.8,0,100);s.surge=Math.max(0,s.surge-dt);
  for(const key in s.cooldowns)s.cooldowns[key]=Math.max(0,s.cooldowns[key]-dt);
  const rates=income(s);s.ore+=rates.ore*dt;s.crystal+=rates.crystal*dt;
  supply(s,dt);
  for(const info of REGIONS) {
    const r=s.regions[info.id],ls=s.legions.filter(l=>l.target===info.id);
    r.shield=Math.max(0,r.shield-dt);r.hp=Math.min(800,r.hp+dt*(r.shield>0?20:2.5));
    r.effects=r.effects.filter(e=>(e.life-=dt)>0);
    if(r.owned) {r.development+=dt;if(r.development>=65 && r.level<5){r.development-=65;r.level++;log(s,`${info.name}自动发展至 Lv.${r.level}，领地产出提高。`,'success');}}
    for(const b of r.buildings) {
      if(b.auto && (r.owned||ls.length) && b.level<5){b.age+=dt;if(b.age>=45+b.level*10){b.age=0;b.level++;log(s,`${info.name} · ${BUILDINGS[b.type].name}自动升级至 Lv.${b.level}。`,'upgrade');}}
    }
    if(!r.visited&&!r.owned&&!ls.length)continue;
    const harass=ls.some(l=>l.goal==='harass'&&!l.recovering);
    r.raid-=dt*(harass?.5:1);
    if(r.raid<=0 && (r.owned||r.nests.some(n=>n.hp>0))) {
      r.raid=r.owned?55:Math.max(20,38-info.difficulty*2);
      const n=r.nests.find(n=>n.hp>0)||NESTS[(Math.floor(s.time)%3)];
      const count=r.owned?2:2+Math.floor(info.difficulty/2);
      for(let i=0;i<count;i++)r.raiders.push({id:++s.serial,x:n.x+i*16,y:n.y+i*12,hp:30+info.difficulty*9,max:30+info.difficulty*9,shot:0});
    }
    stepBattle(s,r,ls,info,dt);
    if(r.hp<=0){r.hp=300;r.shield=20;r.raiders=[];log(s,`${info.name} · 应急护盾`,'warning');}
    if(!r.owned&&r.capture>=100)capture(s,info.id);
  }
  const level=1+Math.floor(s.xp/160);if(level>s.level){s.level=level;s.energy=100;log(s,`指挥官晋升至 Lv.${level}，指挥能量已补满。`,'success');}
}
export function save(s) {try{s.savedAt=Date.now();localStorage.setItem(SAVE_KEY,JSON.stringify(s));return true;}catch{return false;}}
export function restore() {
  try {
    const raw=localStorage.getItem(SAVE_KEY);if(!raw)return {state:freshState(),offline:0};
    const s=JSON.parse(raw);
    if(s.version!==1||!s.regions||!REGIONS.every(r=>s.regions[r.id])||!Array.isArray(s.legions)||s.legions.length!==3||!Number.isFinite(s.ore)||!Number.isFinite(s.crystal))throw Error('invalid');
    const offline=Math.min(8*3600,Math.max(0,(Date.now()-s.savedAt)/1000));s.speed=[1,2,4].includes(s.speed)?s.speed:1;s.paused=false;
    if(offline>15){
      // Offline progress is economic only: no unattended battle losses.
      const rates=income({...s,surge:0});s.ore+=rates.ore*offline;s.crystal+=rates.crystal*offline;
      for(const r of Object.values(s.regions))if(r.owned){r.level=Math.min(5,r.level+Math.floor(offline/65));for(const b of r.buildings)if(b.auto)b.level=Math.min(5,b.level+Math.floor(offline/75));}
      for(const key in s.cooldowns)s.cooldowns[key]=Math.max(0,s.cooldowns[key]-offline);s.energy=Math.min(100,s.energy+offline*.8);s.surge=0;
      log(s,`离线领地收益：+${Math.floor(rates.ore*offline)} 合金，+${Math.floor(rates.crystal*offline)} 晶体。`,'success');
    }
    normalizeArmies(s);return {state:s,offline};
  } catch {return {state:freshState(),offline:0,warning:'旧存档无法读取，已建立新远征。'};}
}
