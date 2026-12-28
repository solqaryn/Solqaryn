using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaTemaCalendario(ModelBuilder m)
    {
        m.Entity("Solqaryn.Domain.Entities.TemaCalendario", b =>
        {
            b.Property<int>("Id").HasColumnType("int").ValueGeneratedNever();
            b.Property<int?>("EmpresaId").HasColumnType("int");
            b.Property<long>("Version").HasColumnType("bigint").IsConcurrencyToken();
            b.Property<string>("ProgramacionesJson").HasColumnType("longtext").IsRequired();
            b.Property<string>("HistorialJson").HasColumnType("longtext").IsRequired();
            b.Property<DateTime>("ActualizadaUtc").HasColumnType("datetime(6)");
            b.HasKey("Id");
            b.HasIndex("EmpresaId").HasDatabaseName("IX_TemaCalendarios_EmpresaId");
            b.ToTable("TemaCalendarios", t =>
            {
                t.HasCheckConstraint("CK_TemaCalendarios_Dueno","(Id=0 AND EmpresaId IS NULL) OR (Id>0 AND EmpresaId IS NOT NULL AND Id=EmpresaId)");
                t.HasCheckConstraint("CK_TemaCalendarios_Version","Version>0");
            });
            b.HasOne("Solqaryn.Domain.Entities.Empresa", null).WithMany()
                .HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_TemaCalendarios_Empresa");
        });
    }
}
