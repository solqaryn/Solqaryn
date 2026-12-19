import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const require=createRequire(resolve('frontend/package.json'));
const {chromium}=require('playwright'),{expect}=require('@playwright/test');
const browser=await chromium.launch({headless:true});
try {
  const ctx=await browser.newContext({viewport:{width:1440,height:900}});
  await ctx.addInitScript(()=>{
    if(sessionStorage.getItem('qa-fixture'))return;
    sessionStorage.setItem('qa-fixture','1');
    localStorage.setItem('solqaryn_token','fixture-local');
    localStorage.setItem('solqaryn_user','test-menu');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en',new Date(Date.now()+3600000).toISOString());
    localStorage.setItem('solqaryn_empresa_solicitada_id','7');
    sessionStorage.setItem('solqaryn.navigation.v2.7.9.productos',JSON.stringify({marcaId:999,search:'no-heredar',page:2}));
  });
  const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,OPTIONS'};
  const productos=[]; const writes=[]; let pause=false, started, release;
  await ctx.route('http://localhost:5005/**',async route=>{
    const url=new URL(route.request().url()), path=url.pathname;
    if(route.request().method()==='OPTIONS'){await route.fulfill({status:204,headers});return;}
    if(route.request().method()!=='GET'){writes.push(path);await route.abort();return;}
    let data=[];
    if(path==='/tenant-context/7')data={empresaId:7,usuarioId:9,rolId:2,rolNombre:'Administrador',esAdministrador:true};
    if(path==='/permisos/mis-permisos/empresa/7'){
      if(pause){started();await new Promise(r=>{release=r;});}
      data={permisos:[],esAdministrador:true};
    }
    if(path==='/productos'){
      productos.push(Object.fromEntries(url.searchParams));
      data={page:Number(url.searchParams.get('page')), pageSize:Number(url.searchParams.get('pageSize')), totalCount:0,totalPages:0,items:[]};
    }
    await route.fulfill({status:200,headers,json:{success:true,data,errors:[]}});
  });
  const page=await ctx.newPage();
  await page.goto('http://127.0.0.1:4207/marcas');
  const nav=page.getByRole('navigation',{name:'Navegación principal'});
  await expect(nav.getByRole('link',{name:'Marcas',exact:true})).toBeVisible();
  const entering=new Promise(r=>{started=r;});
  pause=true;
  await nav.getByRole('link',{name:'Productos',exact:true}).click();
  await Promise.race([entering,new Promise((_,reject)=>setTimeout(()=>reject(Error('El guard no pidió permisos')),10000))]);
  await expect(nav.getByRole('link',{name:'Marcas',exact:true})).toBeVisible();
  await expect(nav.getByRole('link',{name:'Productos',exact:true})).toBeVisible();
  pause=false; release();
  await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
  await expect.poll(()=>productos.length).toBe(1);
  assert.equal(productos[0].page,'1');
  assert.equal(productos[0].marcaId,undefined);
  assert.equal(productos[0].search,undefined);
  await expect(page.getByText('No fue posible cargar los filtros de productos')).toHaveCount(0);
  await expect(page.getByText('No fue posible cargar los productos')).toHaveCount(0);
  await expect(nav.getByRole('link',{name:'Productos',exact:true})).toHaveAttribute('aria-current','page');
  await nav.getByRole('link',{name:'Marcas',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Marcas',exact:true})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('button',{name:'Abrir menú principal'}).click();
  await nav.getByRole('link',{name:'Productos',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Productos',exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Abrir menú principal'})).toBeVisible();
  await expect.poll(()=>productos.length).toBe(2);
  assert.deepEqual(writes,[]);
  console.log('QA_FN02_P1_MENU=PASS escritorio=estable movil=cierre_normal sin_filtros_heredados=PASS endpoints_simulados=SI escrituras=0');
} finally { await browser.close(); }
