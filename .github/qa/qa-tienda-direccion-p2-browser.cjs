'use strict';
const { createServer, request } = require('node:http');
const { readFile, stat } = require('node:fs/promises');
const { resolve, extname } = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('../../frontend/node_modules/playwright');
const { resolvePublication } = require('../../frontend/server/storefront-publication');
const platform = 'solqarynqa-nu.vercel.app';
const hosts = [platform,'prueba-tierra.tiendas.example','tierra.example.org','prueba-agua.tiendas.example','agua.example.org','falta.example.org'];
const dist = resolve(__dirname,'../../frontend/dist/solqaryn-frontend/browser');
const binding = { publicOrigin: 'https://' + platform, apiUpstream: 'http://127.0.0.1:5005', environment: 'QA' };
assert.equal(process.env.PHASE7_API_URL,binding.apiUpstream);
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.png':'image/png'};
const server = createServer(async (req,res)=>{
  try {
    const host = req.headers.host.split(':')[0];
    assert.ok(hosts.includes(host));
    const {pathname,searchParams} = new URL(req.url,'http://fixture.invalid');
    if(pathname==='/servicio-publicacion-direccion'){
      const ruta=searchParams.get('ruta');
      if(host!==platform && ruta!=='/') {res.writeHead(404);res.end();return;}
      const value=await resolvePublication({headers:{host}},ruta,{binding,subdomainRoot:'tiendas.example'});
      res.writeHead(value.status,{'Content-Type':'application/json','Cache-Control':'no-store'});
      res.end(value.status===200?JSON.stringify(value):undefined);return;
    }
    if(pathname.startsWith('/api/')) {res.writeHead(404);res.end();return;}
    const f=resolve(dist,'.'+pathname);
    assert.ok(f===dist||f.startsWith(dist+'/'));
    const exists=await stat(f).then(s=>s.isFile(),()=>false);
    const file=exists?f:dist+'/index.html';
    res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream'});
    res.end(await readFile(file));
  } catch(err) { console.error(err.message);if(!res.headersSent)res.writeHead(500);res.end(); }
});
(async()=>{
  await new Promise(ok=>server.listen(4200,'127.0.0.1',ok));
  const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
  try {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    // Hermetic host virtualization: these URLs never leave the runner.
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (!hosts.includes(url.hostname) || route.request().method() !== 'GET') { await route.abort(); return; }
      // Undici fetch normalizes Host to the loopback address. Node HTTP
      // sets the exact fixture host, just like the real edge, without forwarding
      // request headers or making any connection outside the runner.
      const local = await new Promise((keep, fail) => {
        const upstream = request({ hostname: '127.0.0.1', port: 4200, method: 'GET',
          path: url.pathname + url.search, headers: { Host: url.hostname } }, res => {
          const chunks = [];
          res.on('data', chunk => chunks.push(chunk));
          res.on('error', fail);
          res.on('end', () => keep({
            status: res.statusCode,
            headers: { 'content-type': res.headers['content-type'] ?? 'application/octet-stream',
              'cache-control': res.headers['cache-control'] ?? 'no-store' },
            body: Buffer.concat(chunks)
          }));
        });
        upstream.on('error', fail);
        upstream.end();
      });
      await route.fulfill(local);
    });
    const legacy=[];
    page.on('request',req=>{if(/\/api\/(tienda|empresa-configuracion\/publica)(?:\/|$)/.test(new URL(req.url()).pathname))legacy.push(req.url());});
    async function sitio(host,path,marca,categoria) {
      await page.goto('https://'+host+path);
      try {
        await page.getByRole('link',{name:marca+', inicio',exact:true}).waitFor({timeout:25000});
      } catch (err) {
        const vista = await page.locator('body').innerText().catch(()=>'<no disponible>');
        console.error('PORTADA_FIXTURE',host,path,vista.slice(0,350));
        throw err;
      }
      await page.getByText(categoria,{exact:true}).first().waitFor({timeout:10000});
      assert.equal(new URL(page.url()).pathname,path);
      assert.equal(await page.locator('a[href^="/tienda"]').count(),0);
      assert.equal(await page.locator('app-storefront').count(),1);
    }
    await sitio(platform,'/prueba-tierra','QA Resolucion Tierra','Categoria Tierra');
    await page.reload();
    await page.getByText('Categoria Tierra',{exact:true}).first().waitFor({timeout:25000});
    await sitio('prueba-tierra.tiendas.example','/','QA Resolucion Tierra','Categoria Tierra');
    await sitio('tierra.example.org','/','QA Resolucion Tierra','Categoria Tierra');
    await sitio(platform,'/prueba-agua','QA Resolucion Agua','Categoria Agua');
    for(const [host,path] of [
      [platform,'/falta'],[platform,'/prueba-viento'],['prueba-agua.tiendas.example','/'],
      ['agua.example.org','/'],['falta.example.org','/'],['tierra.example.org','/tienda']
    ]){
      await page.goto('https://'+host+path);
      await page.getByRole('heading',{name:'Tienda no disponible',exact:true}).waitFor({timeout:25000});
      assert.equal(await page.locator('app-storefront').count(),0);
    }
    await page.goto('https://'+platform+'/login');
    await page.getByRole('heading',{name:'Iniciar sesión',exact:true}).waitFor({timeout:25000});
    assert.deepEqual(legacy,[]);
    console.log('TIENDA_DIRECCION_CHROMIUM=PASS');
  } finally {await browser.close();server.close();}
})().catch(err=>{console.error(err);server.close();process.exitCode=1;});
