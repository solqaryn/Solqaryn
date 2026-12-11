import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { bind } from './qa-ui01-equivalence/browser.mjs';

const require=createRequire(resolve('frontend/package.json'));
const {chromium,request}=require('playwright');
const {expect:baseExpect}=require('@playwright/test');
const expect=baseExpect.configure({timeout:30000});
const origin='https://solqarynqa-nu.vercel.app';
const file=join(process.env.RUNNER_TEMP,'qa-lote21-adjuncion.json');
const marker='QA-L21-'+process.env.GITHUB_RUN_ID+'-'+randomBytes(6).toString('hex');
const filename=marker+'.pdf';
const report={sha:process.env.GITHUB_SHA,environment:'QA',marker,stage:'scope',draft:'NOT_RUN',upload:'NOT_RUN',reload:'NOT_RUN',download:'NOT_RUN',anonymous:'NOT_RUN',retirement:'NOT_RUN',cleanup:'NOT_RUN',confirmedPurchases:0};
function check(ok,label){if(!ok)throw Error('QA_ASSERT:'+label);}
function id(n){return Number.isSafeInteger(n)&&n>0&&n<=2147483647;}
function sha(b){return createHash('sha256').update(b).digest('hex');}
function pdf(){
  let s='%PDF-1.4\n';const offsets=[];
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << >> /Contents 4 0 R >>','<< /Length 0 >>\nstream\nendstream'];
  for(const obj of objects){offsets.push(Buffer.byteLength(s,'ascii'));s+=offsets.length+' 0 obj\n'+obj+'\nendobj\n';}
  const xref=Buffer.byteLength(s,'ascii');
  s+='xref\n0 5\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n';
  return Buffer.from(s,'ascii');
}
const payload=pdf();
function exact(r,method,path){const u=new URL(r.url());return u.origin===origin&&u.pathname==='/api'+path&&r.request().method()===method;}
function reply(page,method,path){return page.waitForResponse(r=>exact(r,method,path),{timeout:60000});}
function env(r){check(r.headers()['x-solqaryn-environment']==='QA','QA response binding');}
async function envelope(r,status=200){env(r);check(r.status()===status,'HTTP '+r.status()+' expected '+status);const j=await r.json();check(j?.success===true&&j.data!=null,'response envelope');return j.data;}
function list(x){check(Array.isArray(x),'array contract');return x;}
async function main(){
  check(process.env.GITHUB_WORKFLOW==='QA - Lote 21 adjuncion comercial LIVE'&&process.env.GITHUB_EVENT_NAME==='push'&&/^[1-9][0-9]*$/.test(process.env.GITHUB_RUN_ID??''),'exact QA caller');
  const raw=process.env.QA_LIVE_TENANT,user=process.env.QA_LIVE_USERNAME,password=process.env.QA_LIVE_PASSWORD;
  check(user&&password&&/^[1-9][0-9]{0,14}$/.test(raw??'')&&id(Number(raw)),'designated QA account');
  const cfg=bind('live',Number(raw));
  const browser=await chromium.launch({headless:true});let ctx,client,own=null,docId=null,uploadAttempted=false,retired=false,createAttempted=false;
  let provider,chosen,method,providerFixture=null,productFixture=null,providerAttempt=false,productAttempt=false;
  const proveedorName=marker+'-S',productoName=marker+'-P';
  report.catalogCleanup='NOT_RUN';
  const purchasePath=()=>own?'/compras/'+own.id:null;
  const docPath=()=>purchasePath()+'/documentos';
  const owned=d=>d&&id(d.id)&&d.id===own?.id&&d.estado==='Borrador'&&d.estadoPago==='Pendiente'&&d.documentoReferencia===marker&&d.notas===marker&&d.proveedorId===provider.id&&d.creadoPorNombreUsuario?.toLowerCase()===user.trim().toLowerCase()&&Array.isArray(d.detalles)&&d.detalles.length===1&&d.detalles[0].productoId===chosen.productoId&&d.detalles[0].productoVarianteId===chosen.productoVarianteId&&d.detalles[0].cantidad===1&&d.detalles[0].costoUnitario===chosen.costoUnitario;
  const ownedDoc=d=>d&&id(d.id)&&d.compraId===own?.id&&d.nombreOriginal===filename&&d.contentType==='application/pdf'&&d.sizeBytes===payload.length;
  async function call(methodName,path,data){
    const read=methodName==='GET'&&(/^\/(?:proveedores(?:\/activos|\/[1-9][0-9]*)?|metodos-pago\/activos|productos(?:\/[1-9][0-9]*)?|compras)(?:\?.*)?$/.test(path)||path===purchasePath()||path===docPath()||path===docPath()+'/'+docId+'/descargar');
    const mutate=(methodName==='POST'&&path==='/compras'&&data?.documentoReferencia===marker&&!own&&!createAttempted)||
      (methodName==='DELETE'&&own&&(path===purchasePath()||id(docId)&&path===docPath()+'/'+docId))||
      (methodName==='POST'&&path==='/proveedores'&&data?.nombre===proveedorName&&!providerAttempt)||
      (methodName==='POST'&&path==='/productos'&&data?.Nombre===productoName&&data?.Descripcion===marker&&data?.Cantidad==='0'&&!productAttempt)||
      (methodName==='DELETE'&&providerFixture&&path==='/proveedores/'+providerFixture.id)||
      (methodName==='DELETE'&&productFixture&&path==='/productos/'+productFixture.id);
    check(read||mutate,'restricted API operation');
    if(methodName==='POST'){
      if(path==='/compras')createAttempted=true;
      if(path==='/proveedores')providerAttempt=true;
      if(path==='/productos')productAttempt=true;
    }
    const body=methodName==='POST'&&path==='/productos'?{multipart:data}:{data};
    const r=await client.fetch(origin+'/api'+path,{method:methodName,...body,maxRedirects:0,maxRetries:0,timeout:45000,failOnStatusCode:false});
    env(r);return r;
  }
  const get=async path=>envelope(await call('GET',path));
  async function authorized(r,status=200){
    const h=await r.request().allHeaders();
    check(h.authorization?.startsWith('Bearer ')&&h['x-empresa-id']===raw,'authenticated tenant write/read');
    return envelope(r,status);
  }
  try{
    ctx=await browser.newContext({viewport:{width:1280,height:900},acceptDownloads:true,serviceWorkers:'block'});
    await ctx.route('**/*',async route=>{
      const r=route.request(),u=new URL(r.url()),m=r.method();
      if(['GET','HEAD','OPTIONS'].includes(m))return route.continue();
      if(u.origin===origin&&m==='POST'&&['/api/auth/login','/api/auth/renovar'].includes(u.pathname))return route.continue();
      if(own&&u.origin===origin&&m==='POST'&&u.pathname==='/api'+docPath()&&uploadAttempted)return route.continue();
      if(own&&u.origin===origin&&m==='DELETE'&&id(docId)&&u.pathname==='/api'+docPath()+'/'+docId)return route.continue();
      return route.abort();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(30000);page.setDefaultNavigationTimeout(45000);
    report.stage='login';
    await page.goto(origin+'/login',{waitUntil:'domcontentloaded'});
    const form=page.locator('app-login form[aria-labelledby="login-title"]');
    await expect(form).toBeVisible();
    await form.locator('input[autocomplete="username"]').fill(user);
    await form.locator('input[autocomplete="current-password"]').fill(password);
    const [auth]=await Promise.all([reply(page,'POST','/auth/login'),form.locator('button[type="submit"]').click()]);
    const a=await envelope(auth);
    check(typeof a.token==='string'&&a.token.length>0&&a.nombreUsuario?.toLowerCase()===user.trim().toLowerCase(),'account');
    report.stage='membership';
    const tenantInput=page.locator('#empresa-id'),tenantButton=page.getByRole('button',{name:'Entrar a la empresa',exact:true});
    await expect(tenantInput).toBeVisible({timeout:45000});await tenantInput.fill(raw);
    const [membership,grants]=await Promise.all([reply(page,'GET','/tenant-context/'+cfg.tenant),reply(page,'GET','/permisos/mis-permisos/empresa/'+cfg.tenant),tenantButton.click()]);
    const member=await envelope(membership),permissions=await authorized(grants);
    check(String(member.empresaId)===raw&&typeof permissions.esAdministrador==='boolean'&&Array.isArray(permissions.permisos),'membership');
    const required=['Compras:Ver','Compras:Crear','Compras:Editar','Compras:Exportar','Compras:EliminarLogico','Productos:Ver','Proveedores:Ver'];
    check(permissions.esAdministrador||required.every(p=>permissions.permisos.includes(p)),'create/edit/export/delete grants');
    await page.waitForURL(u=>u.origin===origin&&u.pathname!=='/login');
    await expect.poll(()=>page.evaluate(({tenant,user})=>localStorage.getItem('solqaryn_empresa_solicitada_id')===tenant&&localStorage.getItem('solqaryn_user')?.toLowerCase()===user.trim().toLowerCase(),{tenant:raw,user})).toBe(true);
    client=await request.newContext({extraHTTPHeaders:{Authorization:'Bearer '+a.token,'X-Empresa-Id':raw,Accept:'application/json'},ignoreHTTPSErrors:false});
    report.stage='payment catalog';
    const methods=list(await get('/metodos-pago/activos')).filter(x=>id(x.id)&&x.activo===true&&typeof x.codigo==='string'&&x.codigo.trim()&&typeof x.nombre==='string');
    const norm=v=>v.trim().toUpperCase();
    method=methods.find(m=>norm(m.codigo)==='EFECTIVO'&&methods.filter(x=>norm(x.codigo)===norm(m.codigo)||norm(x.nombre)===norm(m.codigo)).length===1)
      ??methods.find(m=>!m.requiereBanco&&!m.requiereReferencia&&methods.filter(x=>norm(x.codigo)===norm(m.codigo)||norm(x.nombre)===norm(m.codigo)).length===1);
    report.activeMethods=methods.length;
    check(method,'unambiguous active payment method');
    report.stage='supplier catalog';
    const providers=list(await get('/proveedores/activos')).filter(x=>id(x.id)&&x.activo===true&&typeof x.nombre==='string'&&x.nombre.trim());
    report.activeSuppliers=providers.length;
    provider=providers[0];
    if(!provider){
      check(permissions.esAdministrador||['Proveedores:Crear','Proveedores:EliminarLogico'].every(p=>permissions.permisos.includes(p)),'synthetic supplier grants');
      report.stage='synthetic supplier';
      const existing=list(await get('/proveedores'));
      check(!existing.some(x=>x.nombre===proveedorName),'unique synthetic supplier marker');
      const ack=await envelope(await call('POST','/proveedores',{nombre:proveedorName}),201);
      check(id(ack.id)&&ack.nombre===proveedorName&&ack.activo===true,'synthetic supplier identity');
      providerFixture={id:ack.id};
      provider=await get('/proveedores/'+ack.id);
      check(provider.id===ack.id&&provider.nombre===proveedorName&&provider.activo===true,'synthetic supplier readback');
    }
    report.stage='product catalog';
    const products=list((await get('/productos?page=1&pageSize=100&activo=true')).items).filter(p=>id(p.id)&&p.activo===true);
    report.activeProducts=products.length;
    for(const p of products.slice(0,20)){
      const d=await get('/productos/'+p.id);check(d.id===p.id,'product identity');
      const v=list(d.variantes).find(x=>id(x.id)&&x.productoId===p.id&&x.activo===true&&Number.isFinite(x.costo)&&x.costo>0);
      if(d.activo===true&&v){chosen={productoId:p.id,productoVarianteId:v.id,cantidad:1,costoUnitario:v.costo};break;}
    }
    if(!chosen){
      check(permissions.esAdministrador||['Productos:Crear','Productos:EliminarLogico'].every(p=>permissions.permisos.includes(p)),'synthetic product grants');
      report.stage='synthetic product';
      const existing=list((await get('/productos?search='+encodeURIComponent(productoName)+'&pageSize=200')).items);
      check(!existing.some(x=>x.nombre===productoName),'unique synthetic product marker');
      const ack=await envelope(await call('POST','/productos',{Nombre:productoName,Descripcion:marker,TipoInventario:'1',Cantidad:'0',Costo:'1',Precio:'2',UmbralStockBajo:'0',EsDestacado:'false'}),201);
      check(id(ack.id)&&ack.nombre===productoName&&ack.descripcion===marker,'synthetic product identity');
      productFixture={id:ack.id};
      const d=await get('/productos/'+ack.id);
      check(d.id===ack.id&&d.nombre===productoName&&d.descripcion===marker&&d.activo===true&&d.cantidad===0,'synthetic product readback');
      const variants=list(d.variantes);
      check(variants.length===1&&variants[0].esTecnica===true&&variants[0].activo===true&&variants[0].cantidad===0&&variants[0].costo===1&&id(variants[0].id)&&variants[0].productoId===d.id,'zero-stock technical variant');
      chosen={productoId:d.id,productoVarianteId:variants[0].id,cantidad:1,costoUnitario:1};
    }
    report.catalog='PASS';
    console.log('QA_LOTE21_CATALOG=PASS methods='+report.activeMethods+' suppliers='+report.activeSuppliers+' products='+report.activeProducts+' synthetic_supplier='+Number(!!providerFixture)+' synthetic_product='+Number(!!productFixture));
    report.stage='draft create';
    const existing=await get('/compras?search='+encodeURIComponent(marker)+'&pageSize=200');
    check(existing.totalCount===0&&list(existing.items).length===0,'unique synthetic marker');
    const created=await envelope(await call('POST','/compras',{proveedorId:provider.id,proveedorNombre:provider.nombre,documentoReferencia:marker,notas:marker,metodoPago:method.codigo,estadoPago:'Pendiente',descuento:0,impuesto:0,detalles:[chosen]}),201);
    check(id(created.id),'created draft id');own={id:created.id};
    check(owned(created)&&owned(await get(purchasePath())),'owned run draft readback');report.draft='PASS';
    check(list(await get(docPath())).length===0,'empty owned attachment list');
    report.stage='open detail';
    const detailReply=reply(page,'GET',purchasePath()),documentsReply=reply(page,'GET',docPath());
    await page.goto(origin+purchasePath(),{waitUntil:'domcontentloaded'});
    check(owned(await authorized(await detailReply))&&list(await authorized(await documentsReply)).length===0,'live detail and empty attachments');
    const host=page.locator('app-compra-detail'),section=host.locator('section.documentos-compra');
    await expect(section.getByRole('heading',{name:'Comprobantes del proveedor'})).toBeVisible();
    await expect(section.getByRole('button',{name:'Adjuntar comprobante'})).toBeEnabled();
    report.stage='attach PDF';
    await section.locator('input[type="file"]').setInputFiles({name:filename,mimeType:'application/pdf',buffer:payload});
    const dialog=page.getByRole('dialog');
    await expect(dialog).toBeVisible();await expect(dialog).toContainText(filename);
    uploadAttempted=true;
    const [uploaded]=await Promise.all([reply(page,'POST',docPath()),dialog.getByRole('button',{name:'Adjuntar',exact:true}).click()]);
    const d=await authorized(uploaded);
    check(ownedDoc(d),'upload exact metadata');docId=d.id;
    const card=section.locator('article.documento-card').filter({hasText:filename});
    await expect(card).toHaveCount(1);await expect(card).toBeVisible();report.upload='PASS';
    report.stage='reload';
    const detail2=reply(page,'GET',purchasePath()),docs2=reply(page,'GET',docPath());
    await page.reload({waitUntil:'domcontentloaded'});
    const persisted=list(await authorized(await docs2));
    check(owned(await authorized(await detail2))&&persisted.length===1&&ownedDoc(persisted[0])&&persisted[0].id===docId,'persisted exact attachment');
    await expect(card).toBeVisible();report.reload='PASS';
    report.stage='anonymous guard';
    const anon=await request.newContext();
    try{
      const r=await anon.get(origin+'/api'+docPath()+'/'+docId+'/descargar',{maxRedirects:0,timeout:30000});
      env(r);check([401,403].includes(r.status()),'anonymous download denied');report.anonymous='PASS';
    }finally{await anon.dispose();}
    report.stage='download';
    const [download,downloadResponse]=await Promise.all([page.waitForEvent('download',{timeout:60000}),reply(page,'GET',docPath()+'/'+docId+'/descargar'),card.getByRole('button',{name:'Descargar '+filename,exact:true}).click()]);
    const headers=await downloadResponse.request().allHeaders();env(downloadResponse);
    check(downloadResponse.status()===200&&headers.authorization?.startsWith('Bearer ')&&headers['x-empresa-id']===raw&&downloadResponse.headers()['content-type']?.split(';')[0]==='application/pdf','download contract');
    check(download.suggestedFilename()===filename&&sha(await downloadResponse.body())===sha(payload)&&sha(readFileSync(await download.path()))===sha(payload),'SHA-256 of response and browser download');
    report.download='PASS';
    report.stage='retirement';
    await card.getByRole('button',{name:'Retirar '+filename,exact:true}).click();
    await expect(dialog).toContainText(filename);
    const [deleted]=await Promise.all([reply(page,'DELETE',docPath()+'/'+docId),dialog.getByRole('button',{name:'Retirar',exact:true}).click()]);
    await authorized(deleted);retired=true;
    await expect(card).toHaveCount(0);
    const remaining=list(await get(docPath()));check(remaining.length===0,'retired attachment absent');
    const gone=await call('GET',docPath()+'/'+docId+'/descargar');check(gone.status()===404,'retired download unavailable');
    report.retirement='PASS';
    check(owned(await get(purchasePath())),'draft still unconfirmed and unchanged');
  }finally{
    const stage=report.stage;
    try{
      if(client&&createAttempted&&!own){
        // Recover only an exact marker; never repeat a possibly committed create.
        const found=list((await get('/compras?search='+encodeURIComponent(marker)+'&pageSize=200')).items).filter(x=>x.documentoReferencia===marker&&x.notas===marker&&id(x.id));
        if(found.length===1)own={id:found[0].id};
        else{report.cleanup='UNCONFIRMED_CREATE';throw Error('Ambiguous create; manual reconciliation required');}
      }
      if(client&&own){
        check(owned(await get(purchasePath())),'cleanup exact unconfirmed draft');
        const docs=list(await get(docPath()));
        check(docs.every(ownedDoc)&&docs.length<=1,'no foreign attachments on fixture');
        if(docs.length){if(docId)check(docId===docs[0].id,'exact cleanup document');docId=docs[0].id;}
        if(uploadAttempted&&!id(docId)){report.cleanup='UNCONFIRMED_UPLOAD';throw Error('Ambiguous upload; retain draft for reconciliation');}
        if(id(docId)&&!retired){await envelope(await call('DELETE',docPath()+'/'+docId));retired=true;}
        check(list(await get(docPath())).length===0,'cleanup attachment list');
        if(id(docId))check((await call('GET',docPath()+'/'+docId+'/descargar')).status()===404,'cleanup retired download');
        await envelope(await call('DELETE',purchasePath()));
        check((await call('GET',purchasePath())).status()===404,'logical draft removal');
        report.cleanup='PASS';
      }
      if(client&&(providerAttempt||productAttempt)){
        if(createAttempted&&report.cleanup!=='PASS')throw Error('Retain catalog until purchase reconciliation');
        if(productAttempt&&!productFixture){
          const found=list((await get('/productos?search='+encodeURIComponent(productoName)+'&pageSize=200')).items).filter(x=>x.nombre===productoName&&x.descripcion===marker&&id(x.id));
          check(found.length===1,'uncertain product create; retain evidence');
          productFixture={id:found[0].id};
        }
        if(productFixture){
          const p=await get('/productos/'+productFixture.id);
          check(p.id===productFixture.id&&p.nombre===productoName&&p.descripcion===marker&&p.cantidad===0&&list(p.variantes).every(v=>v.esTecnica===true&&v.cantidad===0),'exact zero-stock fixture');
          await envelope(await call('DELETE','/productos/'+p.id));
          check((await call('GET','/productos/'+p.id)).status()===404,'logical synthetic product retirement');
        }
        if(providerAttempt&&!providerFixture){
          const found=list(await get('/proveedores')).filter(x=>x.nombre===proveedorName&&id(x.id));
          check(found.length===1,'uncertain supplier create; retain evidence');
          providerFixture={id:found[0].id};
        }
        if(providerFixture){
          const p=await get('/proveedores/'+providerFixture.id);
          check(p.id===providerFixture.id&&p.nombre===proveedorName&&p.activo===true,'exact supplier fixture');
          await envelope(await call('DELETE','/proveedores/'+p.id));
          check(!list(await get('/proveedores/activos')).some(x=>x.id===p.id),'synthetic supplier no longer active');
        }
      }
      report.catalogCleanup='PASS';
    }catch(e){if(report.cleanup==='NOT_RUN')report.cleanup='FAIL';report.catalogCleanup='FAIL';throw e;}
    finally{
      report.stage=stage;
      if(client)await client.dispose();
      if(ctx)await ctx.close();
      await browser.close();
    }
  }
  check(['catalog','catalogCleanup','draft','upload','reload','download','anonymous','retirement','cleanup'].every(k=>report[k]==='PASS'),'complete commercial attachment');
  report.stage='complete';
}
try{await main();console.log('QA_LOTE21_COMMERCIAL_ATTACHMENT=PASS draft=PASS upload=PASS reload=PASS sha256=PASS anonymous=DENIED retirement=PASS cleanup=PASS confirmations=0');}
catch(e){console.error('QA_LOTE21_COMMERCIAL_ATTACHMENT=FAIL stage='+report.stage+' cleanup='+report.cleanup+' kind='+(e?.name==='TimeoutError'?'TIMEOUT':'ASSERTION_OR_ERROR')+' reason='+(/^QA_ASSERT:[A-Za-z0-9 ;_.-]{1,110}$/.test(e?.message??'')?e.message:'redacted'));process.exitCode=1;}
finally{writeFileSync(file,JSON.stringify(report,null,2)+'\n',{encoding:'utf8',mode:0o600});}
