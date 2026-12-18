// Describe the exact distributable bytes, not a device test or a signed release.
import {createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {readdir, writeFile} from 'node:fs/promises';
import {join} from 'node:path';

const targets = {
  windows: {extension: '.exe', channel: 'unsigned-portable'},
  android: {extension: '.apk', channel: 'debug'}
};

async function main() {
  const [platform, directory] = process.argv.slice(2);
  const commit = process.env.GITHUB_SHA;
  if (!Object.hasOwn(targets, platform) || !directory || process.argv.length !== 4) {
    throw new Error('Usage: GITHUB_SHA=<commit> node tools/build-receipt.mjs <windows|android> <package directory>');
  }
  if (!/^[0-9a-f]{40}$/i.test(commit ?? '')) throw new Error('A full GITHUB_SHA is required');
  const {extension, channel} = targets[platform];
  const files = (await readdir(directory, {withFileTypes: true}))
    .filter(entry => entry.isFile() && entry.name.endsWith(extension))
    .map(entry => entry.name).sort();
  if (!files.length) throw new Error('No ' + extension + ' package found');
  const packages = [];
  for (const file of files) {
    if (/[\r\n\\]/.test(file)) throw new Error('Unsupported package filename');
    const hash = createHash('sha256');
    let bytes = 0;
    for await (const chunk of createReadStream(join(directory, file))) {
      hash.update(chunk);
      bytes += chunk.length;
    }
    if (!bytes) throw new Error('Empty package: ' + file);
    packages.push({file, bytes, sha256: hash.digest('hex')});
  }
  const receipt = {version: 1, commit: commit.toLowerCase(), platform, channel, packages};
  await writeFile(join(directory, 'SHA256SUMS.txt'), packages.map(p => p.sha256 + '  ' + p.file + '\n').join(''));
  await writeFile(join(directory, 'build-receipt.json'), JSON.stringify(receipt, null, 2) + '\n');
}

await main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
