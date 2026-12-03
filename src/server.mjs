import http from 'node:http';
import {randomBytes,randomInt,createHash,timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {mission,check} from './mission.mjs';

const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const files=new Map([['/',['index.html','text/html; charset=utf-8']],['/app.js',['app.js','text/javascript; charset=utf-8']],['/styles.css',['styles.css','text/css; charset=utf-8']]]);
const codeFor=()=>Array.from({length:6},()=>alphabet[randomInt(alphabet.length)]).join('');
const fail=(status,message)=>Object.assign(new Error(message),{status});
function aliasFor(s) { if(typeof s!=='string'||!/^[A-Za-z0-9][A-Za-z0-9 _-]{0,19}$/.test(s.trim()))throw fail(400,'Use a team nickname (1–20 letters, digits, spaces, - or _).'); return s.trim(); }
function addPlayer(room,alias) {
  if(room.players.size>=4)throw fail(409,'Room is full (4 players).');
  if([...room.players.values()].some(p=>p.alias.toLowerCase()===alias.toLowerCase()))throw fail(409,'That nickname is taken.');
  const token=randomBytes(24).toString('hex'),p={id:randomBytes(6).toString('hex'),alias,lastSubmit:0};
  room.players.set(token,p); room.events.unshift({text:alias+' joined the lab.',at:Date.now()}); room.events=room.events.slice(0,15);
  return {token,code:room.code,playerId:p.id};
}
function snapshot(room,player) {
  return {code:room.code,startedAt:room.startedAt,mission,players:[...room.players.values()].map(({id,alias})=>({id,alias})),me:player.id,solved:room.solved,events:room.events,completed:Boolean(room.solved.airlock)};
}
async function body(req) {
  if (!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json')) throw fail(415,'Expected JSON.');
  let data=''; for await(const chunk of req){data+=chunk;if(data.length>4096)throw fail(413,'Request too large.');}
  try {const v=JSON.parse(data);if(!v||typeof v!=='object'||Array.isArray(v))throw Error();return v;}catch{throw fail(400,'Invalid request.');}
}
const digest=value=>createHash('sha256').update(value).digest();
export function createMissionServer({accessCode='',hosted=false}={}) {
  if (hosted && (typeof accessCode!=='string'||accessCode.length<12)) throw Error('Hosted pilot requires MISSION_ACCESS_CODE of at least 12 characters.');
  const required=accessCode?digest(accessCode):null;
  let failedGuesses=0,windowStart=Date.now();
  function verifyAccess(code){
    if(!required)return;
    const now=Date.now();if(now-windowStart>=60000){failedGuesses=0;windowStart=now;}
    if(failedGuesses>=20)throw fail(429,'Too many incorrect access attempts. Please wait a minute.');
    if(typeof code!=='string'||!timingSafeEqual(digest(code),required)){
      failedGuesses++;throw fail(403,'Incorrect pilot access code.');
    }
  }
  const rooms=new Map();
  function cleanup(){for(const [code,room] of rooms)if(Date.now()-room.startedAt>2*60*60*1000)rooms.delete(code);}
  return http.createServer(async(req,res)=>{
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Referrer-Policy','no-referrer');
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    const json=(status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));};
    try {
      const url=new URL(req.url,'http://localhost'),path=url.pathname;
      if(req.method==='GET'&&files.has(path)){
        const [name,type]=files.get(path);res.writeHead(200,{'Content-Type':type});res.end(await readFile(new URL('../public/'+name,import.meta.url)));return;
      }
      if(req.method==='GET'&&path==='/health'){json(200,{ok:true});return;}
      if(req.method==='GET'&&path==='/api/config'){json(200,{requiresAccessCode:Boolean(required)});return;}
      cleanup();
      if(req.method==='POST'&&path==='/api/create'){
        const {alias,pilotCode}=await body(req);verifyAccess(pilotCode);const cleaned=aliasFor(alias);
        if(rooms.size>=50)throw fail(503,'Too many active rooms; try again later.');
        let code;do{code=codeFor()}while(rooms.has(code));
        const room={code,startedAt:Date.now(),players:new Map(),solved:{},events:[]};rooms.set(code,room);
        json(201,addPlayer(room,cleaned));return;
      }
      if(req.method==='POST'&&path==='/api/join'){
        const {code,alias,pilotCode}=await body(req);verifyAccess(pilotCode);const room=rooms.get(String(code).trim().toUpperCase());
        if(!room)throw fail(404,'Room not found. Check the six-character code.');
        if(room.solved.airlock)throw fail(409,'This mission has already ended.');
        json(200,addPlayer(room,aliasFor(alias)));return;
      }
      if(path==='/api/state'||path==='/api/check'){
        const room=rooms.get(String(req.headers['x-room']||'').toUpperCase());
        const token=String(req.headers.authorization||'').replace(/^Bearer /,'');
        const player=room?.players.get(token);
        if(!room||!player)throw fail(401,'Session expired or invalid. Join a room again.');
        if(req.method==='GET'&&path==='/api/state'){json(200,snapshot(room,player));return;}
        if(req.method==='POST'&&path==='/api/check'){
          const {stationId,expression}=await body(req);
          if(Date.now()-player.lastSubmit<400)throw fail(429,'Wait a moment before retrying.');
          player.lastSubmit=Date.now();
          const station=mission.stations.find(s=>s.id===stationId);
          if(!station)throw fail(404,'Unknown station.');
          if(room.solved[station.id])throw fail(409,'A teammate already repaired this station.');
          if(station.requires?.some(id=>!room.solved[id]))throw fail(409,'Repair both supporting systems first.');
          // Two unique players are required for the two parallel systems.
          if(station.id!=='airlock'&&Object.values(room.solved).some(s=>s.playerId===player.id))throw fail(409,'Your teammate must repair the other system. Help them reason through it!');
          const result=check(station,expression);
          if(result.pass){
            room.solved[station.id]={playerId:player.id,alias:player.alias,at:Date.now()};
            room.events.unshift({text:player.alias+' repaired '+station.title+'.',at:Date.now()});
            room.events=room.events.slice(0,15);
          }
          json(200,{...result,state:snapshot(room,player)});return;
        }
      }
      throw fail(404,'Not found.');
    } catch(e){if(!res.headersSent)json(e.status||500,{error:e.status?e.message:'Unexpected server error.'});else res.end();}
  });
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===process.argv[1]){
  const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8787);
  createMissionServer({accessCode:process.env.MISSION_ACCESS_CODE||'',hosted:process.env.PILOT_HOSTED==='1'}).listen(port,host,()=>console.log('Playground Missions: http://'+host+':'+port));
}
