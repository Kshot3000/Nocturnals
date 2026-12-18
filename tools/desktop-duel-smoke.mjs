import assert from 'node:assert/strict';
import {mkdir,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {_electron as electron} from 'playwright';
import {playThornDuel,seedThornDuel} from './thorn-duel-fixture.mjs';

const [, , stagedDir, captureDir] = process.argv;
if(!stagedDir||!captureDir){
  console.error('Usage: node tools/desktop-duel-smoke.mjs STAGED_CLIENT EVIDENCE_DIR');
  process.exit(2);
}
const staged=resolve(stagedDir), evidence=resolve(captureDir);
const requireStaged=createRequire(join(staged,'package.json'));
const optionalBinary=process.env.NOCTURNALS_ELECTRON_BIN;
const executablePath=optionalBinary?resolve(optionalBinary):requireStaged('electron');
const sets=['first-night','awakening','witching-hour','long-procession','lantern-fair','before-dawn'];
const cards=(await Promise.all(sets.map(async name=>
  JSON.parse(await readFile(join(staged,'data',name+'.json'),'utf8')).cards))).flat();
await mkdir(evidence,{recursive:true});

const errors=[];
const profile=await mkdtemp(join(tmpdir(),'nocturnals-duel-'));
let app;
try{
  app=await electron.launch({executablePath,args:[`--user-data-dir=${profile}`,staged],chromiumSandbox:true});
  const window=await app.firstWindow();
  window.on('pageerror',error=>errors.push(error.message));
  window.setDefaultTimeout(15000);
  // Exercise the actual Electron scheme with external HTTP(S) blocked in
  // this isolated test window. This is not an OS-level airplane-mode test.
  await app.context().route(/^https?:\/\//,route=>route.abort());
  await window.emulateMedia({reducedMotion:'no-preference'});
  await window.addInitScript(seedThornDuel);
  await window.goto('nocturnals://game/#battle');
  assert.equal(await window.evaluate(()=>Boolean(window.cardano||window.midnight)),false);
  await playThornDuel(window,cards);
  await window.locator('#table').screenshot({path:join(evidence,'thorn-duel.png')});
  assert.deepEqual(errors,[]);
  const versions=await app.evaluate(()=>({platform:process.platform,electron:process.versions.electron}));
  console.log(JSON.stringify({...versions,origin:window.url(),passed:true,evidence:join(evidence,'thorn-duel.png')},null,2));
}finally{
  try{await app?.close();}finally{await rm(profile,{recursive:true,force:true,maxRetries:3});}
}
