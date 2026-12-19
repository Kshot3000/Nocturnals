import {mkdirSync,cpSync} from 'node:fs';
import {resolve} from 'node:path';
const target=process.argv[2];if(!target)throw Error('Destination required');
mkdirSync(target,{recursive:true});
for(const p of ['index.html','online.html','online.js','watch.html','watch.js','watch-view.js','replay.html','replay.js','replay-view.js','tournament.html','tournament.js','tournament-view.js','style.css','app.js','engine.js','ai.js','effects.js','feel.js','night-score.js','ladder.js','ladder-ui.js','academy-voice.js','card-art.js','duel-hud.js','arena-light.js','codex.js','deck-code.js','deck-tools.js','campaign.js','manifest.webmanifest','sw.js','data','design','docs','ownership','payments'])cpSync(p,resolve(target,p),{recursive:true});
