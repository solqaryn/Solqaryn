import { expect,test,type Page } from '@playwright/test';
import { CAMPOS_TEMA } from '../src/app/core/models/tema-visual.model';
const api='http://localhost:5005';
const ok=(data:unknown)=>({success:true,message:'',errors:[],data});
const colores=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,'#0369a1']));
const permisos=['Dashboard:Ver','Ventas:Ver','Ventas:Crear','Ventas:Editar','Ventas:Confirmar','Ventas:Aprobar','Ventas:Rechazar','Ventas:Duplicar','Ventas:Anular','Compras:Ver','Compras:Crear','Compras:Editar','Compras:Confirmar','Compras:Aprobar','Compras:Rechazar'];
async function seed(page:Page) {
 await page.addInitScript(()=>{
   localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify({id:1,empresaEntrada:9}))+'.fixture');
   localStorage.setItem('solqaryn_user','qa_empresa');
   localStorage.setItem('solqaryn_nombre_completo','QA Empresa');
   localStorage.setItem('solqaryn_rol','Administrador');
   localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
   localStorage.setItem('solqaryn_empresa_solicitada_id','9');
 });
}
const quote={id:21,estado:1,clienteId:3,clienteNombreSnapshot:'Cliente QA',total:10,createdAt:'2026-12-25',detalles:[]};
const prep={id:71,pedidoVentaId:21,estado:1,reservaInventarioId:11,detalles:[]};
const request={id:701,numeroSolicitud:'SC-2026-000701',estado:'Borrador',proveedorId:31,proveedorNombre:'Proveedor QA',notas:'QA',detalles:[{id:1,productoId:11,productoVarianteId:111,cantidadSolicitada:3,costoEstimadoUnitario:125}]};
async function fixture(page:Page){
 await seed(page);
 let cot={...quote},pre:typeof prep|null=null,sol={...request};
 const writes:string[]=[];
 await page.route(u=>u.origin===api,async route=>{
   const req=route.request(),p=new URL(req.url()).pathname,method=req.method();
   if(p==='/tenant-context/9')return route.fulfill({json:ok({usuarioId:1,empresaId:9,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
   if(p==='/tenant-context/9/identidad')return route.fulfill({json:ok({empresaId:9,nombre:'Empresa QA'})});
   if(p==='/tenant-context/9/tema')return route.fulfill({json:ok(colores)});
   if(p==='/permisos/mis-permisos/empresa/9')return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos})});
   if(p==='/empresa-configuracion/publica')return route.fulfill({json:ok({nombreVisibleSistema:'SOLQARYN QA',nombreComercial:'SOLQARYN QA'})});
   if(p==='/cotizaciones/21'&&method==='GET')return route.fulfill({json:ok(cot)});
   if(p==='/cotizaciones/21/enviar'&&method==='POST'){writes.push(p);cot={...cot,estado:2};return route.fulfill({json:ok(cot)})}
   if(p==='/preparaciones-pedido-venta/pedido/21'&&method==='GET')return pre?route.fulfill({json:ok(pre)}):route.fulfill({status:404,json:{success:false,message:'Sin preparación'}});
   if(p==='/preparaciones-pedido-venta/pedido/21'&&method==='POST'){writes.push(p);pre={...prep};return route.fulfill({json:ok(pre)})}
   if(p==='/preparaciones-pedido-venta/71/picking'&&method==='POST'){writes.push(p);pre={...prep,estado:2};return route.fulfill({json:ok(pre)})}
   if(p==='/solicitudes-compra/701'&&method==='GET')return route.fulfill({json:ok(sol)});
   if(p==='/solicitudes-compra'&&method==='GET')return route.fulfill({json:ok({items:[sol],page:1,pageSize:10,totalCount:1,totalPages:1})});
   if(p==='/solicitudes-compra/701/enviar'&&method==='POST'){writes.push(p);sol={...sol,estado:'Solicitada'};return route.fulfill({json:ok(sol)})}
   if(p==='/proveedores/activos')return route.fulfill({json:ok([{id:31,nombre:'Proveedor QA',activo:true}])});
   if(p==='/productos'&&method==='GET')return route.fulfill({json:ok({items:[],page:1,pageSize:10,totalCount:0,totalPages:0})});
   if(p==='/productos/11/variantes')return route.fulfill({json:ok([])});
   if(!['GET','OPTIONS','HEAD'].includes(method))throw Error('Escritura fuera del ensayo UX06: '+method+' '+p);
   return route.fulfill({json:ok({})});
 });
 return writes;
}
async function confirmar(page:Page,accion:string,titulo:string,writes:string[],path:string,aceptar=titulo){
 const before=writes.length,button=page.getByRole('button',{name:accion,exact:true});
 await button.click();const modal=page.locator('app-alert-dialog');await expect(modal.getByRole('heading',{name:titulo,exact:true})).toBeVisible();
 expect(writes).toHaveLength(before);await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(modal).toHaveCount(0);expect(writes).toHaveLength(before);
 await button.click();await modal.getByRole('button',{name:aceptar,exact:true}).click();
 await expect.poll(()=>writes.length).toBe(before+1);expect(writes[before]).toBe(path);
}
test('UX06: cotización, preparación y solicitud confirman antes de escribir; rechazo no muta',async({page})=>{
 const writes=await fixture(page);
 await page.setViewportSize({width:320,height:844});
 await page.goto('/cotizaciones/21');await expect(page.getByRole('heading',{name:'Cotización COT-21'})).toBeVisible();
 await confirmar(page,'Enviar','Enviar cotización',writes,'/cotizaciones/21/enviar');
 await expect(page.getByRole('button',{name:'Aceptar',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
 await page.setViewportSize({width:390,height:844});
 await page.goto('/pedidos-venta/21/preparacion');await confirmar(page,'Iniciar preparación','Iniciar preparación',writes,'/preparaciones-pedido-venta/pedido/21');
 await confirmar(page,'Completar picking','Completar picking',writes,'/preparaciones-pedido-venta/71/picking');
 await expect(page.getByRole('button',{name:'Completar packing'})).toBeVisible();
 await page.setViewportSize({width:1280,height:900});
 await page.goto('/solicitudes-compra?detalle=701');await expect(page.getByRole('heading',{name:'Detalle de solicitud de compra'})).toBeVisible();
 await confirmar(page,'Enviar','Enviar solicitud de compra',writes,'/solicitudes-compra/701/enviar','Enviar solicitud');
 await expect(page.getByText('Solicitada',{exact:true}).first()).toBeVisible();expect(writes).toHaveLength(4);
});
