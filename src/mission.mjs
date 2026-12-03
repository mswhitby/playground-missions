import {compile} from './expression.mjs';
const c=(inputs,expected)=>({inputs,expected});
export const mission={
  id:'lockdown-v1',title:'Project Lockdown',description:'Repair two systems with your teammate, then release the emergency airlock.',
  stations:[
    {id:'relay',title:'Power relay',area:'01 / ENGINEERING',skill:'Boolean logic',type:'bool',description:'Restore the circuit only when the battery is connected AND the fuse is intact.',variables:{batteryConnected:'bool',fuseIntact:'bool'},starter:'batteryConnected || fuseIntact',hint:'Both switches must be true, not just one.',cases:[c({batteryConnected:true,fuseIntact:true},true),c({batteryConnected:true,fuseIntact:false},false),c({batteryConnected:false,fuseIntact:true},false),c({batteryConnected:false,fuseIntact:false},false)]},
    {id:'lift',title:'Cargo lift',area:'02 / TRANSPORT',skill:'Movement arithmetic',type:'float',description:'The lift is moving upward. Calculate its new position by adding the distance traveled (speed × elapsed time) to its current position.',variables:{position:'float',speed:'float',deltaTime:'float'},starter:'position + speed + deltaTime',hint:'Distance equals speed multiplied by time. Add that distance to position.',cases:[c({position:0,speed:2,deltaTime:3},6),c({position:10,speed:4,deltaTime:0.5},12),c({position:-2,speed:3,deltaTime:2},4),c({position:7,speed:0,deltaTime:5},7),c({position:20,speed:2,deltaTime:0},20)]},
    {id:'airlock',title:'Emergency airlock',area:'03 / EXIT',skill:'Game states',type:'bool',description:'Open only when power is restored, the lift is aligned, and nothing is obstructing the door.',variables:{powerRestored:'bool',liftAligned:'bool',obstruction:'bool'},starter:'powerRestored && liftAligned && obstruction',hint:'Use ! to invert the obstruction state.',requires:['relay','lift'],cases:Array.from({length:8},(_,i)=>{const powerRestored=Boolean(i&4),liftAligned=Boolean(i&2),obstruction=Boolean(i&1);return c({powerRestored,liftAligned,obstruction},powerRestored&&liftAligned&&!obstruction)})}
  ]
};
export function check(station, expression) {
  try {
    const run=compile(expression,Object.keys(station.variables));
    const results=station.cases.map(({inputs,expected})=>{
      const actual=run(inputs);
      return {inputs,expected,actual,pass:typeof actual===typeof expected && (typeof expected==='number'?Math.abs(actual-expected)<1e-8:actual===expected)};
    });
    return {pass:results.every(r=>r.pass),results};
  } catch(e) { return {pass:false,error:e.message,results:[]}; }
}
