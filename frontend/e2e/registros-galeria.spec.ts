import { expect, test, permisosAdministradorVisual } from './tenant-aware-test';

const API = 'http://localhost:5005';
const a = 'a'.repeat(32), b = 'b'.repeat(32), c = 'c'.repeat(32), version = 'd'.repeat(32);
const ok = (data: unknown) => ({ success: true, data, message: 'OK', errors: [] });
const base = { id: 41, codigo: 'QA-41', nombre: 'Registro QA Galería', activo: true, activa: true, fechaCreacion: '', fechaActualizacion: '' };
const sucursal = { id: 11, codigo: 'QA-S', nombre: 'Sucursal QA', empresaId: 1, activa: true };
const almacen = { ...base, sucursalId: 11, sucursalCodigo: 'QA-S', sucursalNombre: 'Sucursal QA', tipo: 'Bodega' };
const ubicacion = { ...base, almacenId: 42, almacenCodigo: 'QA-A', almacenNombre: 'Almacén QA', ubicacionPadreId: null, tipo: 'Estante' };
const proveedor = { ...base, documento: '', telefono: '', correo: '', direccion: '', totalCompras: 0, totalComprado: 0 };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
const pagina = (item: unknown) => ({ items: [item], total: 1, pagina: 1, tamanoPagina: 10, totalPaginas: 1 });

for (const {tipo, item, titulo} of [
  {tipo: 'almacenes', item: almacen, titulo: 'Galería de almacén'},
  {tipo: 'ubicaciones-almacen', item: ubicacion, titulo: 'Galería de ubicación'},
  {tipo: 'proveedores', item: proveedor, titulo: 'Galería de proveedor'}
]) {
  for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
    test('QA visual: galería privada ' + tipo + ' ' + viewport.width, async ({page},testInfo) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(() => {
        localStorage.setItem('solqaryn_token','e2e-galeria-registro');
        localStorage.setItem('solqaryn_user','qa_visual');
        localStorage.setItem('solqaryn_nombre_completo','QA Visual');
        localStorage.setItem('solqaryn_rol','Administrador');
        localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
        localStorage.setItem('solqaryn_empresa_solicitada_id','1');
      });
      const ruta = '/' + tipo + '/41/galeria/empresas/1';
      let imagenes = [{id:a,portada:true},{id:b,portada:false}];
      let escrituras = 0, otras = 0, payload = '', sinServicio = false;
      const peticiones: {url:string; auth?:string; empresa?:string}[] = [];
      await page.route(url=>url.origin===API, async route=>{
        const req=route.request(), path=new URL(req.url()).pathname, method=req.method();
        if (path.startsWith('/tenant-context/')) return route.fallback();
        if(path===ruta) {
          if(sinServicio) return route.fulfill({status:503,json:{success:false,message:'No habilitada'}});
          if(method==='PUT') {
            escrituras++;
            payload=req.postDataBuffer()!.toString('utf8');
            imagenes=[{id:b,portada:true},{id:c,portada:false}];
          }
          return route.fulfill({json:ok({version:escrituras?'e'.repeat(32):version,imagenes,retirosPendientes:0})});
        }
        if(path.startsWith(ruta+'/imagenes/') && method==='GET') {
          const h=req.headers();
          peticiones.push({url:req.url(),auth:h['authorization'],empresa:h['x-empresa-id']});
          return route.fulfill({contentType:'image/png',body:png,headers:{'cache-control':'no-store'}});
        }
        if(method!=='GET') { otras++; return route.fulfill({status:403,json:{success:false,message:'Fixture de solo lectura'}}); }
        if(path.startsWith('/permisos/mis-permisos/empresa/')) return route.fulfill({json:ok(permisosAdministradorVisual())});
        if(path==='/empresas') return route.fulfill({json:ok([{id:1,nombre:'Empresa QA',activa:true}])});
        if(path==='/'+tipo) return route.fulfill({json:ok(tipo==='proveedores'?[item]:pagina(item))});
        if(path==='/'+tipo+'/41') return route.fulfill({json:ok(item)});
        if(path==='/sucursales/activas') return route.fulfill({json:ok([sucursal])});
        if(path==='/almacenes/activos') return route.fulfill({json:ok([{...almacen,id:42,codigo:'QA-A',nombre:'Almacén QA'}])});
        if(path==='/ubicaciones-almacen/activas') return route.fulfill({json:ok([])});
        if(path==='/almacenes/tipos') return route.fulfill({json:ok([{codigo:'Bodega',nombre:'Bodega'}])});
        if(path==='/ubicaciones-almacen/tipos') return route.fulfill({json:ok([{codigo:'Estante',nombre:'Estante'}])});
        return route.fulfill({status:404,json:{success:false,message:'Ruta no simulada'}});
      });
      if(viewport.width>600) {
        await page.goto('/'+tipo);
        await page.getByRole('button',{name:'Editar '+base.nombre,exact:true}).click();
        await expect(page.locator('app-alert-dialog').getByRole('heading',{name:'Abrir edición',exact:true})).toBeVisible();
        await page.locator('app-alert-dialog').getByRole('button',{name:'Editar',exact:true}).click();
        await expect(page.locator('app-alert-dialog')).toHaveCount(0);
      } else await page.goto('/'+tipo+'/41/editar');
      const galeria=page.getByRole('region',{name:titulo,exact:true});
      await expect(galeria.getByText('2 de 5',{exact:true})).toBeVisible();
      const fotos=galeria.locator('img');
      await expect(fotos).toHaveCount(2);
      const segunda=(await fotos.nth(1).getAttribute('src'))!;
      expect(segunda).toMatch(/^blob:/);
      await galeria.getByRole('button',{name:'Hacer portada de foto 2',exact:true}).click();
      await expect(fotos.nth(0)).toHaveAttribute('src',segunda);
      await galeria.getByRole('button',{name:'Quitar foto 2',exact:true}).click();
      await expect(fotos).toHaveCount(1);
      const imagen=await page.evaluate(()=> {
        const canvas=document.createElement('canvas'); canvas.width=80; canvas.height=60;
        const ctx=canvas.getContext('2d')!; ctx.fillStyle='#436b9a'; ctx.fillRect(0,0,80,60);
        return canvas.toDataURL('image/png').split(',')[1];
      });
      await galeria.locator('input[type=file]').setInputFiles({name:'registro.png',mimeType:'image/png',buffer:Buffer.from(imagen,'base64')});
      await expect(galeria.getByText('2 de 5',{exact:true})).toBeVisible();
      await galeria.getByRole('button',{name:'Guardar fotos',exact:true}).click();
      await page.getByRole('button',{name:'Confirmar fotos',exact:true}).click();
      await expect(galeria.getByText('Galería guardada.',{exact:true})).toBeVisible();
      expect(escrituras).toBe(1); expect(otras).toBe(0);
      expect(payload).toContain(version); expect(payload).toContain('e:'+b); expect(payload).toContain('n:0');
      expect(payload).not.toContain('e:'+a); expect(payload).toContain('registro.webp');
      expect(peticiones.length).toBeGreaterThan(0);
      expect(peticiones.every(p=>p.url.startsWith(API+ruta) && p.auth==='Bearer e2e-galeria-registro' && p.empresa==='1')).toBe(true);
      await expect.poll(()=>galeria.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({path:testInfo.outputPath('registro-editor.png')});
      sinServicio=true;
      await galeria.getByRole('button',{name:'Recargar fotos',exact:true}).click();
      await expect(galeria.getByRole('alert')).toContainText('No se pudo cargar la galería');
      await expect(fotos).toHaveCount(0);
      sinServicio=false;
      await page.goto('/'+tipo);
      await page.getByRole('button',{name:'Ver '+base.nombre,exact:true}).click();
      const detalle=page.getByRole('dialog'), lectura=detalle.getByRole('region',{name:titulo,exact:true});
      await expect(lectura.getByText('2 de 5',{exact:true})).toBeVisible();
      const visor=lectura.locator('app-galeria-lectura');
      await expect(visor.locator('.hero-img')).toHaveAttribute('src',/^blob:/);
      await visor.getByRole('button',{name:'Ver fotografía 2',exact:true}).click();
      await expect(visor.getByText('Foto 2 de 2',{exact:true})).toBeVisible();
      await expect(lectura.locator('input[type=file]')).toHaveCount(0);
      await expect(lectura.getByRole('button',{name:'Guardar fotos'})).toHaveCount(0);
      await expect.poll(()=>detalle.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      await page.screenshot({path:testInfo.outputPath('registro-detalle.png')});
      await detalle.getByRole('button',{name:'Cerrar',exact:true}).click();
      expect(escrituras).toBe(1); expect(otras).toBe(0);
    });
  }
}
