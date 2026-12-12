import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const analyzer = fileURLToPath(new URL('./performance-bundle-baseline.mjs', import.meta.url));
const MiB = 1024 * 1024;
const warning = 650000;
const error = 750000;

function fixture(mainBytes, { index = true, lazy = false, stats = true, staticChunk = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'solqaryn-v18-m0501-'));
  const browser = join(root, 'dist', 'solqaryn-frontend', 'browser');
  mkdirSync(browser, { recursive: true });
  if (index) {
    writeFileSync(join(browser, 'index.html'),
      '<!doctype html><script src="main.js"></script><link href="styles.css" rel="stylesheet">');
  }
  writeFileSync(join(browser, 'main.js'), 'x'.repeat(mainBytes));
  writeFileSync(join(browser, 'styles.css'), '');
  if (lazy) writeFileSync(join(browser, 'lazy.js'), 'y'.repeat(173));
  if (staticChunk) writeFileSync(join(browser, 'chunk.js'), 'z'.repeat(50));
  const outputs = {
    'main.js': { imports: [
      ...(staticChunk ? [{ path: 'chunk.js', kind: 'import-statement' }] : []),
      ...(lazy ? [{ path: 'lazy.js', kind: 'dynamic-import' }] : [])
    ] },
    'styles.css': { imports: [] },
    ...(lazy ? { 'lazy.js': { imports: [] } } : {}),
    ...(staticChunk ? { 'chunk.js': { imports: [] } } : {})
  };
  if (stats) writeFileSync(join(browser, 'stats.json'), JSON.stringify({ outputs }));
  writeFileSync(join(root, 'angular.json'), JSON.stringify({ projects: {
    'solqaryn-frontend': { architect: { build: { configurations: { production: {
      budgets: [{ type: 'initial', maximumWarning: '650kb', maximumError: '750kb' }]
    } } } } }
  } }));
  return root;
}

function run(root) {
  return spawnSync(process.execPath, [analyzer], {
    cwd: root, encoding: 'utf8', maxBuffer: 4 * MiB, timeout: 20000
  });
}

function report(root) {
  return JSON.parse(readFileSync(join(root, 'dist', 'solqaryn-frontend',
    'performance-bundle-baseline.json'), 'utf8'));
}

test('C05-04.M05.01: el baseline clasifica la entrada real y excluye el bundle lazy', () => {
  const root = fixture(300, { lazy: true, staticChunk: true });
  try {
    const result = run(root);
    assert.equal(result.status, 0, result.stderr);
    const data = report(root);
    assert.equal(data.initial.rawBytes, 350);
    assert.equal(data.initial.fileCount, 3);
    assert.equal(data.allBundles.rawBytes, 523);
    assert.equal(data.initial.files.some(file => file.file === 'chunk.js'), true);
    assert.ok(data.initial.gzipBytes > 0);
    assert.ok(data.initial.brotliBytes > 0);
    assert.ok(data.initial.gzipBytes < data.initial.rawBytes);
    assert.equal(data.initial.files.some(file => file.file === 'lazy.js'), false);
    assert.equal(data.allBundles.largest.some(file => file.file === 'lazy.js'), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

for (const bytes of [warning - 1, warning, warning + 1, error - 1, error, error + 1]) {
  test('C05-04.M05.01: frontera de bytes iniciales ' + bytes, () => {
    const root = fixture(bytes);
    try {
      const result = run(root);
      assert.equal(result.status, 0, result.stderr);
      const data = report(root);
      assert.equal(data.initial.rawBytes, bytes);
      assert.equal(data.existingInitialBudget.warningBytes, warning);
      assert.equal(data.existingInitialBudget.errorBytes, error);
      assert.equal(data.initialBudgetStatus, bytes > error ? 'OVER_ERROR' : bytes > warning ? 'OVER_WARNING' : 'WITHIN_WARNING');
      assert.equal(typeof data.initial.rawBytes, 'number');
    } finally { rmSync(root, { recursive: true, force: true }); }
  });
}

test('C05-04.M05.01: no inventa medición cuando falta index.html', () => {
  const root = fixture(100, { index: false });
  try {
    const result = run(root);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /No se encontró el build productivo/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('C05-04.M05.01: entrada sin assets referenciados no se acepta como evidencia', () => {
  const root = fixture(100);
  try {
    writeFileSync(join(root, 'dist', 'solqaryn-frontend', 'browser', 'index.html'),
      '<!doctype html><title>Sin referencia</title>');
    const result = run(root);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /No initial bundles in index/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('C05-04.M05.01: sin grafo de stats no se fabrica evidencia', () => {
  const root = fixture(100, { stats: false });
  try {
    const result = run(root);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Build stats required/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('C05-04.M05.01: import estatico sin archivo fisico no se acepta', () => {
  const root = fixture(100, { staticChunk: true });
  try {
    rmSync(join(root, 'dist', 'solqaryn-frontend', 'browser', 'chunk.js'));
    const result = run(root);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Unresolved or ambiguous initial output/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
