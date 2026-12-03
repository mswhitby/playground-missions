import test from 'node:test';
import assert from 'node:assert/strict';
import {compile} from '../src/expression.mjs';
import {check,mission} from '../src/mission.mjs';
import {createMissionServer} from '../src/server.mjs';
test('restricted expression syntax and precedence',()=>{
  assert.equal(compile('position + speed * deltaTime',['position','speed','deltaTime'])({position:5,speed:3,deltaTime:2}),11);
  assert.equal(compile('a && !b',['a','b'])({a:true,b:false}),true);
  for(const bad of ['fetch(1)','process.exit()','a = 1','a.constructor','a; true','a[0]'])assert.throws(()=>compile(bad,['a']));
  assert.throws(()=>compile('a && 1',['a'])({a:true}));
  assert.throws(()=>compile('1/0',[])({}));
});
test('all starters fail and original correct expressions pass',()=>{
  const expressions=['batteryConnected && fuseIntact','position + speed * deltaTime','powerRestored && liftAligned && !obstruction'];
  mission.stations.forEach((s,i)=>{assert.equal(check(s,s.starter).pass,false);assert.equal(check(s,expressions[i]).pass,true);});
});
test('two authenticated room members, unlock dependencies, isolation and completion',async t=>{
 const server=createMissionServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
 const base='http://127.0.0.1:'+server.address().port+'/api/';
 async function req(path,data,s){const res=await fetch(base+path,{method:data?'POST':'GET',headers:{...(data?{'Content-Type':'application/json'}:{}),...(s?{Authorization:'Bearer '+s.token,'X-Room':s.code}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:res.status,...await res.json()};}
 const a=await req('create',{alias:'Nova'});assert.equal(a.status,201);
 const b=await req('join',{code:a.code,alias:'Echo'});assert.equal(b.status,200);
 const other=await req('create',{alias:'Other'});
 assert.equal((await req('state',null, {token:a.token,code:other.code})).status,401);
 assert.equal((await req('state',null)).status,401);
 assert.equal((await req('state',null,b)).players.length,2);
 const submit=(s,id,expression)=>req('check',{stationId:id,expression},s);
 const wait=()=>new Promise(r=>setTimeout(r,420));
 assert.equal((await submit(a,'airlock','true')).status,409);await wait();
 const wrong=await submit(a,'relay','batteryConnected || fuseIntact');assert.equal(wrong.pass,false);assert.deepEqual(wrong.state.solved,{});await wait();
 assert.equal((await submit(a,'relay','batteryConnected && fuseIntact')).pass,true);await wait();
 assert.equal((await req('state',null,b)).solved.relay.alias,'Nova');
 assert.equal((await submit(a,'lift','position + speed * deltaTime')).status,409);
 assert.equal((await submit(b,'lift','position + speed * deltaTime')).pass,true);await wait();
 const done=await submit(b,'airlock','powerRestored && liftAligned && !obstruction');assert.equal(done.pass,true);
 assert.equal((await req('state',null,a)).completed,true);
 assert.deepEqual((await req('state',null,other)).solved,{});
 assert.equal((await req('join',{code:a.code,alias:'Late'})).status,409);
});
test('hosted pilot requires an access code and health check does not disclose it',async t=>{
  assert.throws(()=>createMissionServer({hosted:true}),/MISSION_ACCESS_CODE/);
  const code='synthetic-pilot-test-code';
  const server=createMissionServer({hosted:true,accessCode:code});await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  assert.deepEqual(await (await fetch(base+'/health')).json(),{ok:true});
  assert.deepEqual(await (await fetch(base+'/api/config')).json(),{requiresAccessCode:true});
  const post=(path,b)=>fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
  assert.equal((await post('/api/create',{alias:'Nova'})).status,403);
  const r=await post('/api/create',{alias:'Nova',pilotCode:code});assert.equal(r.status,201);
  const a=await r.json();assert.equal(JSON.stringify(a).includes(code),false);
  assert.equal((await post('/api/join',{alias:'Echo',code:a.code})).status,403);
  assert.equal((await post('/api/join',{alias:'Echo',code:a.code,pilotCode:code})).status,200);
});
