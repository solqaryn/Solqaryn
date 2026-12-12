import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { test } from 'node:test';

/** C05-04.M05.03: integra el build real Angular con el reporte de bundle,
 * sin alterar runtime, permisos, proveedor real ni contratos HTTP.
 */
const dist = resolve(process.cwd(), 'dist/solqaryn-frontend');
const root = existsSync(join(dist, 'browser')) ? join(dist, 'browser') : dist;
const report = JSON.parse(readFileSync(join(dist, 'performance-bundle-baseline.json'), 'utf8'));
const index = readFileSync(join(root, 'index.html'), 'utf8');
const statsPath = [join(dist, 'stats.json'), join(dist, 'browser-stats.json'),
  join(root, 'stats.json'), join(root, 'browser-stats.json')].find(existsSync);
assert.ok(statsPath, 'build real debe incluir grafo de stats');
const outputs = JSON.parse(readFileSync(statsPath, 'utf8')).outputs;
const budgets = JSON.parse(readFileSync(resolve(process.cwd(), 'angular.json'), 'utf8'))
  .projects['solqaryn-frontend'].architect.build.configurations.production.budgets;
const initialBudget = budgets.find(item => item.type === 'initial');
const budgetBytes = value => {
  assert.match(value, /^\d+kb$/i);
  return Number.parseInt(value, 10) * 1000;
};

function references(html) {
  return [...new Set([...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)]
    .map(match => match[1]).filter(ref => !/^(?:[a-z]+:|\/\/)/i.test(ref))
    .map(ref => basename(ref.replaceAll('\\', '/'))))];
}

function audit(data, html) {
  const refs = references(html);
  assert.ok(refs.length > 0, 'index productivo debe referenciar JS/CSS inicial real');
  // Independently traverse the build graph, rather than trust the report's classifier.
  const expected = new Set();
  const visit = name => {
    if (expected.has(name)) return;
    const matches = Object.entries(outputs).filter(([path]) => basename(path.replaceAll('\\', '/')) === name);
    assert.equal(matches.length, 1, 'asset inicial del grafo debe existir una sola vez: ' + name);
    expected.add(name);
    const imports = matches[0][1].imports;
    assert.ok(Array.isArray(imports), 'grafo de imports requerido');
    for (const item of imports) {
      if (!item.external && item.kind !== 'dynamic-import' && /\.(?:js|css)$/.test(item.path)) {
        visit(basename(item.path.replaceAll('\\', '/')));
      }
    }
  };
  refs.forEach(visit);
  assert.equal(data.initial.fileCount, data.initial.files.length);
  assert.deepEqual(
    data.initial.files.map(file => basename(file.file)).sort(),
    [...expected].sort(),
    'el reporte debe describir todos y solo los assets iniciales del grafo'
  );
  let raw = 0;
  let gzip = 0;
  let brotli = 0;
  for (const file of data.initial.files) {
    assert.ok(!file.file.startsWith('/') && !file.file.includes('..'), 'ruta de asset segura');
    const fullPath = join(root, file.file);
    assert.ok(existsSync(fullPath), 'asset inicial debe existir: ' + file.file);
    const bytes = readFileSync(fullPath);
    assert.equal(file.rawBytes, bytes.length, 'rawBytes verificados contra disco');
    assert.equal(file.gzipBytes, gzipSync(bytes).length, 'gzip real');
    assert.equal(file.brotliBytes, brotliCompressSync(bytes).length, 'brotli real');
    raw += bytes.length;
    gzip += gzipSync(bytes).length;
    brotli += brotliCompressSync(bytes).length;
  }
  assert.equal(data.initial.rawBytes, raw);
  assert.equal(data.initial.gzipBytes, gzip);
  assert.equal(data.initial.brotliBytes, brotli);
  assert.ok(data.allBundles.rawBytes >= raw, 'no contar lazy como initial');
  assert.equal(data.existingInitialBudget.warningBytes, budgetBytes(initialBudget.maximumWarning));
  assert.equal(data.existingInitialBudget.errorBytes, budgetBytes(initialBudget.maximumError));
  assert.equal(data.initialBudgetStatus, raw > budgetBytes(initialBudget.maximumError) ? 'OVER_ERROR' :
    raw > budgetBytes(initialBudget.maximumWarning) ? 'OVER_WARNING' : 'WITHIN_WARNING');
  if (process.env.GITHUB_SHA) assert.equal(data.sourceSha, process.env.GITHUB_SHA);
  return { files: expected.size, initialBytes: raw };
}

test('C05-04.M05.03: build real y reporte coinciden byte a byte en assets iniciales', () => {
  const actual = audit(report, index);
  assert.ok(actual.files > 0);
  assert.ok(actual.initialBytes > 0);
  console.info('INITIAL_BYTES_MEASURED=' + actual.initialBytes + ';FIELD_CWV=NO_MEDIDO');
});

test('C05-04.M05.03: reporte manipulado con bytes incorrectos no se certifica', () => {
  const tampered = structuredClone(report);
  tampered.initial.rawBytes += 1;
  assert.throws(() => audit(tampered, index), /Expected values to be strictly equal/);
});

test('C05-04.M05.03: asset de proveedor inexistente no se acepta como integrado', () => {
  const fakeHtml = index + '<script src="missing-v18-provider.js"></script>';
  assert.throws(() => audit(report, fakeHtml), /asset inicial del grafo debe existir/);
});

test('C05-04.M05.03: indice sin dependencias reales no puede reportar un PASS', () => {
  assert.throws(() => audit(report, '<!doctype html><title>vacio</title>'),
    /debe referenciar JS\/CSS inicial real/);
});

test('C05-04.M05.03: omitir un asset inicial del grafo no se certifica', () => {
  const tampered = structuredClone(report);
  tampered.initial.files.pop();
  tampered.initial.fileCount--;
  assert.throws(() => audit(tampered, index), /reporte debe describir/);
});
