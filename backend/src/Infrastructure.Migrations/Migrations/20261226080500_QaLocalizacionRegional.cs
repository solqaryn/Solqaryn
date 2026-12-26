using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
[DbContext(typeof(AppDbContext))]
[Migration("20261226080500_QaLocalizacionRegional")]
public sealed class QaLocalizacionRegional:Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach(var t in QaLocalizacionRegionalPhysicalContract.Tablas)
            m.Sql($"""
                ALTER TABLE `{t}` ADD COLUMN PaisLocalizacionId int NULL, ADD COLUMN IdiomaLocalizacionId int NULL, ADD COLUMN ZonaHorariaLocalizacionId int NULL,
                ADD INDEX IX_{t}_LocIdioma(PaisLocalizacionId,IdiomaLocalizacionId),
                ADD INDEX IX_{t}_LocZona(PaisLocalizacionId,ZonaHorariaLocalizacionId),
                ADD CONSTRAINT FK_{t}_LocIdioma FOREIGN KEY(PaisLocalizacionId,IdiomaLocalizacionId) REFERENCES PaisIdiomas(PaisId,IdiomaId) ON DELETE RESTRICT,
                ADD CONSTRAINT FK_{t}_LocZona FOREIGN KEY(PaisLocalizacionId,ZonaHorariaLocalizacionId) REFERENCES PaisZonasHorarias(PaisId,ZonaHorariaId) ON DELETE RESTRICT,
                ADD CONSTRAINT CK_{t}_LocForma CHECK({QaLocalizacionRegionalPhysicalContract.Forma})
                """,suppressTransaction:true);
        foreach(var t in QaLocalizacionRegionalPhysicalContract.Triggers())m.Sql(t.Sql,suppressTransaction:true);
    }
    protected override void Down(MigrationBuilder m)
    {
        m.Sql("CREATE TEMPORARY TABLE GEO08RollbackGuard (Cantidad bigint NOT NULL CHECK(Cantidad=0))",suppressTransaction:true);
        foreach(var t in QaLocalizacionRegionalPhysicalContract.Tablas)m.Sql($"INSERT INTO GEO08RollbackGuard SELECT COUNT(*) FROM `{t}` WHERE PaisLocalizacionId IS NOT NULL",suppressTransaction:true);
        m.Sql("DROP TEMPORARY TABLE GEO08RollbackGuard",suppressTransaction:true);
        foreach(var t in QaLocalizacionRegionalPhysicalContract.Triggers().Reverse())m.Sql($"DROP TRIGGER `{t.Nombre}`",suppressTransaction:true);
        foreach(var t in QaLocalizacionRegionalPhysicalContract.Tablas.Reverse())
            m.Sql($"ALTER TABLE `{t}` DROP FOREIGN KEY FK_{t}_LocIdioma, DROP FOREIGN KEY FK_{t}_LocZona, DROP CHECK CK_{t}_LocForma, DROP INDEX IX_{t}_LocIdioma, DROP INDEX IX_{t}_LocZona, DROP COLUMN PaisLocalizacionId, DROP COLUMN IdiomaLocalizacionId, DROP COLUMN ZonaHorariaLocalizacionId",suppressTransaction:true);
    }
}
