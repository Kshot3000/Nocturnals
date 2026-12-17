// Client Watch screen: watch-view.js turns the spectator view into a render
// model. Drive real server rooms through random duels (like spectate.test.js),
// feed every spectator view through the model and check it stays consistent
// with the view and adds nothing: no hand, deck order, seed, seat token, room
// code or watch token. Also the #watch=<token> hash parsing and the pages.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {domains} from '../engine.js';
import {createMatchServer} from '../server/multiplayer.mjs';
import {parseWatchHash,isWatchToken,watchUrl,watchModel,eventLines,clockText} from '../watch-view.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];
const throws=fn=>{try{fn();return false;}catch{return true;}};
const BANNED=['room','hand','canMulligan','peek','seen','choices','actions','ladder','offer','token','watch','watched','seed','deck','discard','fair','transcript'];

// Hash parsing and share URLs.
{
  const w='0123456789abcdef0123456789abcdef';
  assert.equal(parseWatchHash('#watch='+w),w);
  assert.equal(parseWatchHash('watch='+w),w);
  assert.equal(parseWatchHash('#watch='+w.toUpperCase()),w,'upper-case hex is normalised');
  assert.equal(parseWatchHash('  #watch='+w+' '),w);
  for(const bad of ['', '#', '#watch=', '#watch='+w.slice(1), '#watch='+w+'0', '#watch='+w.slice(0,31)+'g', '#watch='+w+'&x=1', '#room='+w, '#watch=../'+w, '#Watch='+w, null, undefined, 42, {}])
    assert.equal(parseWatchHash(bad),null,'rejects '+JSON.stringify(bad));
  assert.ok(isWatchToken(w));assert.ok(!isWatchToken(w.toUpperCase()));assert.ok(!isWatchToken('x'));
  assert.equal(watchUrl('https://example.test/play/online.html?x=1#y','f'.repeat(32)),'https://example.test/play/watch.html#watch='+'f'.repeat(32));
  assert.equal(parseWatchHash(new URL(watchUrl('http://127.0.0.1:8080/online.html',w)).hash),w,'share URL round-trips');
  assert.ok(throws(()=>watchUrl('https://example.test/','nope')));
  assert.equal(clockText(0),'0:00');assert.equal(clockText(61.2),'1:02');assert.equal(clockText(-5),'0:00');
  assert.ok(throws(()=>watchModel(null)));assert.ok(throws(()=>watchModel({phase:'duel'})),'only spectator views');
  assert.deepEqual(eventLines([{seq:1,type:'result',winner:'draw'}]).map(l=>l.text),['The duel ends in a draw']);
}

let clock=0;
const rooms=new MatchRooms(cards,{now:()=>clock});
function move(room,token,rng){
  const v=rooms.state(room,token),act=body=>rooms.act(room,token,{revision:v.revision,...body});
  if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
  if(v.canMulligan&&rng()<.5)return act({type:'mulligan',mulligan:[0]});
  if(!v.actions)return null;
  if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0,1]});
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  a.relicUses.forEach((_o,j)=>moves.push({type:'relic',choice:j}));
  a.offerings.forEach(o=>moves.push({type:'offer',slot:o.slot}));
  if(a.shard)moves.push({type:'shard'});
  if(!moves.length||rng()<.1)return a.end?act({type:'end'}):null;
  return act(pick(rng,moves));
}
const keysOf=(x,out=new Set())=>{if(x&&typeof x==='object'){for(const [k,v] of Object.entries(x)){out.add(k);keysOf(v,out);}}return out;};
let lines=0,hidden=0;
function check(host,guest,watch,label){
  const r=rooms.rooms.get(host.room),view=rooms.spectate(watch),m=watchModel(view),text=JSON.stringify(m),viewText=JSON.stringify(view);
  assert.equal(m.phase,view.phase,label);assert.equal(m.revision,view.revision);
  assert.equal(m.finished,view.phase==='finished');assert.equal(m.round,view.round);assert.equal(m.active,view.active);
  assert.deepEqual(m.moon,view.moonPhase);
  assert.equal(m.players.length,2);
  m.players.forEach((p,i)=>{const v=view.players[i];
    for(const k of ['hp','moon','max','handCount','deckCount','discardCount'])assert.equal(p[k],v[k],label+': seat '+i+' '+k);
    assert.equal(p.name,v.god.name);assert.equal(p.domain,v.domain);
    assert.equal(p.board.length,v.board.length);
    p.board.forEach((u,j)=>{const b=v.board[j];if(!b)return assert.equal(u,null);assert.equal(u.name,b.card.name);assert.equal(u.cardId,b.card.id);assert.equal(u.atk,b.atk);assert.equal(u.hp,b.hp);});
    assert.deepEqual(p.relics.map(x=>x.name),v.relics.map(x=>x.card.name));
  });
  assert.equal(m.events.length,view.events.length,label+': one line per public event');
  assert.deepEqual(m.events.map(e=>e.seq),view.events.map(e=>e.seq));
  for(const e of m.events){assert.ok(e.text.length>0&&!e.text.includes('undefined')&&!e.text.includes('NaN'),label+': readable line '+e.text);lines++;}
  if(view.pending){assert.equal(m.choice.seat,view.pending.seat);assert.equal(m.choice.card,view.pending.card);assert.equal(m.choice.kind,view.pending.kind);}else assert.equal(m.choice,null);
  if(view.deadline!==null&&view.phase!=='finished'){assert.equal(m.clock.seconds,Math.max(0,Math.ceil((view.deadline-view.serverNow)/1000)));assert.equal(m.clock.seat,view.pending?view.pending.seat:view.active);}
  else assert.equal(m.clock,null);
  assert.deepEqual(m.series.wins,view.series.wins);assert.equal(m.series.draws,view.series.draws);
  assert.equal(m.rematchOffered,view.rematchOffered);assert.equal(m.notice,view.notice??null);assert.deepEqual(m.missed,view.missed);
  if(m.finished){assert.equal(m.winner,view.winner);assert.ok(m.winnerName);}else assert.equal(m.winner,null);
  assert.ok(!m.status.includes('undefined'));
  // Leaks nothing (seat here is only the public 0/1 index): no private keys, no secrets, no hand card or deck order
  // name that the spectator view itself doesn't already show.
  const keys=keysOf(m);for(const k of BANNED)assert.ok(!keys.has(k),label+': no '+k+' key in the model');
  for(const secret of [host.token,guest.token,host.room,watch,r.replay.seed])assert.equal(text.includes(secret),false,label+': no secret in the model');
  for(const p of r.duel.s.players)for(const c of [...p.hand,...p.deck.slice(0,5)])if(!viewText.includes(c.name)&&++hidden)assert.equal(text.includes(c.name),false,label+': hidden card '+c.name+' not in the model');
  return m;
}
let duels=0,steps=0;
for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
  if(k%6!==3)continue;
  const rng=lcg(k+11),host=rooms.create({domain:a});
  const {watch}=rooms.openWatch(host.room,host.token);
  const waiting=watchModel(rooms.spectate(watch));assert.equal(waiting.waiting,true);assert.deepEqual(waiting.players,[]);assert.equal(waiting.clock,null);
  const guest=rooms.join(host.room,{domain:b});
  for(let game=0;game<2;game++){
    let guard=0;
    while(rooms.rooms.get(host.room).duel.s.phase!=='finished'&&guard++<600){
      const r=rooms.rooms.get(host.room),s=r.duel.s,seat=s.pending?s.pending.seat:s.active;
      const tok=[host.token,guest.token].find(t=>r.seats.findIndex(x=>x.token===t)===seat);
      if(rng()<.03){clock+=200000;rooms.sweep();}else if(!move(host.room,tok,rng))rooms.act(host.room,tok,{revision:rooms.state(host.room,tok).revision,type:'surrender'});
      check(host,guest,watch,'duel '+k+' game '+game+' step '+guard);steps++;
    }
    assert.equal(check(host,guest,watch,'end').finished,true);duels++;
    if(game===0){
      const r=rooms.rooms.get(host.room),t=r.seats[0].token,u=r.seats[1].token;
      rooms.act(host.room,t,{revision:rooms.state(host.room,t).revision,type:'requestRematch'});
      assert.equal(check(host,guest,watch,'offer').rematchOffered,true);
      rooms.act(host.room,u,{revision:rooms.state(host.room,u).revision,type:'acceptRematch'});
      const m=check(host,guest,watch,'rematch');assert.equal(m.phase,'mulligan');assert.equal(m.series.wins[0]+m.series.wins[1]+m.series.draws,1);
    }
  }
}
assert.ok(hidden>1000,'the hidden-card check ran ('+hidden+')');
assert.ok(duels>=12&&steps>200,'watched '+duels+' duels over '+steps+' steps');

// The client files: the pages are served, online.js has the share controls.
{
  const online=readFileSync(new URL('../online.js',import.meta.url),'utf8'),page=readFileSync(new URL('../watch.js',import.meta.url),'utf8');
  const css=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').match(/style\.css\?v=(\d+)/)?.[1];
  assert.ok(css('watch.html')&&css('watch.html')===css('online.html'),'watch.html uses the current style.css cache key');
  for(const s of ['Share watch link','Stop sharing','Spectators can watch',"method:'DELETE'","from './watch-view.js'"])assert.ok(online.includes(s),'online.js: '+s);
  assert.ok(page.includes("'./api/watch/'")&&page.includes('revoked or the room ended'),'watch.js polls the watch route and explains a 404');
  assert.ok(!/\b(act|action|authorization)\b/.test(page.replace(/\/\/.*$/gm,'')),'watch.js is read-only: no actions, no seat token');
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  try{
    for(const f of ['watch.html','watch.js','watch-view.js'])assert.equal((await fetch(base+'/'+f)).status,200,f+' is served');
    const req=(method,p,tok,body)=>fetch(base+p,{method,headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},...(body?{body:JSON.stringify(body)}:{})});
    const host=await (await req('POST','/api/rooms',null,{domain:'Gravebloom'})).json();await req('POST','/api/rooms/'+host.room+'/join',null,{domain:'Bloodmoon'});
    const link=await (await req('POST','/api/rooms/'+host.room+'/watch',host.token,{})).json();
    const token=parseWatchHash(new URL(watchUrl(base+'/online.html',link.watch)).hash);assert.equal(token,link.watch);
    const m=watchModel(await (await fetch(base+'/api/watch/'+token)).json());assert.equal(m.phase,'mulligan');assert.equal(m.players.length,2);
    assert.equal((await req('DELETE','/api/rooms/'+host.room+'/watch',host.token)).status,200);
    assert.equal((await fetch(base+'/api/watch/'+token)).status,404,'revoked link is a 404 the page explains');
  }finally{await new Promise(r=>server.close(r));}
}
console.log('Watch screen: hash parsing and share URLs, spectator render model consistent with the view over '+duels+' random duels / '+steps+' steps ('+lines+' event lines) incl. timeouts and rematches, no hidden cards ('+hidden+' hand/deck checks)/tokens/room code/seed in the model, pages served, share/revoke over HTTP passed');
