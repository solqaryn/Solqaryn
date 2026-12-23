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
async function req(path,method='GET',body,token,tenant) {
  const res=await fetch(api+path,{method,signal:AbortSignal.timeout(15000),redirect:'error',headers:{
    'Content-Type':'application/json', ...(token?{Authorization:'Bearer '+token,'X-Empresa-Id':String(tenant)}:{})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  const json=await res.json().catch(()=>null);
  return {status:res.status,data:json?.data,message:json?.message};
}
async function login(nombreUsuario) {
  const r=await req('/auth/login','POST',{nombreUsuario,password:process.env.PHASE7_ADMIN_PASSWORD});
  assert.equal(r.status,200,'login de prueba'); assert.ok(r.data?.token);
  return r.data.token;
}
const ta=await login('editora'),tb=await login('editorb'),tr=await login('lectora');
const path=(tenant)=>'/empresa-configuracion/tenant/'+tenant+'/tienda-publicada';
const get=(tenant,token,header=tenant)=>req(path(tenant),'GET',undefined,token,header);
const save=(tenant,token,body,header=tenant)=>req(path(tenant),'PUT',body,token,header);
const draft=(slug,others={})=>({slug,publicada:false,subdominioHabilitado:false,dominioPropio:null,principal:'slug',version:null,...others});
assert.equal((await get(a)).status,401);
assert.equal((await get(b,ta,a)).status,403);
assert.equal((await get(a,tr)).status,200);
assert.equal((await save(a,tr,draft('lector-no-escribe'))).status,403);
const inicial=await get(a,ta); assert.equal(inicial.status,200); assert.equal(inicial.data.slug,'empresa-'+a);
assert.equal(inicial.data.publicada,false);
assert.equal(db('SELECT COUNT(*) FROM TiendasPublicadas'),'0');
assert.equal((await save(a,ta,draft(' ADMIN '))).status,400);
assert.equal((await save(a,ta,draft('tienda-a',{principal:'subdominio'}))).status,400);
const race=await Promise.all([save(a,ta,draft(' Tienda-A ')),save(b,tb,draft('tienda-a'))]);
assert.deepEqual(race.map(x=>x.status).sort(),[200,409]);
const [ganador,gToken,otro,oToken]=race[0].status===200?[a,ta,b,tb]:[b,tb,a,ta];
let version=race.find(x=>x.status===200).data.version;
const pendiente=await save(ganador,gToken,draft('tienda-a',{publicada:true,subdominioHabilitado:true,
  principal:'subdominio',dominioPropio:' WWW.Comercio-Registro-QA.COM. ',version}));
assert.equal(pendiente.status,200,pendiente.message); assert.equal(pendiente.data.estadoDominio,'pendiente');
assert.equal(pendiente.data.principal,'subdominio'); assert.ok(pendiente.data.desafioValor.startsWith('solqaryn='));
assert.equal((await save(otro,oToken,draft('tienda-b',{dominioPropio:'www.comercio-registro-qa.com'}))).status,409);
assert.equal((await save(ganador,gToken,draft('tienda-a',{principal:'dominio',dominioPropio:pendiente.data.dominioPropio,version:pendiente.data.version}))).status,400);
const proof=await req(path(ganador)+'/verificar','POST',{version:pendiente.data.version},gToken,ganador);
assert.equal(proof.status,200,proof.message); assert.equal(proof.data.estadoDominio,'pendiente');
assert.equal((await save(ganador,gToken,draft('tienda-a',{version:pendiente.data.version}))).status,409);
const otroRegistro=await save(otro,oToken,draft('tienda-b'));
assert.equal(otroRegistro.status,200,otroRegistro.message);
assert.equal((await get(otro,oToken)).data.dominioPropio,null);
assert.equal((await get(ganador,gToken)).data.dominioPropio,'www.comercio-registro-qa.com');
assert.equal(db('SELECT COUNT(*) FROM TiendasPublicadas'),'2');
console.log('QA_TIENDA_PUBLICACION_HTTP_MYSQL=PASS');
