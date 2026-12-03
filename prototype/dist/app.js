import {PLANETS,REGIONS,BUILDINGS,SKILLS,GOALS,SAVE_KEY,freshState,restore,save,tick,income,ownedCount,unlocked,regionInfo,visit,assign,build,cast,log} from './game.js';
import {Renderer} from './render.js';
import {Soundscape} from './audio.js';
const $=id=>document.getElementById(id);
let loaded=restore(),state=loaded.state,selectedBuilding=null,last=performance.now(),uiClock=0,saveClock=0,toastTimer,lastLogId=-1,treeSignature='',conquestSeen=state.conquests;
const renderer=new Renderer($('battlefield'),$('minimap'));
const audio=new Soundscape();
const format=n=>n>=10000?`${(n/1000).toFixed(1)}k`:Math.floor(n).toLocaleString('en-US');
const safe=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3400);}
function persist(){const ok=save(state);$('save-status').textContent=ok?'已自动保存':'存储不可用';if(!ok)toast('浏览器存储不可用；本次进度暂时仅保留在当前页面。');}
function changeRegion(id){if(!visit(state,id)){toast('先获得 4 块永久领地，建立星际航路。');return;}if($('world-dialog').open)$('world-dialog').close();selectedBuilding=null;$('building-inspector').hidden=true;$('conquest-banner').hidden=true;renderUI(true);persist();}
function nextRegion(){const next=REGIONS.find(r=>!state.regions[r.id].owned&&unlocked(state,r.planet));if(next)changeRegion(next.id);else toast('远日星系已完全征服！所有领地继续自动发展。');}
function tree(){
  const signature=state.view+Object.values(state.regions).map(r=>`${r.owned}:${r.level}`).join('|');if(signature===treeSignature)return;treeSignature=signature;
  $('world-tree').innerHTML=PLANETS.map(p=>{
    const count=REGIONS.filter(r=>r.planet===p.id&&state.regions[r.id].owned).length;
    return `<div class="planet-heading"><i class="planet-dot" style="background:${p.color}"></i><span>${p.name}</span><b>${count}/6</b></div>${p.continents.map((name,ci)=>`<div class="continent-heading">${name}</div>${REGIONS.filter(r=>r.planet===p.id&&r.continent===ci).map(r=>{const owned=state.regions[r.id].owned,locked=!unlocked(state,p.id);return `<button class="region-button ${state.view===r.id?'active':''} ${owned?'owned':''} ${locked?'locked':''}" data-region="${r.id}" ${state.view===r.id?'aria-current="location"':''}><span class="marker">${locked?'◇':owned?'⚑':'⌖'}</span>${r.name}<small>${locked?'未解锁':owned?`Lv.${state.regions[r.id].level}`:`难度 ${r.difficulty}`}</small></button>`;}).join('')}`).join('')}`;
  }).join('');
}
function renderLegions(){
  if(!$('legion-panel').children.length){$('legion-panel').innerHTML=state.legions.map(l=>`<article class="legion-card" data-legion="${l.id}" style="--legion:${l.color}"><header><div class="legion-emblem" style="background-position:${l.id*50}% 0"><b>${l.symbol}</b></div><div><h3>${l.name}</h3><div class="commander">${l.commander} · ${l.role}</div></div><span class="power" id="strength-${l.id}"></span></header><div class="bar"><i id="strength-bar-${l.id}"></i></div><div class="legion-target"><span id="legion-target-${l.id}"></span><span id="legion-supply-${l.id}"></span></div><div class="legion-state" id="legion-state-${l.id}"></div><div class="legion-actions">${Object.entries(GOALS).map(([g,name])=>`<button data-order="${g}" data-legion="${l.id}" aria-label="${l.name}${name}当前区域">${name}</button>`).join('')}</div></article>`).join('');}
  for(const l of state.legions){const card=$('legion-panel').children[l.id];card.classList.toggle('selected',state.selected===l.id);$('strength-'+l.id).textContent=Math.round(l.strength)+'%';$('strength-bar-'+l.id).style.width=l.strength+'%';$('legion-target-'+l.id).textContent=regionInfo(l.target).name;$('legion-supply-'+l.id).textContent=`补给 +${(l.supply*60).toFixed(0)}/分`;$('legion-state-'+l.id).textContent=l.status;for(const b of card.querySelectorAll('[data-order]'))b.classList.toggle('chosen',b.dataset.order===l.goal&&l.target===state.view);}
}
function renderSupply(){
  if($('supply-panel').hidden)return;
  const factories=Object.entries(state.regions).flatMap(([id,r])=>r.buildings.filter(b=>b.type==='barracks').map(b=>({id,b})));
  $('supply-panel').innerHTML=`<p class="supply-intro">先满足所属军团的请求，剩余产能自动分给其他军团。</p>${factories.map(({id,b})=>`<div class="supply-card"><h3>${regionInfo(id).name} · 工厂 Lv.${b.level}</h3><small>产能 ${((1.1+b.level*.28)*(state.surge>0?2:1)*60).toFixed(0)}/分 · ${state.legions[b.owner].name}优先</small>${state.legions.map(l=>`<div class="supply-row"><span style="color:${l.color}">${l.name}${l.id===b.owner?'<span class="priority-badge">优先</span>':''}</span><span>${(b.alloc[l.id]*60).toFixed(0)} / ${(l.request*60).toFixed(0)}</span></div>`).join('')}<small>实际供给 / 全军团请求（每分钟）</small></div>`).join('')}<p class="supply-intro">点击地图上的军需工厂，可更改归属。满编军团不请求补给，产能自动让给其他军团。</p>`;
}
function inspector(){
  const b=state.regions[state.view].buildings.find(b=>b.slot===selectedBuilding);
  if(!b){$('building-inspector').hidden=true;return;}
  $('building-inspector').hidden=false;
  $('building-inspector').innerHTML=`<header><strong>${BUILDINGS[b.type].name} <small>Lv.${b.level}</small></strong><button class="icon-button" id="close-inspector" aria-label="关闭建筑面板">×</button></header><div class="building-controls"><label>所属军团<select id="building-owner" aria-label="建筑所属军团">${state.legions.map(l=>`<option value="${l.id}" ${b.owner===l.id?'selected':''}>${l.name}</option>`).join('')}</select></label><label><input id="auto-upgrade" type="checkbox" ${b.auto?'checked':''}> 免费自动升级</label><span id="upgrade-countdown"></span></div><p>${BUILDINGS[b.type].description}</p>`;
  $('building-owner').onchange=e=>{b.owner=Number(e.target.value);log(state,`${BUILDINGS[b.type].name}归属改为${state.legions[b.owner].name}。`);persist();};
  $('auto-upgrade').onchange=e=>{b.auto=e.target.checked;persist();};
  $('close-inspector').onclick=()=>{selectedBuilding=null;$('building-inspector').hidden=true;};
}
function setupDock(){
  const icons={tower:'100% 0%',mine:'33.333% 0%',barracks:'66.667% 0%',ion:'0% 100%'};
  $('build-actions').innerHTML=['tower','mine','barracks','ion'].map(k=>`<button data-build="${k}" title="${BUILDINGS[k].description}"><span class="mini-icon" style="background-position:${icons[k]}"></span><strong>${BUILDINGS[k].name}</strong><small>${BUILDINGS[k].cost} 合金${BUILDINGS[k].crystal?` · ${BUILDINGS[k].crystal} 晶体`:''}</small></button>`).join('');
  $('skill-actions').innerHTML=Object.entries(SKILLS).map(([k,d])=>`<button data-skill="${k}" title="${d.description}"><span class="skill-art" style="background-position:${Object.keys(SKILLS).indexOf(k)*50}% 100%"></span><kbd>${d.key}</kbd><strong>${d.name}</strong><small id="skill-status-${k}">${d.cost} 能量</small><i class="cooldown-cover" id="skill-cooldown-${k}"></i></button>`).join('');
}
function renderUI(force=false){
  const info=regionInfo(state.view),r=state.regions[state.view],p=PLANETS.find(p=>p.id===info.planet),rates=income(state),count=ownedCount(state);
  $('ore').textContent=format(state.ore);$('crystal').textContent=format(state.crystal);$('ore-rate').textContent=`+${Math.round(rates.ore*60)}/分`;$('crystal-rate').textContent=`+${(rates.crystal*60).toFixed(1)}/分`;$('territory').textContent=`${count} / ${REGIONS.length}`;
  $('region-path').textContent=`${p.name} / ${p.continents[info.continent]}`;$('region-name').textContent=info.name;$('region-trait').textContent=info.trait;$('region-difficulty').textContent=`${'◆'.repeat(info.difficulty)}  难度 ${info.difficulty}`;
  $('region-badge').textContent=r.owned?`永久领地 · Lv.${r.level}`:'待征服区域';$('region-badge').classList.toggle('frontier',!r.owned);$('region-description').textContent=info.description;
  const alive=r.nests.filter(n=>n.hp>0).length,total=r.nests.reduce((v,n)=>v+n.max,0),hp=r.nests.reduce((v,n)=>v+n.hp,0),progress=r.owned?100:(1-hp/total)*80+r.capture*.2;
  $('region-objective').textContent=r.owned?'领地自动发展':alive?`清除巢穴 ${3-alive} / 3`:`建立控制 ${Math.floor(r.capture)}%`;$('capture-bar').style.width=progress+'%';$('coordinate').textContent=r.owned?'全军驻守':'协同远征';
  $('map-status').textContent=r.raiders.length?`${r.raiders.length} 只来袭生物 · 自动迎敌`:r.owned?'基地自动运行':state.legions.some(l=>l.target===state.view&&l.goal!=='guard')?'军团自主行动中':'前哨已部署 · 等待指挥';
  $('energy-value').textContent=`${Math.floor(state.energy)} / 100`;$('energy-bar').style.width=state.energy+'%';$('hero-level').textContent=`Lv.${state.level}`;
  $('pause-button').textContent=state.paused?'▶':'Ⅱ';$('pause-button').setAttribute('aria-label',state.paused?'继续模拟':'暂停模拟');$('pause-overlay').hidden=!state.paused;$('speed-button').textContent=state.speed+'×';
  $('automation-status').textContent=state.surge>0?`生产过载生效 · ${Math.ceil(state.surge)} 秒`:`${count} 片永久领地自动发展 · 建筑免费自动升级`;
  $('briefing-text').textContent=count===12?'远日星系已完全征服。你的领地正在持续发展。':state.conquests>0?`已建立 ${count} 片永久领地。继续向新的大陆与星球拓展。`:state.assigned?'军团正在执行任务。你可以使用英雄技能，或切换区域查看另一条战线。':'曙光港已自动运转。前往孢子林地，点击“协同远征”开始征服。';
  for(const [id,skill] of Object.entries(SKILLS)){const cool=state.cooldowns[id],button=document.querySelector(`[data-skill="${id}"]`);button.disabled=cool>0||state.energy<skill.cost;$('skill-status-'+id).textContent=cool>0?`冷却 ${Math.ceil(cool)} 秒`:`${skill.cost} 能量`;$('skill-cooldown-'+id).style.width=(cool/skill.cooldown*100)+'%';}
  for(const button of document.querySelectorAll('[data-build]')){const b=BUILDINGS[button.dataset.build];button.disabled=state.ore<b.cost||state.crystal<b.crystal||r.buildings.length>=9;}
  const selected=r.buildings.find(b=>b.slot===selectedBuilding);if(selected&&$('upgrade-countdown'))$('upgrade-countdown').textContent=selected.level>=5?'已达满级':selected.auto?`${Math.ceil(45+selected.level*10-selected.age)}秒后升级`:'升级已暂停';
  tree();renderLegions();renderSupply();
  if(lastLogId!==state.log[0]?.id||force){lastLogId=state.log[0]?.id;$('event-log').innerHTML=state.log.slice(0,12).map(l=>`<div class="log-item ${l.type}"><time>${Math.floor(l.time/60).toString().padStart(2,'0')}:${Math.floor(l.time%60).toString().padStart(2,'0')}</time>${safe(l.text)}</div>`).join('');}
  if(state.conquests>conquestSeen){conquestSeen=state.conquests;const entry=state.log.find(l=>l.type==='conquest');if(state.lastConquest===state.view){$('conquest-name').textContent=info.name;$('conquest-banner').hidden=false;}toast(entry?.text||'新的永久领地已建立');audio.effect('conquest');persist();}
}
function worldDialog(){
  $('planet-cards').innerHTML=PLANETS.map(p=>{const regions=REGIONS.filter(r=>r.planet===p.id),count=regions.filter(r=>state.regions[r.id].owned).length,open=unlocked(state,p.id);return `<article class="planet-card"><div class="planet-orb ${p.id}"></div><h3>${p.name}</h3><span class="planet-subtitle">${p.subtitle}</span><p>${p.trait}</p><small>2 块大陆 · 6 个定居点 · 已征服 ${count}/6</small><div class="atlas-regions">${p.continents.map((c,i)=>`<div class="continent-heading">${c}</div>${regions.filter(r=>r.continent===i).map(r=>`<button data-region="${r.id}" class="region-button ${state.regions[r.id].owned?'owned':''} ${state.view===r.id?'active':''}" ${open?'':'disabled'}><span class="marker">${state.regions[r.id].owned?'⚑':'⌖'}</span>${r.name}<small>${state.regions[r.id].owned?'永久领地':'难度 '+r.difficulty}</small></button>`).join('')}`).join('')}</div><button data-planet="${p.id}" ${open?'':'disabled'}>${open?'进入下一个区域':`获得 ${p.unlock} 块领地后开放`}</button></article>`;}).join('');$('world-dialog').showModal();
}
function fire(id){const error=cast(state,id);if(error)toast(error);else{toast(`${SKILLS[id].name}已启动`);audio.effect(id);persist();}renderUI();}
document.addEventListener('click',e=>{
  const region=e.target.closest('[data-region]');if(region){changeRegion(region.dataset.region);return;}
  const planet=e.target.closest('[data-planet]');if(planet){const regions=REGIONS.filter(r=>r.planet===planet.dataset.planet);changeRegion((regions.find(r=>!state.regions[r.id].owned)||regions[0]).id);$('world-dialog').close();return;}
  const order=e.target.closest('[data-order]');if(order){state.selected=Number(order.dataset.legion);audio.effect('order');assign(state,state.selected,order.dataset.order);toast(`${state.legions[state.selected].name}开始${GOALS[order.dataset.order]}${regionInfo(state.view).name}`);persist();renderUI();return;}
  const card=e.target.closest('.legion-card');if(card){state.selected=Number(card.dataset.legion);renderUI();return;}
  const construction=e.target.closest('[data-build]');if(construction){const error=build(state,construction.dataset.build);toast(error||`${BUILDINGS[construction.dataset.build].name}已建成，自动升级已开启`);if(!error)audio.effect('build');persist();renderUI();return;}
  const skill=e.target.closest('[data-skill]');if(skill){fire(skill.dataset.skill);return;}
  const close=e.target.closest('[data-close]');if(close)$(close.dataset.close).close();
});
$('battlefield').addEventListener('click',e=>{selectedBuilding=renderer.hit(e.clientX,e.clientY,state);inspector();});
$('coordinate').onclick=()=>{audio.effect('order');for(const l of state.legions)assign(state,l.id,state.regions[state.view].owned?'guard':['attack','guard','harass'][l.id]);toast(state.regions[state.view].owned?'三个军团已驻守此地':'猎隼进攻 · 磐石守卫 · 幽影骚扰');persist();renderUI();};
$('next-region').onclick=nextRegion;$('conquest-next').onclick=nextRegion;$('conquest-close').onclick=()=>$('conquest-banner').hidden=true;
$('world-button').onclick=worldDialog;$('atlas-button').onclick=worldDialog;$('minimap-button').onclick=worldDialog;$('help-button').onclick=()=>$('help-dialog').showModal();
function pause(){state.paused=!state.paused;renderUI();}
$('pause-button').onclick=pause;$('speed-button').onclick=()=>{state.speed=state.speed===4?1:state.speed*2;renderUI();};
function panel(key){for(const name of ['legion','supply','events']){$(name+'-panel').hidden=name!==key;$(name+'-tab').classList.toggle('active',name===key);$(name+'-tab').setAttribute('aria-selected',String(name===key));}renderSupply();}
$('legion-tab').onclick=()=>panel('legion');$('supply-tab').onclick=()=>panel('supply');$('events-tab').onclick=()=>panel('events');
$('music-volume').value=Math.round(audio.volume*100);$('music-volume-value').textContent=Math.round(audio.volume*100)+'%';$('sfx-toggle').checked=audio.effects;
$('music-button').onclick=async()=>{try{const enabled=await audio.toggleMusic();$('music-button').textContent=enabled?'♫ 配乐开':'♫ 配乐关';$('music-button').setAttribute('aria-pressed',String(enabled));$('music-button').setAttribute('aria-label',enabled?'关闭配乐':'开启配乐');toast(enabled?'配乐已开启 · 可在指挥指南中调整音量':'配乐已关闭');}catch(e){toast(e.message);}};
$('music-volume').oninput=e=>{audio.setVolume(Number(e.target.value)/100);$('music-volume-value').textContent=e.target.value+'%';};$('sfx-toggle').onchange=e=>audio.setEffects(e.target.checked);
$('reset-button').onclick=()=>$('reset-dialog').showModal();$('reset-confirm').onclick=()=>{state=freshState();selectedBuilding=null;conquestSeen=0;treeSignature='';lastLogId=-1;$('legion-panel').innerHTML='';for(const d of document.querySelectorAll('dialog'))d.close();$('conquest-banner').hidden=true;$('building-inspector').hidden=true;persist();renderUI(true);toast('新远征已开始');};
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;const key=e.key.toLowerCase();if(key===' '){e.preventDefault();pause();}if(['1','2','3'].includes(key)){state.selected=Number(key)-1;renderUI();}const skill=Object.keys(SKILLS).find(id=>SKILLS[id].key.toLowerCase()===key);if(skill)fire(skill);});
window.addEventListener('pagehide',persist);document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();last=performance.now();});
function frame(now){const real=Math.min(.2,(now-last)/1000);last=now;let remaining=real*state.speed;while(remaining>0){const step=Math.min(.1,remaining);tick(state,step);remaining-=step;}renderer.draw(state,selectedBuilding);uiClock+=real;saveClock+=real;if(uiClock>.18){renderUI();uiClock=0;}if(saveClock>4){persist();saveClock=0;}requestAnimationFrame(frame);}
setupDock();renderUI(true);requestAnimationFrame(frame);
if(loaded.warning)toast(loaded.warning);else if(loaded.offline>15)toast('欢迎回来，永久领地已为你积累离线收益。');
