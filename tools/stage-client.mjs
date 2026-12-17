import {mkdirSync,cpSync} from 'node:fs';
import {resolve} from 'node:path';
const target=process.argv[2];if(!target)throw Error('Destination required');
mkdirSync(target,{recursive:true});
for(const p of ['index.html','online.html','online.js','style.css','app.js','engine.js','ai.js','effects.js','feel.js','ladder.js','ladder-ui.js','academy-voice.js','card-art.js','codex.js','deck-code.js','campaign.js','replay.html','replay.js','replay-view.js','manifest.webmanifest','sw.js','data','design','docs','ownership','payments'])cpSync(p,resolve(target,p),{recursive:true});
