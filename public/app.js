const app=document.querySelector('#app');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 relay:'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 14h24v16H8zM16 10h8v4M13 22h14M20 17v10"/></svg>',
 lift:'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 7h24v27H8zM20 11v19M16 16l4-5 4 5M16 25l4 5 4-5"/></svg>',
 airlock:'<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M7 34V8h26v26M10 34h20M20 8v26M15 21h2M23 21h2"/></svg>'
};
let session=null,state=null,active='relay',drafts={},feedback=null,showHint=false,submitting=false,polling=false,connected=true;
function readSession(){try{return JSON.parse(sessionStorage.getItem('missions-session')||'null')}catch{return null}}
function saveSession(s){try{if(s)sessionStorage.setItem('missions-session',JSON.stringify(s));else sessionStorage.removeItem('missions-session')}catch{}}
async function api(path,data){
 const h={};if(data)h['Content-Type']='application/json';if(session){h.Authorization='Bearer '+session.token;h['X-Room']=session.code;}
 const res=await fetch('/api/'+path,{method:data?'POST':'GET',headers:h,...(data?{body:JSON.stringify(data)}:{}),cache:'no-store'});
 const json=await res.json();if(!res.ok)throw Object.assign(Error(json.error||'Request failed'),{status:res.status});return json;
}
let requiresAccessCode=false;
async function updateLobbyConfig(){
 try{const config=await api('config');requiresAccessCode=config.requiresAccessCode;if(!session){document.querySelectorAll('.pilot-field').forEach(el=>{el.hidden=!requiresAccessCode;el.querySelector('input').required=requiresAccessCode;});}}catch{}
}
function lobby(message=''){
 app.innerHTML='<section class="lobby"><div class="lobby-intro"><div class="eyebrow">MISSION 001 / COOPERATIVE REPAIR</div><h1>Project Lockdown</h1><p>An experimental laboratory is sealed. Two operators must repair the power relay and the cargo lift before either can open the emergency airlock.</p><div class="notice">Use two separate devices or browser profiles. Use fictional call signs only.</div></div><form class="panel" id="create"><h2>Create a team room</h2><p>Generate a six-character join code and invite a teammate.</p><label for="createAlias">Your call sign</label><input id="createAlias" name="alias" maxlength="20" required placeholder="e.g. Nova"><div class="pilot-field" '+(requiresAccessCode?'':'hidden')+'><label for="createPilot">Pilot access code</label><input id="createPilot" name="pilotCode" type="password" autocomplete="off" maxlength="240"></div><button type="submit">Create mission</button></form><form class="panel" id="join"><h2>Join a team room</h2><p>Enter the code shared by another player.</p><label for="joinCode">Room code</label><input id="joinCode" name="code" maxlength="6" required placeholder="ABC234" autocapitalize="characters"><label for="joinAlias">Your call sign</label><input id="joinAlias" name="alias" maxlength="20" required placeholder="e.g. Echo"><div class="pilot-field" '+(requiresAccessCode?'':'hidden')+'><label for="joinPilot">Pilot access code</label><input id="joinPilot" name="pilotCode" type="password" autocomplete="off" maxlength="240"></div><button type="submit">Join mission</button></form><div class="error" role="alert" id="lobbyError">'+esc(message)+'</div></section>';
 updateLobbyConfig();
 for(const mode of ['create','join'])document.querySelector('#'+mode).addEventListener('submit',async e=>{
  e.preventDefault();const form=e.currentTarget,b=form.querySelector('button');b.disabled=true;document.querySelector('#lobbyError').textContent='';
  try{session=await api(mode,Object.fromEntries(new FormData(form)));saveSession(session);await openRoom();}
  catch(err){session=null;saveSession(null);document.querySelector('#lobbyError').textContent=err.message;b.disabled=false;}
 });
}
function leave(){session=null;state=null;active='relay';drafts={};feedback=null;showHint=false;submitting=false;saveSession(null);lobby();}
function locked(station){return station.requires?.some(id=>!state.solved[id])}
function status(station){return state.solved[station.id]?'solved':locked(station)?'locked':'ready'}
function ownedOther(station){return station.id!=='airlock'&&Object.values(state.solved).some(s=>s.playerId===state.me)&&!state.solved[station.id]}
function renderShell(){
 app.innerHTML='<section class="mission-head"><div><div class="eyebrow">MISSION 001 / COOPERATIVE REPAIR</div><h1>Project Lockdown</h1><p>Two operators. Three systems. One way out.</p></div><div class="room-meta"><div class="metric"><small>ROOM CODE</small><div class="room-code" id="roomCode"></div></div><button class="secondary" id="copy">Copy code</button><button class="secondary" id="leave">Leave</button></div></section><div id="banner" aria-live="polite"></div><div class="layout"><section class="panel map-panel"><div class="map-head"><h3>Laboratory systems</h3><div class="progress-bar" id="progress" aria-hidden="true"><i></i><i></i><i></i></div><span id="progressText"></span></div><div class="map" id="stations"></div><div class="subtle">Select a terminal to inspect or repair its system. Both repairs require distinct players.</div><div class="status-line"><span id="connection" class="dot"></span><span id="connectionText" class="subtle" role="status"></span></div><div class="players" id="players"></div></section><section class="panel console" id="console"></section><section class="panel wide"><div class="eyebrow">TEAM LOG</div><h2>Mission activity</h2><ul class="events" id="events"></ul></section></div>';
 document.querySelector('#leave').addEventListener('click',leave);
 document.querySelector('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText(state.code);document.querySelector('#copy').textContent='Copied';}catch{document.querySelector('#copy').textContent='Select room code';}});
}
function renderStatus(){
 const count=Object.keys(state.solved).length;
 document.querySelector('#roomCode').textContent=state.code;
 document.querySelector('#progressText').textContent=count+'/3';
 document.querySelectorAll('#progress i').forEach((el,i)=>el.classList.toggle('on',i<count));
 document.querySelector('#banner').innerHTML=state.completed?'<div class="complete-banner"><strong>ESCAPE COMPLETE</strong> · All systems restored. The airlock is open!</div>':'';
 document.querySelector('#stations').innerHTML=state.mission.stations.map(s=>{const st=status(s);return '<button class="station" data-id="'+esc(s.id)+'" data-status="'+st+'" aria-pressed="'+(active===s.id)+'"><small>'+esc(s.area)+'</small>'+icons[s.id]+'<strong>'+esc(s.title)+'</strong><span class="label">'+(st==='solved'?'● Repaired · '+esc(state.solved[s.id].alias):st==='locked'?'○ Locked · repair both systems':'◉ Ready to repair')+'</span></button>'}).join('');
 document.querySelectorAll('[data-id]').forEach(el=>el.addEventListener('click',()=>select(el.dataset.id)));
 document.querySelector('#players').innerHTML=state.players.map(p=>'<span class="player '+(p.id===state.me?'me':'')+'">'+esc(p.alias)+(p.id===state.me?' · you':'')+'</span>').join('');
 document.querySelector('#connection').classList.toggle('offline',!connected);
 document.querySelector('#connectionText').textContent=(connected?'Connected':'Reconnecting')+' · '+state.players.length+' team member'+(state.players.length===1?'':'s')+(state.players.length===1?' · invite a teammate':'');
 document.querySelector('#events').innerHTML=state.events.map(e=>'<li>'+esc(e.text)+'</li>').join('');
}
function formatInputs(inputs){return Object.entries(inputs).map(([k,v])=>k+' = '+v).join(', ')}
function select(id){if(active!==id){active=id;feedback=null;showHint=false;}renderStatus();renderConsole();}
function renderConsole(){
 const s=state.mission.stations.find(x=>x.id===active),st=status(s);
 const done=st==='solved',blocked=st==='locked'||ownedOther(s);
 const v=Object.entries(s.variables).map(([k,t])=>t+' '+k).join(', ');
 let msg=done?'Repaired by '+esc(state.solved[s.id].alias)+'.':st==='locked'?'Restore the power relay and cargo lift to unlock this station.':ownedOther(s)?'Your teammate must repair this station. You can still inspect it and help them.':'';
 const sample=s.cases.slice(0,3).map(c=>esc(formatInputs(c.inputs))+' → '+esc(c.expected)).join('\n');
 document.querySelector('#console').innerHTML='<div class="eyebrow">'+esc(s.skill.toUpperCase())+'</div><h2>'+esc(s.title)+'</h2><p>'+esc(s.description)+'</p>'+(msg?'<div class="notice">'+msg+'</div>':'')+'<div class="codebox"><div class="signature">'+esc(s.type)+' Repair('+esc(v)+') {</div><div class="signature">&nbsp; return</div><label for="expression" class="visually-hidden">Edit the return expression</label><textarea id="expression" spellcheck="false" maxlength="240" '+(done||blocked?'readonly':'')+'>'+esc(drafts[s.id]??s.starter)+'</textarea><div class="signature">; }</div></div><div class="actions"><button id="check" '+(done||blocked||submitting?'disabled':'')+'>Test &amp; repair</button><button class="secondary" id="hint">Hint</button><button class="secondary" id="reset" '+(done||blocked||submitting?'disabled':'')+'>Reset</button></div><div class="subtle">C#-style return expressions only; no full C# compilation.</div><div id="hintText" class="notice" '+(showHint?'':'hidden')+'>'+esc(s.hint)+'</div><details class="examples"><summary>Sample test cases</summary><pre>'+sample+'</pre></details><div id="feedback" aria-live="polite"></div>';
 document.querySelector('#expression').addEventListener('input',e=>{drafts[s.id]=e.target.value});
 document.querySelector('#hint').addEventListener('click',()=>{showHint=!showHint;document.querySelector('#hintText').hidden=!showHint;});
 document.querySelector('#reset').addEventListener('click',()=>{drafts[s.id]=s.starter;document.querySelector('#expression').value=s.starter;feedback=null;renderFeedback();});
 document.querySelector('#check').addEventListener('click',()=>submit(s.id));
 renderFeedback();
}
function renderFeedback(){
 const out=document.querySelector('#feedback');if(!out)return;
 if(!feedback){out.innerHTML='';return;}
 if(feedback.error){out.innerHTML='<div class="error">'+esc(feedback.error)+'</div>';return;}
 out.innerHTML='<div class="'+(feedback.pass?'success':'notice')+'"><strong>'+feedback.results.filter(r=>r.pass).length+'/'+feedback.results.length+' tests passed</strong>'+(feedback.pass?' · System repaired':' · Review the failing cases')+'</div>'+feedback.results.map(r=>'<div class="case">'+(r.pass?'✓':'✗')+' '+esc(formatInputs(r.inputs))+'<br>Expected '+esc(r.expected)+' · Got '+esc(r.actual)+'</div>').join('');
}
function accept(next,force=false){
 if(state&&next.events.length<state.events.length)return;
 const old=state?.mission.stations.find(s=>s.id===active);
 const prev=old?(status(old)+'/'+ownedOther(old)):'';
 const prevKey=state?JSON.stringify([state.solved,state.players,state.events]):'';
 state=next;connected=true;
 if(force||!document.querySelector('#stations')){renderShell();renderStatus();renderConsole();return;}
 if(prevKey!==JSON.stringify([state.solved,state.players,state.events]))renderStatus();
 else {document.querySelector('#connection').classList.remove('offline');document.querySelector('#connectionText').textContent='Connected · '+state.players.length+' team member'+(state.players.length===1?' · invite a teammate':'s');}
 const s=state.mission.stations.find(x=>x.id===active);
 if(prev!==status(s)+'/'+ownedOther(s))renderConsole();
}
async function openRoom(){const next=await api('state');accept(next,true);}
async function submit(id){
 if(submitting)return;const submittedSession=session, expression=document.querySelector('#expression').value;drafts[id]=expression;submitting=true;
 document.querySelector('#check').disabled=true;
 try{const result=await api('check',{stationId:id,expression});if(session!==submittedSession)return;feedback=active===id?result:null;accept(result.state);}
 catch(err){if(session!==submittedSession)return;if(active===id)feedback={error:err.message};}
 finally{if(session===submittedSession){submitting=false;renderConsole();}}
}
setInterval(async()=>{
 if(!session||!state||polling)return;const current=session;polling=true;
 try{const next=await api('state');if(session===current)accept(next);}
 catch(err){if(session===current){if(err.status===401){leave();lobby(err.message);}else{connected=false;renderStatus();}}}
 finally{polling=false;}
},850);
session=readSession();
if(session)openRoom().catch(err=>{leave();lobby(err.message)});else lobby();
