#!/usr/bin/env node
// Unpacks a *-source.b64 bundle into a directory.
// usage: node unpack-source.mjs flowboard-source.b64 ./src-tree
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [b64file, outDir = './src-tree'] = process.argv.slice(2);
if (!b64file) { console.error('usage: node unpack-source.mjs <bundle.b64> [outDir]'); process.exit(1); }
const tgz = Buffer.from(fs.readFileSync(b64file, 'utf8').replace(/\s+/g, ''), 'base64');
const tar = zlib.gunzipSync(tgz);

// minimal tar reader (ustar)
let off = 0;
while (off + 512 <= tar.length) {
  const header = tar.subarray(off, off + 512);
  const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
  if (!name) break;
  const size = parseInt(header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim(), 8) || 0;
  const type = header.subarray(156, 157).toString('utf8');
  const dataStart = off + 512;
  if (type === '0' || type === '') {
    const target = path.join(outDir, name.replace(/^\.\//, ''));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, tar.subarray(dataStart, dataStart + size));
  } else if (type === '5') {
    fs.mkdirSync(path.join(outDir, name.replace(/^\.\//, '')), { recursive: true });
  }
  off = dataStart + Math.ceil(size / 512) * 512;
}
console.log('unpacked into', outDir);
