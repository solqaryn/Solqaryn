using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Persistence;
public static class QaPoliticasIntentosPhysicalContract
{
 public const string MigrationId="20261226164500_QaPoliticasIntentos";
 private static async Task VerificarFisicoAsync(AppDbContext db,CancellationToken ct)
 {
  string[] tablas=["PoliticasIntentosGlobales","PoliticasIntentosEmpresa","UsuarioEstadoIntentos","CuentaClienteEstadoIntentos"];
  string[] esperadas=["PoliticasIntentosGlobales:Proposito:int:NO","PoliticasIntentosGlobales:Umbral:int:NO","PoliticasIntentosGlobales:VentanaSegundos:int:NO","PoliticasIntentosGlobales:BloqueoBaseSegundos:int:NO","PoliticasIntentosGlobales:BloqueoMaximoSegundos:int:NO","PoliticasIntentosGlobales:Revision:bigint:NO","PoliticasIntentosGlobales:ActualizadaUtc:datetime(6):NO","PoliticasIntentosEmpresa:EmpresaId:int:NO","PoliticasIntentosEmpresa:Proposito:int:NO","PoliticasIntentosEmpresa:Umbral:int:NO","PoliticasIntentosEmpresa:VentanaSegundos:int:NO","PoliticasIntentosEmpresa:BloqueoBaseSegundos:int:NO","PoliticasIntentosEmpresa:BloqueoMaximoSegundos:int:NO","PoliticasIntentosEmpresa:Revision:bigint:NO","PoliticasIntentosEmpresa:ActualizadaUtc:datetime(6):NO","PoliticasIntentosEmpresa:RevisionGlobal:bigint:NO","UsuarioEstadoIntentos:UsuarioId:int:NO","UsuarioEstadoIntentos:Proposito:int:NO","UsuarioEstadoIntentos:Fallos:int:NO","UsuarioEstadoIntentos:InicioVentanaUtc:datetime(6):YES","UsuarioEstadoIntentos:BloqueadoHastaUtc:datetime(6):YES","UsuarioEstadoIntentos:Ciclos:int:NO","UsuarioEstadoIntentos:RevisionGlobal:bigint:NO","UsuarioEstadoIntentos:Revision:bigint:NO","CuentaClienteEstadoIntentos:EmpresaId:int:NO","CuentaClienteEstadoIntentos:CuentaClienteId:int:NO","CuentaClienteEstadoIntentos:Proposito:int:NO","CuentaClienteEstadoIntentos:Fallos:int:NO","CuentaClienteEstadoIntentos:InicioVentanaUtc:datetime(6):YES","CuentaClienteEstadoIntentos:BloqueadoHastaUtc:datetime(6):YES","CuentaClienteEstadoIntentos:Ciclos:int:NO","CuentaClienteEstadoIntentos:RevisionGlobal:bigint:NO","CuentaClienteEstadoIntentos:Revision:bigint:NO","CuentaClienteEstadoIntentos:RevisionEmpresa:bigint:YES"];
  var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME,':',COLUMN_TYPE,':',IS_NULLABLE) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()").ToListAsync(ct);
  if(!columnas.Where(x=>tablas.Contains(x.Split(':')[0],StringComparer.Ordinal)).ToHashSet(StringComparer.Ordinal).SetEquals(esperadas))throw new InvalidOperationException("AUTH-02: columnas incorrectas.");
  var fks=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(k.TABLE_NAME,':',k.CONSTRAINT_NAME,':',GROUP_CONCAT(k.COLUMN_NAME ORDER BY k.ORDINAL_POSITION),'->',k.REFERENCED_TABLE_NAME,':',GROUP_CONCAT(k.REFERENCED_COLUMN_NAME ORDER BY k.ORDINAL_POSITION),':',r.DELETE_RULE) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE k JOIN INFORMATION_SCHEMA.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=DATABASE() GROUP BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.REFERENCED_TABLE_NAME,r.DELETE_RULE").ToListAsync(ct);
  string[] fk=["PoliticasIntentosEmpresa:FK_PolIntentos_Empresa:EmpresaId->Empresas:Id:RESTRICT","PoliticasIntentosEmpresa:FK_PolIntentos_PoliticaGlobal:Proposito->PoliticasIntentosGlobales:Proposito:RESTRICT","UsuarioEstadoIntentos:FK_UIntentos_Usuario:UsuarioId->Usuarios:Id:RESTRICT","UsuarioEstadoIntentos:FK_UIntentos_Proposito:Proposito->PoliticasIntentosGlobales:Proposito:RESTRICT","CuentaClienteEstadoIntentos:FK_CIntentos_EmpresaCuenta:EmpresaId,CuentaClienteId->TiendaCuentasCliente:EmpresaId,Id:RESTRICT","CuentaClienteEstadoIntentos:FK_CIntentos_Proposito:Proposito->PoliticasIntentosGlobales:Proposito:RESTRICT"];
  if(!fk.All(x=>fks.Contains(x,StringComparer.Ordinal)||fks.Contains(x.Replace(":RESTRICT",":NO ACTION"),StringComparer.Ordinal)))throw new InvalidOperationException("AUTH-02: referencias incorrectas.");
  var ix=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',INDEX_NAME,':',GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX),':',NON_UNIQUE) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE() GROUP BY TABLE_NAME,INDEX_NAME,NON_UNIQUE").ToListAsync(ct);
  string[] indices=["PoliticasIntentosGlobales:PRIMARY:Proposito:0","PoliticasIntentosEmpresa:PRIMARY:EmpresaId,Proposito:0","PoliticasIntentosEmpresa:IX_PolIntentos_Proposito:Proposito:1","UsuarioEstadoIntentos:PRIMARY:UsuarioId,Proposito:0","UsuarioEstadoIntentos:IX_UIntentos_Proposito:Proposito:1","CuentaClienteEstadoIntentos:PRIMARY:EmpresaId,CuentaClienteId,Proposito:0","CuentaClienteEstadoIntentos:IX_CIntentos_Proposito:Proposito:1"];
  if(!indices.All(x=>ix.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("AUTH-02: claves e índices incorrectos.");
  var checks=await db.Database.SqlQueryRaw<string>("SELECT CONSTRAINT_NAME AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'").ToListAsync(ct);
  string[] requeridos=["CK_PoliticasIntentosGlobales_Valores","CK_PoliticasIntentosEmpresa_Valores","CK_UsuarioEstadoIntentos_Valores","CK_UsuarioEstadoIntentos_Ventana","CK_CuentaClienteEstadoIntentos_Valores","CK_CuentaClienteEstadoIntentos_Ventana"];
  if(!requeridos.All(x=>checks.Contains(x,StringComparer.Ordinal)))throw new InvalidOperationException("AUTH-02: restricciones incompletas.");
 }
 public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
 {
  await VerificarFisicoAsync(db,ct);
  var n=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM PoliticasIntentosGlobales").SingleAsync(ct);
  if(n!=4)throw new InvalidOperationException("AUTH-02: faltan políticas globales obligatorias.");
 }
 public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct)
 {
  var n=await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)+(SELECT COUNT(*) FROM PoliticasIntentosGlobales)+(SELECT COUNT(*) FROM PoliticasIntentosEmpresa)+(SELECT COUNT(*) FROM UsuarioEstadoIntentos)+(SELECT COUNT(*) FROM CuentaClienteEstadoIntentos)) AS Value").SingleAsync(ct);
  if(n!=0||(await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId))throw new InvalidOperationException("AUTH-02: adopción sólo en esquema nuevo y vacío.");
  await VerificarFisicoAsync(db,ct);
  await db.Database.ExecuteSqlRawAsync("INSERT INTO PoliticasIntentosGlobales(Proposito,Umbral,VentanaSegundos,BloqueoBaseSegundos,BloqueoMaximoSegundos,Revision,ActualizadaUtc) VALUES (1,5,600,120,3600,1,UTC_TIMESTAMP(6)),(2,5,600,120,3600,1,UTC_TIMESTAMP(6)),(3,5,600,120,3600,1,UTC_TIMESTAMP(6)),(4,5,600,120,3600,1,UTC_TIMESTAMP(6))",ct);
  await VerificarAsync(db,ct);
  await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
 }
}
