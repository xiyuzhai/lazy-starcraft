import {freshState,tick,assign} from './game.js';
import {Renderer} from './render.js';
import {travel,turnToward,halt,SLOTS} from './terrain.js';
import {prepareWeapon,launch,stepProjectiles} from './combat.js';
const $=id=>document.getElementById(id),renderer=new Renderer($('stage'),null);
let state,mode='motion',phaseTime=0,last=performance.now(),paused=false,shot=0,recording=null,clips=[],finishedCount=0;
function reset(next){mode=next;state=freshState();phaseTime=0;finishedCount=0;shot=0;state.paused=false;state.speed=1;
  if(mode==='motion'){
    state.view='verdant-1';const r=state.regions[state.view];r.visited=true;r.nests.forEach(n=>n.hp=0);r.raiders=[{id:9999,kind:'creature',x:680,y:260,hp:5000,max:5000,facing:4}];
    const l=state.legions[0];l.hero=null;l.target=state.view;l.units=l.units.slice(0,1);Object.assign(l.units[0],{x:580,y:340,hp:40,facing:2,angle:Math.PI/2,kind:'infantry'});renderer.zoom=2.2;renderer.setCamera(650,345);
  }else{
    state.view='verdant-0';state.legions.forEach(l=>l.units=l.units.slice(0,3));state.regions[state.view].raid=9999;renderer.zoom=2;renderer.setCamera(500,1220);
  }
}
function motion(dt){
  state.time+=dt;phaseTime+=dt;const r=state.regions[state.view],l=state.legions[0],u=l.units[0],target=r.raiders[0],phase=phaseTime%20;
  r.effects=r.effects.filter(e=>(e.life-=dt)>0);u.moving=false;u.turning=false;
  if(phase<4){$('phase').textContent='行走';travel(u,735,340,dt,46,r,SLOTS);u.mode='移动';}
  else if(phase<5){$('phase').textContent='停步 / 转身';halt(u,dt);turnToward(u,-Math.PI/2,dt);u.mode='转身';}
  else if(phase<8.5){$('phase').textContent='反向行走';travel(u,580,340,dt,46,r,SLOTS);u.mode='移动';}
  else if(phase<14){$('phase').textContent='瞄准 / 点射 / 命中';u.mode='交战';if(prepareWeapon(u,target,dt)&&state.time>shot){launch(state,r,u,target,1,'rifle');shot=state.time+(Math.floor(state.time*5)%4===0?.6:.1);}}
  else if(phase<14.6){$('phase').textContent='受击';halt(u,dt);if(!u.reviewHit){u.hitAt=state.time;u.reviewHit=true;r.effects.push({type:'impact',x:u.x,y:u.y-12,life:.36,total:.36});}}
  else if(phase<18.5){$('phase').textContent='回撤 / 绕行';u.mode='整备';travel(u,580,420,dt,46,r,SLOTS);}
  else{$('phase').textContent='落脚 / 待机';halt(u,dt);u.mode='驻守';}
  if(phaseTime>=20){phaseTime=0;Object.assign(u,{x:580,y:340,reviewHit:false});}
  stepProjectiles(state,r,dt,[u]);
}
$('motion').onclick=()=>reset('motion');$('production').onclick=()=>reset('production');$('pause').onclick=()=>{paused=!paused;$('pause').textContent=paused?'继续':'暂停';};
$('record').onclick=()=>{
  if(recording)return;reset(mode);const mime=['video/webm;codecs=vp9','video/webm','video/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
  $('record').disabled=true;$('motion').disabled=true;$('production').disabled=true;$('download').hidden=true;$('playback').hidden=true;paused=false;$('pause').textContent='暂停';clips=[];const stream=$('stage').captureStream(30);recording=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});
  recording.ondataavailable=e=>{if(e.data.size)clips.push(e.data);};
  recording.onstop=()=>{const blob=new Blob(clips,{type:mime}),url=URL.createObjectURL(blob),a=$('download');a.href=url;a.download=`${mode}-v6.${mime.includes('mp4')?'mp4':'webm'}`;a.hidden=false;$('playback').src=url;$('playback').hidden=false;$('record-status').textContent='录像已生成';stream.getTracks().forEach(t=>t.stop());recording=null;$('record').disabled=false;$('motion').disabled=false;$('production').disabled=false;};
  recording.start();$('record-status').textContent='录制中…';setTimeout(()=>recording?.stop(),20000);
};
function frame(now){const dt=Math.min(.05,(now-last)/1000);last=now;if(!paused){if(mode==='motion')motion(dt);else{tick(state,dt);const count=state.legions.reduce((n,l)=>n+l.units.length,0)-9;finishedCount=Math.max(finishedCount,count);$('phase').textContent=`兵营出口增援已生成 ${finishedCount}`;}}renderer.draw(state,mode==='production'?state.regions[state.view].buildings.find(b=>b.type==='barracks')?.id:null);requestAnimationFrame(frame);}
await renderer.ready;reset('motion');requestAnimationFrame(frame);
