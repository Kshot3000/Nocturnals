import assert from 'node:assert/strict';
import {createMatchServer} from '../server/multiplayer.mjs';
const server=createMatchServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
async function req(path,{body,token}={}){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'content-type':'application/json'}),...(token?{authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});return [r.status,await r.json()];}
try{
 const [status,a]=await req('/api/rooms',{body:{domain:'Gravebloom'}});assert.equal(status,201);const url='/api/rooms/'+a.room;
 assert.equal((await req(url+'/state',{token:a.token}))[1].phase,'waiting');
 assert.equal((await req(url+'/state'))[0],401);
 const [joined,b]=await req(url+'/join',{body:{domain:'Bloodmoon'}});assert.equal(joined,200);assert.notEqual(a.token,b.token);
 assert.equal((await req(url+'/join',{body:{domain:'Umbral'}}))[0],409);
 const [,initial]=await req(url+'/state',{token:a.token});assert.equal(initial.hand.length,3);assert.equal(initial.players[1].handCount,4);assert.ok(!('hand' in initial.players[1]));assert.ok(!('deck' in initial.players[0]));assert.ok(!('log' in initial));
 assert.equal((await req(url+'/action',{token:b.token,body:{revision:initial.revision,type:'start',mulligan:[]}}))[0],409);
 const [started,s]=await req(url+'/action',{token:a.token,body:{revision:initial.revision,type:'start',mulligan:[]}});assert.equal(started,200);assert.equal(s.phase,'duel');
 assert.equal((await req(url+'/action',{token:a.token,body:{revision:initial.revision,type:'end'}}))[0],409);
 assert.equal((await req(url+'/action',{token:a.token,body:{revision:s.revision,type:'play',hand:999,choice:0}}))[0],409);
 const [ended,next]=await req(url+'/action',{token:a.token,body:{revision:s.revision,type:'end'}});assert.equal(ended,200);assert.equal(next.active,1);
 const [,reconnected]=await req(url+'/state',{token:b.token});assert.equal(reconnected.revision,next.revision);assert.equal(reconnected.seat,1);assert.ok(reconnected.actions);
 let current=reconnected,turns=0;
 while(current.phase==='duel'&&turns++<200){
   const credential=current.active===0?a.token:b.token;
   [,current]=await req(url+'/state',{token:credential});
   const act=async(type,params={})=>{const [status,data]=await req(url+'/action',{token:credential,body:{type,revision:current.revision,...params}});assert.equal(status,200);current=data;};
   if(current.actions?.shard)await act('shard');
   for(let n=0;n<30&&current.phase==='duel';n++){const hand=current.actions.plays.findIndex(o=>o.length);if(hand<0)break;await act('play',{hand,choice:0});}
   for(let slot=0;slot<5&&current.phase==='duel';slot++){const ts=current.actions.attacks[slot];if(ts.length)await act('attack',{slot,target:ts.includes(-1)?-1:ts[0]});}
   if(current.phase==='duel')await act('end');
 }
 assert.equal(current.phase,'finished');
 assert.equal((await fetch(base+'/online.html')).status,200);
 console.log('HTTP private room creation, join, reconnect, hidden information and action validation passed');
}finally{await new Promise(r=>server.close(r));}
