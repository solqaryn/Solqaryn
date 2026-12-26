using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Tests;
// Sólo reconstrucción de esquema desechable AUTH01/02 para preservar evidencia histórica.
internal static class QaAuth03ReconstruccionDesechable
{
 internal static async Task RetirarAsync(AppDbContext db,CancellationToken ct)
 {
  var nombre=db.Database.GetDbConnection().Database;
  if(!(nombre.StartsWith("test_qa_auth01_",StringComparison.Ordinal)||nombre.StartsWith("test_qa_auth02_",StringComparison.Ordinal)||nombre.StartsWith("test_qa_auth03_",StringComparison.Ordinal)))
      throw new InvalidOperationException("Reconstrucción requiere MySQL desechable AUTH.");
  foreach(var sql in new[]{
      "DROP TABLE CuentaClienteRecuperacionSesiones","DROP TABLE UsuarioRecuperacionSesiones",
      "DROP TABLE CuentaClienteRecuperacionOutbox","DROP TABLE UsuarioRecuperacionOutbox",
      "DROP TABLE CuentaClienteRecuperacionDesafios","DROP TABLE UsuarioRecuperacionDesafios",
      "ALTER TABLE CuentaClienteContactosRecuperacion DROP INDEX AK_CContacto_Cuenta",
      "ALTER TABLE UsuarioContactosRecuperacion DROP INDEX AK_UContacto_Usuario",
      "ALTER TABLE TiendaCuentasCliente DROP CHECK CK_TiendaCuentasCliente_VersionCredencial",
      "ALTER TABLE TiendaCuentasCliente DROP COLUMN VersionCredencial",
      "ALTER TABLE RegistrosAuditoria DROP CHECK CK_RegistrosAuditoria_OrigenAutorizacion",
      "ALTER TABLE RegistrosAuditoria ADD CONSTRAINT CK_RegistrosAuditoria_OrigenAutorizacion CHECK(OrigenAutorizacion IS NULL OR OrigenAutorizacion IN (1,2,3,4))"})
      await db.Database.ExecuteSqlRawAsync(sql,ct);
  await db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM __EFMigrationsHistory WHERE MigrationId={QaMotorRecuperacionPhysicalContract.MigrationId}",ct);
 }
}
