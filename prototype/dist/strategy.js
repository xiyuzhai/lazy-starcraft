export const CAPTAINS=[
 {id:0,name:'伊岚',title:'突击军团长',hero:'烬锋',role:'突击',asset:'hero-assault-v6',fields:[{key:'advance',label:'推进',options:[['steady','稳步推进'],['breakthrough','强行突破']]},{key:'economy',label:'补员',options:[['balanced','均衡'],['reserve','预留建造资源']]}],defaults:{advance:'steady',economy:'balanced'}},
 {id:1,name:'诺瓦',title:'防御军团长',hero:'铁壁',role:'防御',asset:'hero-bastion-v6',fields:[{key:'perimeter',label:'警戒',options:[['close','守住目标'],['wide','外圈拦截']]},{key:'recovery',label:'整备',options:[['safe','提早回撤'],['hold','坚守阵地']]}],defaults:{perimeter:'close',recovery:'safe'}},
 {id:2,name:'赛恩',title:'游击军团长',hero:'夜隼',role:'游击',asset:'hero-scout-v6',fields:[{key:'flank',label:'绕行',options:[['north','北侧'],['south','南侧']]},{key:'engagement',label:'交战',options:[['avoid','避开兽群'],['clear','顺路清剿']]}],defaults:{flank:'south',engagement:'avoid'}}
];
export function policy(l){const p=l.strategy||{};return {retreat:l.id===1?(p.recovery==='hold'?.22:.48):l.id===2?.45:p.advance==='breakthrough'?.22:.35,engage:l.id===1?(p.perimeter==='wide'?320:170):l.id===2?(p.engagement==='clear'?170:85):180,speed:l.id===2?64:p.advance==='breakthrough'?59:51,reserve:p.economy==='reserve'?60:0};}
export const armyMembers=l=>[...l.units,...(l.hero&&l.hero.hp>0?[l.hero]:[])];
