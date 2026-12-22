import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const api='http://127.0.0.1:5005';
const db='solqaryn_qa_route_audit';
assert.equal(process.env.GITHUB_REPOSITORY,'solqaryn/Solqaryn');
assert.equal(process.env.GITHUB_REF,'refs/heads/qa');
assert.equal(process.env.QA_P1_DB,db);
assert.equal(process.env.PHASE7_API_URL,api);
const [company,product,variant,stock]=(process.env.QA_P1_FIXTURE||'').split(',').map(Number);
assert.ok([company,product,variant,stock].every(x=>Number.isSafeInteger(x)&&x>0));
const sql=q=>execFileSync('mysql',['--protocol=TCP','-h','127.0.0.1','-P','3306','-u','root','--ssl-mode=REQUIRED','-N','-B',db,'-e',q],{encoding:'utf8'}).trim();
assert.equal(sql('SELECT DATABASE()'),db);
const warehouse=Number(sql(`SELECT AlmacenId FROM ExistenciasVariante WHERE Id=${stock} AND EmpresaId=${company} AND ProductoVarianteId=${variant}`));
assert.ok(warehouse>0);
const snap=()=>sql(`SELECT StockFisico,StockReservado,StockDisponible FROM ExistenciasVariante WHERE Id=${stock}`).split('\t').map(Number);
const checkStock=(reserved)=>assert.deepEqual(snap(),[3,reserved,3-reserved],'físico, reservado, disponible');
const report={scope:'isolated-mysql',stage:'inicio',result:'FAIL'};
async function call(path,{method='GET',data,token,headers={}}={}){
  const res=await fetch(api+path,{method,redirect:'error',signal:AbortSignal.timeout(25000),
       headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token,'X-Empresa-Id':String(company)}:{}),...headers},
       ...(data===undefined?{}:{body:JSON.stringify(data)})});
  let p;try{p=await res.json();}catch{p={};}
  return {status:res.status,data:p.data,success:p.success,message:typeof p.message==='string'?p.message.slice(0,180):undefined};
}
function ok(r,label,status=200){assert.equal(r.status,status,label+(r.message?' / '+r.message:''));assert.equal(r.success,true,label);return r.data;}
function deny(r,label){assert.ok([400,409,422].includes(r.status),label+': '+r.status);assert.notEqual(r.success,true,label);}
// Actor estrictamente efímero con los permisos usados por la prueba.
assert.equal(process.env.PHASE7_ADMIN_USERNAME,'e2e_admin');
const allowed = '(Modulo=5 AND Accion IN (1,5,6)) OR (Modulo=18 AND Accion IN (1,6))';
assert.equal(sql(`SELECT COUNT(*) FROM Permisos WHERE Ambito=1 AND Activo=1 AND Eliminado=0 AND (${allowed})`),'5','permisos de QA requeridos');
assert.equal(sql("SELECT COUNT(*) FROM Usuarios WHERE NombreUsuario='e2e_admin'"),'1','semilla aislada');
sql(`START TRANSACTION;
INSERT INTO Roles (Nombre,NombreNormalizado,Descripcion,EsSistema,EsAdministrador,Ambito,EmpresaId,Activo,Eliminado,FechaCreacion)
VALUES ('QA FN06 P2 operador','QA FN06 P2 OPERADOR','Operador de pedidos y reservas aislado',0,0,1,${company},1,0,UTC_TIMESTAMP(6));
SET @rol=LAST_INSERT_ID();
INSERT INTO RolPermisos (RolId,PermisoId)
SELECT @rol,Id FROM Permisos WHERE Ambito=1 AND Activo=1 AND Eliminado=0 AND (${allowed});
INSERT INTO Usuarios (NombreUsuario,NombreCompleto,PasswordHash,RolId,Activo,Bloqueado,Eliminado,FechaCreacion)
SELECT 'qap2operador','QA P2 operador',PasswordHash,@rol,1,0,0,UTC_TIMESTAMP(6) FROM Usuarios WHERE NombreUsuario='e2e_admin';
SET @usuario=LAST_INSERT_ID();
INSERT INTO UsuarioEmpresas (UsuarioId,EmpresaId,RolId,Activa,FechaCreacion,FechaActualizacion)
VALUES (@usuario,${company},@rol,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6));
COMMIT;`);
const login=ok(await call('/auth/login',{method:'POST',data:{nombreUsuario:'qap2operador',password:process.env.PHASE7_ADMIN_PASSWORD}}),'login QA aislado');
assert.ok(typeof login.token==='string'&&login.token.length>20);
const token=login.token;
assert.equal(ok(await call('/tenant-context/'+company,{token}),'tenant lector y operador').empresaId,company);
async function draft(label){
  const checkout={items:[{productoId:product,productoVarianteId:variant,unidades:2}],
      envio:{departamento:'Francisco Morazan',ciudad:'Tegucigalpa',zona:'Zona QA',modalidad:'Entrega'}};
  const quote=ok(await call('/tienda/checkout/validar',{method:'POST',data:checkout}),'cotizar '+label);
  assert.equal(quote.lineas[0].productoVarianteId,variant);
  assert.equal(quote.costoEnvio,37.25);
  assert.ok(quote.huellaFiscal);
  const data={checkout,nombre:'QA reserva '+label,correo:'qa-reserva-'+label+'@example.invalid',telefono:'00000000',
    subtotalEsperado:quote.subtotal,envioEsperado:quote.costoEnvio,totalEsperado:quote.total,monedaEsperada:'HNL',huellaFiscalEsperada:quote.huellaFiscal,
    lineasEsperadas:quote.lineas.map(x=>({productoId:x.productoId,productoVarianteId:x.productoVarianteId,unidades:x.unidades,precioUnitario:x.precioUnitario}))};
  const r=ok(await call('/tienda/cuenta/pedidos/checkout',{method:'POST',data,headers:{'X-Storefront-Order-Key':randomBytes(32).toString('hex')}}),'borrador '+label,201);
  assert.equal(r.estado,'Borrador');assert.ok(Number.isSafeInteger(r.id)&&r.id>0);
  return r.id;
}
const orderState=id=>Number(sql(`SELECT Estado FROM PedidosVenta WHERE Id=${id} AND EmpresaId=${company}`));
const reserveRows=id=>sql(`SELECT Id,Estado FROM ReservasInventario WHERE PedidoVentaId=${id} AND EmpresaId=${company} ORDER BY Id`)
    .split('\n').filter(Boolean).map(l=>l.split('\t').map(Number));
const confirm=(id,qty)=>call('/pedidos-venta/'+id+'/confirmar',{token,method:'POST',
    data:{asignaciones:[{productoVarianteId:variant,almacenId:warehouse,ubicacionAlmacenId:null,cantidad:qty}]}});
try{
  report.stage='borradores';
  const a=await draft('a'), b=await draft('b'); assert.notEqual(a,b);
  assert.deepEqual([orderState(a),orderState(b)],[1,1]);checkStock(0);
  assert.deepEqual([reserveRows(a),reserveRows(b)],[[],[]]);
  console.log('QA_FN06_P2_DRAFT_STOCK=PASS');
  report.stage='asignación incompleta';
  const badAssignment=await confirm(a,1);
  assert.equal(orderState(a),1);assert.deepEqual(reserveRows(a),[]);checkStock(0);
  report.invalidAssignment={status:badAssignment.status,stock:snap()};
  console.log('QA_FN06_P2_REJECT_ASSIGNMENT_ATOMIC=PASS status='+badAssignment.status);
  deny(badAssignment,'asignación incompleta');
  report.stage='confirmación concurrente';
  const rs=await Promise.all([confirm(a,2),confirm(b,2)]);
  assert.equal(rs.filter(r=>r.status===200&&r.success).length,1,'exactamente un ganador');
  const winner=rs[0].status===200?a:b, loser=winner===a?b:a;
  deny(rs[winner===a?1:0],'pedido competidor');
  report.raceStatuses=rs.map(r=>r.status);
  assert.equal(orderState(winner),2);assert.equal(orderState(loser),1);
  assert.deepEqual(reserveRows(loser),[]);
  const rows=reserveRows(winner);
  assert.equal(rows.length,1);assert.equal(rows[0][1],1);const rid=rows[0][0];
  assert.equal(sql(`SELECT COUNT(*) FROM ReservaInventarioDetalles WHERE ReservaInventarioId=${rid} AND ProductoVarianteId=${variant} AND AlmacenId=${warehouse} AND CantidadReservada=2`),'1');
  checkStock(2);
  console.log('QA_FN06_P2_CONCURRENT_RESERVE=PASS');
  report.stage='reintentos';
  ok(await confirm(winner,2),'reintento idéntico');
  deny(await confirm(winner,1),'reintento con asignación distinta');
  assert.deepEqual(reserveRows(winner),rows);checkStock(2);
  console.log('QA_FN06_P2_REPLAY_NO_DUPLICATE=PASS');
  report.stage='anulación con reserva activa';
  const annul=id=>call('/pedidos-venta/'+id+'/anular',{token,method:'POST',data:{motivo:'QA aislado, prueba de reversión'}});
  const reversal=await annul(winner);const stateAfter=orderState(winner);const after=snap();
  report.directReversal={status:reversal.status,orderState:stateAfter,stock:after,reservations:reserveRows(winner).map(x=>x[1])};
  console.log('QA_FN06_P2_DIRECT_REVERSAL '+JSON.stringify(report.directReversal));
  if(reversal.status===200){
    // Si acepta, ningún compromiso activo debe sobrevivir a la anulación.
    assert.equal(stateAfter,3);checkStock(0);
    assert.ok(reserveRows(winner).every(x=>x[1]!==1),'reserva activa huérfana');
  }else{
    deny(reversal,'bloqueo de anulación con reserva activa');assert.equal(stateAfter,2);checkStock(2);
    report.stage='liberación explícita y anulación posterior';
    const release=()=>call('/reservas-inventario/'+rid+'/liberar',{token,method:'POST',data:{motivo:'QA aislado, liberar compromiso'}});
    ok(await release(),'liberación explícita');checkStock(0);assert.equal(reserveRows(winner)[0][1],3);
    ok(await release(),'reintento liberación');checkStock(0);
    ok(await annul(winner),'anulación después de liberar');assert.equal(orderState(winner),3);checkStock(0);
  }
  deny(await annul(winner),'segundo intento de anular pedido terminado');
  assert.equal(orderState(winner),3);assert.equal(orderState(loser),1);assert.deepEqual(reserveRows(loser),[]);checkStock(0);
  console.log('QA_FN06_P2_REVERSAL_NO_RESIDUE=PASS');
  deny(badAssignment,'La asignación incompleta no debe responder 500');
  report.result='PASS';
}finally{
  await writeFile(process.env.RUNNER_TEMP+'/qa-fn06-p2-reserva-aislada.json',JSON.stringify(report,null,2)+'\n');
}
