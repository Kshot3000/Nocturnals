import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {game} from '../engine.js';
import {tally,emptyStats,advanceQuests} from '../ladder.js';
import {eventLines} from '../watch-view.js';

// Mirror Twin and The Understudy change form without ascending. Their public
// evolve events carry copy:true, so the "Ascend 2 monsters" daily quest and
// the spectator chronicle count only real ascensions.
const cards=JSON.parse(readFileSync(new URL('../data/first-night.json',import.meta.url))).cards;
const card=id=>cards.find(c=>c.id==='FN-'+id);
let serial=5000;
const unit=(c,extra={})=>({card:c,id:++serial,atk:c.attack,hp:c.health,armour:0,ready:true,attacked:false,born:0,stalk:false,...extra});
const fresh=d=>{const seq=d.s.eventSeq;return ()=>d.s.events.filter(e=>e.seq>seq);};
const ascendsFor=(events,seat)=>tally(emptyStats(),events,seat).ascends;

// Mirror Twin: copying on summon is a summon, shedding the copy at end of turn is a copy change.
{
  const d=game(cards,'Umbral',()=>.5,null,'Bloodmoon');d.start();
  const [me,foe]=d.s.players;
  foe.board[0]=unit(card('019'));
  me.hand=[card('106')];me.moon=9;
  const since=fresh(d);
  const choice=d.options(0).findIndex(o=>o.kind==='summon'&&o.side===1&&o.target===0);
  assert.ok(choice>=0,'Mirror Twin can copy the visible enemy');
  assert.ok(d.play(0,choice));
  assert.ok(d.end());
  const events=since();
  const evolves=events.filter(e=>e.type==='evolve'&&e.seat===0);
  assert.equal(evolves.length,1,'one form change when the copy reverts');
  assert.equal(evolves[0].copy,true);
  assert.equal(evolves[0].card,'FN-106');
  assert.equal(ascendsFor(events,0),0,'a Mirror Twin revert is not an ascension');
  assert.match(eventLines(evolves).map(l=>l.text).join('\n'),/takes the form of Mirror Twin/);
}

// The Understudy: taking and dropping a fallen ally's role are both copy changes.
{
  const d=game(cards,'Bloodmoon',()=>.5,null,'Bloodmoon');d.start();
  const [me,foe]=d.s.players;
  me.board[0]=unit(card('105'));
  me.board[1]=unit(card('019'),{hp:1});
  foe.board[0]=unit(card('017'));
  d.end();
  const since=fresh(d);
  assert.ok(d.attack(0,1),'the enemy kills the 1-Health ally');
  assert.equal(me.board[0].card.id,'FN-019');
  assert.ok(d.end());
  const events=since();
  const evolves=events.filter(e=>e.type==='evolve'&&e.seat===0);
  assert.deepEqual(evolves.map(e=>[e.card,e.copy]),[['FN-019',true],['FN-105',true]]);
  assert.equal(ascendsFor(events,0),0,'Understudy roles are not ascensions');
  const quests=[{id:'ascend2',progress:0,done:false}];
  advanceQuests(quests,tally(emptyStats(),events,0),'Bloodmoon');
  assert.equal(quests[0].progress,0);
}

// A real ascension still emits a plain evolve and counts for the quest.
{
  const d=game(cards,'Umbral',()=>.5,null,'Bloodmoon');d.start();
  const [me]=d.s.players;
  me.board[0]=unit(card('001'));
  me.hand=[card('002')];me.moon=9;
  const since=fresh(d);
  const choice=d.options(0).findIndex(o=>o.kind==='ascend');
  assert.ok(choice>=0,'Murkling can ascend to Stalkshade');
  assert.ok(d.play(0,choice));
  const events=since();
  const evolve=events.find(e=>e.type==='evolve');
  assert.equal(evolve.card,'FN-002');
  assert.equal(evolve.copy,undefined);
  assert.equal(ascendsFor(events,0),1);
  assert.match(eventLines([evolve]).map(l=>l.text).join('\n'),/ascends into Stalkshade/);
}

console.log('Copy events: Mirror Twin and Understudy form changes are marked copy and never count as ascensions');
