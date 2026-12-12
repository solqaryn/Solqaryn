import test from 'node:test';
import assert from 'node:assert/strict';
import { initialBundleEvidence } from './bundle-initial-evidence.mjs';

const index = '<script src="main.js"></script><link href="styles.css">';
const outputs = { 'main.js': { imports: [{ path: 'chunk.js', kind: 'import-statement' },
  { path: 'lazy.js', kind: 'dynamic-import' }, { path: 'external.js', external: true }] },
  'chunk.js': { imports: [{ path: 'main.js', kind: 'import-statement' }] },
  'styles.css': { imports: [] }, 'lazy.js': { imports: [] } };
const files = [{ file: 'main.js', rawBytes: 400000 }, { file: 'chunk.js', rawBytes: 250000 },
  { file: 'styles.css', rawBytes: 10000 }, { file: 'lazy.js', rawBytes: 900000 }];
const budgets = [{ type: 'initial', maximumWarning: '650kb', maximumError: '750kb' }];

test('initial graph includes static imports once, excludes lazy/external and honors configured budget', () => {
  const result = initialBundleEvidence(index, outputs, files, budgets);
  assert.deepEqual(result.initial.map(x => x.file).sort(), ['chunk.js', 'main.js', 'styles.css']);
  assert.equal(result.budget.warningBytes, 650000);
  assert.equal(result.budget.errorBytes, 750000);
  assert.equal(result.status, 'OVER_WARNING');
});
test('thresholds and exact boundary', () => {
  const run = rawBytes => initialBundleEvidence(index, outputs,
    files.map(f => f.file === 'main.js' ? { ...f, rawBytes } : f), budgets).status;
  assert.equal(run(390000), 'WITHIN_WARNING');
  assert.equal(run(490000), 'OVER_WARNING');
  assert.equal(run(490001), 'OVER_ERROR');
});
test('missing static output or ambiguous file cannot produce evidence', () => {
  assert.throws(() => initialBundleEvidence(index, outputs, files.filter(f => f.file !== 'chunk.js'), budgets), /Unresolved/);
  assert.throws(() => initialBundleEvidence(index, outputs, [...files, { file: 'other/chunk.js', rawBytes: 1 }], budgets), /ambiguous/);
  assert.throws(() => initialBundleEvidence(index, outputs, files, []), /Unsupported/);
});
