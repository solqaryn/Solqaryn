using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261128211500_QaFacturaPagoIdempotenciaV7")]
public sealed class QaFacturaPagoIdempotenciaV7 : Migration
{
    protected override void Up(MigrationBuilder m) =>
        m.Sql("ALTER TABLE `FacturaPagos` ADD COLUMN `ClaveIdempotenciaHash` varchar(64) NULL, ADD COLUMN `HuellaSolicitud` varchar(64) NULL, ADD UNIQUE INDEX `UX_FacturaPagos_Factura_ClaveIdempotencia` (`FacturaId`, `ClaveIdempotenciaHash`), ADD CONSTRAINT `CK_FacturaPagos_Idempotencia_Atomica` CHECK (((`ClaveIdempotenciaHash` IS NULL AND `HuellaSolicitud` IS NULL) OR (`ClaveIdempotenciaHash` IS NOT NULL AND `HuellaSolicitud` IS NOT NULL AND CHAR_LENGTH(`ClaveIdempotenciaHash`) = 64 AND CHAR_LENGTH(`HuellaSolicitud`) = 64)))");

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Use the verified backup; do not discard payment idempotency history.");
}
