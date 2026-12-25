-- QA: catálogo normalizado y grants existentes de rol administrativo empresarial.
-- Operación aditiva e idempotente. Una colisión no se modifica ni concede.
START TRANSACTION;
INSERT INTO Permisos(Codigo,Nombre,Descripcion,Modulo,Accion,Ambito,EsSistema,Activo,Eliminado,FechaCreacion)
SELECT 'CLIENTES.EXPORTAR','Clientes - Exportar','Permite Exportar en Clientes.',10,14,1,1,1,0,UTC_TIMESTAMP(6)
WHERE NOT EXISTS (SELECT 1 FROM Permisos WHERE (Modulo=10 AND Accion=14) OR Codigo='CLIENTES.EXPORTAR');
INSERT INTO RolPermisos(RolId,PermisoId)
SELECT r.Id,p.Id FROM Roles r JOIN Permisos p
ON p.Modulo=10 AND p.Accion=14 AND p.Codigo='CLIENTES.EXPORTAR'
AND p.Ambito=1 AND p.EsSistema=1 AND p.Activo=1 AND p.Eliminado=0
WHERE r.Ambito=1 AND r.EsAdministrador=1 AND r.Activo=1 AND r.Eliminado=0
AND NOT EXISTS (SELECT 1 FROM RolPermisos x WHERE x.RolId=r.Id AND x.PermisoId=p.Id);
COMMIT;
