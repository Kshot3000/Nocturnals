// Tournament lobby client: hash parsing, public render models, hidden
// information, served pages, and a real HTTP cup from sign-up to a live match.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createMatchServer} from '../server/multiplayer.mjs';
import {starter} from '../engine.js';
import {deckCommitment} from '../server/tournaments.mjs';
import {parseTournamentHash,isCupId,tournamentLink,listModel,lobbyModel,commitmentPayload,isEntryToken} from '../tournament-view.js';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);
const deckOf=d=>starter(cards,d).map(c=>c.id);
const throws=fn=>{try{fn();return false;}catch{return true;}};

{
  const id='0123456789abcdef';
  assert.equal(parseTournamentHash('#cup='+id),id);
  assert.equal(parseTournamentHash('cup='+id),id);
  assert.equal(parseTournamentHash('#cup='+id.toUpperCase()),id);
  assert.equal(parseTournamentHash('  #cup='+id+' '),id);
  for(const bad of ['','#','#cup=','#cup='+id.slice(1),'#cup='+id+'0','#cup='+id.slice(0,15)+'g','#cup='+id+'&x=1','#watch='+id,'#Cup='+id,null,undefined,42,{}])
    assert.equal(parseTournamentHash(bad),null,'rejects '+JSON.stringify(bad));
  assert.ok(isCupId(id));assert.ok(!isCupId(id.toUpperCase()));
  assert.equal(tournamentLink(id),'tournament.html#cup='+id);
  assert.equal(parseTournamentHash(new URL(tournamentLink(id),'https://example.test/play/online.html').hash),id);
  assert.ok(throws(()=>tournamentLink('nope')));
  assert.ok(isEntryToken('a'.repeat(64)));assert.ok(!isEntryToken('a'.repeat(63)));
}

{
  assert.deepEqual(listModel({tournaments:[{tournament:'0123456789abcdef',name:'Lantern Cup',size:4,entrants:1},{tournament:'nope',name:'x',size:4,entrants:0},{tournament:'0123456789abcdef',name:'bad',size:3,entrants:0}]}),[
    {tournament:'0123456789abcdef',name:'Lantern Cup',size:4,entrants:1,seatsLeft:3}
  ]);
  assert.deepEqual(listModel(null),[]);
  assert.ok(throws(()=>lobbyModel(null)));
  assert.ok(throws(()=>lobbyModel({phase:'open'})));
}

const server=createMatchServer({limiter:null});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const call=async(method,path,body,token)=>{
  const r=await fetch(base+path,{method,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body&&JSON.stringify(body)});
  return {status:r.status,body:await r.json()};
};

try{
  for(const f of ['tournament.html','tournament.js','tournament-view.js'])assert.equal((await fetch(base+'/'+f)).status,200,f+' is served');
  const page=readFileSync(new URL('../tournament.html',import.meta.url),'utf8');
  const js=readFileSync(new URL('../tournament.js',import.meta.url),'utf8');
  const online=readFileSync(new URL('../online.js',import.meta.url),'utf8');
  const css=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8').match(/style\.css\?v=(\d+)/)?.[1];
  assert.ok(css('tournament.html')&&css('tournament.html')===css('online.html'),'tournament.html uses the current style.css cache key');
  assert.ok(page.includes('tournament.js?v=1'));
  assert.ok(js.includes("from './tournament-view.js'")&&js.includes("sessionStorage.setItem('nocturnals-room'"));
  assert.ok(online.includes('tournament.html')&&online.includes('Tournaments'),'online lobby links to the cup page');
  for(const banned of ['style.css?v=','innerHTML'])assert.ok(!js.includes(banned)||banned!=='innerHTML','tournament.js does not write HTML strings');

  const made=await call('POST','/api/tournaments',{name:'Lobby Cup',size:4});
  assert.equal(made.status,201);
  const listed=listModel((await call('GET','/api/tournaments')).body);
  assert.ok(listed.some(t=>t.tournament===made.body.tournament&&t.entrants===0&&t.seatsLeft===4));

  const joined=[];
  for(const d of ['Umbral','Abyssal','Stormhowl']){
    const p=(await call('POST','/api/profile')).body.token;
    const j=await call('POST','/api/tournaments/'+made.body.tournament+'/join',{domain:d,deck:deckOf(d),profileToken:p});
    assert.equal(j.status,201,JSON.stringify(j.body));
    joined.push(j.body);
  }
  const open=await call('GET','/api/tournaments/'+made.body.tournament,null,joined[0].entry);
  const openModel=lobbyModel(open.body);
  assert.equal(openModel.phase,'open');assert.equal(openModel.entrants,3);assert.equal(openModel.you.number,1);
  assert.equal(openModel.you.canPlay,false);
  const openText=JSON.stringify(openModel);
  for(const secret of [joined[0].entry,joined[1].entry,joined[2].entry])assert.equal(openText.includes(secret),false,'entry token stays out of the lobby model');
  assert.equal(openText.includes('"deck"'),false,'decks stay hidden while the cup is open');
  assert.equal(openText.includes('"salt"'),false);
  assert.equal(openText.includes('"token"'),false);
  assert.equal(openText.includes('profile'),false);

  const lastProfile=(await call('POST','/api/profile')).body.token;
  const last=await call('POST','/api/tournaments/'+made.body.tournament+'/join',{domain:'Ironcrypt',deck:deckOf('Ironcrypt'),profileToken:lastProfile});
  assert.equal(last.status,201);
  joined.push(last.body);

  const live=await call('GET','/api/tournaments/'+made.body.tournament,null,joined[0].entry);
  const liveModel=lobbyModel(live.body);
  assert.equal(liveModel.phase,'running');
  assert.equal(liveModel.you.canPlay,true);
  assert.equal(liveModel.you.room,live.body.you.match.room);
  assert.equal(liveModel.you.seat,live.body.you.match.seat);
  const liveText=JSON.stringify(liveModel);
  assert.equal(liveText.includes(live.body.you.match.token),false,'seat token stays out of the render model');
  assert.equal(liveText.includes('"deck"'),false);
  const state=await call('GET','/api/rooms/'+live.body.you.match.room+'/state',null,live.body.you.match.token);
  assert.equal(state.status,200);assert.equal(state.body.tournament,made.body.tournament);

  const publicLive=lobbyModel((await call('GET','/api/tournaments/'+made.body.tournament)).body);
  assert.equal(publicLive.you,null);
  assert.equal(JSON.stringify(publicLive).includes(live.body.you.match.room),false,'public watchers do not get room codes');

  // Finish the cup by surrendering every live match until a champion remains.
  for(let n=0;n<8;n++){
    const snap=await call('GET','/api/tournaments/'+made.body.tournament,null,joined[0].entry);
    if(snap.body.phase==='finished')break;
    for(const entry of joined){
      const mine=await call('GET','/api/tournaments/'+made.body.tournament,null,entry.entry);
      const match=mine.body.you?.match;
      if(!match)continue;
      const st=await call('GET','/api/rooms/'+match.room+'/state',null,match.token);
      if(st.body.phase==='finished')continue;
      const surrender=await call('POST','/api/rooms/'+match.room+'/action',{revision:st.body.revision,type:'surrender'},match.token);
      assert.equal(surrender.status,200,JSON.stringify(surrender.body));
    }
  }
  const done=await call('GET','/api/tournaments/'+made.body.tournament);
  const doneModel=lobbyModel(done.body);
  assert.equal(doneModel.phase,'finished');
  assert.ok(doneModel.champion>=1&&doneModel.champion<=4);
  assert.equal(doneModel.players.length,4);
  for(const p of done.body.players){
    assert.equal(deckCommitment(p.domain,p.deck,p.salt),p.commitment);
    const hex=createHash('sha256').update(commitmentPayload(p.domain,p.deck,p.salt)).digest('hex');
    assert.equal(hex,p.commitment);
    const shown=doneModel.players.find(x=>x.number===p.number);
    assert.deepEqual(shown.deck,p.deck);assert.equal(shown.salt,p.salt);
  }
  assert.equal(JSON.stringify(doneModel).includes('"token"'),false);
}finally{
  await new Promise(r=>server.close(r));
}

{
  const stage=readFileSync(new URL('../tools/stage-client.mjs',import.meta.url),'utf8');
  const serverSrc=readFileSync(new URL('../server/multiplayer.mjs',import.meta.url),'utf8');
  for(const f of ['tournament.html','tournament.js','tournament-view.js']){
    assert.match(stage,new RegExp("'"+f.replace('.','\\.')+"'"));
    assert.match(serverSrc,new RegExp("'"+f.replace('.','\\.')+"'"));
  }
}

console.log('Tournament lobby: hash parsing, list/bracket models, hidden decks and tokens, live match handoff, revealed commitment checks, pages served');
