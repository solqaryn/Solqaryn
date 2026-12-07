import { execFileSync } from 'node:child_process';

export const QA_CLOSURE_READER = 'e2e_qa_cierre_lector';
export const QA_CATALOG_DENIED = 'e2e_qa_catalogo_denegado';
export const QA_CATALOG_ACTIONS = ['CREAR', 'EDITAR', 'ACTIVAR', 'DESACTIVAR', 'ELIMINARLOGICO'] as const;
export type QaCatalogAction = typeof QA_CATALOG_ACTIONS[number];
export function qaCatalogActionUser(action: QaCatalogAction): string {
  return 'e2e_qa_cat_' + action.toLowerCase();
}

export const QA_LOTE02_ROLES = ['VER', 'CREAR', 'EDITAR', 'ACTIVAR', 'DESACTIVAR', 'ELIMINARLOGICO', 'DENEGADO'] as const;
export type QaLote02Role = typeof QA_LOTE02_ROLES[number];
export const QA_LOTE02_MODULES = ['Categorias', 'Sucursales', 'Proveedores', 'Clientes', 'TiposClientes'] as const;
export function qaLote02User(role: QaLote02Role): string { return 'e2e_qa_l2_' + role.toLowerCase(); }
export function qaLote02Grants(role: QaLote02Role): string[] {
  return role === 'DENEGADO' ? ['Dashboard:Ver'] : [
    'Dashboard:Ver', 'Configuracion:Ver',
    ...QA_LOTE02_MODULES.flatMap(module => role === 'VER' ? [module + ':Ver'] :
      [module + ':Ver', module + ':' + ({ CREAR: 'Crear', EDITAR: 'Editar', ACTIVAR: 'Activar', DESACTIVAR: 'Desactivar', ELIMINARLOGICO: 'EliminarLogico' } as const)[role]])
  ];
}

export function prepareQaClosureReader(): void {
  const local = /^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=([^;]+);SslMode=Required;$/
    .exec(process.env.ConnectionStrings__DefaultConnection ?? '');
  if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
      process.env.PHASE7_API_URL !== 'http://127.0.0.1:5005' ||
      process.env.PHASE7_ADMIN_USERNAME !== 'e2e_admin' || !local) {
    throw new Error('Identidad de lectura denegada fuera del runner QA aislado.');
  }
  const execute = (input: string) => execFileSync('mysql', [
    '--protocol=tcp', '--host=127.0.0.1', '--port=3306', '--user=root',
    '--batch', '--skip-column-names', 'solqaryn_qa_route_audit'
  ], { input, encoding: 'utf8', timeout: 15_000, env: { ...process.env, MYSQL_PWD: local[1] } }).trim();
  const codes = "'DASHBOARD.VER','FACTURACION.VER','COMPRAS.VER','FINANZAS.VER','VENTAS.VER','MOVIMIENTOSINVENTARIO.VER','CLIENTES.VER','PROVEEDORES.VER','CATEGORIAS.VER','SUCURSALES.VER','TIPOSCLIENTES.VER','COLORES.VER','TALLAS.VER','MARCAS.VER','MODELOS.VER'";
  if (execute(`SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;`) !== '15') {
    throw new Error('Permisos de lectura no acreditados para el cierre de QA.');
  }
  const count = execute(`
    START TRANSACTION;
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
    VALUES ('e2e_qa_cierre_lector','E2E_QA_CIERRE_LECTOR','Fixture descartable de lectura QA',0,0,1,1,1,0,UTC_TIMESTAMP());
    SET @reader_role = LAST_INSERT_ID();
    INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
    SELECT 'e2e_qa_cierre_lector','QA lector descartable',PasswordHash,@reader_role,1,0,0,UTC_TIMESTAMP()
    FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
    SET @created_users = ROW_COUNT();
    SET @reader_user = LAST_INSERT_ID();
    INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
    SELECT @reader_user,1,@reader_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @created_users=1;
    INSERT INTO RolPermisos (RolId,PermisoId)
    SELECT @reader_role,Id FROM Permisos WHERE Codigo IN (${codes}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
    COMMIT;
    SELECT CONCAT(@created_users, ':', COUNT(*)) FROM RolPermisos WHERE RolId=@reader_role;
  `);
  if (count !== '1:15') throw new Error('Usuario lector descartable no acreditado.');
  const denied = execute(`
    START TRANSACTION;
    INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
    VALUES ('e2e_qa_catalogo_denegado','E2E_QA_CATALOGO_DENEGADO','Fixture descartable sin acceso a catálogos',0,0,1,1,1,0,UTC_TIMESTAMP());
    SET @denied_role = LAST_INSERT_ID();
    INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
    SELECT 'e2e_qa_catalogo_denegado','QA sin acceso a catálogos',PasswordHash,@denied_role,1,0,0,UTC_TIMESTAMP()
    FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
    SET @created_denied = ROW_COUNT();
    SET @denied_user = LAST_INSERT_ID();
    INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
    SELECT @denied_user,1,@denied_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @created_denied=1;
    INSERT INTO RolPermisos (RolId,PermisoId)
    SELECT @denied_role,Id FROM Permisos WHERE Codigo='DASHBOARD.VER' AND Ambito=1 AND Activo=1 AND Eliminado=0;
    COMMIT;
    SELECT CONCAT(@created_denied, ':', COUNT(*)) FROM RolPermisos WHERE RolId=@denied_role;
  `);
  if (denied !== '1:1') throw new Error('Usuario sin acceso a catálogos no acreditado.');

  // Cinco perfiles independientes: lectura y exactamente UNA acción de
  // mantenimiento por catálogo. El gate al comienzo de esta función sigue
  // prohibiendo preparar estos fixtures fuera de MySQL descartable de QA.
  for (const action of QA_CATALOG_ACTIONS) {
    const user = qaCatalogActionUser(action);
    const modules = ['COLORES', 'TALLAS', 'MARCAS', 'MODELOS'];
    const permissions = ['DASHBOARD.VER', ...modules.flatMap(module => [
      module + '.VER', module + '.' + action
    ])].map(code => "'" + code + "'").join(',');
    if (execute(`SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE Codigo IN (${permissions}) AND Ambito=1 AND Activo=1 AND Eliminado=0;`) !== '9') {
      throw new Error('Permisos de catálogo no acreditados para ' + action);
    }
    const result = execute(`
      START TRANSACTION;
      INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
      VALUES ('${user}','${user.toUpperCase()}','Fixture QA de acción individual',0,0,1,1,1,0,UTC_TIMESTAMP());
      SET @action_role=LAST_INSERT_ID();
      INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
      SELECT '${user}','QA acción individual',PasswordHash,@action_role,1,0,0,UTC_TIMESTAMP()
      FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
      SET @action_created=ROW_COUNT();
      SET @action_user=LAST_INSERT_ID();
      INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
      SELECT @action_user,1,@action_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @action_created=1;
      INSERT INTO RolPermisos (RolId,PermisoId)
      SELECT @action_role,Id FROM Permisos WHERE Codigo IN (${permissions}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
      COMMIT;
      SELECT CONCAT(@action_created, ':', COUNT(*)) FROM RolPermisos WHERE RolId=@action_role;
    `);
    if (result !== '1:9') throw new Error('Identidad de acción individual no acreditada: ' + action);
  }

  // Roles reales exclusivos del lote. La misma barrera local del inicio
  // impide crearlos en QA LIVE o en cualquier entorno no desechable.
  if (process.env.QA_LOTE02_GRANULAR === 'true' && process.env.QA_RESPONSIVE_WIDTHS === '768,1024,1280,1440') {
    for (const role of QA_LOTE02_ROLES) {
      const user = qaLote02User(role);
      const grants = qaLote02Grants(role);
      const permissions = grants.map(g => "'" + g.toUpperCase().replace(':', '.') + "'").join(',');
      const expected = String(grants.length);
      if (execute(`SELECT COUNT(DISTINCT Codigo) FROM Permisos WHERE Codigo IN (${permissions}) AND Ambito=1 AND Activo=1 AND Eliminado=0;`) !== expected) {
        throw new Error('Permisos de lote 02 no acreditados: ' + role);
      }
      const result = execute(`
        START TRANSACTION;
        INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
        VALUES ('${user}','${user.toUpperCase()}','Fixture descartable de lote 02',0,0,1,1,1,0,UTC_TIMESTAMP());
        SET @l2_role=LAST_INSERT_ID();
        INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
        SELECT '${user}','QA lote 02',PasswordHash,@l2_role,1,0,0,UTC_TIMESTAMP()
        FROM Usuarios WHERE NombreUsuario='e2e_admin' AND Activo=1;
        SET @l2_created=ROW_COUNT();
        SET @l2_user=LAST_INSERT_ID();
        INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
        SELECT @l2_user,1,@l2_role,1,UTC_TIMESTAMP(),UTC_TIMESTAMP() WHERE @l2_created=1;
        INSERT INTO RolPermisos (RolId,PermisoId)
        SELECT @l2_role,Id FROM Permisos WHERE Codigo IN (${permissions}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
        COMMIT;
        SELECT CONCAT(@l2_created, ':', COUNT(*)) FROM RolPermisos WHERE RolId=@l2_role;
      `);
      if (result !== '1:' + expected) throw new Error('Identidad del lote 02 no acreditada: ' + role);
    }
  }
}
