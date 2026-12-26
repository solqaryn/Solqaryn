using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaTelefoniaInternacional(ModelBuilder model)
    {
        const string rule="Solqaryn.Domain.Entities.ReglaTelefonicaPais";
        model.Entity(rule,b=>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<int>("PrefijoId").HasColumnType("int");
            b.Property<int>("Version").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<DateTime>("FechaRegistroUtc").HasColumnType("datetime(6)");
            b.Property<bool>("Sellada").HasColumnType("tinyint(1)");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<int?>("ClaveActiva").HasColumnType("int");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("PaisId","PrefijoId","Version").IsUnique().HasDatabaseName("UX_ReglaTelefonica_Version");
            b.HasIndex("PaisId","PrefijoId","ClaveActiva").IsUnique().HasDatabaseName("UX_ReglaTelefonica_Activa");
            b.HasIndex("FuenteId").HasDatabaseName("IX_ReglaTelefonica_Fuente");
            b.ToTable("ReglasTelefonicasPais",t=>{
                t.HasCheckConstraint("CK_ReglaTelefonica_Version","Version > 0 AND Revision > 0");
                t.HasCheckConstraint("CK_ReglaTelefonica_Sello","Activa = 0 OR Sellada = 1");
                t.HasCheckConstraint("CK_ReglaTelefonica_Estado","(Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL)");
            });
        });
        model.Entity("Solqaryn.Domain.Entities.RangoTelefonicoNacional",b=>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("ReglaId").HasColumnType("int");
            b.Property<string>("PrefijoNacional").IsRequired().HasMaxLength(14).HasColumnType("varchar(14)");
            b.Property<int>("LongitudMin").HasColumnType("int");
            b.Property<int>("LongitudMax").HasColumnType("int");
            b.Property<string>("Troncal").IsRequired().HasMaxLength(5).HasColumnType("varchar(5)");
            b.HasKey("Id");
            b.HasIndex("ReglaId","PrefijoNacional","LongitudMin","LongitudMax","Troncal").IsUnique().HasDatabaseName("UX_RangoTelefonico_Regla");
            b.ToTable("RangosTelefonicosNacionales",t=>t.HasCheckConstraint("CK_RangoTelefonico_Longitud","LongitudMin > 0 AND LongitudMax >= LongitudMin AND LongitudMax <= 14 AND LENGTH(PrefijoNacional) <= LongitudMin"));
        });
        model.Entity(rule,b=>{
            b.HasOne("Solqaryn.Domain.Entities.PaisPrefijo",null).WithMany().HasForeignKey("PaisId","PrefijoId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ReglaTelefonica_PaisPrefijo");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ReglaTelefonica_Fuente");
        });
        model.Entity("Solqaryn.Domain.Entities.RangoTelefonicoNacional",b=>b.HasOne(rule,null).WithMany().HasForeignKey("ReglaId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_RangoTelefonico_Regla"));
        void Par(string entidad,string tabla,string campo)
        {
            var numero=campo+"E164";var regla=campo+"ReglaId";
            model.Entity("Solqaryn.Domain.Entities."+entidad,b=>{
                b.Property<string>(numero).HasMaxLength(16).HasColumnType("varchar(16)");
                b.Property<int?>(regla).HasColumnType("int");
                b.HasIndex(regla).HasDatabaseName($"IX_{tabla}_{regla}");
                b.HasOne(rule,null).WithMany().HasForeignKey(regla).OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_{regla}");
                b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_{campo}_Pareado",
                    $"({numero} IS NULL AND {regla} IS NULL) OR ({numero} IS NOT NULL AND {regla} IS NOT NULL)"));
            });
        }
        Par("Cliente","Clientes","Telefono");
        Par("Proveedor","Proveedores","Telefono");
        Par("Sucursal","Sucursales","Telefono");
        Par("Usuario","Usuarios","Telefono");
        Par("Empresa","Empresas","Telefono");
        Par("EmpresaConfiguracion","EmpresaConfiguraciones","Telefono");
        Par("EmpresaConfiguracion","EmpresaConfiguraciones","WhatsApp");
        Par("ConfigEmpresa","ConfigEmpresas","WhatsApp");
        Par("TiendaDireccionCliente","TiendaDireccionesCliente","Telefono");
        model.Entity("Solqaryn.Domain.Entities.Empresa",b=>{
            b.Property<bool>("TelefonoPublico").ValueGeneratedOnAdd().HasColumnType("tinyint(1)").HasDefaultValue(false);
            b.ToTable("Empresas",t=>t.HasCheckConstraint("CK_Empresas_Telefono_Publico","TelefonoPublico = 0 OR TelefonoE164 IS NOT NULL"));
        });
        model.Entity("Solqaryn.Domain.Entities.ConfiguracionWhatsAppEmpresa",b=>{
            b.Property<int?>("TelefonoReglaId").HasColumnType("int");
            b.HasIndex("TelefonoReglaId").HasDatabaseName("IX_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId");
            b.HasOne(rule,null).WithMany().HasForeignKey("TelefonoReglaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ConfiguracionesWhatsAppEmpresa_TelefonoReglaId");
        });
    }
}
