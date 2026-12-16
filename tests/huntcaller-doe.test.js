import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game,supported,starter} from '../engine.js';
import {MatchRooms} from '../server/matches.mjs';

const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
const doe=card('025');assert.ok(supported(doe));
const unit=(c,extra={})=>({card:c,id:Math.floor(Math.random()*1e9),atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
const guard=cards.find(c=>c.type==='Monster'&&c.keywords.includes('Guard')&&c.health>=4);
const prey=card('019');

// Online: only wounded, visible enemies can be hunted.
const rooms=new MatchRooms(cards);
const a=rooms.create({domain:'Bloodmoon'}),b=rooms.join(a.room,{domain:'Umbral'});
const state=x=>rooms.state(x.room,x.token);
const act=(x,type,args={})=>rooms.act(x.room,x.token,{revision:state(x).revision,type,...args});
act(a,'start',{mulligan:[]});
const [p,e]=rooms.rooms.get(a.room).duel.s.players;
e.board[0]=unit(prey,{hp:prey.health-1});
e.board[1]=unit(prey);
e.board[2]=unit(prey,{hp:1,stalk:true});
p.board[4]=unit(guard);
p.hand=[doe];p.moon=9;
const opts=state(a).actions.plays[0].filter(o=>o.kind==='summon');
assert.deepEqual(opts.map(o=>o.target),[0]);
assert.match(opts[0].label,/Hunt/);
act(a,'play',{hand:0,choice:0});
assert.equal(e.board[0].huntedOn,e.turn+1);
assert.equal(state(b).players[1].board[0].huntedOn,e.turn+1);
act(a,'end');
// The hunted monster ends its turn without attacking: it is driven into the Guard.
const guardHp=p.board[4].hp;
act(b,'end');
assert.ok(p.board[4]===null||p.board[4].hp<guardHp,'it struck the Guard');
assert.ok(e.board[0]===null||e.board[0].attacked===false,'turn passed after the forced strike');

function setup(extra={}){
  const d=game(cards,'Bloodmoon',()=>.5);d.start();
  const [me,foe]=d.s.players;foe.board[0]=unit(prey,{hp:2,...extra});me.hand=[doe];me.moon=9;
  assert.ok(d.play(0,0));d.end();
  return {d,me,foe};
}
// Without a Guard it strikes the Nightcaller.
{
  const {d,me,foe}=setup();const hp=me.hp;
  d.end();
  assert.equal(me.hp,hp-prey.attack);
}
// Attacking on its own satisfies the hunt; an unready monster is not forced.
{
  const {d,me,foe}=setup();const hp=me.hp;
  assert.ok(d.attack(0,-1));d.end();
  assert.equal(me.hp,hp-prey.attack);
}
{
  const {d,me,foe}=setup({ready:false});foe.board[0].ready=false;foe.attackLocked=true;const hp=me.hp;
  d.end();
  assert.equal(me.hp,hp);
}
// No wounded prey: Doe summons plainly.
{
  const d=game(cards,'Bloodmoon',()=>.5);d.start();
  const [me]=d.s.players;me.hand=[doe];me.moon=9;
  assert.deepEqual(d.options(0).filter(o=>o.kind==='summon').map(o=>o.label),['Summon · No wounded prey']);
}
assert.ok(!starter(cards,'Bloodmoon').some(c=>c.id==='FN-025'),'free starters unchanged');
console.log('Huntcaller Doe wounded targeting, Guard-forced strike, Nightcaller strike, voluntary attack and no prey passed');
