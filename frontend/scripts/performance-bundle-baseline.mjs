import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { initialBundleEvidence } from './bundle-initial-evidence.mjs';

const distRoot = resolve(process.cwd(), 'dist/solqaryn-frontend');
const browserRoot = existsSync(join(distRoot, 'browser')) ? join(distRoot, 'browser') : distRoot;
const indexPath = join(browserRoot, 'index.html');

if (!existsSync(indexPath)) {
  console.error('No se encontró el build productivo. Ejecuta npm run build:stats antes del baseline.');
  process.exit(1);
}

function collect(directory) {
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...collect(fullPath));
    else if (/\.(js|css)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

function metrics(path) {
  const content = readFileSync(path);
  return {
    file: relative(browserRoot, path).replaceAll('\\', '/'),
    rawBytes: content.length,
    gzipBytes: gzipSync(content).length,
    brotliBytes: brotliCompressSync(content).length
  };
}

const all = collect(browserRoot).map(metrics);
const index = readFileSync(indexPath, 'utf8');
const statsPath = [join(distRoot, 'stats.json'), join(distRoot, 'browser-stats.json'),
  join(browserRoot, 'stats.json'), join(browserRoot, 'browser-stats.json')].find(existsSync);
if (!statsPath) throw new Error('Build stats required: npm run build:stats');
const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
const config = JSON.parse(readFileSync(resolve(process.cwd(), 'angular.json'), 'utf8'));
const budgets = config.projects['solqaryn-frontend'].architect.build.configurations.production.budgets;
const { initial, budget, status } = initialBundleEvidence(index, stats.outputs ?? {}, all, budgets);

function sum(files, key) {
  return files.reduce((total, file) => total + file[key], 0);
}

const report = {
  generatedAtUtc: new Date().toISOString(),
  buildRoot: relative(process.cwd(), browserRoot).replaceAll('\\', '/'),
  sourceSha: process.env.GITHUB_SHA ?? null,
  existingInitialBudget: budget,
  initialBudgetStatus: status,
  initialEvidence: 'index plus transitive static JS/CSS imports; external and lazy excluded',
  initial: {
    fileCount: initial.length,
    rawBytes: sum(initial, 'rawBytes'),
    gzipBytes: sum(initial, 'gzipBytes'),
    brotliBytes: sum(initial, 'brotliBytes'),
    files: initial.sort((a, b) => b.rawBytes - a.rawBytes)
  },
  allBundles: {
    fileCount: all.length,
    rawBytes: sum(all, 'rawBytes'),
    gzipBytes: sum(all, 'gzipBytes'),
    brotliBytes: sum(all, 'brotliBytes'),
    largest: [...all].sort((a, b) => b.rawBytes - a.rawBytes).slice(0, 15)
  }
};

const outputPath = join(distRoot, 'performance-bundle-baseline.json');
writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n');

console.info('SOLQARYN bundle baseline');
console.table(report.initial.files);
console.info(JSON.stringify(report, null, 2));
console.info(`Baseline guardado en ${relative(process.cwd(), outputPath)}`);
