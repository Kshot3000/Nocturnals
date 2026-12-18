import {readFile} from 'node:fs/promises';
import {starter} from '../engine.js';
import assert from 'node:assert/strict';
import {createMatchServer} from '../server/multiplayer.mjs';
const server=createMatchServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
async function req(path,{body,token}={}){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return [r.status,await r.json()];}
try{
 const cards=(await Promise.all(['first-night','awakening'].map(async set=>
  JSON.parse(await readFile(new URL('../data/'+set+'.json',import.meta.url)))))).flatMap(set=>set.cards);
 const deck=starter(cards,'Gravebloom').slice(0,28).map(c=>c.id).concat('FN-048');
 const custom={domain:'Gravebloom',deck};
 const invalid={domain:'Gravebloom',deck:deck.slice(1)};
 assert.equal((await req('/api/queue',{body:invalid}))[0],400);
 const [,host]=await req('/api/rooms',{body:custom});
 const path='/api/rooms/'+host.room;
 assert.equal((await req(path+'/join',{body:invalid}))[0],400);
 const [,guest]=await req(path+'/join',{body:custom});
 for(const seat of [host,guest]){
  const [,view]=await req(path+'/state',{token:seat.token});
  assert.equal(view.hand.length,seat.seat===0?3:4);
  for(const player of view.players){
   assert.equal(player.deckCount+player.handCount,29);
   assert.equal(player.deck,undefined);
   assert.equal(player.hand,undefined);
  }
 }
 console.log('Weighted custom decks validated for both seats without exposing lists');
 const [status,a]=await req('/api/rooms',{body:{domain:'Gravebloom'}});assert.equal(status,201);const url='/api/rooms/'+a.room;
 assert.equal((await req(url+'/state',{token:a.token}))[1].phase,'waiting');
 assert.equal((await req(url+'/state'))[0],401);
 const [joined,b]=await req(url+'/join',{body:{domain:'Bloodmoon'}});assert.equal(joined,200);assert.notEqual(a.token,b.token);
 assert.equal((await req(url+'/join',{body:{domain:'Umbral'}}))[0],409);
 const [,initial]=await req(url+'/state',{token:a.token});assert.equal(initial.hand.length,3);assert.equal(initial.players[1].handCount,4);assert.deepEqual(initial.players[0].relics,[]);assert.equal(initial.players[0].keyUsed,false);assert.equal(initial.players[0].nightmareUsed,false);assert.equal(initial.players[0].attackLocked,false);assert.ok(!('hand' in initial.players[1]));assert.ok(!('deck' in initial.players[0]));assert.ok(!('log' in initial));
 assert.equal((await req(url+'/action',{token:b.token,body:{revision:initial.revision,type:'start',mulligan:[]}}))[0],409);
 const [started,s]=await req(url+'/action',{token:a.token,body:{revision:initial.revision,type:'start',mulligan:[]}});assert.equal(started,200);assert.equal(s.phase,'duel');
 assert.equal((await req(url+'/action',{token:a.token,body:{revision:initial.revision,type:'end'}}))[0],409);
 assert.equal((await req(url+'/action',{token:a.token,body:{revision:s.revision,type:'play',hand:999,choice:0}}))[0],409);
 const [ended,next]=await req(url+'/action',{token:a.token,body:{revision:s.revision,type:'end'}});assert.equal(ended,200);assert.equal(next.active,1);
 const [,reconnected]=await req(url+'/state',{token:b.token});assert.equal(reconnected.revision,next.revision);assert.equal(reconnected.seat,1);assert.ok(reconnected.actions);
 let current=reconnected,turns=0,forecasts=0;
 while(current.phase==='duel'&&turns++<200){
   const credential=current.active===0?a.token:b.token;
   [,current]=await req(url+'/state',{token:credential});
   const act=async(type,params={})=>{const [status,data]=await req(url+'/action',{token:credential,body:{type,revision:current.revision,...params}});assert.equal(status,200);current=data;};
   if(current.actions?.shard)await act('shard');
   for(let n=0;n<30&&current.phase==='duel';n++){const hand=current.actions.plays.findIndex(o=>o.length);if(hand<0)break;await act('play',{hand,choice:0});}
   for(let slot=0;slot<5&&current.phase==='duel';slot++){
    const ts=current.actions.attacks[slot],foreseen=current.actions.strikePreviews[slot];
    assert.deepEqual(foreseen.map(p=>p.target),ts,'only legal targets have a forecast');
    if(ts.length){
     const other=credential===a.token?b.token:a.token;
     const [,waiting]=await req(url+'/state',{token:other});
     assert.equal(waiting.actions,null,'inactive seat receives no attack options or forecasts');
     const target=ts.includes(-1)?-1:ts[0];
     const impact=foreseen.find(p=>p.target===target);
     assert.ok(Number.isInteger(impact.dealt)&&Number.isInteger(impact.back));
     forecasts++;
     await act('attack',{slot,target});
    }
   }
   if(current.phase==='duel')await act('end');
 }
 assert.equal(current.phase,'finished');
 assert.ok(forecasts>0,'played an actual forecast strike');
 assert.equal((await fetch(base+'/online.html')).status,200);for(const file of ['effects.js','feel.js','data/witching-hour.json','data/long-procession.json','data/lantern-fair.json','data/before-dawn.json'])assert.equal((await fetch(base+'/'+file)).status,200,file);
 const [queued,q1]=await req('/api/queue',{body:{domain:'Umbral'}});assert.equal(queued,201);assert.equal(q1.status,'waiting');
 assert.equal((await req('/api/queue/status',{token:'f'.repeat(64)}))[0],404);
 const [queued2,q2]=await req('/api/queue',{body:{domain:'Ironcrypt'}});assert.equal(queued2,201);assert.equal(q2.status,'matched');
 const [,matched]=await req('/api/queue/status',{token:q1.ticket});assert.equal(matched.status,'matched');assert.equal(matched.match.room,q2.match.room);assert.notEqual(matched.match.token,q2.match.token);
 assert.equal((await req('/api/queue/cancel',{token:q1.ticket,body:{}}))[0],409);
 const matchUrl='/api/rooms/'+matched.match.room;
 const [,secondView]=await req(matchUrl+'/state',{token:q2.match.token});assert.equal(secondView.active,0);
 const [surrendered,final]=await req(matchUrl+'/action',{token:q2.match.token,body:{revision:secondView.revision,type:'surrender'}});assert.equal(surrendered,200);assert.equal(final.winner,0);assert.equal(final.phase,'finished');
 assert.equal((await req(matchUrl+'/action',{token:q2.match.token,body:{revision:final.revision,type:'surrender'}}))[0],409);
 const [,q3]=await req('/api/queue',{body:{domain:'Abyssal'}});assert.equal(q3.status,'waiting');assert.equal((await req('/api/queue/cancel',{token:q3.ticket,body:{}}))[0],200);assert.equal((await req('/api/queue/status',{token:q3.ticket}))[0],404);
 console.log('Casual matchmaking, private ticket recovery, cancellation and surrender passed');
 console.log('HTTP private room creation, join, reconnect, hidden information and action validation passed');
}finally{await new Promise(r=>server.close(r));}
