import { basename } from 'node:path';

const bundle = /\.(?:js|css)$/;
const key = value => basename(value.replaceAll('\\', '/'));

export function initialBundleEvidence(index, outputs, files, budgets) {
  const budget = budgets.find(item => item.type === 'initial');
  const bytes = value => {
    if (!/^\d+kb$/i.test(value ?? '')) throw new Error('Unsupported initial budget');
    return Number.parseInt(value, 10) * 1000;
  };
  const warningBytes = bytes(budget?.maximumWarning);
  const errorBytes = bytes(budget?.maximumError);
  if (warningBytes <= 0 || errorBytes < warningBytes) throw new Error('Invalid initial budget');
  const byName = new Map();
  for (const [path, meta] of Object.entries(outputs)) {
    if (!bundle.test(path)) continue;
    const name = key(path);
    if (byName.has(name)) throw new Error('Ambiguous stats output: ' + name);
    byName.set(name, meta);
  }
  const queue = [...index.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css))["']/g)]
    .map(match => match[1]).filter(ref => !/^(?:[a-z]+:|\/\/)/i.test(ref)).map(key);
  if (!queue.length) throw new Error('No initial bundles in index');
  const visited = new Set();
  const initial = [];
  while (queue.length) {
    const name = queue.shift();
    if (visited.has(name)) continue;
    visited.add(name);
    const meta = byName.get(name);
    const matches = files.filter(file => key(file.file) === name);
    if (!meta || !Array.isArray(meta.imports) || matches.length !== 1) {
      throw new Error('Unresolved or ambiguous initial output: ' + name);
    }
    initial.push(matches[0]);
    for (const imported of meta.imports) {
      if (!imported.external && imported.kind !== 'dynamic-import' && bundle.test(imported.path)) {
        queue.push(key(imported.path));
      }
    }
  }
  const rawBytes = initial.reduce((total, file) => total + file.rawBytes, 0);
  return { initial, budget: { warningBytes, errorBytes, maximumWarning: budget.maximumWarning,
    maximumError: budget.maximumError }, status: rawBytes > errorBytes ? 'OVER_ERROR' :
    rawBytes > warningBytes ? 'OVER_WARNING' : 'WITHIN_WARNING' };
}
