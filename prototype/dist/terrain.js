// Scene geometry is shared by rendering, movement, and unit placement.
// Positions describe contact with the ground, not the center of a sprite image.
export const WORLD = {width:960,height:640};
export const ROCKS = [
  {x:481,y:247,width:103,rx:39,ry:23},
  {x:487,y:452,width:115,rx:44,ry:26},
  {x:865,y:268,width:83,rx:31,ry:19}
];
export const FOOTPRINTS = {
  core:{width:136,rx:53,ry:30}, mine:{width:100,rx:38,ry:23},
  barracks:{width:126,rx:49,ry:28}, tower:{width:55,rx:20,ry:15},
  ion:{width:68,rx:25,ry:18}, nest:{width:116,rx:47,ry:27}
};
const STEP=20,COLS=48,ROWS=32;
const floors=new WeakMap(),routes=new WeakMap();
const key=(x,y)=>y*COLS+x;
const center=i=>({x:(i%COLS+.5)*STEP,y:(Math.floor(i/COLS)+.5)*STEP});
const inside=(x,y,o,pad=5)=>((x-o.x)/(o.rx+pad))**2+((y-o.y)/(o.ry+pad))**2<1;
export function floorFor(region,slots){
  const signature=region.buildings.map(b=>b.type+':'+b.slot).join('|');
  let floor=floors.get(region);if(floor?.signature===signature)return floor;
  const obstacles=[...ROCKS,...region.buildings.map(b=>({...slots[b.slot],...FOOTPRINTS[b.type]}))];
  const free=(x,y)=>x>=30&&x<=930&&y>=112&&y<=568&&!obstacles.some(o=>inside(x,y,o));
  const cells=new Uint8Array(COLS*ROWS);for(let i=0;i<cells.length;i++){const p=center(i);cells[i]=free(p.x,p.y)?1:0;}
  floor={signature,obstacles,free,cells};floors.set(region,floor);return floor;
}
function nearestCell(x,y,floor){
  let best=-1,distance=Infinity;
  for(let i=0;i<floor.cells.length;i++)if(floor.cells[i]){const p=center(i),d=(p.x-x)**2+(p.y-y)**2;if(d<distance){best=i;distance=d;}}
  return best;
}
function clearLine(a,b,floor){
  const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6);
  for(let i=0;i<=n;i++){const k=n?i/n:0;if(!floor.free(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k))return false;}return true;
}
function findPath(start,goal,floor){
  if(start===goal)return [center(goal)];
  const score=new Float64Array(COLS*ROWS).fill(Infinity),parent=new Int16Array(COLS*ROWS).fill(-1),closed=new Uint8Array(COLS*ROWS),open=[start],finish=center(goal);
  score[start]=0;
  const estimate=i=>{const p=center(i);return Math.hypot(p.x-finish.x,p.y-finish.y);};
  while(open.length){
    let pick=0;for(let i=1;i<open.length;i++)if(score[open[i]]+estimate(open[i])<score[open[pick]]+estimate(open[pick]))pick=i;
    const current=open.splice(pick,1)[0];if(current===goal){const path=[];for(let i=goal;i!==-1;i=parent[i])path.push(center(i));return path.reverse();}
    closed[current]=1;const x=current%COLS,y=Math.floor(current/COLS);
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||nx>=COLS||ny<0||ny>=ROWS)continue;
      const next=key(nx,ny);if(!floor.cells[next]||closed[next])continue;
      if(dx&&dy&&(!floor.cells[key(x+dx,y)]||!floor.cells[key(x,y+dy)]))continue;
      if(!clearLine(center(current),center(next),floor))continue;
      const cost=score[current]+STEP*Math.hypot(dx,dy);if(cost<score[next]){score[next]=cost;parent[next]=current;if(!open.includes(next))open.push(next);}
    }
  }
  return [];
}
export function travel(actor,x,y,dt,speed,region,slots){
  const floor=floorFor(region,slots),distance=Math.hypot(actor.x-x,actor.y-y);
  if(!floor.free(actor.x,actor.y)){const start=center(nearestCell(actor.x,actor.y,floor));actor.x=start.x;actor.y=start.y;routes.delete(actor);}
  const goalCell=nearestCell(x,y,floor),goal=floor.free(x,y)?{x,y}:center(goalCell);
  let route=routes.get(actor);
  if(!route||route.floor!==floor||route.goalCell!==goalCell){
    const path=clearLine(actor,goal,floor)?[goal]:findPath(nearestCell(actor.x,actor.y,floor),goalCell,floor);
    route={floor,goalCell,path,index:0};routes.set(actor,route);
  }
  if(!route.path.length){actor.moving=false;return distance;}
  if(clearLine(actor,goal,floor)){route.path=[goal];route.index=0;}
  else while(route.index+1<route.path.length&&clearLine(actor,route.path[route.index+1],floor))route.index++;
  let budget=speed*dt;actor.moving=false;
  while(budget>0&&route.index<route.path.length){
    const p=route.path[route.index],dx=p.x-actor.x,dy=p.y-actor.y,d=Math.hypot(dx,dy);
    if(d<.5){route.index++;continue;}
    const step=Math.min(budget,d);actor.x+=dx/d*step;actor.y+=dy/d*step;budget-=step;actor.moving=true;
    actor.facing=(Math.round(Math.atan2(dx,-dy)/(Math.PI/4))+8)%8;
    if(step===d)route.index++;
  }
  return Math.hypot(actor.x-goal.x,actor.y-goal.y);
}
export function formationPoint(x,y,dx,dy,region,slots){
  const floor=floorFor(region,slots);
  for(const k of [1,.65,.35,0])if(floor.free(x+dx*k,y+dy*k))return {x:x+dx*k,y:y+dy*k};
  return {x,y};
}
