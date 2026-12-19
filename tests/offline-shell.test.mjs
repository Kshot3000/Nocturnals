import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import test from 'node:test';

const repo = fileURLToPath(new URL('../', import.meta.url));
// Use a project subpath so root-relative URLs that work at localhost root
// but break on GitHub Pages don't accidentally pass.
const scope = new URL('https://play.example/Nocturnals/');
const entry = new URL('index.html', scope);
const catalogs = ['first-night', 'awakening', 'witching-hour', 'long-procession', 'lantern-fair', 'before-dawn'];

function localFile(root, url) {
  assert.equal(url.origin, scope.origin, 'Offline assets must be same-origin: '+url.href);
  assert.ok(url.pathname.startsWith(scope.pathname), 'Offline assets must stay inside the game folder: '+url.href);
  return join(root, decodeURIComponent(url.pathname.slice(scope.pathname.length)) || 'index.html');
}

async function check(root, transformHtml = html => html) {
  const handlers = new Map();
  const cached = new Set();
  const put = async paths => {
    for (const path of paths) {
      const url = new URL(path, scope);
      assert.ok(statSync(localFile(root, url)).isFile(), 'Missing offline file: '+url.href);
      cached.add(url.href);
    }
  };
  runInNewContext(readFileSync(join(root, 'sw.js'), 'utf8'), {
    URL,
    Response,
    self: { location: scope, addEventListener: (name, fn) => handlers.set(name, fn) },
    caches: {
      open: async () => ({ addAll: put }),
      match: async request => cached.has(request.url) ? new Response('cached') : undefined,
    },
    fetch: async () => { throw new TypeError('Offline'); },
  }, {timeout: 1000, filename: 'sw.js'});

  let installing;
  handlers.get('install')({waitUntil: task => { installing = task; }});
  assert.ok(installing, 'Install handler must wait for offline precache');
  await installing;

  const checked = new Set();
  async function need(ref, from = entry) {
    const url = new URL(ref, from);
    if (checked.has(url.href)) return;
    checked.add(url.href);
    let reply;
    handlers.get('fetch')({
      request: {method: 'GET', url: url.href},
      respondWith: task => { reply = task; },
    });
    assert.ok(reply, 'Offline worker did not handle '+url.href);
    const response = await reply;
    assert.equal(response.ok, true, 'Not in offline cache: '+url.pathname+url.search);
    // Follow local module dependencies and stylesheet art, resolving URLs
    // from the requesting file and retaining version query strings.
    const file = localFile(root, url);
    if (/\.m?js$/.test(file)) {
      for (const [, dep] of readFileSync(file, 'utf8').matchAll(/^\s*import\s+(?:[^;'"]*?\s+from\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm))
        await need(dep, url);
    } else if (/\.css$/.test(file)) {
      for (const [, dep] of readFileSync(file, 'utf8').matchAll(/\burl\(\s*['"]?([^'"\s)]+)/g))
        if (!dep.startsWith('data:') && !dep.startsWith('#')) await need(dep, url);
    }
  }

  await need('./');
  await need('index.html');
  const index = transformHtml(readFileSync(join(root, 'index.html'), 'utf8'));
  for (const [, attrs] of index.matchAll(/<script\b([^>]+)>/gi)) {
    const src = attrs.match(/\bsrc\s*=\s*['"]([^'"]+)['"]/i);
    if (src) await need(src[1]);
  }
  for (const [, attrs] of index.matchAll(/<link\b([^>]+)>/gi)) {
    if (!/\brel\s*=\s*['"](?:stylesheet|manifest)['"]/i.test(attrs)) continue;
    const href = attrs.match(/\bhref\s*=\s*['"]([^'"]+)['"]/i);
    assert.ok(href, 'Offline stylesheet or manifest needs an href');
    await need(href[1]);
  }
  for (const name of catalogs) await need('data/'+name+'.json');
  const manifest = JSON.parse(readFileSync(join(root, 'manifest.webmanifest'), 'utf8'));
  await need(manifest.start_url);
  for (const icon of manifest.icons) await need(icon.src);
  return checked;
}

test('offline playtest serves exact entry assets, framing art and card data', async () => {
  await check(repo);
});

test('an uncached CSS or game script version fails the offline check', async () => {
  for (const file of ['style.css', 'app.js']) {
    await assert.rejects(
      check(repo, html => html.replace(file+'?v=', file+'?v=uncached-')),
      error => error.message.includes('Not in offline cache') && error.message.includes(file+'?v=uncached-'),
    );
  }
});

test('the shared Windows and Android staging step includes the complete offline cache', async () => {
  const staged = mkdtempSync(join(tmpdir(), 'nocturnals-cache-'));
  try {
    execFileSync(process.execPath, ['tools/stage-client.mjs', staged], {cwd: repo});
    await check(staged);
  } finally {
    rmSync(staged, {recursive: true, force: true});
  }
});
