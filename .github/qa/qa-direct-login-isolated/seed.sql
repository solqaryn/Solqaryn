-- Exclusive to the disposable database solqaryn_qa_direct_local.
START TRANSACTION;
SET @now=UTC_TIMESTAMP(6);
SET @tag='qalogin1234567890';
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES (CONCAT(@tag,' A'),1,@now,@now);
SET @a=LAST_INSERT_ID();
INSERT INTO Empresas (Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES (CONCAT(@tag,' B'),1,@now,@now);
SET @b=LAST_INSERT_ID();
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES (CONCAT(@tag,' plataforma'),UPPER(CONCAT(@tag,' plataforma')),'QA sintético',0,0,2,NULL,1,0,@now);
SET @g=LAST_INSERT_ID();
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES (CONCAT(@tag,' A'),UPPER(CONCAT(@tag,' A')),'QA sintético',0,0,1,@a,1,0,@now);
SET @ra=LAST_INSERT_ID();
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion) VALUES (CONCAT(@tag,' B'),UPPER(CONCAT(@tag,' B')),'QA sintético',0,0,1,@b,1,0,@now);
SET @rb=LAST_INSERT_ID();
INSERT INTO RolPermisos(RolId,PermisoId) SELECT @g,Id FROM Permisos WHERE Codigo='CONFIGURACIONPLATAFORMA.VER' AND Ambito=2 AND Activo=1 AND Eliminado=0;
INSERT INTO RolPermisos(RolId,PermisoId) SELECT @ra,Id FROM Permisos WHERE Codigo='DASHBOARD.VER' AND Ambito=1 AND Activo=1 AND Eliminado=0;
INSERT INTO RolPermisos(RolId,PermisoId) SELECT @rb,Id FROM Permisos WHERE Codigo='DASHBOARD.VER' AND Ambito=1 AND Activo=1 AND Eliminado=0;
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT CONCAT(@tag,'global'),'QA global',PasswordHash,@g,1,0,0,@now FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @ug=LAST_INSERT_ID();
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT CONCAT(@tag,'dual'),'QA dual',PasswordHash,@g,1,0,0,@now FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @ud=LAST_INSERT_ID();
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT CONCAT(@tag,'single'),'QA single',PasswordHash,@ra,1,0,0,@now FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @us=LAST_INSERT_ID();
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT CONCAT(@tag,'multi'),'QA multi',PasswordHash,@ra,1,0,0,@now FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @um=LAST_INSERT_ID();
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT CONCAT(@tag,'none'),'QA none',PasswordHash,@ra,1,0,0,@now FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @un=LAST_INSERT_ID();
INSERT INTO UsuarioRolesPlataforma(UsuarioId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@ug,@g,1,@now,@now),(@ud,@g,1,@now,@now);
INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion) VALUES (@ud,@a,@ra,1,@now,@now),(@us,@a,@ra,1,@now,@now),(@um,@a,@ra,1,@now,@now),(@um,@b,@rb,1,@now,@now);
COMMIT;
SELECT @a,@b;
