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
const floors=new WeakMap(),routes=new WeakMap();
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
export function lineOfSight(a,b,region,slots,trim=4){
  const floor=floorFor(region,slots),d=Math.hypot(b.x-a.x,b.y-a.y),steps=Math.ceil(Math.max(0,d-trim)/7);
  for(let i=1;i<=steps;i++){const k=(d-trim)/Math.max(1,d)*i/steps;if(!floor.free(a.x+(b.x-a.x)*k,a.y+(b.y-a.y)*k))return false;}return true;
}
export function separate(actors,region,slots,dt){
  const floor=floorFor(region,slots);
  for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
    const a=actors[i],b=actors[j],dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy),radius=12;
    if(d>=radius)continue;const angle=((a.id??i)*2.4+(b.id??j))%6.28,ux=d>.01?dx/d:Math.cos(angle),uy=d>.01?dy/d:Math.sin(angle),push=Math.min((radius-d)*.5,dt*22);
    for(const [u,k] of [[a,-1],[b,1]]){const x=u.x+ux*push*k,y=u.y+uy*push*k;if(floor.free(x,y)){u.x=x;u.y=y;}}
  }
}
