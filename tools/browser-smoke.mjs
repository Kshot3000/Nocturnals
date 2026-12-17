import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createMatchServer} from '../server/multiplayer.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require('playwright');
const server = createMatchServer();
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
  async function assertGravebloomArena(page, table, reduced) {
    const surface = page.locator(table+' .gravebloom-playfield');
    await surface.getByText('Garden That Keeps',{exact:true}).waitFor();
    const visual = await surface.evaluate(async el => {
      const {backgroundImage} = getComputedStyle(el);
      const url = backgroundImage.match(/url\("[^"]*gravebloom-cathedral\.webp"\)/)?.[0].slice(5,-2);
      if (!url) return {};
      const img = new Image(); img.src = url; await img.decode();
      const rows = [...el.querySelectorAll('.frontline')].map(row=>row.children.length);
      return {width:img.naturalWidth, height:img.naturalHeight, rows,
        animation:getComputedStyle(el,'::before').animationName,
        scroll:el.scrollWidth, available:el.clientWidth};
    });
    assert.equal(visual.width,1536);
    assert.equal(visual.height,1024);
    assert.deepEqual(visual.rows,[5,5]);
    assert.equal(visual.animation,reduced?'none':'noct-spores');
    assert.ok(visual.scroll <= visual.available + 1, 'arena spills horizontally');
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
  assert.equal(await campaign.page.locator('#table .arena-title').isHidden(),true);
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
    await assertGravebloomArena(page,'#table',width===390);
    if (width === 390) {
      const cached = await page.evaluate(async () => {
        await navigator.serviceWorker.ready;
        return !!(await caches.match('./design/arenas/gravebloom-cathedral.webp'));
      });
      assert.equal(cached,true,'arena must be available in the offline cache');
      await context.setOffline(true);
      await page.reload();
      await page.locator('#startBtn').click();
      await assertGravebloomArena(page,'#table',true);
    }
    const pup = page.getByRole('button', {name:/^Gravepup · Gravebloom/}).first();
    const place = page.getByRole('button', {name:'Place Gravepup in slot 1 for 1 Moonlight'});
    const hand = page.locator('#hand > button');
    const occupied = page.locator('#playerLine .filled');
    const moon = page.locator('#moonLabel');
    const before = [await moon.textContent(), await hand.count(), await occupied.count()];
    await pup.click();
    await place.waitFor();
    assert.equal(await page.locator('#playerLine .summon-target').count(), 1);
    assert.equal(await page.locator('#endTurnBtn').isDisabled(), true);
    await page.locator('#inspectBattle').click();
    await page.getByRole('dialog', {name:'Gravepup'}).waitFor();
    await page.locator('#cardViewer img[src="design/gravepup.webp"]').waitFor();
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
    assert.equal(await hand.count(), before[1] - 1);
    assert.equal(Number((await moon.textContent()).split('/')[0]), Number(before[0].split('/')[0]) - 1);
    assert.equal(await place.count(), 0);
    assert.equal(await page.evaluate(() => window.summonRises), width === 390 ? 0 : 1);
    if (process.env.NOCTURNALS_CAPTURE_DIR) {
      await page.locator('#table').screenshot({animations:'disabled',path:process.env.NOCTURNALS_CAPTURE_DIR+'/arena-'+width+'.png'});
    }
    await context.close();
    console.log('Gravepup · '+width+'px: inspect, cancel, one legal placement, one payment; motion preference respected.');
  }

  for (const [hostDomain, guestDomain] of [['Bloodmoon', 'Umbral'], ['Umbral', 'Bloodmoon'], ['Gravebloom', 'Stormhowl']]) {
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
    if (hostDomain === 'Gravebloom') {
      await assertGravebloomArena(hostPage,'#arena',true);
      assert.equal(await guestPage.locator('#arena .arena-title').isHidden(),true);
    }
    await hostPage.getByRole('button', {name:'End turn', exact:true}).click();
    await guestPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    const moonBefore = await guestPage.locator('#moon').textContent();
    await guestPage.reload();
    await guestPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    assert.equal(await guestPage.locator('#roomLabel').textContent(), 'Room ' + room);
    assert.equal(await guestPage.locator('#moon').textContent(), moonBefore);
    assert.equal(await hostPage.locator('#moon').textContent(), moonBefore);
    assert.equal(await guestPage.locator('#arena').getAttribute('data-player'), guestDomain.toLowerCase());
    assert.equal(await hostPage.locator('#arena').getAttribute('data-player'), hostDomain.toLowerCase());
    await guestPage.getByRole('button', {name:'End turn', exact:true}).click();
    await hostPage.getByRole('button', {name:'End turn', exact:true}).waitFor();
    await host.context.close();
    await guest.context.close();
    console.log(hostDomain + ' vs ' + guestDomain + ': separate guest sessions, turn handoff and reload recovery.');
  }
  assert.deepEqual(errors, []);
} finally {
  try { await browser?.close(); }
  finally { if (server.listening) await new Promise(resolve => server.close(resolve)); }
}
