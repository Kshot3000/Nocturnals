import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const answer=card('112'),cheap=card('113'),costly=cards.find(c=>c.type==='Rite'&&c.cost>3&&supported(c)&&c.domain==='Moonless');
assert.ok(supported(answer));assert.ok(cheap.cost<=3);
const riteChoice=(opts)=>opts.findIndex(o=>o.kind==='rite');

// Online: the counter waits through turns and stops the next cheap enemy Rite.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Umbral'}),b=rooms.join(a.room,{domain:'Bloodmoon'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
p.hand=[answer,cheap];p.moon=9;
act(a,'play',{hand:0,choice:riteChoice(state(a).actions.plays[0])});
assert.equal(p.answers,1);
act(a,'play',{hand:0,choice:riteChoice(state(a).actions.plays[0])});
assert.equal(p.answers,1,'own Rites pass');
act(a,'end');act(b,'end');act(a,'end');
e.hand=[cheap,cheap];e.moon=5;
act(b,'play',{hand:0,choice:riteChoice(state(b).actions.plays[0])});
assert.equal(e.moon,5-cheap.cost,'Moonlight is still spent');
assert.equal(e.debt||0,0,'no effect');
assert.equal(p.answers,0);
assert.equal(e.discard.at(-1).id,cheap.id,'a countered Rite goes to the Mulch');
assert.equal(e.hand.length,1);
e.moon=9;act(b,'play',{hand:0,choice:riteChoice(state(b).actions.plays[0])});
assert.equal(e.debt,2,'only one Rite is countered');

// Costlier Rites and Nightmares slip past without using it up.
{
  const d=game(cards,'Umbral',()=>.5);d.start();
  const [me,foe]=d.s.players;me.answers=1;d.end();
  if(costly){foe.hand=[costly];foe.moon=9;const i=riteChoice(d.options(0));if(i>=0){assert.ok(d.play(0,i));assert.equal(me.answers,1);}}
  const nightmare=cards.find(c=>c.type==='Nightmare'&&supported(c)&&c.cost<=3&&(c.domain==='Moonless'||c.domain==='Bloodmoon'));
  if(nightmare){foe.hand=[nightmare];foe.moon=9;foe.nightmareUsed=false;const i=d.options(0).findIndex(o=>o.kind==='nightmare');if(i>=0){assert.ok(d.play(0,i));assert.equal(me.answers,1);}}
}
console.log("Don't Answer waiting counter, own Rites, Moonlight spent, single use, costly Rites and Nightmares passed");
