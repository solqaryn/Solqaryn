import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { CANONICAL_API_UPSTREAMS, VERCEL_PROJECT_BINDINGS, resolveEnvironmentBinding } = require('../server/environment-binding');
const failures = [];
const expect = (condition, message) => { if (!condition) failures.push(message); };

const vercel = JSON.parse(await readFile(path.join(frontendDir, 'vercel.json'), 'utf8'));
const seoUtils = await readFile(path.join(frontendDir, 'server/seo-utils.js'), 'utf8');
const proxy = await readFile(path.join(frontendDir, 'api/backend-proxy.js'), 'utf8');
const ignoreBuild = await readFile(path.join(frontendDir, 'scripts/vercel-ignore-build.mjs'), 'utf8');

const DEV_PROJECT_ID = 'prj_1Anhx5mWyXEBX89lWC24Py6JXe7A';
const QA_PROJECT_ID = 'prj_n5STx5F6VboqXd1oLUMR8AvZZtml';
const PROD_PROJECT_ID = 'prj_si3ORH7lBhM4aSAYfYvXsbJT2lHA';

const apiRewrites = (vercel.rewrites || []).filter(item => item?.source === '/api/:path*');
expect(apiRewrites.length === 1, 'Routing: debe existir exactamente un rewrite /api/:path*.');
expect(apiRewrites[0]?.destination === '/api/backend-proxy?path=:path*', 'Routing: /api debe resolver al proxy local project-bound.');
expect(!apiRewrites.some(item => Array.isArray(item.has) && item.has.some(c => c?.type === 'host')), 'Routing: el backend no puede seleccionarse por hostname.');
expect(!(vercel.rewrites || []).some(item => typeof item?.destination === 'string' && /onrender\.com/i.test(item.destination)), 'Routing: vercel.json no puede hardcodear backends Render.');
expect(proxy.includes('resolveEnvironmentBinding()') && proxy.includes("headers['x-solqaryn-environment']") && proxy.includes("res.setHeader('x-solqaryn-environment', environment)"), 'Routing: el proxy debe exigir binding explícito y devolver attestation canónica de entorno.');
expect(ignoreBuild.includes('PROJECT_BRANCH_BINDINGS') && ignoreBuild.includes(DEV_PROJECT_ID) && ignoreBuild.includes(QA_PROJECT_ID) && ignoreBuild.includes(PROD_PROJECT_ID), 'Routing: cada proyecto Vercel debe quedar ligado a su rama canónica por identidad de proyecto, no hostname.');
expect(seoUtils.includes("require('./environment-binding')") && !/PROD_API|DEV_API|PRODUCTION_HOST/.test(seoUtils), 'SEO: host no puede seleccionar API ni fallback.');

const resolves = env => { try { return resolveEnvironmentBinding(env); } catch { return null; } };
const rejects = env => { try { resolveEnvironmentBinding(env); return false; } catch { return true; } };

expect(VERCEL_PROJECT_BINDINGS[DEV_PROJECT_ID]?.environment === 'DEV', 'Binding de proyecto DEV debe existir.');
expect(VERCEL_PROJECT_BINDINGS[QA_PROJECT_ID]?.environment === 'QA', 'Binding de proyecto QA debe existir.');
expect(VERCEL_PROJECT_BINDINGS[PROD_PROJECT_ID]?.environment === 'PROD', 'Binding de proyecto PROD debe existir.');

expect(resolves({VERCEL_PROJECT_ID:DEV_PROJECT_ID})?.apiUpstream === CANONICAL_API_UPSTREAMS.DEV, 'Proyecto Vercel DEV debe resolver DEV sin depender de variables manuales.');
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.apiUpstream === CANONICAL_API_UPSTREAMS.QA, 'Proyecto Vercel QA debe resolver QA sin depender de variables manuales.');
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.publicOrigin === 'https://solqaryn-qa.vercel.app', 'Proyecto Vercel QA debe resolver origen público canónico.');
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.seoIndexingEnabled === false, 'Proyecto Vercel QA debe permanecer noindex.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.apiUpstream === CANONICAL_API_UPSTREAMS.PROD, 'Proyecto Vercel PROD debe resolver PROD sin depender de variables manuales.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.publicOrigin === 'https://solqaryn-prod.vercel.app', 'Proyecto Vercel PROD debe resolver origen público canónico.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.seoIndexingEnabled === true, 'Proyecto Vercel PROD debe habilitar SEO canónico.');

expect(resolves({SOLQARYN_ENV:'DEV',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app',SEO_INDEXING_ENABLED:'false'})?.environment === 'DEV','Binding explícito DEV válido fuera de Vercel.');
expect(resolves({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.QA,PUBLIC_ORIGIN:'https://solqaryn-qa.vercel.app',SEO_INDEXING_ENABLED:'false'})?.environment === 'QA','Binding explícito QA válido fuera de Vercel.');
expect(resolves({SOLQARYN_ENV:'PROD',API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app',SEO_INDEXING_ENABLED:'true'})?.environment === 'PROD','Binding explícito PROD válido fuera de Vercel.');

expect(rejects({}), 'Configuración ausente fuera de Vercel debe fallar cerrada.');
expect(rejects({VERCEL_PROJECT_ID:'prj_desconocido'}), 'Proyecto Vercel desconocido debe fallar cerrado.');
const inheritedProjectIds = ['constructor', '__proto__', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable', 'toLocaleString'];
const explicitDev = {SOLQARYN_ENV:'DEV',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app',SEO_INDEXING_ENABLED:'false'};
const buildExit = (projectId, branch) => spawnSync(process.execPath, [path.join(frontendDir, 'scripts/vercel-ignore-build.mjs')], {
  env: { ...process.env, VERCEL_PROJECT_ID: projectId, VERCEL_GIT_COMMIT_REF: branch },
  encoding: 'utf8'
}).status;
for (const projectId of inheritedProjectIds) {
  expect(rejects({VERCEL_PROJECT_ID:projectId}), 'Proyecto heredado no debe resolver binding: ' + projectId);
  expect(rejects({...explicitDev, VERCEL_PROJECT_ID:projectId}), 'Proyecto heredado no debe caer al binding explícito: ' + projectId);
  expect(buildExit(projectId, 'dev') === 1, 'Proyecto heredado debe conservar decisión de proyecto desconocido: ' + projectId);
}
expect(buildExit('prj_desconocido', 'dev') === 1, 'Proyecto desconocido debe conservar build para visibilizar configuración.');
expect(buildExit(DEV_PROJECT_ID, 'unexpected-branch') === 0, 'Proyecto DEV conocido debe conservar protección de rama.');
expect(buildExit(QA_PROJECT_ID, 'qa') === 1 && buildExit(PROD_PROJECT_ID, 'main') === 1, 'Ramas canónicas deben conservar decisión de build.');

expect(rejects({VERCEL_PROJECT_ID:DEV_PROJECT_ID,SOLQARYN_ENV:'QA'}), 'Proyecto DEV no puede declararse QA.');
expect(rejects({VERCEL_PROJECT_ID:DEV_PROJECT_ID,SOLQARYN_ENV:'PROD'}), 'Proyecto DEV no puede declararse PROD.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,SOLQARYN_ENV:'DEV'}), 'Proyecto QA no puede declararse DEV.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,SOLQARYN_ENV:'PROD'}), 'Proyecto QA no puede declararse PROD.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV}), 'Proyecto QA no puede apuntar a API DEV.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD}), 'Proyecto QA no puede apuntar a API PROD.');
expect(rejects({VERCEL_PROJECT_ID:PROD_PROJECT_ID,API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV}), 'Proyecto PROD no puede apuntar a API DEV.');
expect(rejects({VERCEL_PROJECT_ID:DEV_PROJECT_ID,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app'}), 'Proyecto DEV no puede usar origen público PROD.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app'}), 'Proyecto QA no puede usar origen público DEV.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app'}), 'Proyecto QA no puede usar origen público PROD.');
expect(rejects({VERCEL_PROJECT_ID:DEV_PROJECT_ID,SEO_INDEXING_ENABLED:'true'}), 'Proyecto DEV no puede activar SEO PROD.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,SEO_INDEXING_ENABLED:'true'}), 'Proyecto QA no puede activar SEO PROD.');
expect(rejects({SOLQARYN_ENV:'DEV',API_UPSTREAM:CANONICAL_API_UPSTREAMS.QA,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'DEV -> QA debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'DEV',API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'DEV -> PROD debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-qa.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'QA -> DEV debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD,PUBLIC_ORIGIN:'https://solqaryn-qa.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'QA -> PROD debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'PROD',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app',SEO_INDEXING_ENABLED:'true'}), 'PROD -> DEV debe rechazarse.');


for (const own of Object.values(VERCEL_PROJECT_BINDINGS)) {
  const env = { SOLQARYN_ENV: own.environment, API_UPSTREAM: own.apiUpstream, SEO_INDEXING_ENABLED: String(own.seoIndexingEnabled) };
  for (const other of Object.values(VERCEL_PROJECT_BINDINGS).filter(binding => binding.environment !== own.environment)) {
    const host = new URL(other.publicOrigin).hostname;
    for (const origin of [other.publicOrigin, 'https://' + host.toUpperCase() + ':443', 'https://' + host + ':8443', 'https://' + host + '.']) {
      expect(rejects({ ...env, PUBLIC_ORIGIN: origin }), 'Explicit binding must reject cross-environment public hostname: ' + own.environment + ' -> ' + origin);
    }
  }
  for (const origin of [own.publicOrigin, 'https://' + own.environment.toLowerCase() + '.example']) {
    expect(resolves({ ...env, PUBLIC_ORIGIN: origin })?.publicOrigin === origin, 'Explicit binding must preserve matching or custom public origin: ' + origin);
  }
}


// A normalized WHATWG URL must not hide invalid syntax in either binding mode.
for (const [projectId, own] of Object.entries(VERCEL_PROJECT_BINDINGS)) {
  const explicit = {SOLQARYN_ENV:own.environment,API_UPSTREAM:own.apiUpstream,PUBLIC_ORIGIN:own.publicOrigin,SEO_INDEXING_ENABLED:String(own.seoIndexingEnabled)};
  for (const key of ['API_UPSTREAM', 'PUBLIC_ORIGIN']) {
    const host = new URL(explicit[key]).hostname;
    const origin = 'https://' + host;
    const malformed = [
      'https:' + host, 'https:/' + host, 'https:///' + host, 'https:////' + host,
      'https:\\' + host, 'https:\\\\' + host, origin + '\\',
      origin + '/.', origin + '/..', origin + '/x/..', origin + '/%2e', origin + '/%2e%2e',
      origin + '?', origin + '#', origin + '/?', origin + '/#',
      'https://@' + host, 'https://:@' + host, origin + ':',
      'https://' + host[0] + '\t' + host.slice(1),
      'https://' + host[0] + '\n' + host.slice(1),
      'https://' + host[0] + '\r' + host.slice(1),
      'https://%' + host.charCodeAt(0).toString(16) + host.slice(1),
      '\t ' + origin, origin + '\n'
    ];
    for (const value of malformed) {
      expect(rejects({...explicit,[key]:value}), 'Explicit binding must reject malformed ' + key + ': ' + JSON.stringify(value));
      expect(rejects({VERCEL_PROJECT_ID:projectId,[key]:value}), 'Project override must reject malformed ' + key + ': ' + JSON.stringify(value));
    }
    const field = key === 'API_UPSTREAM' ? 'apiUpstream' : 'publicOrigin';
    for (const value of [origin, origin + '/', origin + ':443', 'HTTPS://' + host.toUpperCase(), ' ' + origin + ' ']) {
      expect(resolves({...explicit,[key]:value})?.[field] === origin, 'Explicit valid origin must normalize: ' + value);
      expect(resolves({VERCEL_PROJECT_ID:projectId,[key]:value})?.[field] === origin, 'Valid override must normalize: ' + value);
    }
  }
  for (const origin of ['https://tenant.example','https://tenant.example:8443','https://xn--caf-dma.example','https://caf\u00e9.example']) {
    expect(resolves({...explicit,PUBLIC_ORIGIN:origin})?.publicOrigin === new URL(origin).origin, 'Valid custom origin: ' + origin);
  }
  expect(resolves({VERCEL_PROJECT_ID:projectId})?.environment === own.environment, 'Project binding without override remains valid.');
}

if (failures.length) {
  console.error('Environment routing contract FAILED:');
  failures.forEach(f => console.error(`- ${f}`));
  process.exit(1);
}
console.log('Environment routing contract: OK (VERCEL_PROJECT_ID canonical, no host fallback, fail-closed).');
