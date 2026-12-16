import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const skysplit=card('077'),rent=card('120');
assert.ok(supported(skysplit)&&supported(rent));
const unit=(c,extra={})=>({card:c,id:Math.floor(Math.random()*1e9),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
const pick=(list,re)=>{const i=list.findIndex(o=>re.test(o.label));assert.ok(i>=0,'missing '+re);return i;};

// Skysplit online: four single points, nothing else allowed until done.
{
  const rooms=new MatchRooms(cards);
  const a=rooms.create({domain:'Stormhowl'}),b=rooms.join(a.room,{domain:'Umbral'});
  const state=x=>rooms.state(x.room,x.token);
  const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
  act(a,'start',{mulligan:[]});
  const duel=rooms.rooms.get(a.room).duel,[p,e]=duel.s.players;
  e.board[0]=unit(card('017'));e.board[1]=unit(card('019'));e.board[2]=unit(card('019'),{stalk:true});
  p.hand=[skysplit,card('017')];p.moon=9;
  act(a,'play',{hand:0,choice:0});
  assert.equal(state(a).pending.kind,'split');assert.equal(state(a).pending.left,4);
  assert.equal(state(b).choices.length,0);
  const labels=state(a).choices.map(o=>o.label);
  assert.ok(!labels.some(l=>l.includes('enemy slot 3')),'hidden enemies are safe');
  assert.deepEqual(state(a).actions.plays[0],[]);assert.equal(state(a).actions.end,false);
  assert.throws(()=>act(a,'end'));
  assert.throws(()=>act(b,'choose',{choice:0}));
  act(a,'choose',{choice:pick(state(a).choices,/enemy slot 1/)});
  assert.equal(e.board[0],null,'a 1-health monster falls');
  const hp=e.hp;
  for(let i=0;i<3;i++)act(a,'choose',{choice:pick(state(a).choices,/enemy Nightcaller/)});
  assert.equal(e.hp,hp-3);
  assert.equal(state(a).pending,null);
  assert.equal(state(a).actions.end,true);
  // Timeout settles a pending split before passing the turn.
  act(a,'end');act(b,'end');
  p.hand=[skysplit];p.moon=9;act(a,'play',{hand:0,choice:0});
  rooms.now=()=>Date.now()+1e9;rooms.expireTurn(rooms.rooms.get(a.room));
  assert.equal(duel.s.pending,null);assert.equal(duel.s.active,1);
}

// The Rent Is Due online: caster answers first, then the opponent off-turn.
{
  const rooms=new MatchRooms(cards);
  const a=rooms.create({domain:'Bloodmoon'}),b=rooms.join(a.room,{domain:'Umbral'});
  const state=x=>rooms.state(x.room,x.token);
  const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
  act(a,'start',{mulligan:[]});
  const [p,e]=rooms.rooms.get(a.room).duel.s.players;
  p.board[0]=unit(card('017'));e.board[0]=unit(card('019'));e.board[1]=unit(card('001'));
  p.hand=[rent];p.moon=9;
  act(a,'play',{hand:0,choice:state(a).actions.plays[0].findIndex(o=>o.kind==='nightmare')});
  assert.equal(state(a).pending.seat,0);
  assert.deepEqual(state(a).choices.map(o=>o.label),['Pay 4 Health','Sacrifice '+card('017').name+' · slot 1']);
  act(a,'choose',{choice:1});
  assert.equal(p.board[0],null);
  assert.equal(state(b).pending.seat,1);
  assert.equal(state(b).choices.length,3);
  const hp=e.hp;
  act(b,'choose',{choice:0});
  assert.equal(e.hp,hp-4);
  assert.ok(e.board[0]&&e.board[1]);
  assert.equal(state(a).pending,null);
}

// Local: a Nightcaller with no monsters pays automatically; paying can be lethal.
{
  const d=game(cards,'Bloodmoon',()=>.5);d.start();
  const [me,foe]=d.s.players;me.hand=[rent];me.moon=9;foe.hp=4;
  me.board[0]=unit(card('017'));
  assert.ok(d.play(0,d.options(0).findIndex(o=>o.kind==='nightmare')));
  assert.ok(d.choose(1));
  assert.equal(d.s.phase,'finished');assert.equal(d.s.winner,0);assert.equal(d.s.pending,null);
}
// Practice AI: settles its own choices and waits for the human on Rent.
{
  const d=game(cards,'Bloodmoon',()=>.5);d.start();
  const [me,ai]=d.s.players;me.board[0]=unit(card('017'));
  d.end();ai.hand=[rent];ai.moon=9;ai.board[0]=unit(card('017'));ai.deck=[...ai.deck];
  d.ai();
  assert.equal(d.s.pending?.seat,0,'AI waits for the human answer');
  assert.ok(ai.board[0]===null||ai.hp<30,'AI already paid its own rent');
  assert.ok(d.choose(0));
  d.ai();
  assert.equal(d.s.active,0,'AI finished its turn');
}
{
  const d=game(cards,'Stormhowl',()=>.5);d.start();
  const [me,ai]=d.s.players;me.board[0]=unit(card('017'));const hp=me.hp;
  d.end();ai.hand=[skysplit];ai.moon=9;
  d.ai();
  assert.equal(d.s.pending,null);
  assert.equal(me.board[0],null,'AI kills what it can');
  assert.ok(me.hp<hp);
}
console.log('Skysplit point-by-point split, hidden targets, action lock, timeout settle; Rent Is Due turn-order answers, auto-pay, lethal pay and AI passed');
