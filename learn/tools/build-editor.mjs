// Bundles CodeMirror into lib/editor.js.
// Usage: node build-editor.mjs <folder that has node_modules with the packages listed in NOTES.md>
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const deps = path.resolve(process.argv[2] ?? '.');
const esbuild = createRequire(path.join(deps, 'package.json'))('esbuild');
const out = path.join(here, '../lib/editor.js');
await esbuild.build({
  entryPoints: [path.join(here, 'editor/entry.js')], bundle: true, format: 'esm', minify: true, target: 'safari15',
  outfile: out, nodePaths: [path.join(deps, 'node_modules')], legalComments: 'none',
  banner: { js: '/* CodeMirror 6 and Lezer, MIT licence, https://codemirror.net - built by tools/build-editor.mjs */' },
});
console.log('lib/editor.js', fs.statSync(out).size, 'bytes');
