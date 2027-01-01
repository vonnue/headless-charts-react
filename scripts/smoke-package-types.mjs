/** Check the built tarball from a consumer with no library devDependencies. */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const name = '@headless-charts/react';
assert.ok(existsSync(path.join(root, 'dist/index.d.ts')), 'Run yarn build first.');

const consumer = mkdtempSync(path.join(tmpdir(), 'headless-charts-consumer-'));
try {
  execFileSync('npm', ['pack', '--ignore-scripts', '--loglevel=error', '--pack-destination', consumer], { cwd: root });
  const tarballs = readdirSync(consumer).filter((file) => file.endsWith('.tgz'));
  assert.equal(tarballs.length, 1, 'expected npm pack to create one tarball');
  const [filename] = tarballs;

  writeFileSync(path.join(consumer, 'package.json'), JSON.stringify({
    private: true,
    dependencies: {
      [name]: `file:./${filename}`,
      react: '^19',
      'react-dom': '^19',
      '@types/react': '^19',
    },
  }));
  // Don't let hoisting mask undeclared imports in the bundled declarations.
  execFileSync('npm', ['install', '--install-strategy=nested', '--omit=dev', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: consumer, stdio: 'inherit',
  });

  const cjs = path.join(consumer, 'consumer.cts');
  const esm = path.join(consumer, 'consumer.mts');
  writeFileSync(cjs, `import charts = require('${name}');\nexport const chart: typeof charts.BarChart = charts.BarChart;\n`);
  writeFileSync(esm, `import { BarChart, type AxisConfig } from '${name}';\nexport const chart = BarChart;\nexport type Axis = AxisConfig;\n`);

  const installedDist = path.join(consumer, 'node_modules', name, 'dist');
  const cases = [
    ['Node16 CJS', cjs, ts.ModuleKind.Node16, ts.ModuleResolutionKind.Node16, 'index.d.cts'],
    ['Node16 ESM', esm, ts.ModuleKind.Node16, ts.ModuleResolutionKind.Node16, 'index.d.ts'],
    ['NodeNext CJS', cjs, ts.ModuleKind.NodeNext, ts.ModuleResolutionKind.NodeNext, 'index.d.cts'],
    ['NodeNext ESM', esm, ts.ModuleKind.NodeNext, ts.ModuleResolutionKind.NodeNext, 'index.d.ts'],
    ['Bundler ESM', esm, ts.ModuleKind.ESNext, ts.ModuleResolutionKind.Bundler, 'index.d.ts'],
    ['Legacy Node resolution', esm, ts.ModuleKind.ESNext, ts.ModuleResolutionKind.Node10, 'index.d.ts'],
  ];
  for (const [label, source, module, moduleResolution, declaration] of cases) {
    const program = ts.createProgram([source], {
      module, moduleResolution, target: ts.ScriptTarget.ES2022,
      strict: true, skipLibCheck: false, noEmit: true, types: [],
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    if (diagnostics.length) {
      console.error(`${label}:\n${ts.formatDiagnostics(diagnostics, {
        getCanonicalFileName: (file) => file,
        getCurrentDirectory: () => consumer,
        getNewLine: () => '\n',
      })}`);
      process.exitCode = 1;
    } else if (!program.getSourceFile(path.join(installedDist, declaration))) {
      // NodeNext can allow require(ESM), so a clean type check alone is not enough.
      console.error(`${label}: expected to resolve ${declaration} from the installed tarball`);
      process.exitCode = 1;
    } else {
      console.log(`${label}: ${declaration} (skipLibCheck=false)`);
    }
  }

  const runtime = path.join(consumer, 'runtime.mjs');
  writeFileSync(runtime, `
    import assert from 'node:assert/strict';
    import { createRequire } from 'node:module';
    import { pathToFileURL } from 'node:url';
    import { BarChart } from '${name}';
    const require = createRequire(import.meta.url);
    assert.equal(import.meta.resolve('${name}'), new URL('./node_modules/${name}/dist/index.es.js', import.meta.url).href);
    assert.equal(pathToFileURL(require.resolve('${name}')).href, new URL('./node_modules/${name}/dist/index.cjs', import.meta.url).href);
    assert.equal(typeof BarChart, 'function');
    assert.equal(typeof require('${name}').BarChart, 'function');
  `);
  execFileSync(process.execPath, [runtime], { cwd: consumer, stdio: 'inherit' });
  console.log('ESM + CJS: loaded runtime from the installed tarball');

  const customOut = path.join(consumer, 'custom-dist');
  const viteBin = fileURLToPath(new URL('./bin/vite.js', import.meta.resolve('vite/package.json')));
  execFileSync(process.execPath, [viteBin, 'build', '--outDir', customOut, '--logLevel', 'warn'], {
    cwd: root, stdio: 'inherit',
  });
  const esmDeclaration = readFileSync(path.join(customOut, 'index.d.ts'));
  const cjsDeclaration = readFileSync(path.join(customOut, 'index.d.cts'));
  assert.ok(esmDeclaration.length && esmDeclaration.equals(cjsDeclaration), 'custom output declarations must match');
  console.log('Vite --outDir: emitted matching ESM and CJS declarations');
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
