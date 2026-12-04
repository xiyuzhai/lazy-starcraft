// Scene geometry is shared by rendering, movement, and unit placement.
// Positions describe contact with the ground, not the center of a sprite image.
export const WORLD = {width:960,height:640};
// Traced from the final terrain artwork, in 960 x 640 world coordinates.
export const PLATEAUS = [
  [[316,116],[343,88],[424,80],[465,104],[469,136],[493,151],[504,191],[485,221],[451,245],[382,253],[338,228],[318,189]],
  [[333,337],[367,321],[412,332],[454,339],[495,368],[512,402],[499,445],[470,477],[417,497],[351,488],[317,463],[316,424],[337,395]]
];
const BOUNDARY = [[93,139],[183,82],[288,66],[474,66],[625,91],[755,82],[885,123],[927,189],[925,362],[893,472],[813,529],[684,556],[511,552],[351,540],[198,517],[94,480],[38,410],[35,233]];
const inPolygon=(x,y,points)=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;};
const terrainFree=(x,y)=>inPolygon(x,y,BOUNDARY)&&!PLATEAUS.some(p=>inPolygon(x,y,p));
export const SLOTS = [{x:155,y:345},{x:114,y:219},{x:116,y:449},{x:275,y:295},{x:267,y:421},{x:209,y:166},{x:218,y:494},{x:275,y:195},{x:286,y:490}];
export const NESTS = [{x:715,y:180},{x:795,y:365},{x:655,y:510}];
export const FOOTPRINTS = {
  core:{width:136,rx:53,ry:30}, mine:{width:100,rx:38,ry:23},
  barracks:{width:126,rx:49,ry:28}, tower:{width:55,rx:20,ry:15},
  ion:{width:68,rx:25,ry:18}, nest:{width:116,rx:47,ry:27}
};
const STEP=20,COLS=48,ROWS=32;
const floors=new WeakMap(),routes=new WeakMap(),traffic=new WeakMap();
export function setTraffic(region,actors){traffic.set(region,actors);}
const key=(x,y)=>y*COLS+x;
const center=i=>({x:(i%COLS+.5)*STEP,y:(Math.floor(i/COLS)+.5)*STEP});
const inside=(x,y,o,pad=5)=>((x-o.x)/(o.rx+pad))**2+((y-o.y)/(o.ry+pad))**2<1;
export function floorFor(region,slots){
  const signature=region.buildings.map(b=>b.type+':'+b.slot).join('|')+region.nests.map(n=>n.hp>0?'1':'0').join('');
  let floor=floors.get(region);if(floor?.signature===signature)return floor;
  const obstacles=[...region.buildings.map(b=>({...slots[b.slot],...FOOTPRINTS[b.type]})),...region.nests.filter(n=>n.hp>0).map(n=>({...n,...FOOTPRINTS.nest}))];
  const free=(x,y)=>terrainFree(x,y)&&!obstacles.some(o=>inside(x,y,o));
  const cells=new Uint8Array(COLS*ROWS);for(let i=0;i<cells.length;i++){const p=center(i);cells[i]=free(p.x,p.y)?1:0;}
  floor={signature,obstacles,free,cells};floors.set(region,floor);return floor;
}
function nearestCell(x,y,floor,from=null){
  let best=-1,distance=Infinity;
  for(let i=0;i<floor.cells.length;i++)if(floor.cells[i]){const p=center(i),d=(p.x-x)**2+(p.y-y)**2;if(d<distance&&(!from||clearLine(from,p,floor))){best=i;distance=d;}}
  return best;
}
// Leave a full 12-unit passing radius between two settled soldiers, including
// their arrival tolerance. Otherwise a third soldier can be caged by sentries.
export function reservePositions(points,region,slots,spacing=28){
  const floor=floorFor(region,slots),reserved=[];
  for(const point of points){
    const available=p=>floor.free(p.x,p.y)&&reserved.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>=spacing);
    let best=available(point)?point:null,distance=best?0:Infinity;
    for(let i=0;i<floor.cells.length&&distance;i++)if(floor.cells[i]){const p=center(i),d=(p.x-point.x)**2+(p.y-point.y)**2;if(d<distance&&available(p)){best=p;distance=d;}}
    reserved.push(best||point);
  }
  return reserved;
}
function clearLine(a,b,floor){
  if(!floor.free(a.x,a.y)||!floor.free(b.x,b.y))return false;
  const dx=b.x-a.x,dy=b.y-a.y;
  for(const o of floor.obstacles){
    const ax=(a.x-o.x)/(o.rx+5),ay=(a.y-o.y)/(o.ry+5),vx=dx/(o.rx+5),vy=dy/(o.ry+5),length=vx*vx+vy*vy;
    const t=length?Math.max(0,Math.min(1,-(ax*vx+ay*vy)/length)):0;
    if((ax+vx*t)**2+(ay+vy*t)**2<1-1e-9)return false;
  }
  for(const polygon of [BOUNDARY,...PLATEAUS])for(let i=0;i<polygon.length;i++){
    const p=polygon[i],q=polygon[(i+1)%polygon.length],ex=q[0]-p[0],ey=q[1]-p[1],cross=dx*ey-dy*ex;
    if(Math.abs(cross)<1e-9)continue;
    const px=p[0]-a.x,py=p[1]-a.y,t=(px*ey-py*ex)/cross,u=(px*dy-py*dx)/cross;
    if(t>1e-7&&t<1-1e-7&&u>=0&&u<=1)return false;
  }
  return true;
}
function avoidingTraffic(actor,floor,region){
  const obstacles=(traffic.get(region)||[]).filter(u=>u!==actor&&u.hp>0).map(u=>({x:u.x,y:u.y,r:Math.min(12,Math.hypot(u.x-actor.x,u.y-actor.y)-.1)})).filter(u=>u.r>0);
  const free=(x,y)=>floor.free(x,y)&&obstacles.every(u=>Math.hypot(x-u.x,y-u.y)>=u.r);
  const cells=floor.cells.map((valid,i)=>{const p=center(i);return valid&&free(p.x,p.y)?1:0;});
  return {...floor,free,cells,obstacles:[...floor.obstacles,...obstacles.map(o=>({...o,rx:o.r-5,ry:o.r-5}))]};
}
function findPath(start,goal,floor){
  if(start===goal)return [center(goal)];
  const score=new Float64Array(COLS*ROWS).fill(Infinity),parent=new Int16Array(COLS*ROWS).fill(-1),closed=new Uint8Array(COLS*ROWS),open=[start],finish=center(goal);
  score[start]=0;
  const estimate=i=>{const p=center(i);return Math.hypot(p.x-finish.x,p.y-finish.y);};
  const trace=i=>{const path=[];for(;i!==-1;i=parent[i])path.push(center(i));return path.reverse();};
  let closest=start;
  while(open.length){
    let pick=0;for(let i=1;i<open.length;i++)if(score[open[i]]+estimate(open[i])<score[open[pick]]+estimate(open[pick]))pick=i;
    const current=open.splice(pick,1)[0];if(current===goal)return trace(goal);
    if(estimate(current)<estimate(closest))closest=current;
    closed[current]=1;const x=current%COLS,y=Math.floor(current/COLS);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||nx>=COLS||ny<0||ny>=ROWS)continue;
      const next=key(nx,ny);if(!floor.cells[next]||closed[next])continue;
      if(dx&&dy&&(!floor.cells[key(x+dx,y)]||!floor.cells[key(x,y+dy)]))continue;
      if(!clearLine(center(current),center(next),floor))continue;
      const cost=score[current]+STEP*Math.hypot(dx,dy);if(cost<score[next]){score[next]=cost;parent[next]=current;if(!open.includes(next))open.push(next);}
    }
  }
  // A new building can make a requested location unreachable. Finish at the
  // nearest reachable point instead of endlessly restarting the same route.
  return trace(closest);
}
const wrapped=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function turnToward(actor,angle,dt,rate=5.2){
  if(!Number.isFinite(actor.angle))actor.angle=(actor.facing??2)*Math.PI/4;
  const error=wrapped(angle-actor.angle),turn=Math.max(-rate*dt,Math.min(rate*dt,error));
  actor.angle=wrapped(actor.angle+turn);actor.turning=Math.abs(error)>.09;actor.turnAmount=Math.abs(turn);
  // Keep the current sprite near an eight-way boundary instead of flickering
  // between two poses when an aim point or avoidance correction barely moves.
  if(!Number.isFinite(actor.facing)||Math.abs(wrapped(actor.angle-actor.facing*Math.PI/4))>Math.PI/8+.07)actor.facing=(Math.round(actor.angle/(Math.PI/4))+8)%8;
  if(actor.turning)actor.gait=(actor.gait||0)+Math.abs(turn)*.21;
  return Math.abs(wrapped(angle-actor.angle));
}
export function halt(actor,dt){actor.speed=Math.max(0,(actor.speed||0)-dt*240);actor.moving=false;actor.turning=false;actor.turnAmount=0;if(actor.settle>0){actor.settle=Math.max(0,actor.settle-dt);const gait=actor.gait||0;actor.gait=gait+(Math.round(gait*2)/2-gait)*Math.min(1,dt*16);}}
export function travel(actor,x,y,dt,speed,region,slots){
  actor.aimTime=0;actor.burstLeft=0;actor.needsMove=true;
  const floor=floorFor(region,slots),distance=Math.hypot(actor.x-x,actor.y-y);
  if(!floor.free(actor.x,actor.y)){const start=center(nearestCell(actor.x,actor.y,floor));actor.x=start.x;actor.y=start.y;routes.delete(actor);}
  const goalCell=nearestCell(x,y,floor),goal=floor.free(x,y)?{x,y}:center(goalCell);
  let route=routes.get(actor);
  if(route)route.age+=dt;
  const stalled=actor.blockedTime>.6||route?.navigation!==floor&&route?.age>1.5;
  const blocked=route?.path[route.index]&&!clearLine(actor,route.path[route.index],route.navigation);
  if(!route||route.floor!==floor||route.goalCell!==goalCell||blocked||stalled){
    const navigation=stalled?avoidingTraffic(actor,floor,region):floor,start=nearestCell(actor.x,actor.y,navigation,actor),finish=nearestCell(goal.x,goal.y,navigation);
    const direct=clearLine(actor,goal,navigation),path=direct?[goal]:start<0||finish<0?[]:findPath(start,finish,navigation);
    const end=path.at(-1),fallback=!direct&&end&&Math.hypot(end.x-center(finish).x,end.y-center(finish).y)>.1;
    route={floor,navigation,goalCell,path,index:0,age:0,fallback,stopAt:fallback?end:goal};routes.set(actor,route);if(stalled)actor.blockedTime=0;
  }
  const remaining=Math.hypot(actor.x-goal.x,actor.y-goal.y),stop=route.fallback?route.stopAt:goal;
  if(Math.hypot(actor.x-stop.x,actor.y-stop.y)<(route.arrived?4:1.4)){route.arrived=true;actor.needsMove=false;halt(actor,dt);return remaining;}
  route.arrived=false;
  if(!route.path.length){halt(actor,dt);routes.delete(actor);return distance;}
  if(clearLine(actor,goal,route.navigation)){route.path=[goal];route.index=0;route.fallback=false;}
  else while(route.index+1<route.path.length&&clearLine(actor,route.path[route.index+1],route.navigation))route.index++;
  while(route.index<route.path.length&&Math.hypot(actor.x-route.path[route.index].x,actor.y-route.path[route.index].y)<1.4)route.index++;
  if(route.index>=route.path.length){halt(actor,dt);routes.delete(actor);return remaining;}
  const p=route.path[route.index],dx=p.x-actor.x,dy=p.y-actor.y,d=Math.hypot(dx,dy);
  const error=turnToward(actor,Math.atan2(dx,-dy),dt,actor.kind==='worker'?2.8:5.2);
  const targetSpeed=error>.62?0:speed*Math.max(.25,Math.min(1,d/18));
  const current=actor.speed||0;actor.speed=current+Math.max(-240*dt,Math.min(170*dt,targetSpeed-current));
  const step=error>.62?0:Math.min(actor.speed*dt,d);
  actor.moving=step>.02;
  if(actor.moving){
    const next={x:actor.x+dx/d*step,y:actor.y+dy/d*step};
    // Separation can move a soldier off the segment used by A*. Never enter an
    // obstacle and then snap back to a grid cell on the next simulation tick.
    if(!clearLine(actor,next,floor)){routes.delete(actor);halt(actor,dt);return remaining;}
    actor.settle=.12;actor.x=next.x;actor.y=next.y;actor.gait=(actor.gait||0)+step/(actor.kind==='creature'?24:25);
  }
  return Math.hypot(actor.x-goal.x,actor.y-goal.y);
}
export function lineOfSight(a,b,region,slots,trim=4){
  const floor=floorFor(region,slots),d=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.ceil(Math.max(0,d-trim)/7);
  for(let i=1;i<=steps;i++){const k=(d-trim)/Math.max(1,d)*i/steps;if(!floor.free(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k))return false;}return true;
}
export function separate(actors,region,slots,dt){
  const floor=floorFor(region,slots);
  for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
    const a=actors[i],b=actors[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),radius=12;
    if(d>=radius)continue;const angle=((a.id??i)*2.4+(b.id??j))%6.28,ux=d>.01?dx/d:Math.cos(angle),uy=d>.01?dy/d:Math.sin(angle),push=Math.min((radius-d)*.5,dt*22);
    // A passing unit yields to a planted shooter or sentry, rather than pushing
    // it away and making its goal controller drag it back on every tick.
    const am=!!a.moving,bm=!!b.moving,aw=am&&!bm?2:!am&&bm?0:1,bw=bm&&!am?2:!bm&&am?0:1;
    // Two units meeting head-on need room to pass, not two equal forces which
    // cancel their forward motion forever. Use a consistent passing side.
    const side=am||bm?Math.min(push,dt*18):0;
    for(const [u,k] of [[a,-aw],[b,bw]]){
      const x=u.x+(ux*push-uy*side)*k,y=u.y+(uy*push+ux*side)*k;
      if(clearLine(u,{x,y},floor)){u.x=x;u.y=y;}
      else{const rx=u.x+ux*push*k,ry=u.y+uy*push*k;if(floor.free(rx,ry)){u.x=rx;u.y=ry;}}
    }
  }
}
