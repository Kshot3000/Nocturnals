import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve,extname} from 'node:path';
import {GuestProfiles} from './profiles.mjs';
import {MatchRooms} from './matches.mjs';
import {NightLadder} from './ladder.mjs';
import {FairMatchRooms} from './fair-matches.mjs';
import {createAnchor} from '../fairplay/anchor.mjs';
import {RateLimiter,limitsFor,clientKey} from './rate-limit.mjs';
import {replayTimeline} from './replay-timeline.mjs';
import {Tournaments} from './tournaments.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const cards=(await Promise.all(['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].map(async set=>JSON.parse(await readFile(new URL('../data/'+set+'.json',import.meta.url)))))).flatMap(set=>set.cards);
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.webmanifest':'application/manifest+json','.md':'text/plain; charset=utf-8'};
const assets=new Set(['index.html','online.html','online.js','watch.html','watch.js','watch-view.js','replay.html','replay.js','replay-view.js','tournament.html','tournament.js','tournament-view.js','engine.js','ai.js','effects.js','feel.js','night-score.js','ladder.js','ladder-ui.js','app.js','academy-voice.js','card-art.js','duel-hud.js','arena-light.js','codex.js','deck-code.js','deck-tools.js','campaign.js','style.css','sw.js','manifest.webmanifest']);
// Provably fair rooms are an opt-in preview: NOCTURNALS_FAIR_PLAY=1, with
// NOCTURNALS_ANCHOR=off|mock (chain modes are not wired yet).
export function defaultRooms(profiles,ladder,env=process.env){return env.NOCTURNALS_FAIR_PLAY==='1'?new FairMatchRooms(cards,{profiles,ladder,anchor:createAnchor(env.NOCTURNALS_ANCHOR||'off')}):new MatchRooms(cards,{profiles,ladder});}
export function createMatchServer({profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db),rooms=defaultRooms(profiles,ladder),tournaments=new Tournaments(rooms),limiter=new RateLimiter(),trustProxy=false}={}){
 const server=http.createServer(async(req,res)=>{
  const json=(status,value)=>{res.writeHead(status,{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'});res.end(JSON.stringify(value));};
  try{
   const url=new URL(req.url,'http://localhost'),path=url.pathname;
   if(path.startsWith('/api/')){
    const origin=req.headers.origin;if(origin&&(()=>{try{return new URL(origin).host!==req.headers.host;}catch{return true;}})())return json(403,{error:'Cross-origin requests denied'});
    if(limiter){const verdict=limiter.take(clientKey(req,trustProxy),limitsFor(req.method,path));if(!verdict.ok){res.setHeader('retry-after',String(verdict.retryAfter));return json(429,{error:'Too many requests',retryAfter:verdict.retryAfter,limited:verdict.limited,bucketRetryAfter:verdict.bucketRetryAfter});}}
    const auth=req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
    const body=async()=>{let n=0,parts=[];for await(const part of req){n+=part.length;if(n>8192)throw Object.assign(Error('Request too large'),{status:413});parts.push(part);}const value=JSON.parse(Buffer.concat(parts).toString()||'{}');if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid body');return value;};
    if(path==='/api/profile'&&req.method==='POST')return json(201,profiles.create());
    if(path==='/api/profile'&&req.method==='GET')return json(200,profiles.stats(auth));
    if(path==='/api/ladder'&&req.method==='GET')return json(200,ladder.view(profiles.authenticate(auth)));
    if(path==='/api/ladder/swap'&&req.method==='POST'){const {index}=await body();if(!Number.isSafeInteger(index))return json(400,{error:'Choose a quest'});return json(200,ladder.swap(profiles.authenticate(auth),index));}
    const saved=path.match(/^\/api\/replays\/([a-f0-9]{32})$/);if(saved&&req.method==='GET')return json(200,profiles.savedReplay(auth,saved[1]));
    const timeline=path.match(/^\/api\/replays\/([a-f0-9]{32})\/timeline$/);if(timeline&&req.method==='GET'){const record=profiles.savedReplay(auth,timeline[1]);try{return json(200,replayTimeline(rooms.cards,record));}catch(e){return json(409,{error:'Replay timeline unavailable: '+e.message});}}
    const share=path.match(/^\/api\/replays\/([a-f0-9]{32})\/share$/);if(share&&req.method==='POST')return json(201,profiles.shareReplay(auth,share[1]));if(share&&req.method==='DELETE')return json(200,profiles.unshareReplay(auth,share[1]));
    const shared=path.match(/^\/api\/shared-replays\/([a-f0-9]{32})$/);if(shared&&req.method==='GET')return json(200,profiles.sharedReplay(shared[1]));
    const sharedTimeline=path.match(/^\/api\/shared-replays\/([a-f0-9]{32})\/timeline$/);if(sharedTimeline&&req.method==='GET'){const record=profiles.sharedReplay(sharedTimeline[1]);try{return json(200,replayTimeline(rooms.cards,record));}catch(e){return json(409,{error:'Replay timeline unavailable: '+e.message});}}
    if(path==='/api/ladder/top'&&req.method==='GET')return json(200,ladder.leaderboard());
    if(path==='/api/queue'&&req.method==='POST')return json(201,rooms.enqueue(await body()));
    if(path==='/api/queue/status'&&req.method==='GET')return json(200,rooms.queueStatus(auth));
    if(path==='/api/queue/cancel'&&req.method==='POST')return json(200,rooms.cancelQueue(auth));
    if(path==='/api/tournaments'&&req.method==='GET')return json(200,tournaments.list());
    if(path==='/api/tournaments'&&req.method==='POST')return json(201,tournaments.create(await body()));
    const cup=path.match(/^\/api\/tournaments\/([a-f0-9]{16})(?:\/(join|leave))?$/);
    if(cup){const [,id,action]=cup;if(!action&&req.method==='GET')return json(200,tournaments.view(id,auth));if(action==='join'&&req.method==='POST')return json(201,tournaments.join(id,await body()));if(action==='leave'&&req.method==='POST')return json(200,tournaments.leave(id,auth));}
    if(req.method==='POST'&&path==='/api/practice')return json(201,rooms.practice(await body()));
    if(path==='/api/fair/ticket'&&req.method==='POST'&&rooms.issueTicket)return json(201,rooms.issueTicket());
    if(req.method==='POST'&&path==='/api/rooms')return json(201,rooms.create(await body()));
    const watch=path.match(/^\/api\/rooms\/([A-F0-9]{12})\/watch$/);if(watch&&req.method==='POST')return json(201,rooms.openWatch(watch[1],auth));if(watch&&req.method==='DELETE')return json(200,rooms.closeWatch(watch[1],auth));
    const watching=path.match(/^\/api\/watch\/([a-f0-9]{32})$/);if(watching&&req.method==='GET')return json(200,rooms.spectate(watching[1]));
    const m=path.match(/^\/api\/rooms\/([A-F0-9]{12})\/(join|state|action|replay|transcript)$/);
    if(m){const [,id,action]=m;if(action==='join'&&req.method==='POST')return json(200,rooms.join(id,await body()));if(action==='state'&&req.method==='GET')return json(200,rooms.state(id,auth));if(action==='replay'&&req.method==='GET')return json(200,rooms.replay(id,auth));if(action==='action'&&req.method==='POST')return json(200,rooms.act(id,auth,await body()));if(action==='transcript'&&req.method==='GET'&&rooms.transcript)return json(200,rooms.transcript(id,auth));}
    return json(404,{error:'Not found'});
   }
   if(req.method!=='GET'&&req.method!=='HEAD')return json(405,{error:'Method not allowed'});
   const relative=path==='/'?'index.html':decodeURIComponent(path.slice(1));if(!assets.has(relative)&&!/^(data|design|ownership|payments|docs)\/[a-zA-Z0-9_./-]+$/.test(relative))return json(404,{error:'Not found'});
   const full=resolve(root,relative);if(!full.startsWith(root)||relative.split('/').includes('..')||!mime[extname(full)])return json(404,{error:'Not found'});
   const bytes=await readFile(full);res.writeHead(200,{'content-type':mime[extname(full)],'x-content-type-options':'nosniff','cache-control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
  }catch(e){json(e.status|| (e.code==='ENOENT'?404:400),{error:e.status?e.message:'Request failed'});}
 });
 const timer=setInterval(()=>{rooms.sweep();tournaments.sweep();limiter?.sweep();},1000);timer.unref();server.once('close',()=>{clearInterval(timer);profiles.close();});return server;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const port=Number(process.env.PORT||8080),host=process.env.HOST||'127.0.0.1';
 createMatchServer({profiles:new GuestProfiles(process.env.NOCTURNALS_DB||'nocturnals-profiles.sqlite'),trustProxy:process.env.NOCTURNALS_TRUST_PROXY==='1'}).listen(port,host,()=>console.log('Nocturnals match server listening on '+host+':'+port));
}
