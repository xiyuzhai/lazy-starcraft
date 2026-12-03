import {PLANETS,REGIONS,BUILDINGS,SKILLS,GOALS,freshState,restore,save,tick,income,ownedCount,unlocked,regionInfo,visit,assign,build,cast} from './game.js';
import {Renderer} from './render.js';
import {Soundscape} from './audio.js';
const $=id=>document.getElementById(id),safe=text=>String(text).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const loaded=restore();let state=loaded.state,selectedBuilding=null,last=performance.now(),uiClock=0,saveClock=0,toastTimer,conquestSeen=state.conquests,unitIcon='';
const renderer=new Renderer($('battlefield'),$('minimap')),audio=new Soundscape();
const format=n=>n>=10000?`${(n/1000).toFixed(1)}k`:Math.floor(n).toLocaleString('en-US');
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2300);}
function persist(){if(!save(state))toast('无法保存进度');}
function changeRegion(id){if(!visit(state,id)){toast('需要 4 块领地');return;}$('world-dialog').close();selectedBuilding=null;renderSelection(true);renderUI();persist();}
function nextRegion(){const next=REGIONS.find(r=>!state.regions[r.id].owned&&unlocked(state,r.planet));if(next)changeRegion(next.id);}
function selectLegion(id){state.selected=id;selectedBuilding=null;renderSelection(true);renderUI();}
function renderSelection(rebuild=false){
  const l=state.legions[state.selected],r=state.regions[state.view],b=r.buildings.find(b=>b.slot===selectedBuilding);
  if(!$('legion-groups').children.length)$('legion-groups').innerHTML=state.legions.map(a=>`<button data-legion="${a.id}" aria-label="${a.name}">${a.symbol}<small></small><i></i></button>`).join('');
  for(const a of state.legions){const button=$('legion-groups').children[a.id],active=a.id===state.selected&&!b;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.title=`${a.name} · ${regionInfo(a.target).name} · ${GOALS[a.goal]}`;button.querySelector('small').textContent=a.units.length;const bar=button.querySelector('i');bar.style.width=a.strength+'%';bar.style.background=a.color;}
  $('unit-roster').hidden=!!b;$('building-controls').hidden=!b;
  if(b){$('selection-info').innerHTML=`<b>${BUILDINGS[b.type].name}</b><span>Lv.${b.level}</span>`;
    if(rebuild){$('building-controls').innerHTML=`<select id="building-owner" aria-label="建筑所属军团">${state.legions.map(a=>`<option value="${a.id}" ${a.id===b.owner?'selected':''}>${a.name}</option>`).join('')}</select><label><input id="auto-upgrade" type="checkbox" ${b.auto?'checked':''}>自动升级</label>`;$('building-owner').onchange=e=>{b.owner=Number(e.target.value);persist();};$('auto-upgrade').onchange=e=>{b.auto=e.target.checked;persist();};}
  }else{
    $('selection-info').innerHTML=`<b>${l.name}</b><span title="${regionInfo(l.target).name}">${l.target===state.view?l.status:regionInfo(l.target).name} · ${l.units.length}/12</span>`;
    $('unit-roster').innerHTML=Array.from({length:12},(_,i)=>{const u=l.units.find(u=>u.slot===i);return `<span class="soldier ${u?'':'empty'} ${u?.retreat?'retreat':''}" title="${u?`${u.mode} · ${Math.ceil(u.hp)}/${u.max}`:'等待补充'}">${unitIcon?`<img alt="" src="${unitIcon}">`:''}<i style="width:${u?u.hp/u.max*100:0}%"></i></span>`;}).join('');
  }
  for(const button of document.querySelectorAll('[data-order]')){const active=l.goal===button.dataset.order&&l.target===state.view;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));button.title=`${l.name} · ${GOALS[button.dataset.order]}${regionInfo(state.view).name}`;}
}
function renderSupply(){
  if(!$('supply-dialog').open)return;
  $('supply-content').innerHTML=`<table><thead><tr><th>军团</th><th>兵力</th><th>请求 / 分</th><th>供应 / 分</th></tr></thead><tbody>${state.legions.map(l=>`<tr><td>${l.name}</td><td>${l.units.length}/12</td><td>${(l.request*60).toFixed(1)}</td><td>${(l.supply*60).toFixed(1)}</td></tr>`).join('')}</tbody></table>${Object.entries(state.regions).flatMap(([id,r])=>r.buildings.filter(b=>b.type==='barracks').map(b=>`<article class="supply-factory">${regionInfo(id).name} · Lv.${b.level}<div><span>优先：${state.legions[b.owner].name}</span><span>${b.alloc.map((n,i)=>`${state.legions[i].symbol} ${(n*60).toFixed(0)}`).join('　')}</span></div></article>`)).join('')}`;
}
function renderUI(){
  const info=regionInfo(state.view),r=state.regions[state.view],rates=income(state);
  $('region-name').textContent=info.name;$('region-name').title=PLANETS.find(p=>p.id===info.planet).name+' / '+info.trait;
  $('ore').textContent=format(state.ore);$('crystal').textContent=format(state.crystal);$('ore-resource').title=`合金 · +${Math.round(rates.ore*60)}/分`;$('crystal-resource').title=`晶体 · +${(rates.crystal*60).toFixed(1)}/分`;
  const alive=r.nests.filter(n=>n.hp>0).length,total=r.nests.reduce((n,a)=>n+a.max,0),hp=r.nests.reduce((n,a)=>n+a.hp,0);
  $('objective').hidden=r.owned;$('objective-value').textContent=alive?`巢穴 ${3-alive}/3`:`占领 ${Math.floor(r.capture)}%`;$('capture-bar').style.width=((1-hp/total)*80+r.capture*.2)+'%';
  $('energy-value').textContent=Math.floor(state.energy);$('energy-bar').style.width=state.energy+'%';$('hero-level').textContent=state.level;
  $('pause-button').textContent=state.paused?'▶':'Ⅱ';$('pause-button').setAttribute('aria-label',state.paused?'继续':'暂停');$('pause-overlay').hidden=!state.paused;$('speed-button').textContent=state.speed+'×';
  $('next-region').disabled=!REGIONS.some(r=>!state.regions[r.id].owned&&unlocked(state,r.planet));
  for(const [id,skill] of Object.entries(SKILLS)){const cool=state.cooldowns[id],button=document.querySelector(`[data-skill="${id}"]`);button.disabled=cool>0||state.energy<skill.cost;$('skill-number-'+id).textContent=Math.ceil(cool||skill.cost);$('skill-cooldown-'+id).style.transform=`scaleY(${cool/skill.cooldown})`;}
  for(const button of document.querySelectorAll('[data-build]')){const b=BUILDINGS[button.dataset.build];button.disabled=state.ore<b.cost||state.crystal<b.crystal||r.buildings.length>=9;}
  renderSelection();renderSupply();
  if(state.conquests>conquestSeen){conquestSeen=state.conquests;toast(`已征服 · ${regionInfo(state.lastConquest).name}`);audio.effect('conquest');persist();}
}
function worldDialog(){
  $('world-count').textContent=`${ownedCount(state)} / ${REGIONS.length}`;
  $('planet-cards').innerHTML=PLANETS.map(p=>{const regions=REGIONS.filter(r=>r.planet===p.id),open=unlocked(state,p.id),count=regions.filter(r=>state.regions[r.id].owned).length;return `<article class="planet-card"><h3>${p.name}<small>${count}/6</small></h3>${p.continents.map((c,i)=>`<div class="continent-heading">${c}</div>${regions.filter(r=>r.continent===i).map(r=>`<button data-region="${r.id}" class="region-button ${state.regions[r.id].owned?'owned':''} ${r.id===state.view?'active':''}" ${open?'':'disabled'}><span>${state.regions[r.id].owned?'⚑ ':''}${r.name}</span><small>${state.regions[r.id].owned?`Lv.${state.regions[r.id].level}`:`◆ ${r.difficulty}`}</small></button>`).join('')}`).join('')}<p class="planet-note">${open?p.trait:`需要 ${p.unlock} 块领地`}</p></article>`;}).join('');$('world-dialog').showModal();
}
function fire(id){const error=cast(state,id);if(error)toast(error);else{audio.effect(id);persist();}renderUI();}
$('build-actions').innerHTML=['tower','mine','barracks','ion'].map(k=>`<button data-build="${k}" aria-label="建造${BUILDINGS[k].name}" title="${BUILDINGS[k].name} · ${BUILDINGS[k].cost} 合金${BUILDINGS[k].crystal?` / ${BUILDINGS[k].crystal} 晶体`:''}\n${BUILDINGS[k].description}"><img id="build-icon-${k}" alt=""><small>${BUILDINGS[k].cost}</small></button>`).join('');
$('skill-actions').innerHTML=Object.entries(SKILLS).map(([id,d],i)=>`<button data-skill="${id}" aria-label="${d.name}" title="${d.name} · ${d.cost} 能量 · ${d.key}\n${d.description}"><span class="skill-art" style="background-position:${i*50}% 100%"></span><i class="cooldown-cover" id="skill-cooldown-${id}"></i><kbd>${d.key}</kbd><span class="skill-number" id="skill-number-${id}"></span></button>`).join('');
renderer.ready.then(()=>{if(!renderer.loaded)return;unitIcon=renderer.frames['units:2'].body.toDataURL();for(const [key,index] of Object.entries({mine:1,barracks:2,tower:3,ion:4}))$('build-icon-'+key).src=renderer.frames['structures:'+index].body.toDataURL();renderUI();});
document.addEventListener('click',e=>{
  const region=e.target.closest('[data-region]');if(region){changeRegion(region.dataset.region);return;}
  const legion=e.target.closest('[data-legion]');if(legion){selectLegion(Number(legion.dataset.legion));return;}
  const order=e.target.closest('[data-order]');if(order){selectedBuilding=null;assign(state,state.selected,order.dataset.order);audio.effect('order');renderSelection(true);persist();renderUI();return;}
  const construction=e.target.closest('[data-build]');if(construction){const error=build(state,construction.dataset.build);if(error)toast(error);else{audio.effect('build');selectedBuilding=state.regions[state.view].buildings.at(-1).slot;renderSelection(true);persist();}renderUI();return;}
  const skill=e.target.closest('[data-skill]');if(skill){fire(skill.dataset.skill);return;}
  const close=e.target.closest('[data-close]');if(close)$(close.dataset.close).close();
});
let drag=null;
$('battlefield').onpointerdown=e=>{drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:false};$('battlefield').setPointerCapture(e.pointerId);};
$('battlefield').onpointermove=e=>{if(!drag)return;if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.moved=true;if(drag.moved){renderer.pan((drag.lastX-e.clientX)/renderer.viewScale(),(drag.lastY-e.clientY)/renderer.viewScale());drag.lastX=e.clientX;drag.lastY=e.clientY;}};
$('battlefield').onpointerup=e=>{if(drag&&!drag.moved){selectedBuilding=renderer.hit(e.clientX,e.clientY,state);renderSelection(true);}drag=null;};
$('battlefield').onpointercancel=()=>drag=null;
$('coordinate').onclick=()=>{for(const l of state.legions)assign(state,l.id,state.regions[state.view].owned?'guard':['attack','guard','harass'][l.id]);audio.effect('order');persist();renderUI();};
$('next-region').onclick=nextRegion;$('world-button').onclick=worldDialog;$('minimap-button').onclick=e=>{const box=$('minimap').getBoundingClientRect(),scale=Math.min(box.width/960,box.height/640),ox=(box.width-960*scale)/2,oy=(box.height-640*scale)/2;renderer.setCamera((e.clientX-box.left-ox)/scale,(e.clientY-box.top-oy)/scale);};
$('supply-button').onclick=()=>{$('supply-dialog').showModal();renderSupply();};
$('events-button').onclick=()=>{$('event-log').innerHTML=state.log.slice(0,18).map(l=>`<div class="log-item"><time>${Math.floor(l.time/60)}:${Math.floor(l.time%60).toString().padStart(2,'0')}</time>${safe(l.text)}</div>`).join('');$('events-dialog').showModal();};
$('help-button').onclick=()=>$('help-dialog').showModal();
function pause(){state.paused=!state.paused;renderUI();}
$('pause-button').onclick=pause;$('speed-button').onclick=()=>{state.speed=state.speed===4?1:state.speed*2;renderUI();};
$('music-volume').value=Math.round(audio.volume*100);$('music-volume-value').textContent=Math.round(audio.volume*100)+'%';$('sfx-toggle').checked=audio.effects;
$('music-button').onclick=async()=>{try{const enabled=await audio.toggleMusic();$('music-button').setAttribute('aria-pressed',String(enabled));$('music-button').setAttribute('aria-label',enabled?'关闭配乐':'开启配乐');}catch(e){toast(e.message);}};
$('music-volume').oninput=e=>{audio.setVolume(Number(e.target.value)/100);$('music-volume-value').textContent=e.target.value+'%';};$('sfx-toggle').onchange=e=>audio.setEffects(e.target.checked);
$('reset-button').onclick=()=>$('reset-dialog').showModal();$('reset-confirm').onclick=()=>{state=freshState();selectedBuilding=null;conquestSeen=0;for(const d of document.querySelectorAll('dialog'))d.close();renderSelection(true);persist();renderUI();};
document.addEventListener('keydown',e=>{if(document.querySelector('dialog[open]')||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;const key=e.key.toLowerCase();if(key===' '){e.preventDefault();pause();}if(['1','2','3'].includes(key))selectLegion(Number(key)-1);if(key.startsWith('arrow')){e.preventDefault();const moves={arrowleft:[-80,0],arrowright:[80,0],arrowup:[0,-80],arrowdown:[0,80]};if(moves[key])renderer.pan(...moves[key]);}const skill=Object.keys(SKILLS).find(id=>SKILLS[id].key.toLowerCase()===key);if(skill)fire(skill);});
window.addEventListener('pagehide',persist);document.addEventListener('visibilitychange',()=>{if(document.hidden)persist();last=performance.now();});
function frame(now){const real=Math.min(.2,(now-last)/1000);last=now;let remaining=real*state.speed;while(remaining>0){const step=Math.min(.1,remaining);tick(state,step);remaining-=step;}renderer.draw(state,selectedBuilding);uiClock+=real;saveClock+=real;if(uiClock>.18){renderUI();uiClock=0;}if(saveClock>4){persist();saveClock=0;}requestAnimationFrame(frame);}
renderUI();requestAnimationFrame(frame);if(loaded.warning)toast(loaded.warning);
