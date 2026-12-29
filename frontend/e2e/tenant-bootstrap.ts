import { execFileSync } from 'node:child_process';

function parseConnectionString(value: string): Record<string, string> {
  return Object.fromEntries(
    value
      .split(';')
      .map(segment => segment.trim())
      .filter(Boolean)
      .map(segment => {
        const separator = segment.indexOf('=');
        return separator < 0
          ? [segment.toLowerCase(), '']
          : [segment.slice(0, separator).trim().toLowerCase(), segment.slice(separator + 1).trim()];
      })
  );
}

function sqlLiteral(value: string): string {
  return value.replaceAll("'", "''");
}

/**
 * Materializa exclusivamente en CI la autoridad empresarial separada del maestro dentro de
 * la base MySQL descartable del workflow. Los permisos productivos permanecen
 * fail-closed: este bootstrap no existe en runtime de la aplicación y sólo se
 * ejecuta cuando GitHub Actions expone CI=true y una conexión de prueba.
 */
export function ensureSeedAdminTenantMembershipForCi(tenantId: string): void {
  if (!process.env['CI']) return;

  const connectionString = process.env['ConnectionStrings__DefaultConnection'];
  const username = process.env['PHASE7_ADMIN_USERNAME'];
  const seedUsername = process.env['SeedAdmin__Username'];
  const browserUsername = process.env['PHASE7_BROWSER_ADMIN_USERNAME'];
  if (!connectionString || !username || !seedUsername || !browserUsername) throw new Error('Se requieren identidades CI de plataforma y empresa separadas.');

  const requestedTenantId = Number.parseInt(tenantId, 10);
  if (!Number.isInteger(requestedTenantId) || requestedTenantId <= 0) {
    throw new Error(`E2E_TENANT_ID inválido: ${tenantId}`);
  }

  const connection = parseConnectionString(connectionString);
  const host = connection['server'] ?? connection['host'];
  const port = connection['port'] ?? '3306';
  const database = connection['database'];
  const user = connection['user'] ?? connection['user id'] ?? connection['uid'];
  const password = connection['password'] ?? connection['pwd'] ?? '';

  if (!host || !database || !user) {
    throw new Error('No se pudo resolver host, database y user para el bootstrap tenant E2E.');
  }

  if (process.env.CI !== 'true' || process.env.GITHUB_REF !== 'refs/heads/qa' ||
      host !== '127.0.0.1' || port !== '3306' || database !== 'solqaryn_qa_route_audit' || user !== 'root' ||
      new Set([username, seedUsername, browserUsername]).size !== 3 || !/^[A-Za-z0-9_.-]{3,50}$/.test(username) ||
      !/^[A-Za-z0-9_.-]{3,50}$/.test(seedUsername) || !/^[A-Za-z0-9_.-]{3,50}$/.test(browserUsername)) {
    throw new Error('Bootstrap rechazado: solo identidades distintas de MySQL desechable QA.');
  }
  const safeUsername = sqlLiteral(username);
  const safeSeed = sqlLiteral(seedUsername);
  const nombreBrowserTenant = requestedTenantId === 1 ? browserUsername : `${browserUsername}_${requestedTenantId}`;
  if(!/^[A-Za-z0-9_.-]{3,50}$/.test(nombreBrowserTenant))throw new Error('Identidad de navegador QA inválida.');
  const safeBrowser = sqlLiteral(nombreBrowserTenant);
  const sql = `
    START TRANSACTION;
    SET @tenant_id = ${requestedTenantId};
    SET @enterprise_role = (SELECT Id FROM Roles WHERE Ambito=1 AND EmpresaId IS NULL AND EsSistema=1 AND EsAdministrador=1 AND Activo=1 AND Eliminado=0);
    -- Patrimonio no se concede por defecto al administrador de sistema.
    -- El barrido integral necesita VER explícito en este MySQL desechable.
    INSERT INTO RolPermisos(PermisoId,RolId)
    SELECT p.Id,@enterprise_role FROM Permisos p
    WHERE p.Modulo=38 AND p.Accion=1 AND p.Codigo='ACTIVOSFIJOS.VER'
      AND p.Ambito=1 AND p.Activo=1 AND p.Eliminado=0 AND p.EsSistema=1
      AND NOT EXISTS(SELECT 1 FROM RolPermisos rp WHERE rp.RolId=@enterprise_role AND rp.PermisoId=p.Id);
    INSERT INTO Usuarios (NombreUsuario,PasswordHash,NombreCompleto,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
    SELECT '${safeUsername}',u.PasswordHash,'Administrador API QA',@enterprise_role,1,0,0,UTC_TIMESTAMP(6)
    FROM Usuarios u JOIN UsuarioRolesPlataforma a ON a.UsuarioId=u.Id AND a.Activa=1
    JOIN Roles r ON r.Id=a.RolId AND r.Ambito=2 AND r.EsSistema=1 AND r.EsAdministrador=1
    WHERE u.NombreUsuario='${safeSeed}' AND u.Activo=1 AND NOT EXISTS (SELECT 1 FROM Usuarios WHERE NombreUsuario='${safeUsername}');
    INSERT INTO Usuarios (NombreUsuario,PasswordHash,NombreCompleto,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
    SELECT '${safeBrowser}',u.PasswordHash,'Administrador navegador QA',@enterprise_role,1,0,0,UTC_TIMESTAMP(6)
    FROM Usuarios u WHERE u.NombreUsuario='${safeUsername}' AND u.RolId=@enterprise_role
    AND NOT EXISTS (SELECT 1 FROM Usuarios WHERE NombreUsuario='${safeBrowser}');
    INSERT INTO Planes(Codigo,Nombre,Activo,FechaCreacion,FechaActualizacion)
    SELECT 'QA_ROUTE_AUDIT','Plan integral desechable de CI',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
    WHERE NOT EXISTS(SELECT 1 FROM Planes WHERE Codigo='QA_ROUTE_AUDIT');
    SET @plan_id=(SELECT Id FROM Planes WHERE Codigo='QA_ROUTE_AUDIT' AND Activo=1);
    INSERT INTO PlanModulos(PlanId,PlanCodigo,ModuloClave,Activo,FechaCreacion,FechaActualizacion)
    SELECT @plan_id,'QA_ROUTE_AUDIT',claves.ModuloClave,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
    FROM (SELECT DISTINCT SUBSTRING_INDEX(Codigo,'.',1) ModuloClave FROM Permisos WHERE Ambito=1 AND Activo=1 AND Eliminado=0) claves
    WHERE NOT EXISTS(SELECT 1 FROM PlanModulos pm WHERE pm.PlanId=@plan_id AND pm.ModuloClave=claves.ModuloClave);
    INSERT INTO Empresas (Id, Nombre, Activa, FechaCreacion, FechaActualizacion)
    SELECT @tenant_id, CONCAT('CI Tenant ', @tenant_id), 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()
    WHERE NOT EXISTS (SELECT 1 FROM Empresas WHERE Id = @tenant_id);

    UPDATE Empresas
    SET Activa = 1, FechaActualizacion = UTC_TIMESTAMP()
    WHERE Id = @tenant_id;

    INSERT INTO ConfigEmpresas(EmpresaId,Moneda,ZonaHoraria,ImpuestosJson,EmisionJson,CorreoConfigurado,Version,FechaCreacion,FechaActualizacion)
    SELECT @tenant_id,'HNL','America/Tegucigalpa','{}','{}',0,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
    WHERE NOT EXISTS(SELECT 1 FROM ConfigEmpresas WHERE EmpresaId=@tenant_id);

    INSERT INTO Suscripciones(EmpresaId,PlanId,Estado,InicioUtc,FechaCreacion,FechaActualizacion)
    SELECT @tenant_id,@plan_id,1,UTC_TIMESTAMP(6)-INTERVAL 1 MINUTE,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6)
    WHERE NOT EXISTS(SELECT 1 FROM Suscripciones WHERE EmpresaId=@tenant_id AND Estado=1 AND (FinUtc IS NULL OR FinUtc>UTC_TIMESTAMP(6)));

    UPDATE UsuarioEmpresas ue
    INNER JOIN Usuarios u ON u.Id = ue.UsuarioId
    SET ue.RolId = u.RolId,
        ue.Activa = 1,
        ue.FechaActualizacion = UTC_TIMESTAMP()
    WHERE u.NombreUsuario = '${safeUsername}'
      AND ue.EmpresaId = @tenant_id;

    INSERT INTO UsuarioEmpresas (UsuarioId, EmpresaId, RolId, Activa, FechaCreacion, FechaActualizacion)
    SELECT u.Id, @tenant_id, u.RolId, 1, UTC_TIMESTAMP(), UTC_TIMESTAMP()
    FROM Usuarios u
    WHERE (u.NombreUsuario = '${safeUsername}' OR u.NombreUsuario = '${safeBrowser}')
      AND u.RolId=@enterprise_role AND NOT EXISTS (
        SELECT 1
        FROM UsuarioEmpresas ue
        WHERE ue.UsuarioId = u.Id
          AND ue.EmpresaId = @tenant_id
      );
    COMMIT;
  `;

  const mysqlArgs = [
    '--protocol=tcp',
    '-h', host,
    '-P', port,
    '-u', user,
    database,
    '--batch',
    '--skip-column-names'
  ];
  const mysqlEnv = { ...process.env, MYSQL_PWD: password };

  execFileSync('mysql', [...mysqlArgs, '-e', sql], {
    stdio: 'inherit',
    env: mysqlEnv
  });

  const verificationSql = `
    SELECT COUNT(*)
    FROM UsuarioEmpresas ue
    INNER JOIN Usuarios u ON u.Id = ue.UsuarioId
    INNER JOIN Empresas e ON e.Id = ue.EmpresaId
    INNER JOIN Roles r ON r.Id=ue.RolId AND r.Ambito=1 AND r.EsSistema=1
    INNER JOIN Suscripciones s ON s.EmpresaId=e.Id AND s.Estado=1 AND s.InicioUtc<=UTC_TIMESTAMP(6) AND (s.FinUtc IS NULL OR s.FinUtc>UTC_TIMESTAMP(6))
    INNER JOIN Planes p ON p.Id=s.PlanId AND p.Codigo='QA_ROUTE_AUDIT' AND p.Activo=1
    WHERE u.NombreUsuario = '${safeUsername}'
      AND ue.EmpresaId = ${requestedTenantId}
      AND ue.Activa = 1
      AND e.Activa = 1;
  `;
  const membershipCount = execFileSync(
    'mysql',
    [...mysqlArgs, '-e', verificationSql],
    { encoding: 'utf8', env: mysqlEnv }
  ).trim();

  const patrimonioSql = `
    SELECT COUNT(*) FROM RolPermisos rp
    JOIN Roles r ON r.Id=rp.RolId AND r.Ambito=1 AND r.EmpresaId IS NULL AND r.EsSistema=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0
    JOIN Permisos pe ON pe.Id=rp.PermisoId AND pe.Modulo=38 AND pe.Accion=1 AND pe.Codigo='ACTIVOSFIJOS.VER' AND pe.Ambito=1 AND pe.Activo=1 AND pe.Eliminado=0
    JOIN PlanModulos pm ON pm.ModuloClave='ACTIVOSFIJOS' AND pm.Activo=1
    JOIN Planes pl ON pl.Id=pm.PlanId AND pl.Codigo='QA_ROUTE_AUDIT' AND pl.Activo=1;
  `;
  const patrimonio=execFileSync('mysql',[...mysqlArgs,'-e',patrimonioSql],{encoding:'utf8',env:mysqlEnv}).trim();
  if(patrimonio!=='1')throw new Error('Fixture Patrimonio: falta VER explícito y plan autorizado.');
  console.log('QA_PATRIMONIO_FIXTURE=PASS');
  const identitySql = `
    SELECT CONCAT(
      (SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE u.NombreUsuario='${safeSeed}' AND m.Activa=1), ':',
      (SELECT COUNT(*) FROM UsuarioRolesPlataforma a JOIN Usuarios u ON u.Id=a.UsuarioId WHERE u.NombreUsuario IN ('${safeUsername}','${safeBrowser}') AND a.Activa=1), ':',
      (SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE u.NombreUsuario='${safeBrowser}' AND m.Activa=1), ':',
      (SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE u.NombreUsuario='${safeBrowser}' AND m.Activa=1 AND m.EmpresaId=${requestedTenantId}));`;
  const identities=execFileSync('mysql',[...mysqlArgs,'-e',identitySql],{encoding:'utf8',env:mysqlEnv}).trim();
  if(identities!=='0:0:1:1')throw new Error('Separación de identidades de CI no acreditada.');
  if (membershipCount !== '1') {
    throw new Error(
      `Bootstrap tenant E2E inválido para ${username}: membresías activas=${membershipCount || '0'}.`
    );
  }
}
