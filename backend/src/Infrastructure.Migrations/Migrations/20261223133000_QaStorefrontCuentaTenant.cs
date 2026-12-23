using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261223133000_QaStorefrontCuentaTenant")]
public sealed class QaStorefrontCuentaTenant : Migration
{
    protected override void Up(MigrationBuilder migrationBuilder)
    {
        // No default or inferred owner: the existing Cliente is authoritative.
        migrationBuilder.AddColumn<int>("EmpresaId","TiendaCuentasCliente",type:"int",nullable:true);
        migrationBuilder.Sql("""
            UPDATE TiendaCuentasCliente a
            INNER JOIN Clientes c ON c.Id = a.ClienteId
            SET a.EmpresaId = c.EmpresaId
            WHERE c.EmpresaId IS NOT NULL;
            """);
        // An unowned/orphaned historical account aborts here; the old global
        // uniqueness is still present and no account is deleted or reassigned.
        migrationBuilder.AlterColumn<int>("EmpresaId","TiendaCuentasCliente",type:"int",nullable:false,oldClrType:typeof(int),oldType:"int",oldNullable:true);
        migrationBuilder.CreateIndex("UX_TiendaCuentasCliente_Empresa_Correo","TiendaCuentasCliente",new[]{"EmpresaId","CorreoNormalizado"},unique:true);
        migrationBuilder.CreateIndex("IX_TiendaCuentasCliente_Empresa_Cliente","TiendaCuentasCliente",new[]{"EmpresaId","ClienteId"});
        migrationBuilder.AddForeignKey("FK_TiendaCuentasCliente_Empresas_EmpresaId","TiendaCuentasCliente","EmpresaId","Empresas",principalColumn:"Id",onDelete:ReferentialAction.Restrict);
        // Physical tenant edge shares the existing QA ownership unique key on
        // Clientes(EmpresaId,Id). It precludes cross-company account attachment
        // even outside the API, while historical unowned Clientes stay intact.
        migrationBuilder.AddForeignKey("FK_TiendaCuentasCliente_Cliente_Empresa","TiendaCuentasCliente",new[]{"EmpresaId","ClienteId"},
            "Clientes",principalColumns:new[]{"EmpresaId","Id"},onDelete:ReferentialAction.Restrict);
        migrationBuilder.DropIndex("UX_TiendaCuentasCliente_Correo","TiendaCuentasCliente");
    }

    protected override void Down(MigrationBuilder migrationBuilder)
    {
        // Restore old global uniqueness FIRST. If distinct tenants now have
        // accounts with the same email, rollback intentionally fails intact.
        migrationBuilder.CreateIndex("UX_TiendaCuentasCliente_Correo","TiendaCuentasCliente","CorreoNormalizado",unique:true);
        migrationBuilder.DropForeignKey("FK_TiendaCuentasCliente_Cliente_Empresa","TiendaCuentasCliente");
        migrationBuilder.DropForeignKey("FK_TiendaCuentasCliente_Empresas_EmpresaId","TiendaCuentasCliente");
        migrationBuilder.DropIndex("UX_TiendaCuentasCliente_Empresa_Correo","TiendaCuentasCliente");
        migrationBuilder.DropIndex("IX_TiendaCuentasCliente_Empresa_Cliente","TiendaCuentasCliente");
        migrationBuilder.DropColumn("EmpresaId","TiendaCuentasCliente");
    }
}
