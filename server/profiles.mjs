// Anonymous, wallet-free casual statistics. Not ranked accounts.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,createHash} from 'node:crypto';
const hash=t=>createHash('sha256').update(t).digest('hex');
const invalid=(message,status=400)=>{throw Object.assign(Error(message),{status});};
export class GuestProfiles{
 constructor(path=':memory:'){
  this.db=new DatabaseSync(path);
  this.db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS guests(id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, created INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, first TEXT, second TEXT, first_domain TEXT NOT NULL, second_domain TEXT NOT NULL, winner INTEGER NOT NULL, reason TEXT NOT NULL, completed INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS match_first ON matches(first); CREATE INDEX IF NOT EXISTS match_second ON matches(second);');
 }
 create(){const id=randomBytes(16).toString('hex'),token=randomBytes(32).toString('hex');this.db.prepare('INSERT INTO guests VALUES(?,?,?)').run(id,hash(token),Date.now());return {id,token};}
 authenticate(token){if(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token))invalid('Invalid guest credential',401);const row=this.db.prepare('SELECT id FROM guests WHERE secret=?').get(hash(token));if(!row)invalid('Unknown guest credential',401);return row.id;}
 record({id,seats,winner,reason,completed}){if(![0,1,'draw'].includes(winner)||seats.length!==2)return false;const first=seats[0].profile??null,second=seats[1].profile??null;if(!first&&!second)return false;if(first&&first===second)invalid('Duplicate profile');const r=this.db.prepare('INSERT OR IGNORE INTO matches VALUES(?,?,?,?,?,?,?,?)').run(id,first,second,seats[0].domain,seats[1].domain,winner==='draw'?-1:winner,reason,completed);return r.changes===1;}
 stats(token){const id=this.authenticate(token);const totals=this.db.prepare('SELECT count(*) AS played, coalesce(sum(CASE WHEN (first=? AND winner=0) OR (second=? AND winner=1) THEN 1 ELSE 0 END),0) AS wins, coalesce(sum(CASE WHEN winner=-1 THEN 1 ELSE 0 END),0) AS draws FROM matches WHERE first=? OR second=?').get(id,id,id,id);const recent=this.db.prepare('SELECT id,first_domain,second_domain,winner,reason,completed, CASE WHEN first=? THEN 0 ELSE 1 END AS seat FROM matches WHERE first=? OR second=? ORDER BY completed DESC LIMIT 20').all(id,id,id);return {id,played:totals.played,wins:totals.wins,draws:totals.draws,losses:totals.played-totals.wins-totals.draws,recent};}
 close(){this.db.close();}
}
