// Replay versions: every replay record carries a format and a rules
// fingerprint, the fingerprint tracks the cards and engine, and records from
// before versions, from changed rules or from a newer server are flagged.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MatchRooms} from '../server/matches.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {REPLAY_FORMAT,replayCompatibility,replayDuel,replayVersion,rulesVersion} from '../server/replay.mjs';

const cards=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'].flatMap(set=>JSON.parse(readFileSync(new URL('../data/'+set+'.json',import.meta.url))).cards);

// Fingerprint: stable, short hex, and sensitive to any card change.
{
  const v=rulesVersion(cards);
  assert.match(v,/^[a-f0-9]{16}$/);
  assert.equal(rulesVersion(structuredClone(cards)),v,'same cards, same fingerprint');
  const tweaked=structuredClone(cards);tweaked[0]={...tweaked[0],attack:(tweaked[0].attack??0)+1};
  assert.notEqual(rulesVersion(tweaked),v,'a stat change moves the fingerprint');
  assert.notEqual(rulesVersion(cards.slice(1)),v,'a removed card moves the fingerprint');
  assert.deepEqual(replayVersion(cards),{format:REPLAY_FORMAT,rules:v});
  assert.throws(()=>rulesVersion(null),/array/);
}

// Live and saved records carry the version, and it checks out as current.
const profiles=new GuestProfiles(':memory:');
try{
  const rooms=new MatchRooms(cards,{profiles});
  const a=profiles.create(),b=profiles.create();
  const host=rooms.create({domain:'Umbral',profileToken:a.token}),guest=rooms.join(host.room,{domain:'Abyssal',profileToken:b.token});
  const v=rooms.state(host.room,guest.token);rooms.act(host.room,guest.token,{revision:v.revision,type:'surrender'});
  const live=rooms.replay(host.room,host.token);
  assert.deepEqual(live.version,replayVersion(cards));
  const saved=profiles.savedReplay(a.token,live.matchId);
  assert.deepEqual(saved.version,live.version,'saved record keeps the version');
  assert.deepEqual(replayCompatibility(cards,saved),{ok:true,status:'current'});
  assert.equal(replayDuel(cards,saved).s.winner,live.winner,'versioned record still rebuilds');

  // Older and foreign records.
  const {version,...old}=saved;
  assert.deepEqual(replayCompatibility(cards,old),{ok:false,status:'unversioned'});
  const changed=structuredClone(cards);changed.pop();
  assert.deepEqual(replayCompatibility(changed,saved),{ok:false,status:'rules-changed'});
  assert.deepEqual(replayCompatibility(cards,{...saved,version:{format:REPLAY_FORMAT+1,rules:version.rules}}),{ok:false,status:'newer-format'});
  for(const bad of ['x',{format:'1',rules:version.rules},{format:1},{format:0,rules:version.rules},{format:-1,rules:version.rules},{format:1,rules:'not-hex'}])assert.throws(()=>replayCompatibility(cards,{...saved,version:bad}),/Invalid replay version/);
}finally{profiles.close?.();}

console.log('Replay versions: format + rules fingerprint on live and saved records, card changes detected, unversioned/changed/newer records flagged');
