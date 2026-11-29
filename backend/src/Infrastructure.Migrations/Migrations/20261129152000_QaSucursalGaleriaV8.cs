using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration(QaSucursalGaleriaSchema.MigrationId)]
public sealed class QaSucursalGaleriaV8 : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        m.CreateIndex("UX_Sucursales_EmpresaId_Id", "Sucursales", new[] { "EmpresaId", "Id" }, unique: true);
        m.Sql("""
            CREATE TABLE `SucursalesGalerias` (
              `EmpresaId` int NOT NULL,
              `SucursalId` int NOT NULL,
              `Version` varchar(32) NOT NULL,
              `ImagenesJson` longtext NOT NULL,
              `PendientesRetiroJson` longtext NOT NULL,
              PRIMARY KEY (`EmpresaId`, `SucursalId`),
              KEY `IX_SucursalesGalerias_SucursalId` (`SucursalId`),
              CONSTRAINT `FK_SucursalesGalerias_Empresas_EmpresaId` FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
              CONSTRAINT `FK_SucursalesGalerias_Sucursales_SucursalId` FOREIGN KEY (`SucursalId`) REFERENCES `Sucursales` (`Id`) ON DELETE RESTRICT,
              CONSTRAINT `FK_SucursalesGalerias_Owner` FOREIGN KEY (`EmpresaId`, `SucursalId`) REFERENCES `Sucursales` (`EmpresaId`, `Id`) ON DELETE RESTRICT ON UPDATE RESTRICT,
              CONSTRAINT `CK_SucursalesGalerias_Estado` CHECK (CHAR_LENGTH(`Version`) = 32 AND JSON_VALID(`ImagenesJson`) AND JSON_TYPE(`ImagenesJson`) = 'ARRAY' AND JSON_LENGTH(`ImagenesJson`) <= 5 AND JSON_VALID(`PendientesRetiroJson`) AND JSON_TYPE(`PendientesRetiroJson`) = 'ARRAY' AND JSON_LENGTH(`PendientesRetiroJson`) <= 50)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
            """);
    }

    protected override void Down(MigrationBuilder m) =>
        throw new NotSupportedException("Restore the verified backup. Do not discard branch gallery metadata or private object references.");
}
