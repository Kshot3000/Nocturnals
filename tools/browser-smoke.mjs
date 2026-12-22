import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createMatchServer,defaultRooms} from '../server/multiplayer.mjs';
import {GuestProfiles} from '../server/profiles.mjs';
import {NightLadder} from '../server/ladder.mjs';
import {newDuel} from '../server/replay.mjs';
import {starter} from '../engine.js';
import {encodeDeck} from '../deck-code.js';
import {healthReadout,moonlightReadout} from '../duel-hud.js';

assert.deepEqual(healthReadout(15),{value:15,percent:50});
assert.equal(healthReadout(-3).value,0);
assert.deepEqual(moonlightReadout(3,1),{
  text:'3/1',bonus:2,pips:['available',...Array(8).fill('locked')]
});

const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
// Fixture only: keep ordinary private match transport and rendering, but
// guarantee one playable Rustpup in the host hand for the board-card check.
const profiles = new GuestProfiles();
const ladder = new NightLadder(profiles.db);
const rooms = defaultRooms(profiles,ladder,{});
const randomDuel = rooms.newDuel.bind(rooms);
rooms.newDuel = (room,seats,id) => {
  if (seats[0].domain !== 'Bloodmoon' || seats[1].domain !== 'Umbral') return randomDuel(room,seats,id);
  const seed = '00000000000000000000000000000002';
  return {duel:newDuel(rooms.cards,seed,seats),seed};
};
const server = createMatchServer({profiles,ladder,rooms});
let browser;
try {
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || undefined});
  const errors = [];
  async function freshPage() {
    const context = await browser.newContext({reducedMotion: 'reduce'});
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    return {page, context};
  }
  // Checked after navigation, on the loaded game page: a blank page has no
  // wallet globals either, so checking before goto would prove nothing.
  async function assertWalletFree(page) {
    assert.equal(await page.evaluate(() => Boolean(window.cardano || window.midnight)), false,
      'wallet globals present on ' + page.url());
  }
  const paintedArenas = {
    Abyssal: ['Drowned Cathedral','abyssal-drowned-cathedral.webp','noct-caustics'],
    Bloodmoon: ['Crimson Hunting Grounds','bloodmoon-hunting-grounds.webp','noct-embers'],
    Gravebloom: ['Garden That Keeps','gravebloom-cathedral.webp','noct-spores'],
    Umbral: ['Veiled Observatory','umbral-veiled-observatory.webp','noct-starlight'],
    Stormhowl: ['Howling Spires','stormhowl-howling-spires.webp','noct-gale'],
    Ironcrypt: ['Bound Foundry','ironcrypt-bound-foundry.webp','noct-forge']
  };
  async function assertPaintedArena(page, table, reduced, domain='Gravebloom') {
    const [title,file,motion] = paintedArenas[domain];
    const surface = page.locator(table+' .painted-playfield');
    await surface.getByText(title,{exact:true}).waitFor();
    const light = surface.locator('canvas.arena-light');
    assert.equal(await light.count(),1,'one light layer across rerenders');
    assert.equal(await light.getAttribute('aria-hidden'),'true');
    assert.equal(await light.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    await light.waitFor({state:reduced?'hidden':'visible'});
    const visual = await surface.evaluate(async (el, file) => {
      const {backgroundImage} = getComputedStyle(el);
      const url = [...backgroundImage.matchAll(/url\("([^"]+)"\)/g)]
        .map(([,url])=>url).find(url=>new URL(url).pathname.endsWith('/'+file));
      if (!url) return {};
      const img = new Image(); img.src = url; await img.decode();
      const rows = [...el.querySelectorAll('.frontline')].map(row=>row.children.length);
      return {width:img.naturalWidth, height:img.naturalHeight, rows,
        animation:getComputedStyle(el,'::before').animationName,
        scroll:el.scrollWidth, available:el.clientWidth};
    }, file);
    assert.equal(visual.width,1536);
    assert.equal(visual.height,1024);
    assert.deepEqual(visual.rows,[5,5]);
    assert.equal(visual.animation,reduced?'none':motion);
    assert.ok(visual.scroll <= visual.available + 1, 'arena spills horizontally');
  }
  async function assertPlayedCard(boardSlot, name, attack, health) {
    const card = boardSlot.locator('.nc-unit');
    await card.waitFor();
    const label = card.locator('.nc-uname');
    assert.equal(await label.textContent(),name);
    assert.equal(await label.isVisible(),true,'played name stays visible');
    assert.equal(await card.locator('.nc-atk .nc-val').textContent(),String(attack));
    assert.equal(await card.locator('.nc-hp .nc-val').textContent(),String(health));
    const frame = await card.evaluate(el => {
      const style=getComputedStyle(el), bounds=el.getBoundingClientRect();
      return {corner:style.borderTopLeftRadius, rim:getComputedStyle(el.querySelector('.nc-rim')).display,
        ratio:bounds.width/bounds.height};
    });
    assert.equal(parseFloat(frame.corner),6,'played card uses the rectangular frame');
    assert.notEqual(frame.rim,'none');
    assert.ok(frame.ratio>0.70 && frame.ratio<0.82,'played card stays portrait');
  }

  // Packaged app presentation is opt-in for browser review.
  for (const [width,height] of [[1440,950],[390,844],[320,740],[640,420]]) {
    const {page,context}=await freshPage();
    await page.setViewportSize({width,height});
    await page.addInitScript(()=>{Math.random=()=>0;});
    await page.goto(base+'/');
    await page.locator('.hero h1').waitFor();
    assert.equal(await page.locator('#client-title:visible').count(),0);
    await page.goto(base+'/?client=hall');
    await page.locator('#client-title:visible').waitFor();
    assert.equal(await page.locator('body > section:visible').count(),1);
    assert.equal(await page.locator('.hero').isVisible(),false);
    const drift=()=>page.locator('.client-hero').evaluate(el=>getComputedStyle(el,'::before').animationName);
    assert.equal(await drift(),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await drift(),'hall-night-drift');
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true);
    const home=page.getByRole('link',{name:'NOCTURNALS',exact:true});
    await page.getByRole('link',{name:'Practice Duel'}).press('Enter');
    await page.locator('#battle').waitFor();
    await page.waitForFunction(()=>document.activeElement?.matches('#battle h2'));
    const tabRail=page.getByRole('navigation',{name:'Game',exact:true});
    const playTab=tabRail.getByRole('link',{name:'Play',exact:true});
    const phoneDock=width<=680&&height>=520;
    assert.equal(await tabRail.evaluate(el=>getComputedStyle(el).position),phoneDock?'fixed':'static');
    assert.equal(await playTab.getAttribute('aria-current'),'page');
    assert.equal(await tabRail.locator('[aria-current=page]').count(),1);
    const playBox=await playTab.boundingBox();
    assert.ok(playBox.width>=44&&playBox.height>=44);
    await playTab.focus();
    assert.equal(await playTab.evaluate(el=>getComputedStyle(el).outlineStyle),'solid');
    assert.notEqual(await playTab.evaluate(el=>getComputedStyle(el,'::after').content),'none');
    const start=page.locator('#startBtn');await start.click();
    await page.locator('#endTurnBtn').waitFor();
    await home.click();
    await page.getByRole('link',{name:/Academy/}).click();
    await page.waitForFunction(()=>document.activeElement?.id==='trainingStart');
    await page.locator('#trainingStart').click();
    await page.locator('#startBtn').waitFor();
    await home.click();
    await page.getByRole('link',{name:/The Missing Hour/}).click();
    await page.locator('#campaign[data-client-current]').waitFor();
    assert.equal(await tabRail.getByRole('link',{name:'Story',exact:true}).getAttribute('aria-current'),'page');
    const storyPick=await page.locator('#storyDeck').boundingBox();
    assert.ok(storyPick.x>=0&&storyPick.x+storyPick.width<=width+1,'story selector fits');
    assert.match(await page.locator('#storyDeck').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/,'selector keeps its visible affordance');
    assert.equal(await page.locator('#storyStart').evaluate(el=>getComputedStyle(el).borderBottomWidth),'2px');
    await page.locator('#storyStart').click();
    await page.waitForURL(/#battle$/);
    assert.equal(await page.locator('#battle').isVisible(),true);
    await page.getByRole('link',{name:'Forge',exact:true}).click();
    await page.locator('#deckbuilder').waitFor();
    await page.getByRole('link',{name:'Codex',exact:true}).click();
    await page.locator('#collection').waitFor();
    assert.equal(await tabRail.getByRole('link',{name:'Codex',exact:true}).getAttribute('aria-current'),'page');
    if(phoneDock){
      await page.locator('#search').fill('LP-027');
      await page.locator('#catalog .catalog-card').first().waitFor();
      await page.evaluate(()=>window.scrollTo({top:document.body.scrollHeight,behavior:'instant'}));
      const dock=await tabRail.boundingBox(),catalog=await page.locator('#catalog').boundingBox();
      assert.ok(catalog.y+catalog.height<=dock.y+1,'catalog can scroll above dock');
      assert.ok(dock.y+dock.height<=height+1,'dock fits the viewport');
    }
    await page.goBack();
    await page.locator('#deckbuilder').waitFor();
    await page.locator('#deckClear').click();
    assert.equal(await page.locator('#deckApply').isDisabled(),true);
    assert.equal(await page.locator('#deckApply').evaluate(el=>getComputedStyle(el).borderTopStyle),'dashed');
    await page.locator('#deckReset').click();
    await page.locator('#deckApply').click();
    await page.waitForURL(/#battle$/);
    assert.equal(await page.locator('#startBtn').isVisible(),true);
    console.log('App home, practice, Academy, Story handoff, Forge, Codex and back verified at '+width+'px.');
    await context.close();
  }

  // The campaign atlas presents the existing chapter options and launch action.
  for(const [width,cleared] of [[1440,2],[390,0],[320,1]]){
    const {page,context}=await freshPage();
    await page.setViewportSize({width,height:width===1440?950:844});
    await page.addInitScript(cleared=>{
      const chapterIds=['silent-bell','iron-minute'];
      for(const id of chapterIds.slice(0,cleared)) localStorage.setItem('nocturnals.story.missing-hour.v1.'+id,'won');
    },cleared);
    await page.goto(base+'/?client=hall');
    await page.locator('#client-title:visible').waitFor();
    await page.getByRole('link',{name:/The Missing Hour/}).click();
    const atlas=page.locator('#chapterAtlas');
    await atlas.waitFor();
    const pins=atlas.getByRole('group',{name:'Campaign chapters'}).getByRole('button');
    assert.equal(await pins.count(),6);
    assert.equal(await atlas.locator('[data-state=cleared]').count(),cleared);
    assert.equal(await atlas.locator('[data-state=locked]').count(),5-cleared);
    assert.equal(await atlas.locator('progress').getAttribute('value'),String(cleared));
    assert.equal(await pins.nth(cleared).getAttribute('aria-pressed'),'true');
    assert.equal(await pins.nth(cleared+1).isDisabled(),true);
    assert.equal(await page.locator('#storyChapter').isVisible(),false);
    assert.equal(await atlas.evaluate(el=>el.scrollWidth<=el.clientWidth),true);
    const art=await atlas.locator('.atlas-geography').evaluate(async el=>{
      const css=getComputedStyle(el).backgroundImage;
      const url=css.match(/url\("([^"]+)"\)/)?.[1];
      if(!url)return false;
      const img=new Image();img.src=url;await img.decode();return img.naturalWidth>0;
    });
    assert.equal(art,true,'the atlas illustration must decode');
    await pins.nth(0).press('Enter');
    assert.equal(await page.locator('#storyTitle').textContent(),'The Silent Bell');
    assert.equal(await pins.nth(0).getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('#storyStart').textContent(),cleared?'Replay chapter':'Play chapter');
    await pins.nth(cleared).click();
    if (width<830) {
      await atlas.getByRole('button',{name:'Review chapter'}).click();
      assert.equal(await page.locator('#storyTitle').evaluate(el=>el===document.activeElement),true);
    }
    const realm=['stormhowl','ironcrypt','abyssal'][cleared];
    assert.equal(await page.locator('#campaign .story-panel').getAttribute('data-chapter-realm'),realm);
    await page.locator('#storyStart').click();
    await page.waitForURL(/#battle$/);
    assert.equal(await page.locator('#enemyRail [data-hud=god]').getAttribute('data-portrait'),realm);
    await page.locator('#startBtn').click();
    await page.locator('#endTurnBtn').waitFor();
    await context.close();
    console.log('Campaign atlas: matching locks, progress, real chapter opponent and playable opening at '+width+'px.');
  }

  // Exercise the bundled Android asset origin without a query override.
  // This is Chromium with local fixture assets, not an Android device run.
  {
    const {page,context}=await freshPage();
    await page.route('https://appassets.androidplatform.net/assets/**',async route=>{
      const path=new URL(route.request().url()).pathname.slice('/assets/'.length);
      const response=await route.fetch({url:base+'/'+path});
      await route.fulfill({response});
    });
    await page.goto('https://appassets.androidplatform.net/assets/index.html');
    await page.locator('#client-title:visible').waitFor();
    await page.getByRole('link',{name:'Practice Duel'}).click();
    await page.locator('#startBtn').click();
    await page.locator('#endTurnBtn').waitFor();
    await context.close();
    console.log('Android bundled-asset URL selects the app home in Chromium and starts a real duel.');
  }

  // The Codex opens a full rules view for ordinary cards, not only evolutions.
  // Closing the dialog must preserve the filters and restore keyboard focus.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/#collection');
    const search=page.locator('#search');
    await search.fill('LP-027');
    const inspect=page.getByRole('button',{name:'Inspect Lancet Bat',exact:true});
    await inspect.waitFor();
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
    await context.setOffline(true);
    await page.reload();
    await search.fill('LP-027');
    await inspect.press('Enter');
    const viewer=page.getByRole('dialog',{name:'Lancet Bat'});
    await viewer.waitFor();
    const rules=viewer.locator('.inspect-rules'), art=viewer.locator('.nc-card');
    assert.match(await rules.textContent(),/When summoned, deal 1 damage to the enemy Nightcaller/);
    assert.match(await viewer.locator('.inspect-lore').textContent(),/It opens a vein/);
    assert.match(await viewer.locator('.codex-inspector-info').textContent(),/2 attack · 1 health/);
    assert.ok((await rules.boundingBox()).y < (await art.boundingBox()).y,'printed rules sit ahead of art at phone width');
    assert.equal(await art.locator('.card-atlas-tile').evaluate(el=>el.style.backgroundPosition),'100% 0%');
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await viewer.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/codex-inspector-390.png'});
    await page.keyboard.press('Escape');
    await viewer.waitFor({state:'hidden'});
    assert.equal(await search.inputValue(),'LP-027');
    assert.ok(await inspect.evaluate(el=>el===document.activeElement));
    await page.setViewportSize({width:1060,height:900});
    await search.fill('LP-003');
    await page.locator('#compare-LP-003').click();
    await page.setViewportSize({width:320,height:740});
    const gallery=page.locator('#lineArt');
    assert.deepEqual(await gallery.locator('strong').allTextContents(),['Spawn','Stalker','Dreadform']);
    assert.ok(await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth));
    const middle=gallery.getByRole('button',{name:/Stalker artwork/});
    await middle.press('Enter');
    await page.getByRole('dialog',{name:'Veilbearer'}).waitFor();
    await page.keyboard.press('Escape');
    assert.ok(await middle.evaluate(el=>el===document.activeElement));
    await page.setViewportSize({width:1060,height:900});
    const compareInspect=page.getByRole('button',{name:'Inspect The Mourner Without a Face',exact:true});
    await compareInspect.click();
    const dreadform=page.getByRole('dialog',{name:'The Mourner Without a Face'});
    await dreadform.waitFor();
    const info=dreadform.locator('.codex-inspector-info');
    assert.ok((await dreadform.locator('.nc-card').boundingBox()).x < (await info.boundingBox()).x,'desktop uses a side-by-side view');
    await dreadform.getByRole('button',{name:'Close card'}).click();
    assert.equal(await page.locator('#lineTitle').textContent(),'Train Line');
    assert.equal(await page.locator('#catalog .catalog-card').count(),3);
    await context.close();
    console.log('Card Codex inspector: offline rules, lore and artwork at 390px; desktop evolution comparison and focus retained.');
  }

  // Real Codex and offline duel: full names must fit the plate, not just exist
  // in the DOM behind an ellipsis. Check the rendered text and nearby labels.
  {
    const {page,context}=await freshPage();
    await page.addInitScript(()=>{Math.random=()=>0;});
    const name='The Mourner Without a Face';
    const plateStats=plates=>plates.map(plate=>{
      const label=plate.firstElementChild;
      const range=document.createRange();
      range.selectNodeContents(label);
      const lines=[...range.getClientRects()];
      const box=label.getBoundingClientRect();
      const bounds=plate.getBoundingClientRect();
      const type=plate.nextElementSibling.getBoundingClientRect();
      return {name:label.textContent,lines:new Set(lines.map(r=>r.top)).size,
        fits:lines.length>0&&lines.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=bounds.top+0.5&&r.bottom<=bounds.bottom-0.5)
          &&bounds.bottom<=type.top+1};
    });
    async function assertTitle(locator){
      const [label]=await locator.evaluateAll(plateStats);
      assert.equal(label.name,name);
      assert.deepEqual(label,{name,lines:2,fits:true});
    }
    for(const width of [1060,390]){
      await page.setViewportSize({width,height:844});
      await page.goto(base+'/#collection');
      await page.locator('#clearCodex').click();
      const names=await page.locator('#catalog .nc-name').evaluateAll(plateStats);
      assert.equal(names.length,rooms.cards.length);
      assert.deepEqual(names.filter(n=>!n.fits||n.lines>2),[],'catalog names fit at '+width+'px');
      await page.locator('#search').fill('LP-003');
      await assertTitle(page.locator('#catalog .nc-name'));
      await page.locator('#compare-LP-003').click();
      const cards=page.locator('#catalog .nc-name');
      assert.equal(await cards.count(),3);
      const progression=await cards.evaluateAll(plateStats);
      assert.equal(progression[0].lines,1,'short titles stay on one line');
      assert.ok(progression.every(p=>p.fits),'Train Line titles fit their plates');
      if(process.env.NOCTURNALS_CAPTURE_DIR)
        await page.locator('#catalog').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/card-name-codex-'+width+'.png'});
    }
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
    await context.setOffline(true);
    await page.reload();
    await page.locator('#mode').selectOption('hotseat');
    const ids=starter(rooms.cards,'Umbral').map(c=>c.id);
    ids[0]='LP-003';
    await page.locator('#deckCode').fill(encodeDeck(rooms.cards,'Umbral',ids));
    await page.locator('#deckImport').click();
    await page.locator('#deckApply').click();
    await page.locator('#startBtn').click();
    await assertTitle(page.locator('#hand').getByRole('button',{name:/^The Mourner Without a Face · Umbral/}).locator('.nc-name'));
    await page.locator('#inspectBattle').click();
    const viewer=page.locator('#cardViewer');
    for(let i=0;i<ids.length&&await viewer.locator('#featuredName').textContent()!==name;i++){
      await viewer.locator('#nextCard').click();
    }
    await viewer.getByRole('heading',{name,exact:true}).waitFor();
    await assertTitle(viewer.locator('.nc-name'));
    assert.match(await viewer.locator('.inspect-rules').textContent(),/When summoned/);
    assert.match(await viewer.locator('.inspect-lore').textContent(),/Nobody invited her/);
    await context.close();
    console.log('Long card title fits in desktop and phone Codex, offline duel hand and inspector.');
  }

  // The landing page must remain usable at both navigation breakpoints.
  {
    const {page,context}=await freshPage();
    await page.addInitScript(()=>{
      window.scoreNotes=0;
      const start=OscillatorNode.prototype.start;
      OscillatorNode.prototype.start=function(...args){
        window.scoreNotes++;
        return start.apply(this,args);
      };
    });
    await page.goto(base+'/');
    const music=page.locator('.night-sky .music-toggle');
    await music.click();
    assert.equal(await page.evaluate(()=>window.scoreNotes),0);
    await page.reload();
    await music.waitFor();
    assert.equal(await music.getAttribute('aria-pressed'),'false');
    await music.click();
    await page.waitForFunction(()=>window.scoreNotes>=8);
    assert.equal(await page.locator('#soundToggle').getAttribute('aria-pressed'),'true');
    assert.equal(await page.locator('.music-toggle[aria-pressed=true]').count(),2);
    const motion=page.locator('#skyMotion'), spark=page.locator('.embers i').first();
    await spark.waitFor({state:'attached'});
    assert.ok(await motion.isHidden());
    assert.equal(await spark.evaluate(el=>getComputedStyle(el).animationName),'none');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await motion.waitFor();
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.embers i')).animationPlayState==='running');
    await motion.click();
    assert.equal(await spark.evaluate(el=>getComputedStyle(el).animationPlayState),'paused');
    await motion.click();
    for(const width of [1280,961,821,390,320,1024]){
      await page.setViewportSize({width,height:800});
      const summary=page.locator('#nightMenu summary');
      await summary.filter({hasText:width<=960?'Menu':'More'}).waitFor();
      await summary.click();
      assert.ok(await page.locator('.night-nav a:visible').evaluateAll(links=>
        links.length===10 && links.every(el=>el.getBoundingClientRect().left>=0 && el.getBoundingClientRect().right<=innerWidth)));
      await summary.press('Escape');
      assert.ok(await page.locator('#nightMenu div').isHidden());
      assert.ok(await page.locator('.night-sky').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    }
    await page.locator('#featuredCards button').nth(1).click();
    await page.locator('#cardViewer').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.hero a[href="#starters"]').click();
    await page.waitForURL('**/#starters');
    await context.close();
    console.log('Landing page motion, menu, card inspector and starter link passed.');
  }

  // Test the public landing entry and its real game assets at phone size.
  {
    const {page,context} = await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/');
    await page.getByRole('link',{name:'Explore the arenas'}).click();
    await page.waitForURL('**/#arenas');
    const gallery=page.locator('#arenas');
    const preview=gallery.locator('.duel-showcase'), capture=preview.locator('img');
    await capture.scrollIntoViewIfNeeded();
    assert.match(await capture.evaluate(async el=>{await el.decode();return el.currentSrc;}),/duel-compact\.webp$/);
    assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'compact capture must not overflow');
    await preview.getByRole('link',{name:'Pick a free arena'}).press('Enter');
    await page.waitForURL('**/#arena-choices');
    await page.setViewportSize({width:1280,height:900});
    await capture.scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.querySelector('.duel-showcase img').currentSrc.endsWith('duel-wide.webp'));
    assert.equal(await capture.evaluate(async el=>{await el.decode();return el.naturalWidth;}),1136);
    assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'wide capture must fit');
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await preview.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/website-duel-preview-wide.png'});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await gallery.locator('.arena-gallery-grid figure').count(),6);
    await gallery.locator('.arena-gallery-grid img').evaluateAll(imgs=>Promise.all(imgs.map(img=>img.decode())));
    const fits=await gallery.evaluate(el=>el.scrollWidth<=el.clientWidth+1);
    assert.ok(fits,'arena gallery spills horizontally');
    if (process.env.NOCTURNALS_CAPTURE_DIR)
      await gallery.screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/arena-gallery.png'});
    await gallery.getByRole('link',{name:'Open the Battle Table'}).click();
    await page.waitForURL('**/#battle');
    await page.locator('#startBtn').waitFor();
    await assertWalletFree(page);
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
    await context.setOffline(true);
    await page.reload();
    await capture.scrollIntoViewIfNeeded();
    assert.match(await capture.evaluate(async el=>{await el.decode();return el.currentSrc;}),/duel-compact\.webp$/);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await preview.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/website-duel-preview-compact.png'});
    // Do not only count buttons: activate each venue and verify the actual
    // starter hand and the matching arena. Keyboard activation works offline.
    const table=page.locator('#table');
    for(const [domain,[title]] of Object.entries(paintedArenas)){
      const practice=gallery.getByRole('button',{name:'Practice as '+domain,exact:true});
      await practice.press('Enter');
      assert.equal(await page.locator('#domain').inputValue(),domain);
      assert.equal(await page.locator('#mode').inputValue(),'ai');
      assert.ok(await page.locator('#startBtn').evaluate(el=>el===document.activeElement));
      assert.ok(await table.locator('.hud-god[data-portrait="'+domain.toLowerCase()+'"]').count());
      assert.ok(await table.locator('.arena-title:visible').getByText(title,{exact:true}).isVisible());
      assert.ok(await page.locator('#hand .nc-card[data-domain="'+domain.toLowerCase()+'"]').count() > 0 ||
        await page.locator('#hand .nc-card[data-domain="moonless"]').count() > 0,'starter hand present');
    }
    await page.locator('#startBtn').click();
    assert.equal(await page.locator('#startBtn').isVisible(),false,'offline duel started');
    assert.ok(await page.locator('#endTurnBtn').isEnabled(),'solo turn is playable');
    await assertPaintedArena(page,'#table',true,'Ironcrypt');
    const hand=page.locator('#hand'), zoom=page.locator('.hand-zoom');
    assert.ok(await hand.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'opening four fit on phone');
    await zoom.click();
    assert.equal(await zoom.getAttribute('aria-pressed'),'true');
    assert.ok((await hand.locator('.nc-card').first().boundingBox()).width>=200);
    await zoom.click();
    assert.equal(await zoom.getAttribute('aria-pressed'),'false');
    await context.close();
    console.log('Website: all six arenas open their free starter at 390px offline; Ironcrypt starts a playable solo duel.');
  }

  // The homepage uses real, offline card faces and the authoritative inspector.
  {
    const {page,context}=await freshPage();
    await page.goto(base+'/');
    const exhibit=page.locator('#card-showcase');
    await exhibit.waitFor();
    assert.equal(await exhibit.locator('#cardShowcaseCount').textContent(),'600 illustrated cards · Before Dawn');
    await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
    await context.setOffline(true);
    await page.reload();
    const names=['Bolt-Shut Larva','Shuttered Sentinel','The Door That Closes at Dawn'];
    for(const width of [390,1280]){
      await page.setViewportSize({width,height:844});
      const entries=exhibit.locator('.showcase-card');
      assert.equal(await entries.count(),3);
      assert.deepEqual(await exhibit.locator('.showcase-card-form').allTextContents(),['Spawn','Stalker','Dreadform']);
      const metrics=await entries.evaluateAll(nodes=>nodes.map(el=>{
        const r=el.getBoundingClientRect(),tile=el.querySelector('.card-atlas-tile');
        return [r.left>=0&&r.right<=innerWidth&&r.height>=44,tile.style.backgroundPosition,
          tile.style.backgroundImage.includes('before-dawn-06.webp')];
      }));
      assert.deepEqual(metrics,[[true,'0% 0%',true],[true,'50% 0%',true],[true,'100% 0%',true]]);
      for(const name of names){
        const inspect=exhibit.getByRole('button',{name:'Inspect '+name,exact:true});
        await inspect.press('Enter');
        const dialog=page.getByRole('dialog',{name,exact:true});
        await dialog.waitFor();
        assert.ok((await dialog.locator('.inspect-rules').textContent()).length>0);
        if(name===names[2])assert.match(await dialog.locator('.inspect-rules').textContent(),/summon a 1\/2 Night Warden/);
        await page.keyboard.press('Escape');
        assert.ok(await inspect.evaluate(el=>el===document.activeElement));
      }
      if(process.env.NOCTURNALS_CAPTURE_DIR)
        await exhibit.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/vault-door-showcase-'+width+'.png'});
    }
    await exhibit.getByRole('link',{name:'Browse the Card Codex'}).click();
    await page.waitForURL('**/#collection');
    await page.locator('#search').waitFor();
    await context.close();
    console.log('Website: all three Vault-Door forms open their real rules offline at 390px and 1280px.');
  }

  // The later-wave sheet is real, shared card art, not just a catalog image.
  // Compare the Hush line, then import a legal deck and play Hushling offline.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(()=>{Math.random=()=>0;});
    await page.goto(base+'/#collection');
    await page.locator('#search').fill('WH-001');
    await page.locator('#compare-WH-001').click();
    assert.equal(await page.locator('#lineTitle').textContent(),'Hush Line');
    const tiles=page.locator('#catalog .card-atlas-tile');
    assert.equal(await tiles.count(),3);
    assert.deepEqual(await tiles.evaluateAll(nodes=>nodes.map(el=>el.style.backgroundPosition)),['0% 0%','50% 0%','100% 0%']);
    assert.ok(await tiles.evaluateAll(nodes=>nodes.every(el=>el.style.backgroundImage.includes('witching-hour-01.webp'))));
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#catalog').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/witching-hour-codex.png'});
    assert.deepEqual(await page.evaluate(async ()=>{
      await navigator.serviceWorker.ready;
      const response=await caches.match('./design/witching-hour-01.webp');
      if(!response) return null;
      const img=await createImageBitmap(await response.blob());
      const dimensions=[img.width,img.height];
      img.close();
      return dimensions;
    }),[1086,1448],'the exact sheet decodes from the offline cache');
    await context.setOffline(true);
    await page.reload();
    const ids=starter(rooms.cards,'Umbral').map(c=>c.id);
    ids[0]='WH-001';
    await page.locator('#deckCode').fill(encodeDeck(rooms.cards,'Umbral',ids));
    await page.locator('#deckImport').click();
    await page.locator('#deckApply').click();
    await page.locator('#startBtn').click();
    const hush=page.locator('#hand').getByRole('button',{name:/^Hushling · Umbral/});
    assert.match(await hush.locator('.card-atlas-tile').evaluate(el=>el.style.backgroundImage),/witching-hour-01\.webp/);
    await hush.click();
    await page.locator('#inspectBattle').click();
    await page.getByRole('dialog',{name:'Hushling'}).waitFor();
    assert.match(await page.locator('.inspect-rules').textContent(),/After this attacks, deal 1 damage to the enemy Nightcaller/);
    await page.getByRole('button',{name:'Close card'}).click();
    await page.getByRole('button',{name:/^Place Hushling in slot 1/}).click();
    const slot=page.locator('#playerLine .slot.filled');
    await assertPlayedCard(slot,'Hushling',1,1);
    assert.match(await slot.locator('.card-atlas-tile').evaluate(el=>el.style.backgroundImage),/witching-hour-01\.webp/);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table .painted-playfield').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/witching-hour-board.png'});
    await context.close();
    console.log('Witching Hour: real atlas in Codex, hand, inspector and played frame; offline at 390px.');
  }

  // The first Before Dawn evolution is a real three-form preview, with each
  // form mapped to its own source painting and available from the offline cache.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/#collection');
    await page.locator('#search').fill('BD-001');
    await page.locator('#compare-BD-001').click();
    assert.equal(await page.locator('#lineTitle').textContent(),'Twilight Line');
    const cards=page.locator('#catalog .nc-card');
    assert.equal(await cards.count(),3);
    assert.deepEqual(await cards.locator('.card-atlas-tile').evaluateAll(nodes=>nodes.map(el=>({
      image:el.style.backgroundImage,
      position:el.style.backgroundPosition
    }))),[
      {image:'url("design/before-dawn-01.webp")',position:'0% 0%'},
      {image:'url("design/before-dawn-01.webp")',position:'50% 0%'},
      {image:'url("design/before-dawn-01.webp")',position:'100% 0%'}
    ]);
    await page.getByRole('button',{name:'Inspect Dewshade',exact:true}).click();
    await page.getByRole('dialog',{name:'Dewshade'}).waitFor();
    assert.match(await page.locator('.inspect-rules').textContent(),/Stalk/);
    assert.ok(await page.evaluate(async()=>!!(await caches.match('./design/before-dawn-01.webp'))));
    await context.setOffline(true);
    await page.reload();
    await page.locator('#search').fill('BD-001');
    await page.locator('#compare-BD-001').click();
    assert.equal(await page.locator('#catalog .nc-card').count(),3);
    await context.close();
    console.log('Before Dawn: Twilight evolution preview, focused portraits and source sheet available offline at 390px.');
  }

  // The Moonless finale is available in the Codex and a real offline duel.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(()=>{Math.random=()=>0;});
    await page.goto(base+'/#collection');
    assert.deepEqual(await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;
      const response=await caches.match('./design/before-dawn-07.webp');
      if(!response)return null;
      const atlas=await createImageBitmap(await response.blob());
      const size=[atlas.width,atlas.height];
      atlas.close();
      return size;
    }),[1086,1448]);
    await context.setOffline(true);
    await page.reload();
    const tiles=await page.evaluate(async()=>{
      const {cardArt}=await import('/card-art.js');
      return Array.from({length:12},(_,i)=>cardArt('BD-'+String(i+73).padStart(3,'0')));
    });
    assert.deepEqual(tiles,Array.from({length:12},(_,i)=>({
      file:'design/before-dawn-07.webp',columns:3,rows:4,column:i%3,row:Math.floor(i/3)
    })));
    await page.locator('#search').fill('BD-084');
    await page.getByRole('button',{name:'Inspect Morning Star Lantern',exact:true}).click();
    await page.getByRole('dialog',{name:'Morning Star Lantern'}).waitFor();
    assert.match(await page.locator('.inspect-rules').textContent(),/At the start of your turn, draw 1 card/);
    assert.equal(await page.locator('#featuredDetail .card-atlas-tile').evaluate(el=>el.style.backgroundPosition),'100% 100%');
    await page.getByRole('button',{name:'Close card'}).click();
    await page.locator('#mode').selectOption('hotseat');
    const ids=starter(rooms.cards,'Umbral').map(c=>c.id);
    ids[0]='BD-073';
    await page.locator('#deckCode').fill(encodeDeck(rooms.cards,'Umbral',ids));
    await page.locator('#deckImport').click();
    await page.locator('#deckApply').click();
    await page.locator('#startBtn').click();
    await page.locator('#endTurnBtn').click();
    await page.locator('#endTurnBtn').click();
    const rooster=page.locator('#hand').getByRole('button',{name:/^Rooster of Omens · Moonless/});
    await rooster.click();
    await page.getByRole('button',{name:/^Place Rooster of Omens in slot 1/}).click();
    const slot=page.locator('#playerLine .slot.filled');
    await assertPlayedCard(slot,'Rooster of Omens',2,2);
    assert.deepEqual(await slot.locator('.card-atlas-tile').evaluate(el=>[
      el.style.backgroundImage.includes('before-dawn-07.webp'),el.style.backgroundPosition
    ]),[true,'0% 0%']);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table .painted-playfield').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/moonless-rooster-390.png'});
    await context.close();
    console.log('Before Dawn: twelve Moonless tiles available offline; Rooster played as a 2/2 at 390px.');
  }

  // Gravebloom's new evolution art follows the same comparison and offline
  // paths as the launch lines instead of merely existing in the catalog.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/#collection');
    await page.locator('#search').fill('BD-025');
    await page.locator('#compare-BD-025').click();
    assert.equal(await page.locator('#lineTitle').textContent(),'Morning Glory Line');
    const cards=page.locator('#catalog .nc-card');
    assert.equal(await cards.count(),3);
    assert.deepEqual(await cards.locator('.card-atlas-tile').evaluateAll(nodes=>nodes.map(el=>({
      image:el.style.backgroundImage,
      position:el.style.backgroundPosition
    }))),[
      {image:'url("design/before-dawn-03.webp")',position:'0% 0%'},
      {image:'url("design/before-dawn-03.webp")',position:'50% 0%'},
      {image:'url("design/before-dawn-03.webp")',position:'100% 0%'}
    ]);
    await page.getByRole('button',{name:'Inspect Dew Sprout',exact:true}).click();
    await page.getByRole('dialog',{name:'Dew Sprout'}).waitFor();
    assert.ok((await page.locator('.inspect-rules').textContent()).trim().length>0);
    assert.ok(await page.evaluate(async()=>!!(await caches.match('./design/before-dawn-03.webp'))));
    await context.setOffline(true);
    await page.reload();
    await page.locator('#search').fill('BD-025');
    await page.locator('#compare-BD-025').click();
    assert.equal(await page.locator('#catalog .nc-card').count(),3);
    await context.close();
    console.log('Before Dawn: Morning Glory evolution preview and source sheet available offline at 390px.');
  }

  // The last two faction evolutions use real source paintings in comparison
  // mode and remain available after the client loses its connection.
  for(const sample of [
    {id:'BD-049',line:'Daybreak Line',sheet:'before-dawn-05'},
    {id:'BD-061',line:'Vault-Door Line',sheet:'before-dawn-06'}
  ]){
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.goto(base+'/#collection');
    await page.locator('#search').fill(sample.id);
    await page.locator('#compare-'+sample.id).click();
    assert.equal(await page.locator('#lineTitle').textContent(),sample.line);
    const cards=page.locator('#catalog .nc-card');
    assert.equal(await cards.count(),3);
    assert.deepEqual(await cards.locator('.card-atlas-tile').evaluateAll(nodes=>nodes.map(el=>el.style.backgroundImage)),
      Array(3).fill('url("design/'+sample.sheet+'.webp")'));
    assert.ok(await page.evaluate(async sheet=>!!(await caches.match('./design/'+sheet+'.webp')),sample.sheet));
    await context.setOffline(true);
    await page.reload();
    await page.locator('#search').fill(sample.id);
    await page.locator('#compare-'+sample.id).click();
    assert.equal(await page.locator('#catalog .nc-card').count(),3);
    await context.close();
  }
  console.log('Before Dawn: Daybreak and Vault-Door evolution previews available offline at 390px.');

  // Both forms of an actual Bloodmoon ascension must paint distinct tiles
  // from the second sheet. Run with no connection and through the real UI.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(()=>{
      Math.random=()=>0;
      const animate=Element.prototype.animate;
      window.brambleWipes=[];
      Element.prototype.animate=function(frames,options){
        if(this.matches('.feel-ascend-old')) {
          const art=this.querySelector('.card-atlas-tile');
          window.brambleWipes.push(art?.style.backgroundPosition);
        }
        return animate.call(this,frames,options);
      };
    });
    await page.goto(base+'/#collection');
    await page.locator('#search').fill('WH-019');
    await page.locator('#compare-WH-019').click();
    assert.equal(await page.locator('#lineTitle').textContent(),'Thorn Line');
    const tiles=page.locator('#catalog .card-atlas-tile');
    assert.deepEqual(await tiles.evaluateAll(nodes=>nodes.map(el=>el.style.backgroundPosition)),['0% 66.6667%','50% 66.6667%','100% 66.6667%']);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#catalog').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/witching-hour-thorn.png'});
    assert.deepEqual(await page.evaluate(async ()=>{
      await navigator.serviceWorker.ready;
      const response=await caches.match('./design/witching-hour-02.webp');
      if(!response) return null;
      const sheet=await createImageBitmap(await response.blob());
      const dimensions=[sheet.width,sheet.height];
      sheet.close();
      return dimensions;
    }),[1086,1448]);
    await context.setOffline(true);
    await page.reload();
    await page.locator('#mode').selectOption('hotseat');
    const ids=starter(rooms.cards,'Bloodmoon').map(c=>c.id);
    ids[0]='WH-019';
    ids[ids.length-1]='WH-020';
    await page.locator('#deckCode').fill(encodeDeck(rooms.cards,'Bloodmoon',ids));
    await page.locator('#deckImport').click();
    await page.locator('#deckApply').click();
    await page.locator('#startBtn').click();
    await page.locator('#hand').getByRole('button',{name:/^Thistlefang · Bloodmoon/}).click();
    await page.getByRole('button',{name:/^Place Thistlefang in slot 1/}).click();
    const slot=page.locator('#playerLine .slot.filled');
    await assertPlayedCard(slot,'Thistlefang',2,1);
    const before=await slot.getAttribute('data-unit');
    await page.locator('#endTurnBtn').click();
    await page.locator('#endTurnBtn').click();
    await page.locator('#hand').getByRole('button',{name:/^Briartooth Stalker · Bloodmoon/}).click();
    await page.getByRole('button',{name:/^Ascend slot 1/}).click();
    await assertPlayedCard(slot,'Briartooth Stalker',2,2);
    assert.equal(await slot.getAttribute('data-unit'),before);
    await page.waitForFunction(()=>window.brambleWipes.length>0);
    assert.deepEqual(await page.evaluate(()=>window.brambleWipes),['0% 66.6667%']);
    assert.deepEqual(await slot.locator('.nc-art:not(.feel-ascend-old) .card-atlas-tile').evaluate(el=>
      [el.style.backgroundImage.includes('witching-hour-02.webp'),el.style.backgroundPosition]),[true,'50% 66.6667%']);
    await slot.locator('.feel-ascend-old').waitFor({state:'detached'});
    await context.close();
    console.log('Witching Hour: Thistlefang evolved offline into Briartooth Stalker, preserving its slot and revealing the new tile.');
  }

  async function assertPortraitCrop(tile,focus,defaultTop=42){
    const metrics=await tile.evaluate(el=>{
      const parent=el.parentElement;
      const crop=parent.getBoundingClientRect(),art=el.getBoundingClientRect(),css=getComputedStyle(el);
      return {focus:el.style.getPropertyValue('--nc-atlas-focus'),top:parseFloat(css.top),height:parent.clientHeight,
        fills:art.top<=crop.top+1&&art.bottom>=crop.bottom-1};
    });
    assert.equal(metrics.focus,focus);
    assert.ok(Math.abs(metrics.top-metrics.height*(focus?parseFloat(focus):defaultTop)/100)<=1,
      'portrait crop must honor its focus at this card size');
    assert.ok(metrics.fills,'portrait crop leaves an empty strip');
  }

  // The Bloodmoon sheet maps its final row correctly in the Archive and
  // still supplies played-card art after an offline reload.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:1280,height:900});
    await page.addInitScript(()=>{Math.random=()=>0;});
    await page.goto(base+'/#collection');
    await page.locator('#filter').selectOption('Bloodmoon');
    await page.locator('#search').fill('WH-03');
    const cards=page.locator('#catalog .catalog-card');
    assert.equal(await cards.count(),7);
    await assertPortraitCrop(cards.filter({hasText:'Feastday Ogre'}).locator('.card-atlas-tile'),'0%');
    await assertPortraitCrop(cards.filter({hasText:'Saint of Small Cuts'}).locator('.card-atlas-tile'),'8%');
    await assertPortraitCrop(cards.filter({hasText:'Moonglut Boar'}).locator('.card-atlas-tile'),'');
    const bishop=cards.filter({hasText:'The Hungering Bishop'}).locator('.card-atlas-tile');
    assert.deepEqual(await bishop.evaluate(el=>[el.style.backgroundImage.includes('witching-hour-03.webp'),el.style.backgroundPosition]),[true,'100% 100%']);
    assert.deepEqual(await page.evaluate(async ()=>{
      await navigator.serviceWorker.ready;
      const response=await caches.match('./design/witching-hour-03.webp');
      const stylesheet=document.querySelector('link[rel=stylesheet][href^="style.css?"]');
      if(!response||!stylesheet||!(await caches.match(stylesheet.href))) return null;
      const img=await createImageBitmap(await response.blob());
      const size=[img.width,img.height];
      img.close();
      return size;
    }),[1086,1448]);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#catalog').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/witching-hour-bloodmoon.png'});
    await page.setViewportSize({width:390,height:844});
    await assertPortraitCrop(bishop,'8%');
    await context.setOffline(true);
    await page.reload();
    await page.locator('#mode').selectOption('hotseat');
    const ids=starter(rooms.cards,'Bloodmoon').map(c=>c.id);
    ids[0]='WH-025';
    ids[ids.length-1]='WH-026';
    await page.locator('#deckCode').fill(encodeDeck(rooms.cards,'Bloodmoon',ids));
    await page.locator('#deckImport').click();
    await page.locator('#deckApply').click();
    await page.locator('#startBtn').click();
    await page.locator('#hand').getByRole('button',{name:/^Bloodmoth · Bloodmoon/}).click();
    await page.getByRole('button',{name:/^Place Bloodmoth in slot 1/}).click();
    const slot=page.locator('#playerLine .slot.filled');
    await assertPlayedCard(slot,'Bloodmoth',1,1);
    assert.deepEqual(await slot.locator('.card-atlas-tile').evaluate(el=>
      [el.style.backgroundImage.includes('witching-hour-03.webp'),el.style.backgroundPosition]),[true,'0% 0%']);
    const pilgrim=page.locator('#hand').getByRole('button',{name:/^Fang Pilgrim · Bloodmoon/});
    await assertPortraitCrop(pilgrim.locator('.card-atlas-tile'),'20%');
    await page.locator('#endTurnBtn').click();
    await page.locator('#endTurnBtn').click();
    await pilgrim.click();
    await page.getByRole('button',{name:/^Place Fang Pilgrim in slot 2/}).click();
    const played=page.locator('#playerLine .slot.filled').nth(1);
    await assertPlayedCard(played,'Fang Pilgrim',3,2);
    await assertPortraitCrop(played.locator('.card-atlas-tile'),'20%',50);
    await context.close();
    console.log('Witching Hour: portrait crops on the desktop and phone Codex, hand and played card; styles and art available offline.');
  }

  async function assertGodRail(page, side, health, available, capacity) {
    const rail=page.locator('#'+side+'Rail');
    assert.equal(await rail.locator('[data-hud=health]').textContent(),String(health));
    assert.equal(await rail.locator('[data-hud=moonLabel]').textContent(),available+'/'+capacity);
    assert.equal(await rail.locator('[data-state=available]').count(),Math.min(available,capacity));
    assert.equal(await rail.locator('[data-state=spent]').count(),Math.max(0,capacity-available));
    assert.equal(await rail.locator('[data-state=locked]').count(),9-capacity);
    const portrait=await rail.locator('[data-feel-portrait]').evaluate(async el=>{
      const css=getComputedStyle(el);
      const url=css.backgroundImage.match(/url\("([^"]+)"\)/)?.[1];
      if(!url) return null;
      const img=new Image(); img.src=url; await img.decode();
      return {atlas:new URL(url).pathname, radius:css.borderRadius, width:el.offsetWidth};
    });
    assert.ok(portrait?.atlas.endsWith('/design/nightcallers.webp'),'portrait atlas must be visible, not masked by legacy styles');
    assert.equal(portrait.radius,'9px');
    assert.ok(portrait.width>=42);
    const name=await rail.locator('[data-hud=name]').textContent();
    assert.ok(name.length>0);
    const box=await rail.evaluate(e=>[e.scrollWidth,e.clientWidth]);
    assert.ok(box[0]<=box[1]+1,side+' god rail overflows: '+box.join('/'));
  }
  const campaign = await freshPage();
  await campaign.page.goto(base + '/#campaign');
  await assertWalletFree(campaign.page);
  await campaign.page.waitForFunction(() => document.querySelector('#storyDeck').options.length === 6);
  await campaign.page.locator('#storyDeck').selectOption('Abyssal');
  await campaign.page.locator('#storyStart').click();
  await campaign.page.waitForFunction(() => /Stormhowl/.test(document.querySelector('#enemyName')?.textContent ?? ''));
  await campaign.page.locator('#startBtn').click();
  await campaign.page.locator('#endTurnBtn:enabled').waitFor({state: 'visible'});
  await assertPaintedArena(campaign.page,'#table',true,'Abyssal');
  await campaign.context.close();
  console.log('Wallet-free campaign: six starters, Abyssal chapter launch and opening hand accepted.');


  // A deterministic practice shuffle keeps a real illustrated Gravepup in the
  // opening hand. This leaves the app and its ordinary practice route intact.
  for (const width of [390, 1280]) {
    const context = await browser.newContext({
      viewport: {width, height: width === 390 ? 844 : 900},
      reducedMotion: width === 390 ? 'reduce' : 'no-preference'
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => errors.push(error.message));
    await page.addInitScript(() => {
      Math.random = () => 0;
      const animate = Element.prototype.animate;
      window.summonRises = 0;
      Element.prototype.animate = function (frames, options) {
        if (this.matches('#playerLine .slot.filled') && frames?.[0]?.opacity === 0) window.summonRises++;
        return animate.call(this, frames, options);
      };
    });
    await page.goto(base + '/#battle');
    await assertWalletFree(page);
    await page.locator('#startBtn').click();
    await assertPaintedArena(page,'#table',width===390);
    if (width === 390) {
      const cached = await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        return !!(await caches.match('./design/arenas/gravebloom-cathedral.webp'));
      });
      assert.equal(cached,true,'arena must be available in the offline cache');
      await context.setOffline(true);
      await page.reload();
      await page.locator('#startBtn').click();
      await assertPaintedArena(page,'#table',true);
    }
    const pup = page.getByRole('button', {name:/^Gravepup · Gravebloom/}).first();
    const place = page.getByRole('button', {name:'Place Gravepup in slot 1 for 1 Moonlight'});
    const hand = page.locator('#hand > button');
    const occupied = page.locator('#playerLine .filled');
    const moon = page.locator('#moonLabel');
    const before = [await moon.textContent(), await hand.count(), await occupied.count()];
    await assertGodRail(page,'player',30,1,1);
    await assertGodRail(page,'enemy',30,0,0);
    assert.match(await page.locator('#handLabel').textContent(),/^Your hand · 4 cards$/);
    assert.equal(await page.locator('#playerHero').getAttribute('data-active'),'true');
    await pup.click();
    await place.waitFor();
    assert.equal(await page.locator('#playerLine .summon-target').count(), 1);
    assert.equal(await page.locator('#endTurnBtn').isDisabled(), true);
    const unplayable=page.locator('#hand .inspect-only').first();
    const unplayableName=await unplayable.locator('.nc-name').textContent();
    assert.equal(await unplayable.getAttribute('aria-haspopup'),'dialog');
    assert.equal(await unplayable.evaluate(el=>getComputedStyle(el,'::after').content),'"Inspect"');
    assert.equal(await page.locator("#hand").evaluate(el=>getComputedStyle(el).paddingBottom),"25px");
    await unplayable.focus();
    await page.keyboard.press('Enter');
    const unplayableViewer=page.getByRole('dialog',{name:unplayableName,exact:true});
    assert.match(await unplayableViewer.locator('.inspect-context').textContent(),/No legal play right now/);
    await page.keyboard.press('Escape');
    assert.equal(await unplayable.evaluate(el=>document.activeElement===el),true);
    await place.waitFor();
    assert.deepEqual([await moon.textContent(),await hand.count(),await occupied.count()],before);
    await page.locator('#inspectBattle').click();
    const selectedViewer=page.getByRole('dialog', {name:'Gravepup'});
    await selectedViewer.waitFor();
    await selectedViewer.locator('img[src="design/gravepup.webp"]').waitFor();
    assert.match(await selectedViewer.locator('.inspect-context').textContent(),/Selected in hand · Playable from 1 Moonlight/);
    assert.match(await selectedViewer.locator('.codex-inspector-info').textContent(),/1 attack · 2 health/);
    assert.equal(await selectedViewer.locator('#browseCards').isHidden(),true);
    const rulesBox=await selectedViewer.locator('.inspect-rules').boundingBox();
    const artBox=await selectedViewer.locator('.nc-card').boundingBox();
    assert.ok(rulesBox.y+rulesBox.height<page.viewportSize().height,'printed duel rules visible without scrolling');
    assert.ok(width===390?rulesBox.y<artBox.y:artBox.x<rulesBox.x,'duel rules precede art on phones and sit next to it on desktop');
    assert.equal(await page.locator('.inspect-rules').textContent(),'Last Scream: put a Common from your Mulch on top of your deck.');
    assert.equal(await page.locator('.inspect-rules b').textContent(),'Last Scream:');
    assert.equal(await page.locator('.inspect-lore em').textContent(),'It buried itself. It was practising.');

    await page.getByRole('button', {name:'Close card'}).click();
    if (width === 390) {
      await page.setViewportSize({width: 744, height: 844});
      await place.waitFor();
    }
    assert.deepEqual([await moon.textContent(), await hand.count(), await occupied.count()], before);
    await page.keyboard.press('Escape');
    await place.waitFor({state:'detached'});
    assert.equal(await pup.evaluate(el => document.activeElement === el), true);

    assert.deepEqual([await moon.textContent(), await hand.count(), await occupied.count()], before);
    await page.keyboard.press('Enter');
    assert.equal(await place.evaluate(el => document.activeElement === el), true);
    if (process.env.NOCTURNALS_CAPTURE_DIR) {
      if (width === 390) await page.setViewportSize({width, height: 844});
      await place.scrollIntoViewIfNeeded();
      await page.locator('#table').screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/target-'+width+'.png'});
    }
    await page.keyboard.press('Enter');
    assert.equal(await occupied.count(), before[2] + 1);
    assert.match(await occupied.first().getAttribute('aria-label'), /^Gravepup/);
    await assertPlayedCard(occupied.first(),'Gravepup',1,2);
    await assertGodRail(page,'player',30,0,1);
    assert.match(await page.locator('#handLabel').textContent(),/^Your hand · 3 cards$/);
    if(width===390){
      await page.setViewportSize({width:320,height:740});
      await assertGodRail(page,'player',30,0,1);
      await assertGodRail(page,'enemy',30,0,0);
      await page.setViewportSize({width,height:844});
    }
    assert.equal(await hand.count(), before[1] - 1);
    assert.equal(Number((await moon.textContent()).split('/')[0]), Number(before[0].split('/')[0]) - 1);
    assert.equal(await place.count(), 0);
    assert.equal(await page.evaluate(() => window.summonRises), width === 390 ? 0 : 1);
    const played=page.locator('#playerLine .slot.filled').first();
    assert.equal(await played.getAttribute('aria-haspopup'),'dialog');
    assert.equal(await played.evaluate(el=>getComputedStyle(el,'::after').content),'"i"');
    await played.click();
    const boardViewer=page.getByRole('dialog',{name:'Gravepup',exact:true});
    assert.match(await boardViewer.locator('.inspect-context').textContent(),/Your slot 1 · Inspecting/);
    assert.equal(await boardViewer.locator('.inspect-live').textContent(),'On board · 1 attack · 2 health');
    await page.keyboard.press('Escape');
    assert.equal(await played.evaluate(el=>document.activeElement===el),true);
    if (process.env.NOCTURNALS_CAPTURE_DIR) {
      await page.locator('#table').screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/arena-'+width+'.png'});
    }
    await context.close();
    console.log('Gravepup · '+width+'px: inspect, cancel, one legal placement, one payment; motion preference respected.');
  }

  // The forecast is made from the actual legal attack, not printed stats.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.addInitScript(()=>{Math.random=()=>0;});
    await page.goto(base+'/#battle');
    assert.deepEqual(await page.evaluate(async()=>{
      await navigator.serviceWorker.ready;
      const css=document.querySelector('link[rel=stylesheet]').href;
      const script=document.querySelector('script[src*="app.js"]').src;
      return [Boolean(await caches.match(css)),Boolean(await caches.match(script))];
    }),[true,true],'the exact app and stylesheet URLs are available offline');
    await context.setOffline(true);
    await page.reload();
    await page.locator('#domain').selectOption('Gravebloom');
    await page.locator('#opponent').selectOption('Bloodmoon');
    await page.locator('#mode').selectOption('hotseat');
    await page.locator('#newBtn').click();
    await page.locator('#startBtn').click();
    for(const [name,domain] of [['Gravepup','Gravebloom'],['Rustpup','Bloodmoon']]){
      await page.locator('#hand').getByRole('button',{name:new RegExp('^'+name+' · '+domain)}).first().click();
      await page.getByRole('button',{name:new RegExp('^Place '+name+' in slot 1')}).click();
      await page.locator('#endTurnBtn').click();
    }
    const attacker=page.locator('#playerLine .filled').first();
    const defender=page.locator('#enemyLine .filled').first();
    const forecast=page.locator('#strikeForecast');
    assert.ok(await forecast.isHidden());
    await attacker.press('Enter');
    assert.ok(await forecast.isVisible());
    assert.ok(await attacker.evaluate(el=>el===document.activeElement));
    assert.equal(await forecast.locator('#strikeForecastTitle').textContent(),'Strike forecast · Gravepup');
    assert.equal(await forecast.locator('[data-strike-target="0"] span').textContent(),'1 dealt · 2 back · Both fall');
    assert.equal(await forecast.locator('[data-strike-target="-1"] span').textContent(),'1 to Health');
    assert.match(await defender.getAttribute('aria-label'),/Attack Rustpup .*1 dealt · 2 back · Both fall/);
    assert.match(await page.locator('#enemyHero').getAttribute('aria-label'),/1 to Health/);
    const f=await forecast.boundingBox(),b=await page.locator('#table .painted-playfield').boundingBox();
    assert.ok(f.y>=b.y+b.height&&f.x+f.width<=390,'forecast stays outside the play lanes');
    await page.keyboard.press('Escape');
    assert.ok(await forecast.isHidden());
    assert.equal(await page.locator('#playerLine .filled').count(),1);
    assert.equal(await page.locator('#enemyLine .filled').count(),1);
    await attacker.click();
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await forecast.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/strike-forecast-390.png'});
    const trade=forecast.getByRole('button',{name:/^Strike Rustpup/});
    assert.equal(await trade.evaluate(b=>b.parentElement.dataset.outcome),'trade');
    await trade.click();
    assert.ok(await forecast.isHidden());
    assert.equal(await page.locator('#playerLine .filled').count(),0);
    assert.equal(await page.locator('#enemyLine .filled').count(),0);
    assert.equal(await page.locator('#enemyRail [data-hud=health]').textContent(),'30');
    await context.close();
    console.log('Offline strike forecast: Gravepup and Rustpup trade exactly as previewed at 390px.');
  }

  // Actual hotseat Ascend, not a synthetic animation event. Seed the ordinary
  // shuffle to open Rotling and Corpsebloom; keep both turns and costs real.
  for (const reduced of [false,true]) {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:reduced?390:1280,height:900});
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
    await page.addInitScript(()=>{
      const animate=Element.prototype.animate;
      window.ascensionEffects=[];
      Element.prototype.animate=function(frames,options){
        const anim=animate.call(this,frames,options);
        if(this.matches('.feel-ascend-old,.feel-ascend-seal')) {
          const seal=this.matches('.feel-ascend-seal');
          window.ascensionEffects.push({seal,wipe:frames.some(f=>f.clipPath),moves:frames.some(f=>f.transform)});
        }
        return anim;
      };
    });
    await page.goto(base+'/#battle');
    await page.locator('#mode').selectOption('hotseat');
    await page.evaluate(()=>{
      let r=2;
      Math.random=()=>((r=(r*1664525+1013904223)>>>0)/2**32);
    });
    await page.locator('#newBtn').click();
    await page.locator('#startBtn').click();
    await page.locator('#hand').getByRole('button',{name:/^Rotling · Gravebloom/}).first().click();
    await page.getByRole('button',{name:/^Place Rotling in slot 1/}).click();
    const slot=page.locator('#playerLine .slot.filled');
    const serial=await slot.getAttribute('data-unit');
    await page.locator('#endTurnBtn').click();
    await page.locator('#endTurnBtn').click();
    await page.locator('#hand').getByRole('button',{name:/^Corpsebloom · Gravebloom/}).first().click();
    const evolve=page.getByRole('button',{name:/^Ascend slot 1 · 1 ☾/});
    assert.equal(await evolve.locator('.card-artlet').count(),2);
    assert.equal(await evolve.locator('small').textContent(),'Rotling enters the Mulch');
    await evolve.click();
    await assertPlayedCard(slot,'Corpsebloom',2,4);
    assert.equal(await slot.getAttribute('data-unit'),serial);
    assert.equal(await slot.locator('.nc-form').textContent(),'II');
    assert.equal(await page.locator('#moonLabel').textContent(),'1/2');
    await page.waitForFunction(()=>window.ascensionEffects.some(x=>x.seal));
    assert.deepEqual(await page.evaluate(()=>window.ascensionEffects),[
      ...(reduced?[]:[{seal:false,wipe:true,moves:false}]),{seal:true,wipe:false,moves:false}
    ]);
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table .painted-playfield').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/ascension-'+(reduced?'reduce':'normal')+'.png'});
    await slot.locator('.feel-ascend-seal').waitFor({state:'detached'});
    assert.equal(await slot.locator('.feel-ascend-old').count(),0);
    await context.close();
    console.log('Rotling ascended in place; live card stats, costs, motion and cleanup verified ('+(reduced?'390px reduced':'1280px full')+').');
  }

  // Particle rendering on the actual compact board must reuse halo stamps
  // instead of re-creating a radial gradient for each particle every frame.
  {
    const {page,context}=await freshPage();
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(()=>{
      const proto=CanvasRenderingContext2D.prototype;
      window.weatherFrames=[];
      for(const [method,metric] of [['clearRect','begin'],['createRadialGradient','gradients'],['drawImage','halos']]){
        const original=proto[method];
        proto[method]=function(...args){
          if(this.canvas.classList.contains('arena-light')){
            if(metric==='begin')window.weatherFrames.push({gradients:0,halos:0});
            else if(window.weatherFrames.length)window.weatherFrames.at(-1)[metric]++;
          }
          return original.apply(this,args);
        };
      }
    });
    await page.goto(base+'/#battle');
    await page.locator('#domain').selectOption('Gravebloom');
    await page.locator('#newBtn').click();
    await page.locator('#startBtn').click();
    await page.locator('.painted-playfield').scrollIntoViewIfNeeded();
    await page.evaluate(()=>{window.weatherFrames=[];});
    await page.waitForFunction(()=>window.weatherFrames.length>=4);
    const settledFrames=await page.evaluate(()=>window.weatherFrames.slice(1,-1));
    assert.ok(settledFrames.every(frame=>frame.gradients===3&&frame.halos===36));
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.locator('canvas.arena-light').waitFor({state:'hidden'});
    await context.close();
    console.log('Gravebloom keeps all 36 mobile halos with only three live radial gradients per frame.');
  }

  // Verify each faction surface and its distinct motion while playing a real
  // opening move, then shrink the in-progress table to a phone-sized view.
  for (const [domain, creature] of [['Bloodmoon','Rustpup'],['Abyssal','Drownling'],['Umbral','Murkling'],['Stormhowl','Staticub'],['Ironcrypt','Rivetling']]) {
    const [,file] = paintedArenas[domain];
    const {page,context} = await freshPage();
    await page.setViewportSize({width:1280,height:900});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.addInitScript(() => { Math.random = () => 0; });
    await page.goto(base+'/#battle');
    await page.locator('#domain').selectOption(domain);
    await page.locator('#newBtn').click();
    await page.locator('#startBtn').click();
    await assertPaintedArena(page,'#table',false,domain);
    const cached = await page.evaluate(async file => {
      await navigator.serviceWorker.ready;
      const urls=['./design/arenas/'+file,'./arena-light.js','./design/lunar-gates.svg','./design/astral-trim.svg'];
      return (await Promise.all(urls.map(url=>caches.match(url)))).every(Boolean);
    }, file);
    assert.equal(cached,true,domain+' art must be in the offline cache');
    await page.locator('#hand').getByRole('button',{name:new RegExp('^'+creature+' · '+domain)}).first().click();
    await page.getByRole('button',{name:new RegExp('^Place '+creature+' in slot 1')}).click();
    assert.equal(await page.locator('#playerLine .filled').count(),1);
    if (process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table').screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/'+domain.toLowerCase()+'-1280.png'});
    if(domain==='Umbral'||domain==='Stormhowl'||domain==='Ironcrypt'){
      await page.setViewportSize({width:744,height:740});
      await assertPaintedArena(page,'#table',false,domain);
      await assertOpenLanes(page.locator('#table .painted-playfield'));
    }
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'reduce'});
    await assertPaintedArena(page,'#table',true,domain);
    await assertOpenLanes(page.locator('#table .painted-playfield'));
    assert.match(await page.locator('#playerLine .filled').getAttribute('aria-label'),new RegExp('^'+creature));
    if (process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table').screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/'+domain.toLowerCase()+'-390.png'});
    await context.close();
    console.log(domain+': '+creature+' placed on the painted board; desktop, responsive phone, cached art and reduced motion checked.');
  }

  async function assertOpenLanes(board) {
    const clear=await board.evaluate(el=>[...el.querySelectorAll('.stage-god')].every(god=>{
      const a=god.getBoundingClientRect();
      return [...el.querySelectorAll('.slot')].every(slot=>{
        const b=slot.getBoundingClientRect();
        return a.right<=b.left||b.right<=a.left||a.bottom<=b.top||b.bottom<=a.top;
      });
    }));
    assert.ok(clear,'god manifestations overlap card slots');
    const shrines=await board.locator('.stage-god').evaluateAll(nodes=>nodes.map(god=>{
      const dial=god.querySelector('.stage-god-sigil');
      const moving=god.dataset.active==='true'&&!matchMedia('(prefers-reduced-motion:reduce)').matches;
      return [!!god.dataset.power&&!!god.dataset.sigil,dial.childElementCount,
        getComputedStyle(dial,'::after').animationName===(moving?'noct-orbit':'none'),
        getComputedStyle(dial.firstElementChild).animationName===(moving?'noct-scatter':'none')];
    }));
    assert.deepEqual(shrines,[[true,6,true,true],[true,6,true,true]]);
    const portraits=await board.locator('.stage-god-art').evaluateAll(arts=>arts.map(a=>{
      const css=getComputedStyle(a),box=a.getBoundingClientRect();
      const domain=a.closest('.stage-god').dataset.portrait;
      const i=['gravebloom','bloodmoon','umbral','abyssal','stormhowl','ironcrypt'].indexOf(domain);
      const [x,y]=css.backgroundPosition.split(' ').map(parseFloat);
      const left=x*3.5/150,top=y*2/150;
      const col=i%3,row=Math.floor(i/3);
      const contained=i>=0&&left>=col-.001&&left+2/3<=col+1.001&&top>=row-.001&&top+2/3<=row+1.001;
      return [css.opacity,css.maskImage,box.width,css.backgroundSize,contained,domain];
    }));
    assert.equal(portraits.length,2);
    for(const [opacity,mask,width,zoom,contained,domain] of portraits){
      assert.equal(opacity,'1','the inactive god remains fully legible');
      assert.equal(mask,'none','a fade mask must not hide the portrait');
      assert.ok(width>=60,'god portrait too small: '+width);
      assert.equal(zoom,'450% 300%');
      assert.ok(contained,'portrait crop must not cross into a neighbor: '+domain);
    }

  }

  async function assertMoonRim(page,table,phase,reduced){
    const rims={'waxing-moon':'rgb(169, 139, 98)','full-moon':'rgb(179, 210, 228)',
      eclipse:'rgb(213, 104, 110)','new-moon':'rgb(146, 127, 184)'};
    await page.waitForFunction(({table,phase,rim})=>{
      const root=document.querySelector(table),board=root.querySelector('.painted-playfield');
      return root.dataset.phase===phase&&getComputedStyle(board).borderTopColor===rim;
    },{table,phase,rim:rims[phase]});
    const board=page.locator(table+' .painted-playfield');
    const style=await board.evaluate(el=>{
      const rim=getComputedStyle(el,'::after');
      return {animation:rim.animationName,pointer:rim.pointerEvents,layer:rim.zIndex,hasLight:rim.backgroundImage.includes('radial-gradient')};
    });
    assert.deepEqual(style,{animation:reduced?'none':'noct-moon-rim',pointer:'none',layer:'-1',hasLight:true});
    await assertOpenLanes(board);
    if(process.env.NOCTURNALS_CAPTURE_DIR&&table==='#table'&&reduced)
      await board.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/moon-rim-'+phase+'-390.png'});
  }

  const forecasts={
    'waxing-moon':['Full Moon','Ascension costs 1 less (minimum 1).'],
    'full-moon':['Eclipse','Offer one friendly Monster to gain 2 Moonlight, once this turn.'],
    'eclipse':['New Moon','Your god’s Moonrite costs 1 instead of 2.'],
    'new-moon':['Waxing Moon','First Monster summon this turn costs 1 less (minimum 1).']
  };
  async function assertMoonForecast(page,phase,expanded){
    const panel=page.locator('#moonForecast'),[name,rule]=forecasts[phase];
    assert.equal(await panel.locator('summary').textContent(),'Next round '+name);
    assert.equal(await panel.locator('[data-next-rule]').textContent(),rule);
    assert.equal(await panel.locator('[data-next-rule]').isVisible(),expanded);
    const m=await panel.evaluate(el=>{
      const r=el.getBoundingClientRect(),board=el.closest('.duel-hud-table').querySelector('.painted-playfield').getBoundingClientRect();
      return {fits:r.left>=0&&r.right<=innerWidth&&r.bottom<board.top,touch:el.querySelector('summary').offsetHeight};
    });
    assert.ok(m.fits&&m.touch>=44,'next-phase summary must fit without covering the board');
  }

  // Use a real divine power in the rule engine. The stage manifestation reacts,
  // but still stays decorative and cannot intercept any play or target.
  for (const reduced of [false,true]){
    const {page,context}=await freshPage();
    await page.setViewportSize({width:reduced?390:1280,height:900});
    await page.emulateMedia({reducedMotion:reduced?'reduce':'no-preference'});
    await page.addInitScript(()=>{
      Math.random=()=>0;
      const animate=Element.prototype.animate;
      window.shrineCues=[];
      window.invocations=[];
      window.duelOverlays=[];
      window.turnRimCues=[];
      Element.prototype.animate=function(frames, options){
        if(this.matches('.stage-god-cast'))window.invocations.push({seat:this.parentNode.dataset.stageGod,moves:frames.some(f=>f.transform)});
        if(this.matches('.feel-shrine-health')){
          const rect=this.getBoundingClientRect(), shrine=this.parentElement.getBoundingClientRect();
          const laneOverlap=[...document.querySelectorAll('#table .frontline')].some(el=>{
            const lane=el.getBoundingClientRect();
            return rect.left<lane.right&&rect.right>lane.left&&rect.top<lane.bottom&&rect.bottom>lane.top;
          });
          window.shrineCues.push({
            seat:this.parentElement.dataset.stageGod,side:this.parentElement.dataset.stageSide,tone:this.dataset.tone,
            moves:frames.some(f=>f.transform),pointer:getComputedStyle(this).pointerEvents,outline:getComputedStyle(this).borderTopStyle,
            inShrine:rect.top>=shrine.top&&rect.bottom<=shrine.bottom&&!laneOverlap
          });
        }
        if(this.matches('.turn-ribbon'))window.turnRimCues.push(this.textContent);
        if(this.matches('.feel-toast, .feel-banner.result')){
          const rect=this.getBoundingClientRect();
          window.duelOverlays.push({
            text:this.textContent,
            changesSizeOrPosition:frames.some(f=>'transform' in f || 'letterSpacing' in f),
            initiallyVisible:frames[0].opacity===1,
            contained:rect.left>=0 && rect.right<=innerWidth && this.scrollWidth<=this.clientWidth
          });
        }
        return animate.call(this,frames,options);
      };
    });
    await page.goto(base+'/#battle');
    if(reduced){
      await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>undefined));
      await context.setOffline(true);
      await page.reload();
    }
    await page.locator('#domain').selectOption('Stormhowl');
    await page.locator('#opponent').selectOption('Gravebloom');
    await page.locator('#mode').selectOption('hotseat');
    await page.locator('#newBtn').click();
    const ribbon=page.locator('#turnRibbon');
    assert.equal(await ribbon.textContent(),'Opening hands');
    assert.equal(await page.locator('#moonForecast').isHidden(),true);
    await page.locator('#startBtn').click();
    assert.equal(await ribbon.textContent(),'Stormhowl’s turn');
    const board=page.locator('#table .painted-playfield');
    await assertPaintedArena(page,'#table',reduced,'Stormhowl');
    await assertMoonRim(page,'#table','waxing-moon',reduced);
    await assertMoonForecast(page,'waxing-moon',false);
    await page.locator('#moonForecast summary').press('Enter');
    await assertMoonForecast(page,'waxing-moon',true);
    const player=board.locator('.stage-god-player');
    assert.equal(await player.getAttribute('data-portrait'),'stormhowl');
    assert.equal(await player.getAttribute('data-active'),'true');
    assert.equal(await player.locator('.stage-god-name').textContent(),'Ilsa Stormhowl');
    assert.equal(await player.getAttribute('data-power'),'Thunder’s Judgment');
    assert.equal(await player.getAttribute('data-sigil'),'ϟ');
    assert.equal(await board.locator('.stage-god-enemy').getAttribute('data-portrait'),'gravebloom');
    assert.equal(await player.locator('.stage-god-art').evaluate(el=>getComputedStyle(el).animationName),reduced?'none':'noct-manifest');
    assert.equal(await player.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
    await assertOpenLanes(board);
    const end=page.locator('#endTurnBtn');
    await end.click();
    assert.equal(await player.getAttribute('data-portrait'),'gravebloom');
    assert.equal(await ribbon.textContent(),'Gravebloom’s turn');
    await assertMoonForecast(page,'waxing-moon',true);
    assert.equal(await page.locator('.feel-banner.turn').count(),0);
    const ribbonBox=await ribbon.boundingBox(), boardBox=await board.boundingBox();
    assert.ok(ribbonBox.y+ribbonBox.height<boardBox.y,'turn cue must sit outside the board');
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await page.locator('#table').screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/turn-cue-'+(reduced?'phone':'desktop')+'.png'});
    await end.click();
    assert.equal(await ribbon.textContent(),'Stormhowl’s turn');
    assert.deepEqual(await page.evaluate(()=>window.turnRimCues),reduced?[]:['Stormhowl’s turn','Gravebloom’s turn','Stormhowl’s turn']);
    await assertMoonRim(page,'#table','full-moon',reduced);
    await assertMoonForecast(page,'full-moon',true);
    await page.locator('#riteBtn').click();
    await page.getByRole('button',{name:'Enemy Nightcaller',exact:true}).click();
    await page.waitForFunction(()=>window.invocations.length===1);
    assert.deepEqual(await page.evaluate(()=>window.invocations),[{seat:'0',moves:!reduced}]);
    assert.deepEqual(await page.evaluate(()=>window.duelOverlays),[
      {text:'Stormhowl invokes Thunder’s Judgment',changesSizeOrPosition:!reduced,initiallyVisible:reduced,contained:true}
    ]);
    assert.equal(await page.locator('#enemyRail [data-hud=health]').textContent(),'29');
    const shrineCue=board.locator('.feel-shrine-health');
    await page.waitForFunction(()=>window.shrineCues.length===1);
    assert.deepEqual(await page.evaluate(()=>window.shrineCues),[
      {seat:'1',side:'enemy',tone:'hurt',moves:!reduced,pointer:'none',outline:'dashed',inShrine:true}
    ]);
    await shrineCue.waitFor({state:'detached'});
    if(process.env.NOCTURNALS_CAPTURE_DIR)
      await board.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/manifestation-'+(reduced?'phone':'desktop')+'.png'});
    for(const phase of ['eclipse','new-moon']){
      await end.click();
      if(phase==='eclipse'){
        await page.locator('#riteBtn').click();
        await page.getByRole('button',{name:'Offer the top card',exact:true}).click();
        assert.equal(await page.locator('#playerRail [data-hud=health]').textContent(),'30');
        await page.waitForFunction(()=>window.shrineCues.length===2);
        assert.deepEqual((await page.evaluate(()=>window.shrineCues)).at(-1),
          {seat:'1',side:'player',tone:'heal',moves:!reduced,pointer:'none',outline:'solid',inShrine:true});
        await shrineCue.waitFor({state:'detached'});
      }
      await end.click();
      await assertMoonRim(page,'#table',phase,reduced);
      await assertMoonForecast(page,phase,true);
    }
    // Exercise the shared result renderer without scripting a lethal duel.
    await page.evaluate(async ()=>{
      const {createFeel}=await import('/feel.js');
      await createFeel().play([{type:'result',winner:'draw'}]);
    });
    assert.deepEqual((await page.evaluate(()=>window.duelOverlays)).at(-1),
      {text:'Both Nightcallers fall',changesSizeOrPosition:!reduced,initiallyVisible:reduced,contained:true});
    await page.locator('.feel-toast, .feel-banner.result').first().waitFor({state:'detached'});
    assert.equal(await page.locator('.feel-toast, .feel-banner.result').count(),0);
    await context.close();
    console.log('All four Moonwheel phases update the arena edges; both Nightcallers remain readable.');
    console.log('Divine power: Ilsa manifests and Thunder’s Judgment hits for 1; '+(reduced?'reduced motion':'full motion')+'.');
  }

  for (const [hostDomain, guestDomain] of [['Bloodmoon', 'Umbral'], ['Umbral', 'Bloodmoon'], ['Gravebloom', 'Stormhowl'], ['Abyssal', 'Ironcrypt']]) {
    const host = await freshPage();
    const guest = await freshPage();
    const hostPage = host.page, guestPage = guest.page;
    await Promise.all([hostPage, guestPage].map(page => page.goto(base + '/online.html')));
    await assertWalletFree(hostPage);
    await assertWalletFree(guestPage);
    await hostPage.locator('#faction').selectOption(hostDomain);
    await guestPage.locator('#faction').selectOption(guestDomain);
    await hostPage.locator('#create').click();
    await hostPage.waitForFunction(() => /^Room [a-f0-9]{12}$/i.test(document.querySelector('#roomLabel').textContent));
    const room = (await hostPage.locator('#roomLabel').textContent()).slice(5);
    await guestPage.locator('#room').fill(room);
    await guestPage.locator('#join').click();
    await hostPage.getByRole('button', {name:'Keep all and begin'}).click();
    for (const [page,domain] of [[hostPage,hostDomain],[guestPage,guestDomain]]) {
      assert.equal(await page.locator('#arena .stage-god-player').getAttribute('data-portrait'),domain.toLowerCase());
      await page.setViewportSize({width:390,height:844});
      await assertOpenLanes(page.locator('#arena .painted-playfield'));
      await page.setViewportSize({width:1280,height:900});

      await assertPaintedArena(page,'#arena',true,domain);
    }
    if (hostDomain === 'Bloodmoon' && guestDomain === 'Umbral') {
      await hostPage.locator('#hand').getByRole('button',{name:/^Rustpup ·/}).first().click();
      await hostPage.locator('#choices').getByRole('button',{name:/^summon/i}).first().click();
      await assertPlayedCard(hostPage.locator('#ownBoard .filled').first(),'Rustpup',2,1);
      await assertPlayedCard(guestPage.locator('#enemyBoard .filled').first(),'Rustpup',2,1);
      await assertGodRail(hostPage,'player',30,0,1);
      await assertGodRail(guestPage,'enemy',30,0,1);
      await guestPage.setViewportSize({width:390,height:844});
      const waitingCard=hostPage.locator('#hand .inspect-only').first();
      const waitingName=await waitingCard.locator('.nc-name').textContent();
      await waitingCard.click();
      const direct=hostPage.getByRole('dialog',{name:waitingName,exact:true});
      assert.match(await direct.locator('.inspect-context').textContent(),/No legal play right now/);
      assert.match(await direct.locator('#inspectClock').textContent(),/Your clock/);
      await hostPage.keyboard.press('Escape');
      assert.equal(await waitingCard.evaluate(el=>document.activeElement===el),true);
      await assertGodRail(hostPage,'player',30,0,1);
      const playedEnemy=guestPage.locator('#enemyBoard .slot.filled').first();
      assert.equal(await playedEnemy.getAttribute('aria-haspopup'),'dialog');
      assert.equal(await playedEnemy.evaluate(el=>getComputedStyle(el,'::after').content),'"i"');
      await playedEnemy.click();
      const inspector=guestPage.locator('#cardViewer');
      await guestPage.getByRole('dialog',{name:'Rustpup'}).waitFor();
      assert.match(await inspector.locator('.inspect-context').textContent(),/Enemy slot 1 · Inspecting/);
      assert.equal(await inspector.locator('.inspect-live').textContent(),'On board · 2 attack · 1 health');
      const rulesBox=await inspector.locator('.inspect-rules').boundingBox();
      assert.ok(rulesBox.y+rulesBox.height<844);
      if(process.env.NOCTURNALS_CAPTURE_DIR)
        await inspector.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/duel-card-details-390.png'});
      await guestPage.keyboard.press('Escape');
      assert.equal(await playedEnemy.evaluate(el=>document.activeElement===el),true);
      await guestPage.setViewportSize({width:1280,height:900});
    }
    await hostPage.getByRole('button', {name:'End turn', exact:true}).click();
    await guestPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    const moonBefore = await guestPage.locator('#moon').textContent();
    assert.equal(await hostPage.locator('#turnRibbon').textContent(),'Opponent’s turn');
    assert.equal(await guestPage.locator('#turnRibbon').textContent(),'Your turn');
    assert.equal(await guestPage.locator('.feel-banner.turn').count(),0);
    await guestPage.reload();
    await guestPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    assert.equal(await guestPage.locator('#roomLabel').textContent(), 'Room ' + room);
    assert.equal(await guestPage.locator('#turnRibbon').textContent(),'Your turn');
    assert.equal(await guestPage.locator('#moon').textContent(), moonBefore);
    assert.equal(await hostPage.locator('#moon').textContent(), moonBefore);
    await assertMoonForecast(hostPage,'waxing-moon',false);
    await assertMoonForecast(guestPage,'waxing-moon',false);
    assert.equal(await guestPage.locator('#arena').getAttribute('data-player'), guestDomain.toLowerCase());
    assert.equal(await hostPage.locator('#arena').getAttribute('data-player'), hostDomain.toLowerCase());
    await guestPage.getByRole('button', {name:'End turn', exact:true}).click();
    await hostPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    if (hostDomain === 'Bloodmoon' && guestDomain === 'Umbral') {
      await assertMoonRim(hostPage,'#arena','full-moon',true);
      await assertMoonRim(guestPage,'#arena','full-moon',true);
      await assertMoonForecast(hostPage,'full-moon',false);
      await guestPage.locator('#moonForecast summary').click();
      await assertMoonForecast(guestPage,'full-moon',true);
      await hostPage.emulateMedia({reducedMotion:'no-preference'});
      for (const [page, selector] of [[hostPage,'#enemyHero'],[guestPage,'#ownHero']]) {
        await page.evaluate(selector => {
          const animate=Element.prototype.animate;
          window.hitEffects={};
          Element.prototype.animate=function(frames,options){
            const portrait=document.querySelector(selector+' [data-feel-portrait]');
            const target=portrait.getBoundingClientRect();
            const x=target.left+target.width/2,y=target.top+target.height/2;
            if(this.classList.contains('feel-lifted')&&frames[1]?.transform?.startsWith('translate(')){
              const from=this.getBoundingClientRect();
              const [dx,dy]=frames[1].transform.match(/translate\(([-.\d]+)px,([-.\d]+)px\)/).slice(1).map(Number);
              window.hitEffects.lungeError=Math.hypot(dx-.72*(x-from.left-from.width/2),dy-.72*(y-from.top-from.height/2));
            }
            if(this.classList.contains('feel-shrine-health')){
              window.hitEffects.shrine=[this.dataset.tone,this.parentElement.dataset.stageSide,frames.some(frame=>frame.transform)];
            }
            if(this===portrait&&frames.some(frame=>frame.transform?.includes('translateX')))window.hitEffects.portraitShake=true;
            if(this.classList.contains('feel-number')&&this.textContent==='−2'){
              window.hitEffects.damageError=Math.hypot(parseFloat(this.style.left)-x,parseFloat(this.style.top)-y);
              window.hitEffects.numberMoves=frames.some(frame=>frame.transform);
            }
            return animate.call(this,frames,options);
          };
        },selector);
      }
      await hostPage.setViewportSize({width:390,height:844});
      const rustpup=hostPage.locator('#ownBoard .filled').first();
      const forecast=hostPage.locator('#choices.strike-forecast');
      await rustpup.press('Enter');
      const strike=forecast.getByRole('button',{name:/Attack enemy god .*2 to Health/});
      await strike.waitFor();
      assert.equal(await strike.evaluate(el=>document.activeElement===el),true);
      assert.match(await forecast.textContent(),/Strike forecast · Rustpup.*Before triggered effects/);
      assert.equal(await forecast.evaluate(el=>el.scrollWidth<=el.clientWidth),true,'forecast fits phone width');
      assert.equal(await guestPage.locator('#choices.strike-forecast').count(),0);
      assert.equal(await guestPage.locator('#arena[data-strike-god]').count(),0);
      const halo=hostPage.locator('#arena[data-strike-god] .stage-god-enemy .stage-god-art');
      assert.equal(await halo.evaluate(el=>getComputedStyle(el).outlineStyle),'dashed');
      assert.equal(await guestPage.locator('#playerRail [data-hud=health]').textContent(),'30');
      await strike.press('Escape');
      await forecast.waitFor({state:'detached'});
      assert.equal(await halo.count(),0);
      assert.equal(await hostPage.locator('#enemyRail [data-hud=health]').textContent(),'30');
      assert.equal(await rustpup.evaluate(el=>document.activeElement===el),true);
      await assertOpenLanes(hostPage.locator('#arena .painted-playfield'));
      await rustpup.press('Enter');
      if(process.env.NOCTURNALS_CAPTURE_DIR)
        await forecast.screenshot({path:process.env.NOCTURNALS_CAPTURE_DIR+'/online-strike-390.png'});
      await strike.click();
      for (const [page,side,animated] of [[hostPage,'enemy',true],[guestPage,'player',false]]) {
        await page.waitForFunction(()=>Number.isFinite(window.hitEffects.damageError));
        assert.equal(await page.locator('#'+side+'Rail [data-hud=health]').textContent(),'28');
        const hit=await page.evaluate(()=>window.hitEffects);
        assert.ok(hit.damageError<10,'damage number misses the portrait: '+hit.damageError);
        assert.deepEqual(hit.shrine,['hurt',side,animated]);
        assert.equal(hit.numberMoves,animated);
        assert.equal(Boolean(hit.portraitShake),animated);
        if(animated) assert.ok(hit.lungeError<1,'attack lunge misses the portrait: '+hit.lungeError);
        else assert.equal(hit.lungeError,undefined);
      }
      console.log('Rustpup attack: both seats show 28 Health and portrait-anchored impact, with still feedback in reduced motion.');
    }
    await host.context.close();
    await guest.context.close();
    console.log(hostDomain + ' vs ' + guestDomain + ': separate guest sessions, turn handoff and reload recovery.');
  }
  assert.deepEqual(errors, []);
} finally {
  try { await browser?.close(); }
  finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
}
