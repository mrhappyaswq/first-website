// Run this after changing, adding or removing any app, lesson or question file:
//   node learn/tools/build.mjs
// It rewrites precache.js, the list the service worker uses to keep everything offline and to spot updates.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['tools', 'NOTES.md', 'sw.js', 'precache.js', 'fonts/LICENSE.txt']);
const files = {};
(function walk(dir) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const rel = path.posix.join(dir, e.name);
    if (SKIP.has(rel) || e.name.startsWith('.')) continue;
    if (rel === 'runtimes') { files['runtimes/packs.json'] = ''; continue; }       // the big files are downloaded on request
    if (e.isDirectory()) walk(rel); else files[rel] = '';
  }
})('');
const hash = crypto.createHash('sha256');
let bytes = 0;
for (const rel of Object.keys(files)) {
  const data = fs.readFileSync(path.join(root, rel));
  files[rel] = crypto.createHash('sha256').update(data).digest('hex').slice(0, 16);
  hash.update(rel + files[rel]); bytes += data.length;
}
hash.update(fs.readFileSync(path.join(root, 'sw.js')));
const version = hash.digest('hex').slice(0, 12);
fs.writeFileSync(path.join(root, 'precache.js'), `// Made by tools/build.mjs. Do not edit.\nconst PRECACHE = ${JSON.stringify({ version, files }, null, 1)};\n`);
console.log(`precache.js: ${Object.keys(files).length} files, ${(bytes / 1e6).toFixed(2)} MB, version ${version}`);
