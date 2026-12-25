import { expect, test, type Locator } from '@playwright/test';

async function verificarAccionIconica(control: Locator, etiqueta: string) {
  await expect(control).toBeVisible();
  await expect(control).toHaveAccessibleName(etiqueta);
  await expect(control.locator('mat-icon')).toBeVisible();
  expect(await control.evaluate(el => Array.from(el.childNodes)
    .filter(n => n.nodeType === Node.TEXT_NODE)
    .map(n => n.textContent?.trim()).filter(Boolean))).toEqual([]);
  await expect(control).toHaveAttribute('title', /.+/);
}


// La geometría exterior por sí sola no detecta columnas de una sola letra.
async function verificarTablaAdaptable(tabla: Locator) {
  const page = tabla.page();
  for (const width of [320, 390, 768]) {
    await page.setViewportSize({ width, height: 900 });
    const row = tabla.locator('tbody > tr').first();
    await expect(row).toBeVisible();
    await expect(row).toHaveCSS('display', 'grid');
    expect(await row.evaluate(el => {
      const r = el.getBoundingClientRect();
      const cells = [...el.querySelectorAll<HTMLTableCellElement>('td[data-label]')].filter(x => getComputedStyle(x).display !== 'none');
      const labels = cells.every(x => getComputedStyle(x, '::before').content !== 'none');
      const full = cells.every(x => x.getBoundingClientRect().width >= r.width - 30);
      const buttons = [...el.querySelectorAll('button, a')].filter(x => x.getClientRects().length);
      const contained = buttons.every(x => { const b = x.getBoundingClientRect(); return b.left >= r.left - 1 && b.right <= r.right + 1; });
      return labels && full && contained && cells.length > 0;
    })).toBe(true);
    expect(await tabla.evaluate(el => el.scrollWidth <= el.clientWidth + 2)).toBe(true);
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(tabla.locator('table')).toHaveCSS('display', 'table');
}

test('QA usuarios globales: tabla institucional, iconos, editor, cancelación y escritura confirmada', async ({page}) => {
  const api='http://localhost:5005';
  const ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
  const caps=['UsuariosPlataforma:Ver','UsuariosPlataforma:Crear','UsuariosPlataforma:Editar','UsuariosPlataforma:AsignarRol','UsuariosPlataforma:RestablecerContrasena','UsuariosPlataforma:Activar','UsuariosPlataforma:Desactivar','RolesPlataforma:Ver'];
  const usuarios=[{id:1,nombreUsuario:'admin',nombreCompleto:'Maestro QA',rol:'Superadministrador',rolId:1,activo:true,bloqueado:false},{id:9,nombreUsuario:'qa.usuario',nombreCompleto:'Usuario QA',rol:'Operador QA',rolId:9,activo:true,bloqueado:false}];
  const roles=[{id:1,nombre:'Superadministrador',activo:true,esSistema:true,esAdministrador:true},{id:9,nombre:'Operador QA',activo:true,esSistema:false,esAdministrador:false}];
  let writes=0;
  await page.addInitScript(()=>{
    localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify({id:1,sesionPlataforma:'true'}))+'.fixture');
    localStorage.setItem('solqaryn_user','admin');
    localStorage.setItem('solqaryn_nombre_completo','Maestro QA');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  });
  await page.route(url=>url.origin===api, async route=>{
    const request=route.request(),path=new URL(request.url()).pathname;
    if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(caps)});
    if(path==='/roles/plataforma')return route.fulfill({json:ok(roles)});
    if(path==='/usuarios/plataforma'&&request.method()==='GET')return route.fulfill({json:ok(usuarios)});
    if(path==='/usuarios/plataforma/9'&&request.method()==='PUT'){
      writes++;const body=request.postDataJSON();expect(body.rolId).toBe(9);expect(body.nombreCompleto).toBe('Usuario QA editado');
      usuarios[1]={...usuarios[1],nombreCompleto:body.nombreCompleto};return route.fulfill({json:ok(usuarios[1])});
    }
    if(path==='/empresa-configuracion/publica')return route.fulfill({json:ok({nombreVisibleSistema:'SOLQARYN QA'})});
    return route.fulfill({json:ok({})});
  });
  await page.goto('/plataforma');
  await page.getByRole('button',{name:'Usuarios',exact:true}).click();
  await expect(page.getByRole('dialog',{name:'Usuarios de plataforma',exact:true})).toBeVisible();
  const tabla=page.getByRole('region',{name:'Tabla de usuarios de plataforma'});
  await expect(tabla.locator('table.app-data-table')).toBeVisible();
  await verificarTablaAdaptable(tabla);
  await expect(tabla.getByRole('button',{name:'Editar Maestro QA'})).toHaveCount(0);
  await expect(tabla.getByRole('link',{name:'Editar mi perfil'})).toBeVisible();
  const protegido=tabla.getByRole('switch',{name:'Desactivar Maestro QA'});
  await expect(protegido).toBeChecked();
  await expect(protegido).toBeDisabled();
  const estado=tabla.getByRole('switch',{name:'Desactivar Usuario QA'});
  await expect(estado).toBeEnabled();
  await expect(estado).toBeChecked();
  await estado.click();
  const alerta=page.locator('app-alert-dialog');
  await expect(alerta.getByRole('button',{name:'Desactivar',exact:true})).toBeVisible();
  await verificarAccionIconica(alerta.getByRole('button',{name:'Cancelar',exact:true}),'Cancelar');
  await verificarAccionIconica(alerta.getByRole('button',{name:'Desactivar',exact:true}),'Desactivar');
  await alerta.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(estado).toBeChecked();
  expect(writes).toBe(0);
  const editar=tabla.getByRole('button',{name:'Editar Usuario QA'});
  await expect(editar).toHaveAttribute('title','Editar usuario');
  await verificarAccionIconica(editar,'Editar Usuario QA');
  const alta=page.getByRole('button',{name:'Nuevo usuario',exact:true});
  await verificarAccionIconica(alta,'Nuevo usuario');
  await alta.hover();
  await expect(page.locator('.mat-mdc-tooltip-surface').filter({hasText:'Nuevo usuario'})).toBeVisible();
  await editar.hover();
  await editar.click();
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  const modal=page.getByRole('dialog',{name:'Editar usuario de plataforma'});
  await expect(modal).toBeVisible();
  await expect(modal.locator('input[name=nombreCompleto]')).toHaveValue('Usuario QA');
  await expect(modal.getByRole('button',{name:'Guardar usuario'})).toBeDisabled();
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(modal).toHaveCount(0);await expect(page.locator('app-alert-dialog')).toHaveCount(0);expect(writes).toBe(0);
  await editar.click();await expect(modal).toBeVisible();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await modal.locator('input[name=nombreCompleto]').fill('Usuario QA editado');
  await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Continuar editando'}).click();
  await expect(modal).toBeVisible();expect(writes).toBe(0);
  await modal.getByRole('button',{name:'Guardar usuario'}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar cambios'}).click();
  await expect(modal).toHaveCount(0);await expect(tabla.getByRole('cell',{name:'Usuario QA editado',exact:true})).toBeVisible();expect(writes).toBe(1);
  await expect(page.locator('app-alert-dialog')).toContainText('Operación confirmada');
  await verificarAccionIconica(page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}),'Aceptar');
  await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  await page.getByRole('button',{name:'Nuevo usuario'}).click();
  await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  const nuevo=page.getByRole('dialog',{name:'Nuevo usuario de plataforma'});
  await expect(nuevo).toBeVisible();await expect(nuevo.locator('input[name=usuario]')).toHaveValue('');
  await nuevo.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(nuevo).toHaveCount(0);await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Nuevo usuario'}).click();
  await nuevo.locator('input[name=usuario]').fill('nuevo.qa');
  await nuevo.getByRole('button',{name:'Cancelar',exact:true}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Descartar cambios'}).click();
  await expect(nuevo).toHaveCount(0);expect(writes).toBe(1);
});


test('QA consola global: revisión, roles y planes abren modal XL con tablas institucionales', async ({ page }) => {
  const api='http://localhost:5005',ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
  const caps=['RevisionPlataforma:Ver','RevisionPlataforma:Crear','RolesPlataforma:Ver','RolesPlataforma:Crear','RolesPlataforma:Administrar','ConfiguracionPlataforma:Ver','ConfiguracionPlataforma:Crear','ConfiguracionPlataforma:Editar','AuditoriaPlataforma:Ver'];
  const rol={id:9,nombre:'Rol QA',activo:true,esSistema:false,esAdministrador:false,cantidadUsuarios:1,cantidadPermisos:2};
  let publicacion={slug:'empresa-qa',publicada:false,slugAutorizado:true,subdominioAutorizado:true,dominioPropioAutorizado:true,
    slugHabilitado:true,subdominioHabilitado:false,dominioPropioHabilitado:false,slugPrivadoHabilitado:true,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,
    dominioPropio:'qa-empresa.example',estadoDominio:'pendiente',principal:'slug',principalConfigurada:'slug',
    desafioNombre:'_solqaryn-verificacion',desafioValor:'valor-qa-sintetico',dominioVerificadoUtc:null,dominioValidoHastaUtc:null,version:'v1'};
  let escriturasPublicacion=0;
  await page.addInitScript(()=>{
    localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify({id:1,sesionPlataforma:'true'}))+'.fixture');
    localStorage.setItem('solqaryn_user','admin');
    localStorage.setItem('solqaryn_nombre_completo','Maestro QA');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  });
  await page.route(url=>url.origin===api,async route=>{
    const path=new URL(route.request().url()).pathname;
    const data:Record<string,unknown>={
      '/auth/plataforma/capacidades':caps,'/auth/plataforma/revision/catalogo':{empresas:[{id:9,nombre:'Empresa QA'}],permisos:['Dashboard:Ver']},
      '/roles/plataforma':[rol],'/permisos/plataforma/matriz/9':{protegida:false,globales:[{modulo:'RolesPlataforma',accion:'Ver',permitido:true}],revision:[{modulo:'Dashboard',accion:'Ver',permitido:true}]},
      '/empresas/plataforma':[{id:9,nombre:'Empresa QA',activa:true,fechaCreacion:'2026-01-01T00:00:00Z',fechaActualizacion:'2026-01-01T00:00:00Z'}],
      '/saas/plataforma/planes':[{id:9,codigo:'QA',nombre:'Plan QA',activo:true,modulos:['USUARIOS','ROLES','PERMISOS']}],
      '/saas/plataforma/catalogo-modulos':['USUARIOS','ROLES','PERMISOS'],'/saas/plataforma/empresas/9/plan':{empresaId:9,planId:9,planNombre:'Plan QA',planActivo:true,suscripcionId:17},'/auditoria/plataforma':[],
      '/empresa-configuracion/publica':{nombreVisibleSistema:'SOLQARYN QA'},
      '/saas/plataforma/empresas/9/publicacion':publicacion
    };
    if(path==='/saas/plataforma/empresas/9/publicacion'&&route.request().method()==='PUT'){
      escriturasPublicacion++;const cuerpo=route.request().postDataJSON();
      expect(cuerpo.version).toBe('v1');expect(cuerpo.principal).toBe('subdominio');
      expect(cuerpo.slugHabilitado).toBe(true);expect(cuerpo.slugPrivadoHabilitado).toBe(true);
      expect(cuerpo.subdominioHabilitado).toBe(true);expect(cuerpo.dominioPropioHabilitado).toBe(false);
      publicacion={...publicacion,...cuerpo,principalConfigurada:cuerpo.principal,version:'v2'};
      return route.fulfill({json:ok(publicacion)});
    }
    return route.fulfill({json:ok(data[path]??[])});
  });
  await page.goto('/plataforma');
  await page.getByRole('button',{name:'Revisión de módulos',exact:true}).click();
  const revision=page.getByRole('dialog',{name:'Revisión de módulos del ERP'});
  await expect(revision).toBeVisible();
  await expect(page.locator('.solqaryn-modal--xl')).toHaveCount(1);
  await expect(revision.getByText('Empresa a revisar')).toBeVisible();
  await verificarAccionIconica(revision.getByRole('button',{name:'Cerrar',exact:true}),'Cerrar');
  await revision.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Roles y permisos',exact:true}).click();
  const roles=page.getByRole('dialog',{name:'Roles y permisos',exact:true});
  await expect(roles.locator('table.app-data-table')).toBeVisible();
  await verificarTablaAdaptable(roles.getByRole('region',{name:'Tabla de roles globales'}));
  await expect(roles.getByRole('switch',{name:'Desactivar Rol QA'})).toBeChecked();
  await expect(roles.getByRole('switch',{name:'Desactivar Rol QA'})).toBeDisabled();
  await verificarAccionIconica(roles.getByRole('button',{name:'Nuevo rol',exact:true}),'Nuevo rol');
  await verificarAccionIconica(roles.getByRole('button',{name:'Permisos Rol QA'}),'Permisos Rol QA');
  await roles.getByRole('button',{name:'Permisos Rol QA'}).click();
  const matriz=page.getByRole('dialog',{name:'Permisos del rol global'});
  await expect(matriz.getByRole('region',{name:'Permisos globales'})).toBeVisible();
  await expect(matriz.getByRole('region',{name:'Permisos de revisión empresarial'})).toBeVisible();
  await verificarTablaAdaptable(matriz.getByRole('region',{name:'Permisos globales'}));
  await matriz.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(matriz).toHaveCount(0);await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await roles.getByRole('button',{name:'Cerrar',exact:true}).click();
  await page.getByRole('button',{name:'Empresas y módulos',exact:true}).click();
  const planes=page.getByRole('dialog',{name:'Empresas y módulos',exact:true});
  await expect(planes.getByRole('region',{name:'Tabla de planes de módulos'}).getByRole('cell',{name:'Plan QA',exact:true})).toBeVisible();
  await expect(planes.getByRole('region',{name:'Empresas para asignación de módulos'}).getByRole('cell',{name:'Empresa QA',exact:true})).toBeVisible();
  await verificarTablaAdaptable(planes.getByRole('region',{name:'Tabla de planes de módulos'}));
  await verificarTablaAdaptable(planes.getByRole('region',{name:'Empresas para asignación de módulos'}));
  await expect(planes.getByRole('switch',{name:'Desactivar Empresa QA'})).toBeChecked();
  await expect(planes.getByRole('switch',{name:'Desactivar Empresa QA'})).toBeDisabled();
  await expect(planes.getByRole('switch',{name:'Activo: Plan QA'})).toBeChecked();
  await expect(planes.getByRole('switch',{name:'Activo: Plan QA'})).toBeDisabled();
  await verificarAccionIconica(planes.getByRole('button',{name:'Nuevo plan',exact:true}),'Nuevo plan');
  await verificarAccionIconica(planes.getByRole('button',{name:'Gestionar empresas',exact:true}),'Gestionar empresas');
  await verificarAccionIconica(planes.getByRole('button',{name:'Asignar módulos a Empresa QA'}),'Asignar módulos a Empresa QA');
  await planes.getByRole('button',{name:'Asignar módulos a Empresa QA'}).click();await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  const asignacion=page.getByRole('dialog',{name:'Asignar módulos a empresa'});
  await expect(asignacion).toBeVisible();
  await expect(asignacion.getByRole('combobox',{name:'Plan autorizado'})).toContainText('Plan QA');
  await expect(asignacion.getByRole('button',{name:'Asignar plan'})).toBeDisabled();
  await asignacion.getByRole('button',{name:'Cancelar',exact:true}).click();
  await expect(asignacion).toHaveCount(0);await expect(page.locator('app-alert-dialog')).toHaveCount(0);
  await verificarAccionIconica(planes.getByRole('button',{name:'Modalidad de publicación de Empresa QA'}),'Modalidad de publicación de Empresa QA');
  await planes.getByRole('button',{name:'Modalidad de publicación de Empresa QA'}).click();
  const publicacionModal=page.getByRole('dialog',{name:'Modalidad de publicación de Empresa QA'});
  await expect(publicacionModal).toBeVisible();
  await expect(publicacionModal.getByRole('switch',{name:'Slug contratado'})).toBeChecked();
  await expect(publicacionModal.getByRole('switch',{name:'Subdominio contratado'})).toBeChecked();
  await expect(publicacionModal.getByRole('switch',{name:'Dominio propio contratado'})).toBeChecked();
  await expect(publicacionModal).toContainText('valor-qa-sintetico');
  await expect(publicacionModal.getByRole('button',{name:'Guardar modalidades'})).toBeDisabled();
  await publicacionModal.getByRole('switch',{name:'Subdominio público'}).click();
  await publicacionModal.getByRole('combobox',{name:'Dirección principal'}).click();
  await page.getByRole('option',{name:'Subdominio',exact:true}).click();
  await publicacionModal.getByRole('button',{name:'Guardar modalidades'}).click();
  await page.locator('app-alert-dialog').getByRole('button',{name:'Guardar cambios'}).click();
  await expect(page.locator('app-alert-dialog')).toContainText('Operación confirmada');
  await page.locator('app-alert-dialog').getByRole('button',{name:'Aceptar',exact:true}).click();
  await expect(publicacionModal.getByRole('button',{name:'Guardar modalidades'})).toBeDisabled();
  expect(escriturasPublicacion).toBe(1);
  await publicacionModal.getByRole('button',{name:'Cerrar',exact:true}).click();
  await expect(publicacionModal).toHaveCount(0);
});


test('QA auditoría global: reutiliza filtros y paginador institucional sin consultar auditoría empresarial', async ({page}) => {
  const api='http://localhost:5005',ok=(data:unknown)=>({success:true,data,message:'OK',errors:[]});
  const registros=Array.from({length:30},(_,i)=>({id:i+1,fecha:'2026-12-25T00:00:00Z',nombreUsuario:i===29?'Operador QA':'Maestro QA',empresaId:i===29?9:null,modulo:i===29?'RolesPlataforma':'ConfiguracionPlataforma',accion:'Editar',resultado:'Exito',valoresNuevos:'DATOS_PRIVADOS_NO_MOSTRAR'}));
  let consultasEmpresariales=0;
  await page.addInitScript(()=>{
    localStorage.setItem('solqaryn_token','fixture.'+btoa(JSON.stringify({id:1,sesionPlataforma:'true'}))+'.fixture');
    localStorage.setItem('solqaryn_user','admin');
    localStorage.setItem('solqaryn_nombre_completo','Maestro QA');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
  });
  await page.route(url=>url.origin===api,async route=>{
    const path=new URL(route.request().url()).pathname;
    if(path==='/auditoria'||path.startsWith('/reportes-administrativos')){consultasEmpresariales++;return route.fulfill({status:403,json:ok(null)});}
    if(path==='/auth/plataforma/capacidades')return route.fulfill({json:ok(['AuditoriaPlataforma:Ver'])});
    if(path==='/auditoria/plataforma')return route.fulfill({json:ok(registros)});
    if(path==='/empresa-configuracion/publica')return route.fulfill({json:ok({nombreVisibleSistema:'SOLQARYN QA'})});
    return route.fulfill({json:ok([])});
  });
  await page.setViewportSize({width:1280,height:900});
  await page.goto('/plataforma');
  await page.getByRole('button',{name:'Auditoría global',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Auditoría global',exact:true});
  await expect(dialog.locator('app-auditoria-list')).toBeVisible();
  await expect(dialog.locator('app-reportes-administrativos')).toHaveCount(0);
  await expect(dialog.locator('.table-desktop tbody tr')).toHaveCount(25);
  await expect(dialog.getByRole('button',{name:'Exportar resumen CSV'})).toHaveCount(0);
  await dialog.getByRole('button',{name:'Mostrar detalle del registro'}).first().click();
  await expect(dialog.locator('.table-desktop').getByText('Los datos sensibles no forman parte del resumen global.')).toBeVisible();
  await expect(dialog.getByText('DATOS_PRIVADOS_NO_MOSTRAR')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Ocultar detalle del registro'}).first().click();
  await dialog.locator('mat-paginator button.mat-mdc-paginator-navigation-next').click();
  await expect(dialog.locator('.table-desktop tbody tr')).toHaveCount(5);
  await dialog.getByLabel('Buscar registros').fill('Operador QA');
  await expect(dialog.locator('.table-desktop tbody tr')).toHaveCount(1);
  await expect(dialog.locator('.table-desktop tbody tr').first()).toContainText('RolesPlataforma');
  await dialog.getByRole('button',{name:'Limpiar filtros',exact:true}).click();
  await expect(dialog.locator('.table-desktop tbody tr')).toHaveCount(25);
  await page.setViewportSize({width:390,height:844});
  await expect(dialog.locator('.cards-mobile .audit-card').first()).toBeVisible();
  expect(await dialog.evaluate(e=>e.scrollWidth <= e.clientWidth+1)).toBe(true);
  expect(consultasEmpresariales).toBe(0);
});


test('QA marca empresarial: recarga lenta no muestra la identidad global', async ({page}) => {
  const api = 'http://localhost:5005';
  const ok = (data: unknown) => ({success:true,message:'OK',errors:[],data});
  let liberar!: () => void;
  const identidadPendiente = new Promise<void>(resolve => { liberar = resolve; });
  const logo = 'https://example.invalid/empresa-qa.png';
  await page.addInitScript(() => {
    const jwt = 'fixture.' + btoa(JSON.stringify({id:1,empresaEntrada:9})) + '.fixture';
    localStorage.setItem('solqaryn_token',jwt);
    localStorage.setItem('solqaryn_user','qa_empresa');
    localStorage.setItem('solqaryn_nombre_completo','QA Empresa');
    localStorage.setItem('solqaryn_rol','Administrador');
    localStorage.setItem('solqaryn_expira_en','2099-12-31T23:59:59Z');
    localStorage.setItem('solqaryn_empresa_solicitada_id','9');
    // Registra los cambios visibles desde el primer montaje, incluida la marca
    // global indebida si vuelve a aparecer durante el estado pendiente.
    const revisar = () => {
      const shell = document.querySelector('.sidebar .brand');
      const footer = document.querySelector('.app-footer');
      if (shell?.textContent?.includes('SOLQARYN') || footer?.textContent?.includes('SOLQARYN'))
        (window as unknown as {qaMarcaAjena:boolean}).qaMarcaAjena = true;
    };
    new MutationObserver(revisar).observe(document, { subtree:true, childList:true, characterData:true });
  });
  await page.route(logo, route => route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#0369a1"/></svg>'}));
  await page.route(url=>url.origin===api, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/tenant-context/9')
      return route.fulfill({json:ok({usuarioId:1,empresaId:9,rolId:1,rolNombre:'Administrador',esAdministrador:true,esRevisionPlataforma:false})});
    if (path === '/tenant-context/9/identidad') {
      await identidadPendiente;
      return route.fulfill({json:ok({empresaId:9,nombre:'Empresa QA',logoUrl:logo})});
    }
    if (path === '/permisos/mis-permisos/empresa/9')
      return route.fulfill({json:ok({rol:'Administrador',esAdministrador:true,permisos:['Dashboard:Ver']})});
    if(path==='/empresa-configuracion/publica')
      return route.fulfill({json:ok({nombreVisibleSistema:'SOLQARYN QA',logoUrl:'https://example.invalid/global.png',copyright:'SOLQARYN QA'})});
    return route.fulfill({json:ok({})});
  });
  try {
    await page.goto('/perfil');
    const brand = page.locator('.sidebar .brand');
    await expect(brand).toContainText('Cargando identidad');
    await expect(brand.locator('img')).toHaveCount(0);
    await expect(page.locator('.app-footer')).toHaveCount(0);
    // A 901–1000 px se ocultan encabezado y botón hamburguesa; aún así
    // la cuenta debe permanecer en el extremo derecho de la barra.
    for (const width of [390,768,945,1000,1280]) {
      await page.setViewportSize({width,height:900});
      await expect(brand).not.toContainText('SOLQARYN');
      const gap = await page.locator('.topbar').evaluate(bar => {
        const account = bar.querySelector('.user')!.getBoundingClientRect();
        return bar.getBoundingClientRect().right - account.right;
      });
      expect(gap).toBeGreaterThanOrEqual(0);
      expect(gap).toBeLessThanOrEqual(20);
      await expect(page.getByRole('button',{name:'Abrir mi perfil'})).toBeVisible();
      await expect(page.getByRole('button',{name:'Cerrar sesión'})).toBeVisible();
    }
    liberar();
    await expect(brand).toContainText('Empresa QA');
    await expect(brand.locator('img')).toHaveAttribute('src',logo);
    await expect.poll(() => brand.locator('img').evaluate(el => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await expect(page.locator('.app-footer')).toContainText('Empresa QA');
    expect(await page.evaluate(() => Boolean((window as unknown as {qaMarcaAjena:boolean}).qaMarcaAjena))).toBe(false);
  } finally { liberar(); }
});
