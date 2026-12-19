// Run with Playwright installed and CHROMIUM_PATH pointing to Chromium (optional).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createMatchServer,defaultRooms} from '../server/multiplayer.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {NightLadder} from '../server/ladder.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const profiles=new GuestProfiles(),ladder=new NightLadder(profiles.db);
const rooms=defaultRooms(profiles,ladder,{});
const server=createMatchServer({profiles,ladder,rooms});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
const errors=[];
async function make(width){
 const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
 const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(10000);
 await page.addInitScript(()=>{
   window.loops=[];window.musicGain=[];
   const bn=AudioBufferSourceNode.prototype;
   const orig=bn.start, stop=bn.stop;
   bn.start=function(...args){if(this.loop)window.loops.push({d:this.buffer.duration,started:true});return orig.apply(this,args);};
   bn.stop=function(...args){if(this.loop)window.loops.push({d:this.buffer.duration,started:false});return stop.apply(this,args);};
   const param=AudioParam.prototype.setTargetAtTime;
   AudioParam.prototype.setTargetAtTime=function(value,...where){window.musicGain.push(value);return param.call(this,value,...where);};
 });
 return {context,page};
}
const score=p=>p.locator('#scoreControls');
const status=p=>score(p).locator('output');
const enable=async p=>score(p).getByRole('button',{name:'Music off'}).click();
const awaitTrack=(p,label)=>status(p).getByText(label,{exact:true}).waitFor({state:'visible'});
try {
 for(const width of [390,1280]){
   const {context,page}=await make(width);
   await page.goto(base+'/#campaign');
   await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
   for(const file of ['sunken-shrine','torchlit-halls']){
     const bytes=await page.evaluate(async f=>{
       const r=await caches.match('/design/audio/music/'+f+'.ogg');
       return r && [r.headers.get('content-type'),(await r.arrayBuffer()).byteLength];
     },file);
     assert.equal(bytes[0],'audio/ogg');assert.ok(bytes[1]>400000);
   }
   await context.setOffline(true);await page.reload();
   assert.equal(await page.evaluate(()=>window.loops.length),0);
   await enable(page);await awaitTrack(page,'Sunken Shrine');
   assert.equal(await page.evaluate(()=>window.loops[0].started),true);
   assert.ok(Math.abs(await page.evaluate(()=>window.loops[0].d)-29.09)<.04);
   await score(page).getByRole('slider').focus();await page.keyboard.press('End');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nocturnals-music-v1')).level),100);
   await page.locator('#storyStart').click();
   await page.locator('#startBtn').click();
   await awaitTrack(page,'Torchlit Halls');
   assert.ok(await page.evaluate(()=>window.loops.some(r=>r.started&&Math.abs(r.d-26.67)<.04)));
   await page.evaluate(()=>{location.hash='#campaign'});
   await page.locator('#campaign').scrollIntoViewIfNeeded();
   await awaitTrack(page,'Sunken Shrine');
   await page.evaluate(()=>{location.hash='#battle'});await page.reload();
   await page.locator('#trainingStart').click();await page.locator('#startBtn').click();
   await awaitTrack(page,'Torchlit Halls · lowered for guide');
   assert.ok(await page.evaluate(()=>window.musicGain.some(g=>Math.abs(g-.2)<.001)));
   await score(page).getByRole('button',{name:'Music on'}).click();
   await awaitTrack(page,'Paused');
   assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nocturnals-music-v1')).enabled),false);
   assert.equal(await page.evaluate(()=>window.loops.at(-1).started),false);
   await context.close();
   console.log(width+'px offline: opt-in, actual Story launch, both loop buffers, independent level and Academy duck.');
 }
 {
   const {context:hc,page:hp}=await make(1100),{context:gc,page:gp}=await make(390);
   await Promise.all([hp,gp].map(p=>p.goto(base+'/online.html')));
   await Promise.all([hp,gp].map(async p=>{await enable(p);await awaitTrack(p,'Sunken Shrine');}));
   await hp.locator('#create').click();
   await hp.waitForFunction(()=>/^Room [a-f0-9]{12}$/i.test(document.querySelector('#roomLabel').textContent));
   await gp.locator('#room').fill((await hp.locator('#roomLabel').textContent()).slice(5));
   await gp.locator('#join').click();
   await hp.getByRole('button',{name:'Keep all and begin'}).click();
   await Promise.all([hp,gp].map(p=>awaitTrack(p,'Torchlit Halls')));
   assert.ok(await gp.evaluate(()=>window.loops.some(r=>r.started&&Math.abs(r.d-26.66)<.04)));
   await hp.locator('#leave').click();
   await awaitTrack(hp,'Sunken Shrine');
   await hc.close();await gc.close();
   console.log('Online: both lobby loops switch at actual duel start; leaving returns to menu.');
 }
 assert.deepEqual(errors,[]);
} finally {
 await browser.close();
 await new Promise(resolve=>server.close(resolve));
}
