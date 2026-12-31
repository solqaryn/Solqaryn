import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { EventEmitter } from 'node:events';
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
const QA_PROJECT_ID = 'prj_BIjoIFQz2oSHCosjj7lcc5blck9E';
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
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.publicOrigin === 'https://solqarynqa-nu.vercel.app', 'Proyecto Vercel QA debe resolver origen público canónico.');
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.seoIndexingEnabled === false, 'Proyecto Vercel QA debe permanecer noindex.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.apiUpstream === CANONICAL_API_UPSTREAMS.PROD, 'Proyecto Vercel PROD debe resolver PROD sin depender de variables manuales.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.publicOrigin === 'https://solqaryn-prod.vercel.app', 'Proyecto Vercel PROD debe resolver origen público canónico.');
expect(resolves({VERCEL_PROJECT_ID:PROD_PROJECT_ID})?.seoIndexingEnabled === true, 'Proyecto Vercel PROD debe habilitar SEO canónico.');

expect(resolves({SOLQARYN_ENV:'DEV',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-dev.vercel.app',SEO_INDEXING_ENABLED:'false'})?.environment === 'DEV','Binding explícito DEV válido fuera de Vercel.');
expect(resolves({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.QA,PUBLIC_ORIGIN:'https://solqarynqa-nu.vercel.app',SEO_INDEXING_ENABLED:'false'})?.environment === 'QA','Binding explícito QA válido fuera de Vercel.');
expect(resolves({SOLQARYN_ENV:'PROD',API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app',SEO_INDEXING_ENABLED:'true'})?.environment === 'PROD','Binding explícito PROD válido fuera de Vercel.');

expect(rejects({}), 'Configuración ausente fuera de Vercel debe fallar cerrada.');
expect(rejects({VERCEL_PROJECT_ID:'prj_desconocido'}), 'Proyecto Vercel desconocido debe fallar cerrado.');
expect(rejects({VERCEL_PROJECT_ID:'prj_n5STx5F6VboqXd1oLUMR8AvZZtml'}), 'Proyecto QA anterior debe fallar cerrado.');
expect(resolves({VERCEL_PROJECT_ID:QA_PROJECT_ID})?.apiUpstream === 'https://solqaryn.onrender.com', 'QA debe apuntar al nuevo backend autorizado.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,API_UPSTREAM:'https://solqaryn-api-qa.onrender.com'}), 'QA no puede usar el backend anterior.');
expect(rejects({VERCEL_PROJECT_ID:QA_PROJECT_ID,PUBLIC_ORIGIN:'https://solqaryn-qa.vercel.app'}), 'QA no puede usar el origen anterior.');
expect(ignoreBuild.includes("'" + QA_PROJECT_ID + "': 'qa'"), 'Proyecto QA debe quedar ligado exclusivamente a qa.');

// Prueba la decisión efectiva del comando de Vercel, no sólo el texto fuente.
const ignoreExit = (projectId, branch) => spawnSync(process.execPath,
  [path.join(frontendDir, 'scripts/vercel-ignore-build.mjs')],
  { cwd: frontendDir, env: { ...process.env, VERCEL_PROJECT_ID: projectId, VERCEL_GIT_COMMIT_REF: branch }, encoding: 'utf8' }).status;
expect(ignoreExit(QA_PROJECT_ID, 'qa') === 1, 'El proyecto autorizado debe compilar la rama qa.');
expect(ignoreExit(QA_PROJECT_ID, 'dev') === 0, 'El proyecto QA no debe compilar dev.');
expect(ignoreExit(QA_PROJECT_ID, 'main') === 0, 'El proyecto QA no debe compilar main.');
expect(ignoreExit(DEV_PROJECT_ID, 'qa') === 0, 'El proyecto DEV no debe compilar qa.');
expect(ignoreExit(PROD_PROJECT_ID, 'qa') === 0, 'El proyecto PROD no debe compilar qa.');
expect(ignoreExit('prj_desconocido', 'qa') === 0, 'Un proyecto explícitamente desconocido debe omitir la compilación.');
expect(ignoreExit('__proto__', 'qa') === 0, 'La identidad no puede heredarse del prototipo.');
expect(ignoreExit('', 'qa') === 1, 'Conservar el contrato existente cuando no se suministra ID.');
expect(rejects({VERCEL_PROJECT_ID:'__proto__'}), 'El binding tampoco puede heredarse del prototipo.');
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
expect(rejects({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqarynqa-nu.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'QA -> DEV debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'QA',API_UPSTREAM:CANONICAL_API_UPSTREAMS.PROD,PUBLIC_ORIGIN:'https://solqarynqa-nu.vercel.app',SEO_INDEXING_ENABLED:'false'}), 'QA -> PROD debe rechazarse.');
expect(rejects({SOLQARYN_ENV:'PROD',API_UPSTREAM:CANONICAL_API_UPSTREAMS.DEV,PUBLIC_ORIGIN:'https://solqaryn-prod.vercel.app',SEO_INDEXING_ENABLED:'true'}), 'PROD -> DEV debe rechazarse.');


expect(vercel.functions?.['api/backend-proxy.js']?.maxDuration === 90, 'QA: presupuesto de función mayor al timeout de autenticación.');
// Exercise the actual proxy, without network, credentials or waiting for timers.
const https = require('node:https');
const handler = require('../api/backend-proxy');
const originalRequest = https.request;
const envKeys = ['VERCEL_PROJECT_ID','VERCEL_GIT_COMMIT_REF','SOLQARYN_ENV','API_UPSTREAM','PUBLIC_ORIGIN','SEO_INDEXING_ENABLED'];
const savedEnv = Object.fromEntries(envKeys.map(key => [key,process.env[key]]));
const proxyCases = [
  [QA_PROJECT_ID,'qa','POST','auth/login',80000],
  [QA_PROJECT_ID,'qa','POST','auth/renovar',30000],
  [QA_PROJECT_ID,'qa','GET','auth/login',30000],
  [QA_PROJECT_ID,'qa','GET','solicitudes-compra',30000],
  [QA_PROJECT_ID,'qa','POST','ordenes-compra',30000],
  [QA_PROJECT_ID,'dev','POST','auth/login',30000],
  [DEV_PROJECT_ID,'dev','POST','auth/login',30000],
  [PROD_PROJECT_ID,'main','POST','auth/login',30000]
];
try {
  for (const [project,branch,method,route,expectedTimeout] of proxyCases) {
    for (const key of envKeys) delete process.env[key];
    process.env.VERCEL_PROJECT_ID = project;
    process.env.VERCEL_GIT_COMMIT_REF = branch;
    let timeout, requests = 0, ended = 0, target, destroyed = 0, onTimeout;
    https.request = (url, options) => {
      requests++;
      target = url;
      const fake = new EventEmitter();
      fake.setTimeout = (ms, callback) => { timeout = ms; onTimeout = callback; return fake; };
      fake.end = () => { ended++; };
      fake.destroy = error => { destroyed++; fake.emit('error', error); };
      return fake;
    };
    const response = { headersSent:false, statusCode:0, setHeader(){}, end(){}, destroy(){} };
    handler({method,query:{path:route},headers:{},body:method==='POST'?'{}':null,
      pipe(upstream){upstream.end();}},response);
    const name = [project,branch,method,route].join(' ');
    expect(timeout === expectedTimeout && requests === 1 && ended === 1, 'Timeout/forward único: '+name);
    expect(target?.origin === VERCEL_PROJECT_BINDINGS[project].apiUpstream, 'Destino canónico: '+name);
    if (onTimeout) onTimeout();
    expect(destroyed === 1 && requests === 1 && response.statusCode === 502, 'Timeout sin reenvío: '+name);
  }
} finally {
  https.request = originalRequest;
  for (const key of envKeys) {
    if (savedEnv[key] === undefined) delete process.env[key]; else process.env[key] = savedEnv[key];
  }
}
if (!failures.length) console.log('QA_PROXY_LOGIN_TIMEOUT=PASS cases=8 no_retries=1');
// AUD-11: the reserved canonical admin QA host is not a public tenant domain.
// Verify the actual proxy's network decision; caller-supplied forwarding headers never authorize a store host.
const hostCases = [
  ['admin.solqarynqa.cloud', undefined, true],
  ['solqarynqa-nu.vercel.app', undefined, true],
  ['tenant-aud11.solqarynqa.cloud', 'admin.solqarynqa.cloud', false],
  ['qa-aud11-a.solqarynqa.cloud', undefined, false],
  ['tenant-aud11.example.invalid', 'admin.solqarynqa.cloud', false],
  ['solqarynqa.cloud', undefined, false],
  ['admin.solqarynqa.cloud.example.invalid', undefined, false],
];
try {
  for (const key of envKeys) delete process.env[key];
  process.env.VERCEL_PROJECT_ID = QA_PROJECT_ID;
  process.env.VERCEL_GIT_COMMIT_REF = 'qa';
  for (const [host, forwarded, allows] of hostCases) {
    let requests = 0, target;
    https.request = (url) => {
      requests++; target = url;
      const fake = new EventEmitter();
      fake.setTimeout = () => fake; fake.end = () => {}; return fake;
    };
    const response = {headersSent:false,statusCode:0,setHeader(){},end(){},destroy(){}};
    handler({method:'GET',query:{path:'health'},headers:{host,...(forwarded?{'x-forwarded-host':forwarded}:{})},pipe(upstream){upstream.end();}},response);
    expect(allows ? requests===1 && target?.origin===CANONICAL_API_UPSTREAMS.QA : requests===0 && response.statusCode===404, 'QA host exact isolation: '+host);
  }
} finally {
  https.request=originalRequest;
  for(const key of envKeys) { if(savedEnv[key]===undefined) delete process.env[key]; else process.env[key]=savedEnv[key]; }
}
if (!failures.length) console.log('QA_CANONICAL_ADMIN_PROXY=PASS cases=7 isolated_tenant_hosts=5');


if (failures.length) {
  console.error('Environment routing contract FAILED:');
  failures.forEach(f => console.error(`- ${f}`));
  process.exit(1);
}
console.log('Environment routing contract: OK (VERCEL_PROJECT_ID canonical, no host fallback, fail-closed).');

