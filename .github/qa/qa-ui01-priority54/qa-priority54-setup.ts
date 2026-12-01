import { execFileSync } from 'node:child_process';
import { chromium } from '@playwright/test';
import type { RouteFixtureManifest } from './qa-route-fixtures';
import setup from './qa-responsive-setup';
import { exigirQA, localApi, lector, editor, permisosLectura, permisosEdicion } from './qa-priority54-contract';

export default async function prepare(): Promise<void> {
  exigirQA();
  await setup();
  const match=/Password=([^;]+);/.exec(process.env.ConnectionStrings__DefaultConnection||'');
  if(!match) throw Error('Identidad MySQL descartable no acreditada.');
  const ejecutar=(sql:string)=>execFileSync('mysql',[
    '--protocol=tcp','--host=127.0.0.1','--port=3306','--user=root',
    '--batch','--skip-column-names','solqaryn_qa_route_audit'
  ],{input:sql,encoding:'utf8',timeout:15000,env:{...process.env,MYSQL_PWD:match[1]}}).trim();
  for(const [user,permissions] of [[lector,permisosLectura],[editor,permisosEdicion]] as const){
    const codes=permissions.map(p=>"'"+p.replace(':','.').toUpperCase()+"'").join(',');
    if(ejecutar(`SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;`)!==String(permissions.length)) {
      throw Error('Permisos de la cohorte no acreditados: '+user);
    }
    const result=ejecutar(`
      START TRANSACTION;
      INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
      VALUES ('${user}','${user.toUpperCase()}','Actor aislado de cierre QA 54',0,0,1,1,1,0,UTC_TIMESTAMP());
      SET @priority_role=LAST_INSERT_ID();
      INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
      SELECT '${user}','QA prioridad 54',PasswordHash,@priority_role,1,0,0,UTC_TIMESTAMP()
      FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
      SET @priority_created=ROW_COUNT();
      SET @priority_user=LAST_INSERT_ID();
      INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
      SELECT @priority_user,1,@priority_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @priority_created=1;
      INSERT INTO RolPermisos (RolId,PermisoId)
      SELECT @priority_role,Id FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
      COMMIT;
      SELECT CONCAT(@priority_created,':',COUNT(*)) FROM RolPermisos WHERE RolId=@priority_role;`);
    if(result!=='1:'+permissions.length) throw Error('Actor QA no acreditado: '+user);
  }

  // Los repositorios de compras/ventas restringen al creador autenticado;
  // devoluciones de cliente hereda la propiedad de su venta. El bootstrap
  // anterior creó todos los documentos con e2e_admin. Acreditar fixtures
  // propios del lector antes de ejecutar las pruebas, sin concederle Crear.
  // Exclusivamente la BD MySQL efímera de este workflow, nunca la servida.
  const manifest=JSON.parse(process.env.QA_ROUTE_FIXTURE_MANIFEST||'{}') as RouteFixtureManifest;
  const fixture=(route:string, pattern:RegExp)=>{
    const entry=manifest[route];
    const id=entry && 'url' in entry ? Number(pattern.exec(entry.url)?.[1]) : NaN;
    if(!Number.isSafeInteger(id)||id<=0)throw Error('Identidad comercial no acreditada: '+route);
    return id;
  };
  const compra=fixture('/compras/1',/^\/compras\/(\d+)$/);
  const venta=fixture('/ventas/1',/^\/ventas\/(\d+)$/);
  const devolucion=fixture('/devoluciones-clientes/1',/^\/devoluciones-clientes\/(\d+)$/);
  const owned=ejecutar(`
    START TRANSACTION;
    SET @reader_id=(SELECT Id FROM Usuarios WHERE NombreUsuario='${lector}' AND Activo=1 AND Eliminado=0);
    SET @admin_id=(SELECT Id FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1 AND Eliminado=0);
    UPDATE Compras SET CreadoPorUsuarioId=@reader_id WHERE Id=${compra} AND EmpresaId=1 AND Eliminado=0 AND CreadoPorUsuarioId=@admin_id AND @reader_id IS NOT NULL;
    SET @compra_cambiada=ROW_COUNT();
    UPDATE Ventas SET CreadoPorUsuarioId=@reader_id WHERE Id=${venta} AND EmpresaId=1 AND Eliminado=0 AND CreadoPorUsuarioId=@admin_id AND @reader_id IS NOT NULL;
    SET @venta_cambiada=ROW_COUNT();
    SELECT CONCAT(@compra_cambiada,':',@venta_cambiada,':',
      (SELECT COUNT(*) FROM Compras WHERE Id=${compra} AND EmpresaId=1 AND CreadoPorUsuarioId=@reader_id),':',
      (SELECT COUNT(*) FROM Ventas WHERE Id=${venta} AND EmpresaId=1 AND CreadoPorUsuarioId=@reader_id),':',
      (SELECT COUNT(*) FROM DevolucionesCliente d INNER JOIN Ventas v ON v.Id=d.VentaId WHERE d.Id=${devolucion} AND v.Id=${venta} AND v.EmpresaId=1 AND v.CreadoPorUsuarioId=@reader_id));
    COMMIT;`);
  if(owned!=='1:1:1:1:1')throw Error('No se acreditó la titularidad de los tres fixtures comerciales: '+owned);
  console.log('QA_PRIORITY54_OWNER_FIXTURES=PASS');

  // Preflight real del observador compartido. Si el contrato fundamental
  // falla, detener el grupo antes de generar 54 falsos fallos en cadena.
  if(!localApi(new URL('http://localhost:5005/categorias'))||
     !localApi(new URL('http://127.0.0.1:5005/categorias'))||
     localApi(new URL('http://localhost:5006/categorias'))||
     localApi(new URL('https://localhost:5005/categorias'))||
     localApi(new URL('http://example.invalid:5005/categorias')))throw Error('Predicado de origen local incorrecto');
  const password=process.env.PHASE7_ADMIN_PASSWORD;
  if(!password)throw Error('Credencial descartable ausente');
  const browser=await chromium.launch();
  try{
    const origin='http://127.0.0.1:4200';
    const context=await browser.newContext({baseURL:origin,storageState:{cookies:[],origins:[{origin,localStorage:[{name:'solqaryn_empresa_solicitada_id',value:'1'}]}]}});
    try{
      const page=await context.newPage();
      await page.goto('/login');
      await page.locator('input[formcontrolname="nombreUsuario"]').fill(lector);
      await page.locator('input[formcontrolname="password"]').fill(password);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(u=>u.pathname==='/dashboard',{timeout:30000});
      const [response]=await Promise.all([
        page.waitForResponse(r=>{const u=new URL(r.url());return localApi(u)&&u.pathname==='/categorias'&&r.request().method()==='GET';},{timeout:25000}),
        page.goto('/categorias')
      ]);
      const headers=await response.request().allHeaders();
      const payload=await response.json() as {success:boolean;data:unknown};
      if(!response.ok()||!payload.success||!Array.isArray(payload.data)||
         headers['x-empresa-id']!=='1'||!headers.authorization?.startsWith('Bearer ')||
         new URL(page.url()).pathname!=='/categorias'){
        throw Error('Preflight de lectura real no acreditado: HTTP '+response.status());
      }
      console.log('QA_PRIORITY54_BROWSER_ORIGIN=PASS '+new URL(response.url()).origin);
    }finally{await context.close();}
  }finally{await browser.close();}
}

