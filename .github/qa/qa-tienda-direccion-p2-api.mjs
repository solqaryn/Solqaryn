import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
const api = process.env.PHASE7_API_URL;
const scheme = process.env.QA_P1_DB;
assert.equal(api, 'http://127.0.0.1:5005');
assert.equal(scheme, 'solqaryn_qa_route_audit');
function sql(statement) {
  return execFileSync('mysql', [
    '--protocol=TCP','-h','127.0.0.1','-P','3306','-u','root','--ssl-mode=REQUIRED','-N','-B',scheme,'-e',statement
  ], {encoding:'utf8'}).trim();
}
assert.equal(sql('SELECT DATABASE()'),scheme);
async function leer(modalidad,direccion,esperado) {
  const query = new URLSearchParams({modalidad,direccion});
  const response = await fetch(`${api}/tiendas-publicadas/resolver?${query}`);
  const raw = await response.text();
  assert.equal(response.status,esperado,`${modalidad} ${direccion}: ${raw.slice(0,300)}`);
  assert.match(response.headers.get('cache-control') ?? '',/no-store/);
  if (esperado !== 200) {
    assert.doesNotMatch(raw,/QA Resolucion|Categoria Tierra|Categoria Agua/);
    return null;
  }
  const {data} = JSON.parse(raw);
  assert.equal(data.modalidad,modalidad);
  assert.doesNotMatch(raw,/desafio|correoSecreto|empresaId/i);
  return data;
}
const a = await leer('slug','prueba-tierra',200);
const b = await leer('slug','prueba-agua',200);
assert.equal(a.slug,'prueba-tierra');
assert.equal(b.slug,'prueba-agua');
assert.equal(a.portada.identidad.nombreComercial,'QA Resolucion Tierra');
assert.equal(b.portada.identidad.nombreComercial,'QA Resolucion Agua');
assert.deepEqual(a.portada.categorias.map(x=>x.nombre),['Categoria Tierra']);
assert.deepEqual(b.portada.categorias.map(x=>x.nombre),['Categoria Agua']);
assert.deepEqual(a.portada.destacados.map(x=>x.nombre),['Producto Tierra']);
assert.deepEqual(b.portada.destacados.map(x=>x.nombre),['Producto Agua']);
assert.deepEqual((await leer('subdominio','prueba-tierra',200)).portada,a.portada);
assert.deepEqual((await leer('dominio','tierra.example.org',200)).portada,a.portada);
for(const [mode,key] of [
  ['subdominio','prueba-agua'], ['dominio','agua.example.org'], ['slug','prueba-viento'],
  ['slug','no-registrada'], ['dominio','no-registrada.example.org'], ['slug','api'],
]) await leer(mode,key,404);
sql("UPDATE TiendasPublicadas SET DominioValidoHastaUtc=UTC_TIMESTAMP()-INTERVAL 1 SECOND WHERE Slug='prueba-tierra'");
await leer('dominio','tierra.example.org',404);
sql("UPDATE TiendasPublicadas SET Publicada=0 WHERE Slug='prueba-tierra'");
await leer('slug','prueba-tierra',404);
await leer('subdominio','prueba-tierra',404);
assert.deepEqual((await leer('slug','prueba-agua',200)).portada,b.portada);
sql("UPDATE TiendasPublicadas SET Publicada=1,DominioValidoHastaUtc=UTC_TIMESTAMP()+INTERVAL 23 HOUR WHERE Slug='prueba-tierra'");
console.log('TIENDA_DIRECCION_MYSQL_AB=PASS');
