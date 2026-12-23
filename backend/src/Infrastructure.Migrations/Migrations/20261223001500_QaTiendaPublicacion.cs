using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261223001500_QaTiendaPublicacion")]
public sealed class QaTiendaPublicacion : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        migrationBuilder.CreateTable("TiendasPublicadas", table => new
        {
            EmpresaId = table.Column<int>(type: "int", nullable: false),
            Slug = table.Column<string>(type: "varchar(63)", maxLength: 63, nullable: false),
            Publicada = table.Column<bool>(type: "tinyint(1)", nullable: false),
            SubdominioHabilitado = table.Column<bool>(type: "tinyint(1)", nullable: false),
            DominioPropio = table.Column<string>(type: "varchar(253)", maxLength: 253, nullable: true),
            DesafioDns = table.Column<string>(type: "varchar(64)", maxLength: 64, nullable: true),
            DominioVerificadoUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
            DominioValidoHastaUtc = table.Column<DateTime>(type: "datetime(6)", nullable: true),
            Principal = table.Column<string>(type: "varchar(12)", maxLength: 12, nullable: false),
            Version = table.Column<string>(type: "varchar(32)", maxLength: 32, nullable: false),
        }, constraints: table =>
        {
            table.PrimaryKey("PK_TiendasPublicadas", x => x.EmpresaId);
            table.ForeignKey("FK_TiendasPublicadas_Empresas_EmpresaId",
                x => x.EmpresaId, "Empresas", "Id", onDelete: ReferentialAction.Restrict);
        });
        migrationBuilder.CreateIndex("UX_TiendasPublicadas_Slug", "TiendasPublicadas", "Slug", unique: true);
        migrationBuilder.CreateIndex("UX_TiendasPublicadas_Dominio", "TiendasPublicadas", "DominioPropio", unique: true);
    }

    protected override void Down(MigrationBuilder migrationBuilder) => migrationBuilder.DropTable("TiendasPublicadas");
}
