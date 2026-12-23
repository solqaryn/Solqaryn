using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaStorefrontCuentaTenant(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.TiendaCuentaCliente", b =>
        {
            b.Property<int>("EmpresaId").HasColumnType("int");
            var legacy=b.Metadata.GetIndexes().Single(x=>x.Properties.Count==1&&x.Properties[0].Name=="CorreoNormalizado");
            b.Metadata.RemoveIndex(legacy.Properties);
            b.HasIndex("EmpresaId","CorreoNormalizado").IsUnique().HasDatabaseName("UX_TiendaCuentasCliente_Empresa_Correo");
            b.HasIndex("EmpresaId","ClienteId").HasDatabaseName("IX_TiendaCuentasCliente_Empresa_Cliente");
            b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany()
                .HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).IsRequired()
                .HasConstraintName("FK_TiendaCuentasCliente_Empresas_EmpresaId");
        });
    }
}
