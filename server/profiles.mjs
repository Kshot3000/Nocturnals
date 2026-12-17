// Anonymous, wallet-free casual statistics. Not ranked accounts.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
import {DEFAULT_RATING,rateMatch,displayRating} from './rating.mjs';
const hash=t=>createHash('sha256').update(t).digest('hex');
// Per-viewer opponent tag (see opponents()).
export const rivalTag=(viewer,opponent)=>hash('rival:'+viewer+':'+opponent).slice(0,8);
const invalid=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export class GuestProfiles{
 constructor(path=':memory:',{replayLimit=20000}={}){
  this.replayLimit=replayLimit;
  this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, created INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, first TEXT, second TEXT, first_domain TEXT NOT NULL, second_domain TEXT NOT NULL, winner INTEGER NOT NULL, reason TEXT NOT NULL, completed INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS match_first ON matches(first); CREATE INDEX IF NOT EXISTS match_second ON matches(second); CREATE TABLE IF NOT EXISTS ratings(id TEXT PRIMARY KEY, rating REAL NOT NULL, rd REAL NOT NULL, volatility REAL NOT NULL, rated INTEGER NOT NULL DEFAULT 0); CREATE TABLE IF NOT EXISTS replays(id TEXT PRIMARY KEY, record TEXT NOT NULL, completed INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS replay_completed ON replays(completed); CREATE TABLE IF NOT EXISTS replay_shares(secret TEXT PRIMARY KEY, match_id TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL, UNIQUE(match_id,owner));');
 }
 create(){const id=randomBytes(16).toString('hex'),token=randomBytes(32).toString('hex');this.db.prepare('INSERT INTO guests VALUES(?,?,?)').run(id,hash(token),Date.now());return {id,token};}
 authenticate(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))invalid('Invalid guest credential',401);const row=this.db.prepare('SELECT id FROM guests WHERE secret=?').get(hash(token));if(!row)invalid('Unknown guest credential',401);return row.id;}
 record({id,seats,winner,reason,completed}){if(![0,1,'draw'].includes(winner)||seats.length!==2)return false;const first=seats[0].profile??null,second=seats[1].profile??null;if(!first&&!second)return false;if(first&&first===second)invalid('Duplicate profile');this.db.exec('BEGIN');try{const r=this.db.prepare('INSERT OR IGNORE INTO matches VALUES(?,?,?,?,?,?,?,?)').run(id,first,second,seats[0].domain,seats[1].domain,winner==='draw'?-1:winner,reason,completed);if(r.changes===1&&first&&second)this.rate(first,second,winner);this.db.exec('COMMIT');return r.changes===1;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 // Only matches between two signed-in guests move the skill estimate. The match
 // row and both ratings commit together, so a failed rating cannot leave a
 // recorded match that the idempotent retry would skip forever.
 rating(id){const row=this.db.prepare('SELECT rating,rd,volatility,rated FROM ratings WHERE id=?').get(id);return row?{rating:row.rating,rd:row.rd,volatility:row.volatility,rated:row.rated}:{...DEFAULT_RATING,rated:0};}
 rate(first,second,winner){const a=this.rating(first),b=this.rating(second),[na,nb]=rateMatch(a,b,winner),put=this.db.prepare('INSERT OR REPLACE INTO ratings VALUES(?,?,?,?,?)');put.run(first,na.rating,na.rd,na.volatility,a.rated+1);put.run(second,nb.rating,nb.rd,nb.volatility,b.rated+1);}
 // Saved replays: the exact replay record of a recorded match, kept so a
 // participant can watch it after the room is gone (match history "Watch").
 // Only matches already in the matches table are kept, the oldest beyond
 // replayLimit are dropped, and only a guest who played in the match may
 // read one (it shows both decks and every hidden hand).
 saveReplay(record,completed){if(!record||typeof record.matchId!=='string')return false;if(!this.db.prepare('SELECT 1 FROM matches WHERE id=?').get(record.matchId))return false;const r=this.db.prepare('INSERT OR IGNORE INTO replays VALUES(?,?,?)').run(record.matchId,JSON.stringify(record),completed);if(r.changes===1&&this.db.prepare('DELETE FROM replays WHERE id IN (SELECT id FROM replays ORDER BY completed DESC, id LIMIT -1 OFFSET ?)').run(this.replayLimit).changes){this.db.exec('DELETE FROM replay_shares WHERE NOT EXISTS (SELECT 1 FROM replays r WHERE r.id=replay_shares.match_id)');}return r.changes===1;}
 savedReplay(token,matchId){const id=this.authenticate(token);if(typeof matchId!=='string'||!/^[a-f0-9]{32}$/.test(matchId))invalid('Unknown match',404);const row=this.db.prepare('SELECT r.record FROM replays r JOIN matches m ON m.id=r.id WHERE r.id=? AND (m.first=? OR m.second=?)').get(matchId,id,id);if(!row)invalid('Replay unavailable',404);return JSON.parse(row.record);}
 // Share links: a player of a saved replay can mint a link anyone can open
 // without a profile (GET /api/shared-replays/:token). Only a hash of the
 // token is stored, so minting again replaces your previous link (the old one
 // stops working) and unshare revokes it. The other player's link is separate.
 // Links die with the replay when the store drops it.
 shareReplay(token,matchId){const id=this.authenticate(token);this.savedReplay(token,matchId);const link=randomBytes(16).toString('hex');this.db.prepare('INSERT OR REPLACE INTO replay_shares VALUES(?,?,?,?)').run(hash('share:'+link),matchId,id,Date.now());return {token:link,path:'/api/shared-replays/'+link};}
 unshareReplay(token,matchId){const id=this.authenticate(token);this.savedReplay(token,matchId);return {revoked:this.db.prepare('DELETE FROM replay_shares WHERE match_id=? AND owner=?').run(matchId,id).changes===1};}
 sharedReplay(link){if(typeof link!=='string'||!/^[a-f0-9]{32}$/.test(link))invalid('Replay unavailable',404);const row=this.db.prepare('SELECT r.record FROM replay_shares s JOIN replays r ON r.id=s.match_id WHERE s.secret=?').get(hash('share:'+link));if(!row)invalid('Replay unavailable',404);return JSON.parse(row.record);}
 stats(token){const id=this.authenticate(token);const totals=this.db.prepare('SELECT count(*) AS played, coalesce(sum(CASE WHEN (first=? AND winner=0) OR (second=? AND winner=1) THEN 1 ELSE 0 END),0) AS wins, coalesce(sum(CASE WHEN winner=-1 THEN 1 ELSE 0 END),0) AS draws FROM matches WHERE first=? OR second=?').get(id,id,id,id);const recent=this.db.prepare('SELECT id,first_domain,second_domain,winner,reason,completed, CASE WHEN first=? THEN 0 ELSE 1 END AS seat, CASE WHEN first=? THEN second ELSE first END AS opp, EXISTS(SELECT 1 FROM replays r WHERE r.id=matches.id) AS saved, EXISTS(SELECT 1 FROM replay_shares s WHERE s.match_id=matches.id AND s.owner=?) AS shared FROM matches WHERE first=? OR second=? ORDER BY completed DESC LIMIT 20').all(id,id,id,id,id).map(({opp,saved,shared,...m})=>({...m,opponent:opp?rivalTag(id,opp):null,saved:Boolean(saved),shared:Boolean(shared)}));return {id,played:totals.played,wins:totals.wins,draws:totals.draws,losses:totals.played-totals.wins-totals.draws,skill:{...displayRating(this.rating(id)),rated:this.rating(id).rated},byGod:this.split(id,'mine'),vsGod:this.split(id,'theirs'),opponents:this.opponents(id),recent};}
 // Win/loss split per god: 'mine' groups by the god this profile played,
 // 'theirs' by the opponent's god. Most played first, then by name.
 split(id,side){const col=side==='mine'?'CASE WHEN first=? THEN first_domain ELSE second_domain END':'CASE WHEN first=? THEN second_domain ELSE first_domain END';
  return this.db.prepare('SELECT '+col+' AS domain, count(*) AS played, sum(CASE WHEN (first=? AND winner=0) OR (second=? AND winner=1) THEN 1 ELSE 0 END) AS wins, sum(CASE WHEN winner=-1 THEN 1 ELSE 0 END) AS draws FROM matches WHERE first=? OR second=? GROUP BY domain ORDER BY played DESC, domain').all(id,id,id,id,id)
   .map(r=>({domain:r.domain,played:r.played,wins:r.wins,draws:r.draws,losses:r.played-r.wins-r.draws,winRate:Math.round(100*r.wins/r.played)}));}
 // Recent opponents: head-to-head records against other signed-in guests,
 // most recently played first. Opponents appear only as a tag that is stable
 // for this viewer but different for every viewer, so guest ids never leave
 // the server and two players can't match up tags to follow someone around.
 // Anonymous opponents are left out (there is no one to tag).
 opponents(id,limit=10){
  return this.db.prepare('SELECT CASE WHEN first=? THEN second ELSE first END AS opp, CASE WHEN first=? THEN second_domain ELSE first_domain END AS lastGod, max(completed) AS last, count(*) AS played, sum(CASE WHEN (first=? AND winner=0) OR (second=? AND winner=1) THEN 1 ELSE 0 END) AS wins, sum(CASE WHEN winner=-1 THEN 1 ELSE 0 END) AS draws FROM matches WHERE (first=? AND second IS NOT NULL) OR (second=? AND first IS NOT NULL) GROUP BY opp ORDER BY last DESC, opp LIMIT ?').all(id,id,id,id,id,id,limit)
   .map(r=>({opponent:rivalTag(id,r.opp),played:r.played,wins:r.wins,draws:r.draws,losses:r.played-r.wins-r.draws,lastGod:r.lastGod,last:r.last}));}
 close(){this.db.close();}
}
