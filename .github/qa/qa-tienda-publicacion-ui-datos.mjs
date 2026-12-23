import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

assert.equal(process.env.PHASE7_API_URL, 'http://127.0.0.1:5005');
assert.equal(process.env.QA_P1_DB, 'solqaryn_qa_route_audit');
assert.equal(process.env.MYSQL_PWD, 'qa-local-fixture-only');
assert.ok(process.env.PHASE7_ADMIN_PASSWORD);
const api = process.env.PHASE7_API_URL;
const db = (sql) => execFileSync('mysql', ['--protocol=TCP','-h','127.0.0.1','-P','3306','-u','root',
  '--ssl-mode=REQUIRED','-N','-B',process.env.QA_P1_DB,'-e',sql], { encoding:'utf8' }).trim();
assert.equal(db('SELECT DATABASE()'), process.env.QA_P1_DB);
assert.equal(db("SELECT COUNT(*) FROM Permisos WHERE Modulo=13 AND Accion IN (1,3) AND Ambito=1 AND Activo=1 AND Eliminado=0"), '2');
const [a,b] = db(`START TRANSACTION;
INSERT INTO Empresas(Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES('Tienda registro prueba A',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @a=LAST_INSERT_ID();
INSERT INTO Empresas(Nombre,Activa,FechaCreacion,FechaActualizacion) VALUES('Tienda registro prueba B',1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
SET @b=LAST_INSERT_ID();
${[['a','editora','1,3'],['b','editorb','1,3'],['a','lectora','1']].map(([empresa, nombre, permisos])=>`
INSERT INTO Roles(Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES('Tienda ${nombre}','TIENDA ${nombre.toUpperCase()}','Prueba aislada',0,0,1,@${empresa},1,0,UTC_TIMESTAMP(6));
SET @rol=LAST_INSERT_ID();
INSERT INTO RolPermisos(RolId,PermisoId)
SELECT @rol,Id FROM Permisos WHERE Modulo=13 AND Accion IN (${permisos}) AND Ambito=1 AND Activo=1 AND Eliminado=0;
INSERT INTO Usuarios(NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT '${nombre}','Tienda ${nombre}',PasswordHash,@rol,1,0,0,UTC_TIMESTAMP(6) FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @usr=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas(UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
VALUES(@usr,@${empresa},@rol,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));`).join('')}
COMMIT; SELECT @a,@b;`).split('\t').map(Number);
assert.ok(a>0 && b>0 && a!==b);
console.log([a,b].join(','));
