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
  const campaign = await freshPage();
  await campaign.page.goto(base + '/#campaign');
  await assertWalletFree(campaign.page);
  await campaign.page.waitForFunction(() => document.querySelector('#storyDeck').options.length === 6);
  await campaign.page.locator('#storyDeck').selectOption('Abyssal');
  await campaign.page.locator('#storyStart').click();
  await campaign.page.waitForFunction(() => /Stormhowl/.test(document.querySelector('#enemyName')?.textContent ?? ''));
  await campaign.page.locator('#startBtn').click();
  await campaign.page.locator('#endTurnBtn:enabled').waitFor({state: 'visible'});
  await campaign.context.close();
  console.log('Wallet-free campaign: six starters, Abyssal chapter launch and opening hand accepted.');

  for (const [hostDomain, guestDomain] of [['Bloodmoon', 'Umbral'], ['Umbral', 'Bloodmoon']]) {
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
