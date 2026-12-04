import {WORLD,HOME,NESTS,LEGACY_SLOTS,FOOTPRINTS,COLLIDERS,bodyOf,bounds,overlaps,buildBounds,SpatialIndex,MinHeap} from './geometry.js';
export {WORLD,HOME,NESTS,FOOTPRINTS};
export const SLOTS=LEGACY_SLOTS;
// Convex outlines traced to the v6 map's three raised mesas, in world pixels.
const scaled=points=>points.map(p=>p.map(v=>v*2));
export const PLATEAUS=[scaled([[376,402],[380,300],[480,260],[496,204],[580,150],[688,145],[746,170],[747,220],[697,270],[654,333],[575,375],[430,427]]),scaled([[791,451],[821,404],[892,380],[971,390],[1008,431],[1009,524],[959,565],[898,569],[832,537],[793,501]]),scaled([[405,759],[427,702],[455,681],[458,632],[514,603],[566,617],[599,663],[657,681],[703,683],[739,725],[732,773],[689,811],[612,836],[545,850],[492,826],[448,804]])];
const EMBER_PLATEAUS=[scaled([[330,348],[353,300],[408,250],[405,200],[486,157],[580,134],[680,142],[709,181],[748,215],[743,265],[678,307],[614,353],[523,392],[435,416],[367,390]]),scaled([[795,486],[807,438],[851,407],[877,367],[923,374],[940,407],[988,440],[990,487],[969,531],[920,556],[857,533],[820,517]]),scaled([[394,697],[411,658],[484,606],[500,560],[557,547],[644,569],[676,603],[676,652],[733,688],[739,735],[708,777],[652,810],[577,834],[505,808],[462,766],[410,746]])];
export const mesas=r=>r.terrain==='ember'?EMBER_PLATEAUS:PLATEAUS;
export const WALK_TILE=8;
const COLS=WORLD.width/WALK_TILE,ROWS=WORLD.height/WALK_TILE;
const statics=new WeakMap(),floors=new WeakMap(),routes=new WeakMap(),traffic=new WeakMap(),trafficIndex=new WeakMap(),searchBudget=new WeakMap();
const center=i=>({x:(i%COLS+.5)*WALK_TILE,y:(Math.floor(i/COLS)+.5)*WALK_TILE});
const cellAt=(x,y)=>Math.max(0,Math.min(ROWS-1,Math.floor(y/WALK_TILE)))*COLS+Math.max(0,Math.min(COLS-1,Math.floor(x/WALK_TILE)));
export function setTraffic(r,actors){traffic.set(r,actors);const index=new SpatialIndex(64);actors.forEach(a=>index.insert(a));trafficIndex.set(r,index);searchBudget.set(r,{left:768});}
export function invalidate(r){r.geometryRevision=(r.geometryRevision||0)+1;statics.delete(r);floors.delete(r);}
export function staticIndex(r){let v=statics.get(r);if(v?.revision===(r.geometryRevision||0))return v;const index=new SpatialIndex(),towers=new SpatialIndex(),items=[...r.buildings,...r.nests.filter(n=>n.hp>0).map(n=>({...n,type:'nest'}))];for(const u of items){index.insert(u);if(u.type==='tower'||u.type==='ion')towers.insert(u);}v={revision:r.geometryRevision||0,index,towers,items};statics.set(r,v);return v;}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function hull(points){const p=points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]),lower=[],upper=[];for(const q of p){while(lower.length>1&&cross(lower.at(-2),lower.at(-1),q)<=0)lower.pop();lower.push(q);}for(const q of [...p].reverse()){while(upper.length>1&&cross(upper.at(-2),upper.at(-1),q)<=0)upper.pop();upper.push(q);}return lower.slice(0,-1).concat(upper.slice(0,-1));}
function inside(x,y,p){let sign=0;for(let i=0;i<p.length;i++){const c=cross(p[i],p[(i+1)%p.length],[x,y]);if(Math.abs(c)<1e-7)continue;if(sign&&Math.sign(c)!==sign)return false;sign=Math.sign(c);}return true;}
function rayRect(a,b,r){let lo=0,hi=1;for(const [v,d,min,max] of [[a.x,b.x-a.x,r.x0,r.x1],[a.y,b.y-a.y,r.y0,r.y1]]){if(Math.abs(d)<1e-9){if(v<=min||v>=max)return false;}else{let p=(min-v)/d,q=(max-v)/d;if(p>q)[p,q]=[q,p];lo=Math.max(lo,p);hi=Math.min(hi,q);if(lo>=hi-1e-8)return false;}}return hi>1e-7&&lo<1-1e-7;}
function rayPoly(a,b,p){if(inside(a.x,a.y,p)||inside(b.x,b.y,p))return true;const dx=b.x-a.x,dy=b.y-a.y;for(let i=0;i<p.length;i++){const q=p[i],r=p[(i+1)%p.length],ex=r[0]-q[0],ey=r[1]-q[1],den=dx*ey-dy*ex;if(Math.abs(den)<1e-9)continue;const px=q[0]-a.x,py=q[1]-a.y,t=(px*ey-py*ex)/den,u=(px*dy-py*dx)/den;if(t>=0&&t<=1&&u>=0&&u<=1)return true;}return false;}
const inflated=(r,b)=>({x0:r.x0-b.right,y0:r.y0-b.down,x1:r.x1+b.left,y1:r.y1+b.up});
const zero={left:0,up:0,right:0,down:0};
function makeFloor(region,body,dynamic=[]){
 const polygons=mesas(region).map(p=>hull(p.flatMap(([x,y])=>[[x-body.right,y-body.down],[x+body.left,y-body.down],[x-body.right,y+body.up],[x+body.left,y+body.up]]))),index=staticIndex(region).index;
 const inWorld=(x,y)=>x>=body.left+8&&x<WORLD.width-body.right-8&&y>=body.up+8&&y<WORLD.height-body.down-8;
 const near=(a,b)=>index.query({x0:Math.min(a.x,b.x)-body.left,y0:Math.min(a.y,b.y)-body.up,x1:Math.max(a.x,b.x)+body.right,y1:Math.max(a.y,b.y)+body.down});
 const free=(x,y)=>inWorld(x,y)&&!polygons.some(p=>inside(x,y,p))&&!near({x,y},{x,y}).some(u=>{const r=inflated(bounds(u),body);return x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1;})&&!dynamic.some(r=>x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1);
 const clear=(a,b)=>free(a.x,a.y)&&free(b.x,b.y)&&!polygons.some(p=>rayPoly(a,b,p))&&!near(a,b).some(u=>rayRect(a,b,inflated(bounds(u),body)))&&!dynamic.some(r=>rayRect(a,b,r));
 const cells=new Int8Array(COLS*ROWS).fill(-1),cellFree=i=>{if(cells[i]<0){const p=center(i);cells[i]=free(p.x,p.y)?1:0;}return !!cells[i];};
 return {free,clear,cellFree,body,region,dynamic};
}
export function floorFor(r,actor={kind:'infantry'}){if(Array.isArray(actor))actor={kind:'infantry'};const b=bodyOf(actor),key=[b.left,b.up,b.right,b.down].join(',');let cache=floors.get(r);if(!cache||cache.revision!==(r.geometryRevision||0)){cache={revision:r.geometryRevision||0,types:new Map()};floors.set(r,cache);}if(!cache.types.has(key))cache.types.set(key,makeFloor(r,b));return cache.types.get(key);}
function nearestCell(x,y,floor,from=null,accept=null){
 const cx=Math.floor(x/WALK_TILE),cy=Math.floor(y/WALK_TILE),limit=from?8:Math.max(COLS,ROWS);
 for(let radius=0;radius<limit;radius++){let best=-1,d=Infinity;
  const check=(dx,dy)=>{const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=COLS||ny>=ROWS)return;const i=ny*COLS+nx,p=center(i);if(floor.cellFree(i)&&(!from||floor.clear(from,p))&&(!accept||accept(p))){const q=(x-p.x)**2+(y-p.y)**2;if(q<d){d=q;best=i;}}};
  if(!radius)check(0,0);else{for(let dx=-radius;dx<=radius;dx++){check(dx,-radius);check(dx,radius);}for(let dy=1-radius;dy<radius;dy++){check(-radius,dy);check(radius,dy);}}
  if(best>=0)return best;
 }return -1;
}
export function nearestOpen(r,actor,x=actor.x,y=actor.y,occupied=[]){const floor=floorFor(r,actor),b=bodyOf(actor),accept=p=>occupied.every(u=>!overlaps(bounds({...p,kind:actor.kind}),bounds(u,1)));if(floor.free(x,y)&&accept({x,y}))return{x,y};const i=nearestCell(x,y,floor,null,accept);return i<0?null:center(i);}
export function reservePositions(points,r,_slots,spacing=44){const floor=floorFor(r),out=[];for(const p of points){const available=q=>out.every(v=>Math.hypot(v.x-q.x,v.y-q.y)>=spacing);const i=nearestCell(p.x,p.y,floor,null,available);out.push(i<0?p:center(i));}return out;}
function* findPath(start,goal,floor){const open=new MinHeap(),scores=new Map([[start,0]]),parents=new Map(),closed=new Set(),target=center(goal),h=i=>{const p=center(i);return Math.hypot(target.x-p.x,target.y-p.y);};let closest=start;open.push({i:start,score:h(start)});while(open.size){const {i}=open.pop();if(closed.has(i))continue;if(h(i)<h(closest))closest=i;if(i===goal){closest=i;break;}closed.add(i);const x=i%COLS,y=Math.floor(i/COLS);for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){if(!dx&&!dy)continue;const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=COLS||ny>=ROWS)continue;const n=ny*COLS+nx;if(closed.has(n)||!floor.cellFree(n))continue;if(dx&&dy&&(!floor.cellFree(y*COLS+nx)||!floor.cellFree(ny*COLS+x)))continue;if(!floor.clear(center(i),center(n)))continue;const score=scores.get(i)+WALK_TILE*Math.hypot(dx,dy);if(score<(scores.get(n)??Infinity)){scores.set(n,score);parents.set(n,i);open.push({i:n,score:score+h(n)*1.15});}}yield null;}const path=[];for(let i=closest;i!==undefined;i=parents.get(i))path.push(center(i));return {path:path.reverse(),fallback:closest!==goal};}
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function turnToward(a,angle,dt,rate=5.2){a.angle??=(a.facing??2)*Math.PI/4;const e=wrap(angle-a.angle),v=Math.max(-rate*dt,Math.min(rate*dt,e));a.angle=wrap(a.angle+v);a.turning=Math.abs(e)>.09;a.turnAmount=Math.abs(v);if(!Number.isFinite(a.facing)||Math.abs(wrap(a.angle-a.facing*Math.PI/4))>Math.PI/8+.07)a.facing=(Math.round(a.angle/(Math.PI/4))+8)%8;if(a.turning)a.gait=(a.gait||0)+Math.abs(v)*.21;return Math.abs(wrap(angle-a.angle));}
export function halt(a,dt){a.speed=Math.max(0,(a.speed||0)-dt*240);a.moving=false;a.turning=false;a.turnAmount=0;a.settle=Math.max(0,(a.settle||0)-dt);}
export function travel(a,x,y,dt,speed,r){
 a.aimTime=0;a.burstLeft=0;a.needsMove=true;const floor=floorFor(r,a);
 if(!floor.free(a.x,a.y)){const p=nearestOpen(r,a);if(!p){halt(a,dt);return Infinity;}Object.assign(a,p);routes.delete(a);}
 const gc=cellAt(x,y),goal=floor.free(x,y)?{x,y}:nearestOpen(r,a,x,y);if(!goal){halt(a,dt);return Infinity;}
 let route=routes.get(a);if(route)route.age+=dt;const stalled=!route?.search&&a.blockedTime>.7,expired=!route?.search&&route?.dynamic&&route.age>2;
 if(!route||route.floor!==floor||(route.gc!==gc&&(!route.search||Math.hypot(route.goal.x-goal.x,route.goal.y-goal.y)>64))||stalled||expired||route.path[route.index]&&!route.nav.clear(a,route.path[route.index])){
  let nav=floor;if(stalled){const blockers=(traffic.get(r)||[]).filter(u=>u!==a&&u.hp>0).map(u=>inflated(bounds(u,1),bodyOf(a))).filter(b=>!(a.x>b.x0&&a.x<b.x1&&a.y>b.y0&&a.y<b.y1));nav=makeFloor(r,bodyOf(a),blockers);a.blockedTime=0;}
  const direct=nav.clear(a,goal),start=direct?-1:nearestCell(a.x,a.y,nav,a),finish=direct?-1:nearestCell(goal.x,goal.y,nav),result=direct?{path:[goal],fallback:false}:start<0||finish<0?{path:[],fallback:true}:{path:[],fallback:false,search:findPath(start,finish,nav)};
  route={floor,nav,gc,goal,...result,index:0,age:0,dynamic:nav!==floor};routes.set(a,route);
 }
 if(route.search){const budget=searchBudget.get(r)||{left:128};let work=Math.min(128,budget.left);while(work-->0){budget.left--;const result=route.search.next();if(result.done){Object.assign(route,result.value);route.search=null;a.blockedTime=0;break;}}if(route.search){halt(a,dt);return Math.hypot(a.x-goal.x,a.y-goal.y);}}
 const stop=route.fallback?route.path.at(-1)||a:goal,distance=Math.hypot(a.x-goal.x,a.y-goal.y);
 if(Math.hypot(a.x-stop.x,a.y-stop.y)<(route.arrived?4:1.4)){route.arrived=true;a.needsMove=false;halt(a,dt);return distance;}
 route.arrived=false;if(!route.path.length){halt(a,dt);return distance;}
 if(route.nav.clear(a,goal)){route.path=[goal];route.index=0;route.fallback=false;}else while(route.index+1<route.path.length&&route.nav.clear(a,route.path[route.index+1]))route.index++;
 while(route.index<route.path.length&&Math.hypot(a.x-route.path[route.index].x,a.y-route.path[route.index].y)<1.4)route.index++;
 if(route.index>=route.path.length){routes.delete(a);halt(a,dt);return distance;}
 const p=route.path[route.index],dx=p.x-a.x,dy=p.y-a.y,d=Math.hypot(dx,dy),error=turnToward(a,Math.atan2(dx,-dy),dt,a.kind==='worker'?2.8:5.2),wanted=error>.62?0:speed*Math.max(.25,Math.min(1,d/18)),current=a.speed||0;
 a.speed=current+Math.max(-240*dt,Math.min(170*dt,wanted-current));const step=error>.62?0:Math.min(d,a.speed*dt),next={x:a.x+dx/d*step,y:a.y+dy/d*step};a.moving=step>.02;
 const occupied=(trafficIndex.get(r)?.near(next.x,next.y,48)||[]).some(u=>u!==a&&u.hp>0&&overlaps(bounds({...a,...next},.55),bounds(u,.55)));
 if(a.moving&&floor.clear(a,next)&&!occupied){Object.assign(a,next);trafficIndex.get(r)?.insert(a);a.gait=(a.gait||0)+step/25;a.settle=.12;}else if(a.moving){if(!occupied)routes.delete(a);halt(a,dt);}return distance;
}
export function lineOfSight(a,b,r,_slots,trim=4){const d=Math.hypot(a.x-b.x,a.y-b.y),end={x:a.x+(b.x-a.x)*Math.max(0,d-trim)/Math.max(1,d),y:a.y+(b.y-a.y)*Math.max(0,d-trim)/Math.max(1,d)};if(mesas(r).some(p=>rayPoly(a,end,hull([...p]))))return false;const list=staticIndex(r).index.query({x0:Math.min(a.x,end.x),y0:Math.min(a.y,end.y),x1:Math.max(a.x,end.x),y1:Math.max(a.y,end.y)});return !list.some(u=>{const rect=bounds(u);if(a.x>=rect.x0&&a.x<=rect.x1&&a.y>=rect.y0&&a.y<=rect.y1)return false;return rayRect(a,end,rect);});}
export function separate(actors,r,_slots,dt){
 // Broad phase is spatial; narrow phase uses SC1 axis-aligned body rectangles.
 for(let pass=0;pass<8;pass++){const index=new SpatialIndex(64);actors.forEach(u=>index.insert(u,bounds(u,1)));const seen=new Set();for(const a of actors)for(const b of index.query(bounds(a,2))){if(a===b)continue;const id=a.id<b.id?a.id+':'+b.id:b.id+':'+a.id;if(seen.has(id))continue;seen.add(id);const ar=bounds(a,.5),br=bounds(b,.5);if(!overlaps(ar,br))continue;const px=Math.min(ar.x1-br.x0,br.x1-ar.x0),py=Math.min(ar.y1-br.y0,br.y1-ar.y0),axis=px<py?'x':'y',sign=(a[axis]<b[axis]?-1:1),amount=(axis==='x'?px:py)+.01;
 const am=!!a.moving,bm=!!b.moving,weights=am&&!bm?[1,0]:!am&&bm?[0,1]:[.5,.5];let moved=false;
 for(const [u,w,dir] of [[a,weights[0],sign],[b,weights[1],-sign]]){if(!w)continue;const p={x:u.x,y:u.y};p[axis]+=dir*amount*w;if(floorFor(r,u).clear(u,p)){Object.assign(u,p);moved=true;}}
 if(!moved){for(const [u,dir] of [[a,sign],[b,-sign]]){const p={x:u.x,y:u.y};p[axis]+=dir*amount;if(floorFor(r,u).clear(u,p)){Object.assign(u,p);break;}}}
 }}
}
export function placementError(r,type,p,actors=[]){const rect=buildBounds(type,p);if(rect.x0<16||rect.y0<16||rect.x1>WORLD.width-16||rect.y1>WORLD.height-16)return '超出可建区域';for(let y=rect.y0;y<=rect.y1;y+=8)for(let x=rect.x0;x<=rect.x1;x+=8)if(mesas(r).some(poly=>inside(x,y,hull([...poly]))))return '地形不可建造';if(staticIndex(r).index.query({x0:rect.x0-64,y0:rect.y0-48,x1:rect.x1+64,y1:rect.y1+48}).some(u=>overlaps(rect,u.type==='nest'?bounds(u):buildBounds(u.type,u))))return '建筑占地重叠';if(actors.some(u=>overlaps(rect,bounds(u,2))))return '单位正在此处';return null;}
