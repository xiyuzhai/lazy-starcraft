import {assign,build,canBuild} from './game.js';
import {snapBuild} from './geometry.js';
// Shared state machine for keyboard, command buttons, battlefield and minimap.
export class CommandInput{
 constructor(getState){this.getState=getState;this.mode=null;}
 order(goal){this.mode={kind:'order',goal,point:null};}
 construction(type){this.mode={kind:'build',type,point:null};}
 cancel(){this.mode=null;}
 pointer(p){if(!this.mode)return;this.mode.point=this.mode.kind==='build'?snapBuild(this.mode.type,p.x,p.y):p;this.mode.error=this.mode.kind==='build'?canBuild(this.getState(),this.mode.type,this.mode.point):null;}
 confirm(p,target={point:p}){if(!this.mode)return{handled:false};const s=this.getState(),mode=this.mode;this.pointer(p);if(mode.kind==='build'){const error=build(s,mode.type,mode.point);if(error)return{handled:true,error};this.cancel();return{handled:true,built:s.regions[s.view].buildings.at(-1)};}assign(s,s.selected,mode.goal,s.view,target);this.cancel();return{handled:true,ordered:true};}
}
