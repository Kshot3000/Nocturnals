// Replay viewer model: real duels driven through MatchRooms (with clock
// timeouts, second mulligans and practice AI turns) become timelines; every
// frame goes through replay-view.js and must agree with the frame, carry
// only public data (no hand or deck cards, seed or tokens), and read as
// plain sentences. Also covers replay.html hash parsing, error wording, and
// the pages plus the saved and shared timeline flow over HTTP.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {newDuel,applyStep} from '../server/replay.mjs';
import {replayTimeline} from '../server/replay-timeline.mjs';
import {createMatchServer} from '../server/multiplayer.mjs';
import {domains,phaseForRound} from '../engine.js';
import {parseReplayHash,timelinePath,profileToken,loadError,missingProfile,validTimeline,frameModel,describeStep,notices,replayLink,sharedLink,MATCH_ID,SHARE_TOKEN} from '../replay-view.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const lcg=seed=>{let n=seed>>>0;return()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);};
const pick=(rng,a)=>a[Math.floor(rng()*a.length)];
function move(rooms,room,token,rng){
  const v=rooms.state(room,token),act=body=>rooms.act(room,token,{revision:v.revision,...body});
  if(v.choices.length)return act({type:'choose',choice:Math.floor(rng()*v.choices.length)});
  if(!v.actions)return null;
  if(v.phase==='mulligan')return act({type:'start',mulligan:rng()<.5?[]:[0,1]});
  const a=v.actions,moves=[];
  a.plays.forEach((opts,i)=>opts.forEach((_o,j)=>moves.push({type:'play',hand:i,choice:j})));
  a.attacks.forEach((ts,i)=>ts.forEach(t=>moves.push({type:'attack',slot:i,target:t})));
  a.rites.forEach((_o,j)=>moves.push({type:'rite',choice:j}));
  if(a.shard)moves.push({type:'shard'});
  if(!moves.length||rng()<.1)return a.end?act({type:'end'}):null;
  return act(pick(rng,moves));
}

const MODEL_KEYS=['index','total','last','counter','matchId','phase','round','active','activeName','moon','players','action','events','result','notices'].sort();
const PLAYER_KEYS=['seat','label','domain','god','hp','moonlight','max','hand','deck','discard','board','relics'].sort();
const UNIT_KEYS=['id','slot','card','name','attack','hp','armour','stalk','ready'].sort();
const INTENTS=new Set(['play','attack','power','offer','relic','shard','endTurn']);
const stepTypes=new Map();
let models=0,duels=0,hiddenChecked=0;

// Check every frame of one record against the model and an independent rebuild.
function checkRecord(rec,secrets,label){
  const t=replayTimeline(cards,rec);
  assert.ok(validTimeline(t),label+': timeline shape');
  assert.equal(t.diverged,null);assert.deepEqual(notices(t),[],'a current replay has no notices');
  const d=newDuel(cards,rec.seed,rec.seats);
  t.frames.forEach((f,i)=>{
    if(i>0)applyStep(d,rec.log[i-1]);
    const m=frameModel(t,i),s=f.state;models++;
    assert.deepEqual(Object.keys(m).sort(),MODEL_KEYS,'only the model fields');
    assert.equal(m.index,i);assert.equal(m.total,t.frames.length);assert.equal(m.last,i===t.frames.length-1);
    assert.equal(m.counter,'Step '+i+' of '+(t.frames.length-1));assert.equal(m.matchId,rec.matchId);
    assert.equal(m.round,s.round);assert.equal(m.phase,s.phase);assert.equal(m.active,s.active);
    const moon=phaseForRound(s.round);assert.deepEqual(m.moon,{icon:moon.icon,name:moon.name,rule:moon.rule});
    m.players.forEach((p,seat)=>{
      const fp=s.players[seat];
      assert.deepEqual(Object.keys(p).sort(),PLAYER_KEYS);
      assert.equal(p.seat,seat);assert.equal(p.domain,fp.domain);assert.equal(p.hp,fp.hp);assert.equal(p.moonlight,fp.moon);assert.equal(p.max,fp.max);
      for(const k of ['hand','deck','discard'])assert.equal(typeof p[k],'number',k+' is a count');
      assert.equal(p.hand,fp.hand);assert.equal(p.deck,fp.deck);assert.equal(p.discard,fp.discard);
      assert.equal(p.hand,d.s.players[seat].hand.length,'hand count matches the rebuild');
      assert.equal(p.board.length,fp.board.length);
      p.board.forEach((u,slot)=>{const fu=fp.board[slot];if(!fu)return assert.equal(u,null);
        assert.deepEqual(Object.keys(u).sort(),UNIT_KEYS);
        for(const k of UNIT_KEYS)assert.equal(u[k],fu[k],'unit '+k);});
      assert.deepEqual(p.relics.map(r=>r.name),fp.relics.map(r=>r.name));
    });
    // Readable lines: one per public non-intent event, no holes.
    assert.equal(typeof m.action,'string');assert.ok(m.action.length>5);
    assert.equal(m.events.length,f.events.filter(e=>!INTENTS.has(e.type)).length,'one line per public event');
    for(const line of [m.action,...m.events,m.result].filter(x=>x!==null))assert.doesNotMatch(line,/undefined|null|NaN|\[object/,label+' frame '+i+': '+line);
    if(f.step){stepTypes.set(f.step.type,(stepTypes.get(f.step.type)??0)+1);
      const play=f.events.find(e=>e.type==='play');if(f.step.type==='play'&&play)assert.ok(m.action.includes(play.card.name),'play line names the played card');
      assert.ok(m.action.startsWith('Seat '+(f.step.seat+1)),'action names the acting seat');}
    else assert.equal(m.action,'Opening hands dealt.');
    // Result only once the duel is over, and it names the right outcome.
    if(s.phase==='finished'){assert.ok(m.result);assert.ok(rec.winner===-1?/draw/.test(m.result):m.result.startsWith('Seat '+(rec.winner+1)),m.result);}
    else assert.equal(m.result,null);
    // No leaks: no seed or tokens, no card lists for hidden zones, and no
    // name of a card sitting in a hand unless that name was public this step.
    const json=JSON.stringify(m);
    for(const x of secrets)assert.equal(json.includes(x),false,'no seed or token in the model');
    assert.doesNotMatch(json,/"(hand|deck|discard)":\[/);assert.doesNotMatch(json,/"(seed|token|mulligan|log|seats)":/);
    const pub=JSON.stringify([t.frames[i-1]?.state.players.map(p=>[p.board,p.relics]),s.players.map(p=>[p.board,p.relics]),t.frames[i-1]?.events,f.events]);
    for(const p of d.s.players)for(const c of [...p.hand,...p.deck])if(!pub.includes(c.name)){hiddenChecked++;assert.equal(json.includes(c.name),false,label+' frame '+i+': hidden card '+c.name+' leaked');}
  });
  // Index clamps to the timeline.
  assert.equal(frameModel(t,-5).index,0);assert.equal(frameModel(t,1e9).index,t.frames.length-1);assert.equal(frameModel(t,'x').index,0);
  duels++;return t;
}

// Two-player duels with clock timeouts and out-of-turn second mulligans.
{
  let clock=0;const rooms=new MatchRooms(cards,{now:()=>clock});
  for(const [k,[a,b]] of domains.flatMap(x=>domains.map(y=>[x,y])).entries()){
    if(k%5)continue; // 8 pairings
    const rng=lcg(300+k),host=rooms.create({domain:a}),guest=rooms.join(host.room,{domain:b});
    let guard=0;
    while(rooms.rooms.get(host.room).duel.s.phase!=='finished'){
      assert.ok(guard++<4000,'duel ended');
      const s=rooms.rooms.get(host.room).duel.s;
      if(rng()<.01){clock+=200_000;rooms.sweep();continue;}
      move(rooms,host.room,(s.pending?s.pending.seat:s.active)===0?host.token:guest.token,rng);
      if(rooms.rooms.get(host.room).duel.s.phase!=='finished'&&rng()<.2)try{const v=rooms.state(host.room,guest.token);if(v.canMulligan)move(rooms,host.room,guest.token,rng);}catch{}
    }
    const rec=rooms.replay(host.room,host.token);
    checkRecord(rec,[rec.seed,host.token,guest.token],a+' v '+b);
  }
  // A surrender mid-duel.
  const host=rooms.create({domain:'Umbral'}),guest=rooms.join(host.room,{domain:'Stormhowl'}),rng=lcg(5);
  for(let i=0;i<30;i++){const s=rooms.rooms.get(host.room).duel.s;move(rooms,host.room,(s.pending?s.pending.seat:s.active)===0?host.token:guest.token,rng);}
  rooms.act(host.room,guest.token,{revision:rooms.state(host.room,guest.token).revision,type:'surrender'});
  const rec=rooms.replay(host.room,host.token),t=checkRecord(rec,[rec.seed,host.token,guest.token],'surrender');
  const last=frameModel(t,Infinity);
  assert.match(last.action,/^Seat 2 .*surrendered\.$/);assert.match(last.result,/^Seat 1 \(.*\) won \(surrender\)\.$/);
}
// Practice duels: AI turns read as AI moves.
{
  const rooms=new MatchRooms(cards);
  for(const [k,level] of ['normal','hard'].entries()){
    const rng=lcg(40+k),x=rooms.practice({domain:domains[k],level});let guard=0;
    while(rooms.rooms.get(x.room).duel.s.phase!=='finished'&&guard++<1500)move(rooms,x.room,x.token,rng);
    if(rooms.rooms.get(x.room).duel.s.phase!=='finished')rooms.act(x.room,x.token,{revision:rooms.state(x.room,x.token).revision,type:'surrender'});
    const rec=rooms.replay(x.room,x.token);checkRecord(rec,[rec.seed,x.token],'practice '+level);
  }
}
for(const type of ['start','play','attack','end','ai','timeout'])assert.ok(stepTypes.get(type)>0,'covered step type '+type);

// Every step type reads as a sentence, including ones random duels rarely hit.
{
  const state={players:[{domain:'Umbral'},{domain:'Abyssal'}]};
  for(const step of [{seat:0,type:'start',mulligan:[0]},{seat:1,type:'mulligan',mulligan:[]},{seat:0,type:'play',hand:0,choice:0},{seat:0,type:'attack',slot:0,target:-1},{seat:1,type:'rite',choice:0},{seat:1,type:'choose',choice:1},{seat:0,type:'relic',choice:0},{seat:0,type:'offer',slot:2},{seat:0,type:'shard'},{seat:0,type:'end'},{seat:1,type:'ai',level:'hard',seed:1},{seat:0,type:'surrender'},{seat:0,type:'timeout',op:'start'},{seat:1,type:'timeout',op:'pass'},{seat:1,type:'timeout',op:'forfeit'},{seat:0,type:'weird'}]){
    const line=describeStep(step,[],state);
    assert.match(line,/^Seat [12] \((Vesper|The Drowned)/,line);assert.doesNotMatch(line,/undefined|null|NaN/,line);
  }
  assert.equal(describeStep({seat:0,type:'attack',slot:0,target:-1},[{type:'attack',unit:7,target:null}],state,new Map([[7,'Gravepup']])),"Seat 1 (Vesper, Who Listens Back)'s Gravepup attacked the enemy Nightcaller.");
}

// Notices for changed, old and diverged records.
{
  const rooms=new MatchRooms(cards),host=rooms.create({domain:'Ironcrypt'}),guest=rooms.join(host.room,{domain:'Bloodmoon'});
  rooms.act(host.room,guest.token,{revision:rooms.state(host.room,guest.token).revision,type:'surrender'});
  const rec=rooms.replay(host.room,host.token);
  const tweaked=structuredClone(cards);tweaked.push({...tweaked[0],id:'ZZ-999'});
  assert.match(notices(replayTimeline(tweaked,rec))[0],/changed since this duel/);
  const {version,...old}=rec;assert.match(frameModel(replayTimeline(cards,old),0).notices[0],/before replays carried a version/);
  const lied=replayTimeline(cards,{...rec,winner:1});assert.match(frameModel(lied,0).notices.at(-1),/^The replay stops at step 1: Rebuilt winner differs/);
  assert.throws(()=>frameModel({frames:[]},0),/Invalid replay timeline/);
  assert.equal(validTimeline(null),false);assert.equal(validTimeline({frames:[{index:1,state:{players:[{},{}]}}]}),false);
}

// Hash parsing, paths and error wording.
{
  const id='0123456789abcdef0123456789abcdef',tok='fedcba9876543210fedcba9876543210';
  assert.deepEqual(parseReplayHash('#match='+id),{kind:'match',matchId:id});
  assert.deepEqual(parseReplayHash('shared='+tok),{kind:'shared',token:tok});
  assert.deepEqual(parseReplayHash(''),{kind:'none'});assert.deepEqual(parseReplayHash('#'),{kind:'none'});assert.deepEqual(parseReplayHash(undefined),{kind:'none'});
  for(const bad of ['#match='+id.toUpperCase(),'#match='+id+'0','#match='+id.slice(1),'#match=../'+id.slice(3),'#match='+id+'&x=1','#shared='+tok+'/timeline','#shared=','#shared=%2e%2e','#match','#watch='+id,'#x=1','#match= '+id])
    assert.equal(parseReplayHash(bad).kind,'invalid',bad);
  assert.equal(timelinePath({kind:'match',matchId:id}),'./api/replays/'+id+'/timeline');
  assert.equal(timelinePath({kind:'shared',token:tok}),'./api/shared-replays/'+tok+'/timeline');
  assert.throws(()=>timelinePath({kind:'match',matchId:'../x'}));assert.throws(()=>timelinePath({kind:'invalid'}));
  assert.equal(replayLink(id),'replay.html#match='+id);assert.equal(sharedLink(tok),'replay.html#shared='+tok);
  assert.deepEqual(parseReplayHash(replayLink(id).split('replay.html')[1]),{kind:'match',matchId:id});
  assert.equal(profileToken(JSON.stringify({id,token:'a'.repeat(64)})),'a'.repeat(64));
  for(const bad of [null,'','{',JSON.stringify({token:'a'.repeat(63)}),JSON.stringify({token:'A'.repeat(64)}),JSON.stringify(null)])assert.equal(profileToken(bad),null);
  assert.match(loadError(404,'match'),/not one of your matches/);assert.match(loadError(404,'shared'),/revoked/);
  assert.match(loadError(409,'match'),/newer server/);assert.match(loadError(401,'match'),/profile/);assert.match(loadError(500),/HTTP 500/);
  assert.match(missingProfile,/guest profile/);
}

// HTTP: the pages are served, and the saved and shared flow works end to end.
{
  const server=createMatchServer({limiter:null});await new Promise(r=>server.listen(0,'127.0.0.1',r));
  try{
    const base='http://127.0.0.1:'+server.address().port;
    for(const [file,type] of [['replay.html','text/html'],['replay.js','text/javascript'],['replay-view.js','text/javascript']]){
      const res=await fetch(base+'/'+file);assert.equal(res.status,200,file+' served');assert.match(res.headers.get('content-type'),new RegExp(type));
      assert.equal(await res.text(),readFileSync(new URL('../'+file,import.meta.url),'utf8'));
    }
    const page=readFileSync(new URL('../replay.html',import.meta.url),'utf8');
    for(const id of ['firstStep','prevStep','playPause','nextStep','lastStep','stepCounter','replayStatus'])assert.ok(page.includes('id="'+id+'"'),id);
    assert.ok(page.includes('src="replay.js'));
    const online=await (await fetch(base+'/online.html')).text(),onlineJs=await (await fetch(base+'/online.js')).text();
    assert.match(online,/online\.js\?v=\d+/);assert.ok(onlineJs.includes("from './replay-view.js'")&&onlineJs.includes('Watch replay')&&onlineJs.includes('Share replay'));
    const post=(p,body,tok)=>fetch(base+p,{method:'POST',headers:{'content-type':'application/json',...(tok?{authorization:'Bearer '+tok}:{})},body:JSON.stringify(body)});
    const pj=async(...x)=>(await post(...x)).json();
    const a=await pj('/api/profile',{}),b=await pj('/api/profile',{}),c=await pj('/api/profile',{});
    assert.equal(profileToken(JSON.stringify(a)),a.token,'stored profile token passes the client check');
    const host=await pj('/api/rooms',{domain:'Gravebloom',profileToken:a.token}),guest=await pj('/api/rooms/'+host.room+'/join',{domain:'Bloodmoon',profileToken:b.token});
    const st=await fetch(base+'/api/rooms/'+host.room+'/state',{headers:{authorization:'Bearer '+host.token}}).then(r=>r.json());
    await post('/api/rooms/'+host.room+'/action',{revision:st.revision,type:'surrender'},host.token);
    const row=(await fetch(base+'/api/profile',{headers:{authorization:'Bearer '+a.token}}).then(r=>r.json())).recent[0];
    assert.ok(MATCH_ID.test(row.id));assert.equal(row.saved,true);assert.equal(row.shared,false);
    const target=parseReplayHash(replayLink(row.id).slice('replay.html'.length));
    const get=(p,tok)=>fetch(base+p.slice(1),tok?{headers:{authorization:'Bearer '+tok}}:{});
    const res=await get(timelinePath(target),a.token);assert.equal(res.status,200);
    const t=await res.json(),m=frameModel(t,Infinity);
    assert.match(m.action,/^Seat 1 .*surrendered\.$/);assert.match(m.result,/^Seat 2 .* won \(surrender\)\.$/);
    for(const x of [a.token,b.token,c.token,host.token,guest.token])assert.equal(JSON.stringify(m).includes(x),false);
    assert.equal((await get(timelinePath(target),c.token)).status,404,'not a player');
    const link=await (await post('/api/replays/'+row.id+'/share',{},a.token)).json();
    assert.ok(SHARE_TOKEN.test(link.token));
    const shared=parseReplayHash(sharedLink(link.token).slice('replay.html'.length));
    const sres=await get(timelinePath(shared));assert.equal(sres.status,200,'shared timeline needs no profile');
    assert.deepEqual(frameModel(await sres.json(),Infinity),m,'shared and saved views agree');
    await fetch(base+'/api/replays/'+row.id+'/share',{method:'DELETE',headers:{authorization:'Bearer '+a.token}});
    assert.equal((await get(timelinePath(shared))).status,404,'revoked link');
  }finally{server.close();}
}

{const css=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').match(/style\.css\?v=(\d+)/)?.[1];assert.ok(css('replay.html')&&css('replay.html')===css('online.html'),'replay.html uses the current style.css cache key');}
console.log('Replay view: '+models+' frame models from '+duels+' server duels ('+[...stepTypes].map(([k,v])=>k+' '+v).join(', ')+') match their frames with no seed, token or hidden card ('+hiddenChecked+' hidden-card checks); hash parsing, notices and HTTP pages plus saved/shared flow checked');
