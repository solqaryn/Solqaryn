import { expect, test, permisosAdministradorVisual } from './tenant-aware-test';

const API = 'http://localhost:5005';
const ok = (data: unknown) => ({ success: true, data, message: 'OK', errors: [] });
const nombre = 'Registro QA Historial';
const base = { id: 41, codigo: 'QA-41', nombre, activo: true, activa: true, fechaCreacion: '', fechaActualizacion: '' };
const sucursal = { id: 11, codigo: 'QA-S', nombre: 'Sucursal QA', empresaId: 1, activa: true };
const almacen = { ...base, sucursalId: 11, sucursalCodigo: 'QA-S', sucursalNombre: 'Sucursal QA', tipo: 'Bodega' };
const ubicacion = { ...base, almacenId: 42, almacenCodigo: 'QA-A', almacenNombre: 'Almacén QA', ubicacionPadreId: null, tipo: 'Estante' };
const proveedor = { ...base, documento: '', telefono: '', correo: '', direccion: '', totalCompras: 0, totalComprado: 0 };
const pagina = (item: unknown) => ({ items: [item], total: 1, pagina: 1, tamanoPagina: 10, totalPaginas: 1 });

for (const {tipo, item, fuente, etiqueta} of [
  {tipo: 'almacenes', item: almacen, fuente: 'movimientos', etiqueta: 'Movimientos de inventario'},
  {tipo: 'ubicaciones-almacen', item: ubicacion, fuente: 'movimientos', etiqueta: 'Movimientos de inventario'},
  {tipo: 'proveedores', item: proveedor, fuente: 'compras', etiqueta: 'Compras'}
]) {
  for (const viewport of [{width:1280,height:900},{width:390,height:844}]) {
    test('QA visual: historial comercial ' + tipo + ' ' + viewport.width, async ({page}, testInfo) => {
      await page.setViewportSize(viewport);
      await page.addInitScript(() => {
        localStorage.setItem('solqaryn_token','e2e-historial');
        localStorage.setItem('solqaryn_user','qa_visual');
        localStorage.setItem('solqaryn_nombre_completo','QA Visual');
        localStorage.setItem('solqaryn_rol','Administrador');
        localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
        localStorage.setItem('solqaryn_empresa_solicitada_id','1');
      });
      const ruta = '/historial-comercial/' + tipo + '/41/empresas/1';
      const consultas: {pagina:string|null; desde:string|null; auth?:string; empresa?:string}[] = [];
      let writes = 0, fallo = false;
      await page.route(url => url.origin === API, async route => {
        const req = route.request(), u = new URL(req.url()), path = u.pathname;
        if (path.startsWith('/tenant-context/')) return route.fallback();
        if (req.method() !== 'GET') { writes++; return route.fulfill({status:403,json:{success:false}}); }
        if (path === ruta) return route.fulfill({json:ok({fuentes:[{codigo:fuente,nombre:etiqueta}]})});
        if (path === ruta + '/' + fuente) {
          const h = req.headers();
          consultas.push({pagina:u.searchParams.get('pagina'),desde:u.searchParams.get('desde'),auth:h.authorization,empresa:h['x-empresa-id']});
          if (fallo) return route.fulfill({status:503,json:{success:false}});
          const n = Number(u.searchParams.get('pagina'));
          return route.fulfill({json:ok({pagina:n,tamanoPagina:20,hayMas:n===1,
            items:[{id:n,fecha:'2026-11-29T14:00:00',referencia:'QA-HIST-' + n,estado:'Confirmada',cantidad:2,importe:null}]})});
        }
        if (path === '/' + tipo + '/41/galeria/empresas/1') return route.fulfill({json:ok({version:'',imagenes:[],retirosPendientes:0})});
        if (path.startsWith('/permisos/mis-permisos/empresa/')) return route.fulfill({json:ok(permisosAdministradorVisual())});
        if (path === '/empresas') return route.fulfill({json:ok([{id:1,nombre:'Empresa QA',activa:true}])});
        if (path === '/' + tipo) return route.fulfill({json:ok(tipo==='proveedores'?[item]:pagina(item))});
        if (path === '/sucursales/activas') return route.fulfill({json:ok([sucursal])});
        if (path === '/almacenes/activos') return route.fulfill({json:ok([{...almacen,id:42,nombre:'Almacén QA'}])});
        if (path === '/ubicaciones-almacen/activas') return route.fulfill({json:ok([])});
        if (path === '/almacenes/tipos') return route.fulfill({json:ok([{codigo:'Bodega',nombre:'Bodega'}])});
        if (path === '/ubicaciones-almacen/tipos') return route.fulfill({json:ok([{codigo:'Estante',nombre:'Estante'}])});
        return route.fulfill({status:404,json:{success:false}});
      });
      await page.goto('/' + tipo);
      await page.getByRole('button',{name:'Ver '+nombre,exact:true}).click();
      await page.getByRole('button',{name:'Historial comercial',exact:true}).click();
      const d = page.getByRole('dialog').filter({has:page.getByRole('heading',{name:'Historial comercial',exact:true})});
      await expect(d.getByText('QA-HIST-1',{exact:true})).toBeVisible();
      await expect(d.getByLabel('Fuente del historial').locator('option')).toHaveCount(1);
      await d.getByRole('button',{name:'Siguiente',exact:true}).click();
      await expect(d.getByText('QA-HIST-2',{exact:true})).toBeVisible();
      await expect(d.getByRole('button',{name:'Siguiente',exact:true})).toBeDisabled();
      await d.getByLabel('Desde',{exact:true}).fill('2026-11-01');
      await expect(d.getByText('QA-HIST-1',{exact:true})).toBeVisible();
      await expect.poll(() => consultas.at(-1)?.desde).toBe('2026-11-01');
      fallo = true;
      await d.getByRole('button',{name:'Siguiente',exact:true}).click();
      await expect(d.getByRole('alert')).toContainText('No se pudo consultar');
      await expect(d.getByText('QA-HIST-1',{exact:true})).toHaveCount(0);
      fallo = false;
      await d.getByRole('button',{name:'Reintentar',exact:true}).click();
      await expect(d.getByText('QA-HIST-2',{exact:true})).toBeVisible();
      expect(writes).toBe(0);
      expect(consultas.every(c=>c.auth==='Bearer e2e-historial' && c.empresa==='1')).toBe(true);
      await expect.poll(()=>d.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
      await d.screenshot({path:testInfo.outputPath('historial.png')});
      await d.getByRole('button',{name:'Cerrar historial',exact:true}).click();
      await expect(d).toHaveCount(0);
    });
  }
}
