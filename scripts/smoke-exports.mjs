/**
 * Smoke-test the published ESM and CJS entry points.
 *
 * Requires a prior `yarn build` / `yarn vite build`. Exits 1 with a clear
 * message if `dist/` is missing, so this is a separate `yarn test:exports`
 * script rather than part of `yarn test:unit` (CI runs unit tests before
 * the library build).
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const cjsEntry = path.join(dist, 'index.cjs');
const esmEntry = path.join(dist, 'index.es.js');

if (!existsSync(cjsEntry) || !existsSync(esmEntry)) {
  console.error(
    'smoke-exports: dist/index.cjs or dist/index.es.js is missing. Run `yarn build` first.',
  );
  process.exit(1);
}

const distFiles = readdirSync(dist);
const cjsJsFiles = distFiles.filter((name) => name.endsWith('.cjs.js'));
assert.equal(
  cjsJsFiles.length,
  0,
  `expected no .cjs.js files, found: ${cjsJsFiles.join(', ')}`,
);

const cjsFiles = distFiles.filter((name) => name.endsWith('.cjs'));
assert.ok(cjsFiles.includes('index.cjs'), 'dist/index.cjs is missing');
assert.ok(
  cjsFiles.length > 1,
  'expected preserved CJS modules with a .cjs extension',
);

// Internal require() targets must also use .cjs so they resolve under
// "type": "module".
const cjsSource = readFileSync(cjsEntry, 'utf8');
const requirePaths = [...cjsSource.matchAll(/require\((['"])([^'"]+)\1\)/g)].map(
  (match) => match[2],
);
const relativeRequires = requirePaths.filter((specifier) =>
  specifier.startsWith('.'),
);
assert.ok(
  relativeRequires.length > 0,
  'expected relative require() calls in dist/index.cjs',
);
for (const specifier of relativeRequires) {
  assert.ok(
    specifier.endsWith('.cjs'),
    `internal require("${specifier}") must end in .cjs`,
  );
  assert.ok(
    existsSync(path.join(dist, specifier)),
    `internal require("${specifier}") does not resolve to a file`,
  );
}

const expected = ['BarChart', 'LineChart', 'AreaChart'];

const esm = await import('@headless-charts/react');
for (const name of expected) {
  assert.equal(typeof esm[name], 'function', `ESM import is missing ${name}`);
}

const esmDirect = await import(pathToFileURL(esmEntry).href);
for (const name of expected) {
  assert.equal(
    typeof esmDirect[name],
    'function',
    `direct ESM import is missing ${name}`,
  );
}

const require = createRequire(path.join(root, 'package.json'));
const cjs = require('@headless-charts/react');
for (const name of expected) {
  assert.equal(typeof cjs[name], 'function', `CJS require is missing ${name}`);
}

console.log(
  `smoke-exports: ok (ESM + CJS export ${expected.join(', ')}; ${cjsFiles.length} .cjs modules, 0 .cjs.js)`,
);
