using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaDocumentosPais(ModelBuilder model)
    {
        const string tipo="Solqaryn.Domain.Entities.TipoDocumentoPais";
        const string regla="Solqaryn.Domain.Entities.ReglaDocumentoPais";
        model.Entity(tipo,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("PaisId").HasColumnType("int");
            b.Property<string>("Codigo").IsRequired().HasMaxLength(32).HasColumnType("varchar(32)");
            b.Property<string>("Nombre").IsRequired().HasMaxLength(150).HasColumnType("varchar(150)");
            b.Property<bool>("Fiscal").HasColumnType("tinyint(1)");
            b.Property<bool>("Personal").HasColumnType("tinyint(1)");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.HasKey("Id");
            b.HasIndex("PaisId","Codigo").IsUnique().HasDatabaseName("UX_TipoDocumento_PaisCodigo");
            b.HasIndex("FuenteId").HasDatabaseName("IX_TipoDocumento_Fuente");
            b.ToTable("TiposDocumentoPais",t=>t.HasCheckConstraint("CK_TipoDocumento_Categoria","Fiscal = 1 OR Personal = 1"));
        });
        model.Entity(regla,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("TipoDocumentoId").HasColumnType("int");
            b.Property<int>("Version").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<string>("MascaraCanonica").IsRequired().HasMaxLength(50).HasColumnType("varchar(50)");
            b.Property<string>("Separadores").IsRequired().HasMaxLength(3).HasColumnType("varchar(3)");
            b.Property<int>("LongitudMin").HasColumnType("int");
            b.Property<int>("LongitudMax").HasColumnType("int");
            b.Property<string>("AlgoritmoChecksum").HasMaxLength(40).HasColumnType("varchar(40)");
            b.Property<bool>("ObligatorioEnTramiteFiscal").HasColumnType("tinyint(1)");
            b.Property<DateTime>("FechaRegistroUtc").HasColumnType("datetime(6)");
            b.Property<bool>("Activa").HasColumnType("tinyint(1)");
            b.Property<int?>("ClaveActiva").HasColumnType("int");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasAlternateKey("TipoDocumentoId","Id").HasName("AK_ReglaDocumento_TipoId");
            b.HasIndex("TipoDocumentoId","Version").IsUnique().HasDatabaseName("UX_ReglaDocumento_Version");
            b.HasIndex("TipoDocumentoId","ClaveActiva").IsUnique().HasDatabaseName("UX_ReglaDocumento_Activa");
            b.HasIndex("FuenteId").HasDatabaseName("IX_ReglaDocumento_Fuente");
            b.ToTable("ReglasDocumentoPais",t=>{
                t.HasCheckConstraint("CK_ReglaDocumento_Version","Version > 0 AND Revision > 0");
                t.HasCheckConstraint("CK_ReglaDocumento_Longitud","LongitudMin BETWEEN 1 AND 50 AND LongitudMax BETWEEN LongitudMin AND 50");
                t.HasCheckConstraint("CK_ReglaDocumento_Estado","(Activa = 1 AND ClaveActiva IS NOT NULL AND ClaveActiva = 1) OR (Activa = 0 AND ClaveActiva IS NULL)");
            });
        });
        model.Entity(tipo,b=>{
            b.HasOne("Solqaryn.Domain.Entities.Pais",null).WithMany().HasForeignKey("PaisId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_TipoDocumento_Pais");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_TipoDocumento_Fuente");
        });
        model.Entity(regla,b=>{
            b.HasOne(tipo,null).WithMany().HasForeignKey("TipoDocumentoId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ReglaDocumento_Tipo");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ReglaDocumento_Fuente");
        });
        void Agregar(string entidad,string tabla,bool tenant,string? legado)
        {
            model.Entity("Solqaryn.Domain.Entities."+entidad,b=>{
                b.Property<int?>("DocumentoTipoId").HasColumnType("int");
                b.Property<int?>("DocumentoReglaId").HasColumnType("int");
                b.Property<int?>("DocumentoVersionClave").HasColumnType("int");
                b.Property<byte[]>("DocumentoNonce").HasMaxLength(12).HasColumnType("varbinary(12)");
                b.Property<byte[]>("DocumentoCifrado").HasMaxLength(50).HasColumnType("varbinary(50)");
                b.Property<byte[]>("DocumentoTag").HasMaxLength(16).HasColumnType("varbinary(16)");
                b.Property<byte[]>("DocumentoHuella").HasMaxLength(32).HasColumnType("varbinary(32)");
                b.HasOne(regla,null).WithMany().HasForeignKey("DocumentoTipoId","DocumentoReglaId")
                    .HasPrincipalKey("TipoDocumentoId","Id").OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_Documento_Regla");
                b.HasIndex("DocumentoTipoId","DocumentoReglaId").HasDatabaseName($"IX_{tabla}_Documento_Regla");
                b.HasIndex(tenant?"EmpresaId":"Id","DocumentoTipoId","DocumentoHuella").IsUnique().HasDatabaseName($"UX_{tabla}_Documento_Tipado");
                b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_Documento_Protegido",
                    "(DocumentoTipoId IS NULL AND DocumentoReglaId IS NULL AND DocumentoVersionClave IS NULL AND DocumentoNonce IS NULL AND DocumentoCifrado IS NULL AND DocumentoTag IS NULL AND DocumentoHuella IS NULL) OR "+
                    "(DocumentoTipoId IS NOT NULL AND DocumentoReglaId IS NOT NULL AND DocumentoVersionClave IS NOT NULL AND DocumentoVersionClave > 0 "+
                    "AND DocumentoNonce IS NOT NULL AND OCTET_LENGTH(DocumentoNonce)=12 AND DocumentoCifrado IS NOT NULL AND OCTET_LENGTH(DocumentoCifrado) BETWEEN 1 AND 50 "+
                    "AND DocumentoTag IS NOT NULL AND OCTET_LENGTH(DocumentoTag)=16 AND DocumentoHuella IS NOT NULL AND OCTET_LENGTH(DocumentoHuella)=32"+
                    (tenant?" AND EmpresaId IS NOT NULL AND EmpresaId>0":"")+(legado is null?"":$" AND {legado} IS NULL")+")"));
            });
        }
        Agregar("Cliente","Clientes",true,"IdentidadORTN");
        Agregar("Proveedor","Proveedores",true,"Documento");
        Agregar("Empresa","Empresas",false,"Rtn");
        Agregar("Usuario","Usuarios",false,null);
        Agregar("EmpresaConfiguracion","EmpresaConfiguraciones",false,"RTN");
    }
}
