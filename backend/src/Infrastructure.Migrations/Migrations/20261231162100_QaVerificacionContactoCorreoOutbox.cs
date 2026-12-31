using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261231162100_QaVerificacionContactoCorreoOutbox")]
public sealed class QaVerificacionContactoCorreoOutbox:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.Sql("ALTER TABLE UsuarioDesafiosContacto ADD CONSTRAINT AK_UDesafioContacto_Dueno UNIQUE(UsuarioId,Id)",suppressTransaction:true);
        m.Sql("ALTER TABLE CuentaClienteDesafiosContacto ADD CONSTRAINT AK_CDesafioContacto_Dueno UNIQUE(EmpresaId,CuentaClienteId,Id)",suppressTransaction:true);
        m.Sql("""
CREATE TABLE VerificacionContactoCorreoOutbox (
 DesafioId char(36) NOT NULL, UsuarioId int NULL, EmpresaId int NULL, CuentaClienteId int NULL,
 Estado int NOT NULL, Intentos int NOT NULL, Revision bigint NOT NULL,
 LeaseId char(36) NULL, LeaseHastaUtc datetime(6) NULL, NoAntesUtc datetime(6) NOT NULL,
 ExpiraUtc datetime(6) NOT NULL, CerradoUtc datetime(6) NULL, ClaveVersion int NULL,
 Nonce binary(12) NULL, Cifrado varbinary(6) NULL, Tag binary(16) NULL,
 PRIMARY KEY(DesafioId),
 INDEX IX_VCCOutbox_Usuario(UsuarioId,DesafioId),
 INDEX IX_VCCOutbox_Cliente(EmpresaId,CuentaClienteId,DesafioId),
 INDEX IX_VCCOutbox_Elegible(Estado,NoAntesUtc,ExpiraUtc),
 INDEX IX_VCCOutbox_Lease(Estado,LeaseHastaUtc),
 CONSTRAINT FK_VCCOutbox_UsuarioDesafio FOREIGN KEY(UsuarioId,DesafioId) REFERENCES UsuarioDesafiosContacto(UsuarioId,Id) ON DELETE CASCADE,
 CONSTRAINT FK_VCCOutbox_ClienteDesafio FOREIGN KEY(EmpresaId,CuentaClienteId,DesafioId) REFERENCES CuentaClienteDesafiosContacto(EmpresaId,CuentaClienteId,Id) ON DELETE CASCADE,
 CONSTRAINT CK_VerificacionContactoCorreoOutbox_Datos CHECK(Revision>0 AND Intentos BETWEEN 0 AND 10 AND NoAntesUtc<=ExpiraUtc),
 CONSTRAINT CK_VerificacionContactoCorreoOutbox_Estado CHECK((Estado IN (1,2) AND CerradoUtc IS NULL AND ClaveVersion IS NOT NULL AND ClaveVersion>0 AND Nonce IS NOT NULL AND Cifrado IS NOT NULL AND LENGTH(Cifrado) IN (6,64) AND Tag IS NOT NULL AND ((Estado=1 AND LeaseId IS NULL AND LeaseHastaUtc IS NULL) OR (Estado=2 AND LeaseId IS NOT NULL AND LeaseHastaUtc IS NOT NULL))) OR (Estado BETWEEN 3 AND 5 AND CerradoUtc IS NOT NULL AND ClaveVersion IS NULL AND Nonce IS NULL AND Cifrado IS NULL AND Tag IS NULL AND LeaseId IS NULL AND LeaseHastaUtc IS NULL)),
 CONSTRAINT CK_VCCOutbox_Propietario CHECK((UsuarioId IS NOT NULL AND UsuarioId>0 AND EmpresaId IS NULL AND CuentaClienteId IS NULL) OR (UsuarioId IS NULL AND EmpresaId IS NOT NULL AND EmpresaId>0 AND CuentaClienteId IS NOT NULL AND CuentaClienteId>0)),
 CONSTRAINT CK_VCCOutbox_Codigo CHECK(Cifrado IS NULL OR LENGTH(Cifrado)=6)
) CHARACTER SET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci
""",suppressTransaction:true);
    }
    // Reversión sólo con drenaje acreditado del outbox, en QA autorizado.
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("DROP TABLE VerificacionContactoCorreoOutbox",suppressTransaction:true);
        m.Sql("ALTER TABLE CuentaClienteDesafiosContacto DROP INDEX AK_CDesafioContacto_Dueno",suppressTransaction:true);
        m.Sql("ALTER TABLE UsuarioDesafiosContacto DROP INDEX AK_UDesafioContacto_Dueno",suppressTransaction:true);
    }
}
