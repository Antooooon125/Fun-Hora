import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [directory, revision] = process.argv.slice(2);
if (!directory || !/^[\da-f]{40}$/i.test(revision ?? '')) {
  throw new Error('Expected a staged site directory and its Git commit SHA.');
}

const assets = {
  'index.html': ['./chart-data.mjs', './suriyayatra.mjs', './ephemeris.mjs', './thai-places.json'],
  'ephemeris.mjs': ['./pkg/xalen_wasm.js', './suriyayatra.mjs'],
  'pkg/xalen_wasm.js': ['xalen_wasm_bg.wasm']
};

for (const [file, references] of Object.entries(assets)) {
  const path = join(directory, file);
  let content = readFileSync(path, 'utf8');
  for (const reference of references) {
    const escaped = reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const quoted = new RegExp(`(["'])${escaped}\\1`, 'g');
    if (!quoted.test(content)) throw new Error(`Missing runtime reference ${reference} in ${file}`);
    content = content.replace(quoted, (_, quote) => `${quote}${reference}?v=${revision}${quote}`);
  }
  writeFileSync(path, content);
}
