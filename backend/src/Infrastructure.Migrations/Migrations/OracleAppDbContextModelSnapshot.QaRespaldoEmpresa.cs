using Microsoft.EntityFrameworkCore;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaRespaldoEmpresa(ModelBuilder m)
    {
        m.Entity("Solqaryn.Domain.Entities.AgendaRespaldoEmpresa",b=>{
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<int>("DiaUtc").HasColumnType("int");
            b.Property<int>("HoraUtc").HasColumnType("int");
            b.Property<string>("Version").IsRequired().HasMaxLength(32).IsConcurrencyToken().HasColumnType("varchar(32)");
            b.HasKey("EmpresaId");b.ToTable("AgendasRespaldoEmpresa",t=>t.HasCheckConstraint("CK_AgendasRespaldoEmpresa_Horario","`DiaUtc` BETWEEN 0 AND 6 AND `HoraUtc` BETWEEN 0 AND 23"));
            b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany().HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
        m.Entity("Solqaryn.Domain.Entities.TrabajoRespaldoEmpresa",b=>{
            b.Property<string>("Id").HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<DateTime>("PeriodoUtc").HasColumnType("datetime(6)");
            b.Property<DateTime>("CreadoUtc").HasColumnType("datetime(6)");
            b.Property<int>("Estado").HasColumnType("int");
            b.Property<DateTime?>("InicioUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("FinalUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("ExpiraUtc").HasColumnType("datetime(6)");
            b.Property<DateTime?>("ArchivoEliminadoUtc").HasColumnType("datetime(6)");
            b.Property<string>("Lease").HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<DateTime?>("LeaseHastaUtc").HasColumnType("datetime(6)");
            b.Property<int>("Intentos").HasColumnType("int");
            b.Property<long?>("Bytes").HasColumnType("bigint");
            b.Property<string>("Sha256").HasMaxLength(64).HasColumnType("varchar(64)");
            b.Property<string>("CodigoError").HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<string>("ClaveVersion").HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<string>("Version").IsRequired().HasMaxLength(32).IsConcurrencyToken().HasColumnType("varchar(32)");
            b.HasKey("Id");b.HasIndex("EmpresaId","PeriodoUtc").IsUnique();b.HasIndex("Estado","CreadoUtc");b.HasIndex("EmpresaId","ExpiraUtc");
            b.ToTable("TrabajosRespaldoEmpresa",t=>{
                t.HasCheckConstraint("CK_TrabajosRespaldoEmpresa_Estado","`Estado` BETWEEN 1 AND 5 AND `Intentos` BETWEEN 0 AND 3");
                t.HasCheckConstraint("CK_TrabajosRespaldoEmpresa_Lease","(`Estado`=2 AND `Lease` IS NOT NULL AND `LeaseHastaUtc` IS NOT NULL) OR (`Estado`<>2 AND `Lease` IS NULL AND `LeaseHastaUtc` IS NULL)");
            });
            b.HasOne("Solqaryn.Domain.Entities.Empresa",null).WithMany().HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict).IsRequired();
        });
    }
}
