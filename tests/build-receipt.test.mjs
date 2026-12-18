import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile, mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';

const tool = fileURLToPath(new URL('../tools/build-receipt.mjs', import.meta.url));
const commit = 'c0de'.repeat(10);
const sha = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const run = (platform, dir, source = commit) =>
  spawnSync(process.execPath, [tool, platform, dir], {
    env: {...process.env, GITHUB_SHA: source}, encoding: 'utf8'
  });

for (const [platform, channel, file] of [
  ['windows', 'unsigned-portable', 'Nocturnals Playtest.exe'],
  ['android', 'debug', 'app-debug.apk']
]) {
  test(platform + ': named package, exact bytes and source SHA', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'nocturnals-package-'));
    try {
      await writeFile(join(dir, file), 'abc');
      await writeFile(join(dir, 'not-a-package.txt'), 'exclude');
      const result = run(platform, dir);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(await readFile(join(dir, 'SHA256SUMS.txt'), 'utf8'), sha + '  ' + file + '\n');
      assert.deepEqual(JSON.parse(await readFile(join(dir, 'build-receipt.json'), 'utf8')),
        {version: 1, commit, platform, channel, packages: [{file, bytes: 3, sha256: sha}]});
    } finally {
      await rm(dir, {recursive: true, force: true});
    }
  });
}

test('fails closed for a missing source SHA, a missing build, or a zero-byte package', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'nocturnals-package-'));
  try {
    const reject = (result, message) => {
      assert.equal(result.status, 1, result.stderr);
      assert.match(result.stderr, message);
    };
    reject(run('android', dir, ''), /full GITHUB_SHA/);
    reject(run('android', dir), /No \.apk package/);
    await writeFile(join(dir, 'app-debug.apk'), '');
    reject(run('android', dir), /Empty package/);
    await assert.rejects(readFile(join(dir, 'build-receipt.json')), {code: 'ENOENT'});
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});
