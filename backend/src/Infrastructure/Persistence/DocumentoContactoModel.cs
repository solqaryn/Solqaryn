using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Borrador GEO-04. Columnas aditivas en entidad propietaria, sin alterar documentos históricos.</summary>
public static class DocumentoContactoModel
{
    private static void Configurar<T>(EntityTypeBuilder<T> b,string tabla,bool tenant,bool unicoRaiz,string? legado)
        where T:class
    {
        b.Property<int?>("DocumentoTipoId");
        b.Property<int?>("DocumentoReglaId");
        b.Property<int?>("DocumentoVersionClave");
        b.Property<byte[]?>("DocumentoNonce").HasMaxLength(12).HasColumnType("varbinary(12)");
        b.Property<byte[]?>("DocumentoCifrado").HasMaxLength(50).HasColumnType("varbinary(50)");
        b.Property<byte[]?>("DocumentoTag").HasMaxLength(16).HasColumnType("varbinary(16)");
        b.Property<byte[]?>("DocumentoHuella").HasMaxLength(32).HasColumnType("varbinary(32)");
        b.HasOne<ReglaDocumentoPais>().WithMany()
            .HasForeignKey("DocumentoTipoId","DocumentoReglaId")
            .HasPrincipalKey(nameof(ReglaDocumentoPais.TipoDocumentoId),nameof(ReglaDocumentoPais.Id))
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName($"FK_{tabla}_Documento_Regla");
        b.HasIndex("DocumentoTipoId","DocumentoReglaId").HasDatabaseName($"IX_{tabla}_Documento_Regla");
        b.ToTable(tabla,t=>t.HasCheckConstraint($"CK_{tabla}_Documento_Protegido",
            "(DocumentoTipoId IS NULL AND DocumentoReglaId IS NULL AND DocumentoVersionClave IS NULL AND DocumentoNonce IS NULL AND DocumentoCifrado IS NULL AND DocumentoTag IS NULL AND DocumentoHuella IS NULL) OR "+
            "(DocumentoTipoId IS NOT NULL AND DocumentoReglaId IS NOT NULL AND DocumentoVersionClave IS NOT NULL AND DocumentoVersionClave > 0 "+
            "AND DocumentoNonce IS NOT NULL AND OCTET_LENGTH(DocumentoNonce)=12 AND DocumentoCifrado IS NOT NULL AND OCTET_LENGTH(DocumentoCifrado) BETWEEN 1 AND 50 "+
            "AND DocumentoTag IS NOT NULL AND OCTET_LENGTH(DocumentoTag)=16 AND DocumentoHuella IS NOT NULL AND OCTET_LENGTH(DocumentoHuella)=32"+
            (tenant?" AND EmpresaId IS NOT NULL AND EmpresaId>0":"")+(legado is null?"":$" AND {legado} IS NULL")+")"));
        if(tenant)b.HasIndex("EmpresaId","DocumentoTipoId","DocumentoHuella").IsUnique().HasDatabaseName($"UX_{tabla}_Documento_Tipado");
        else if(unicoRaiz)b.HasIndex("Id","DocumentoTipoId","DocumentoHuella").IsUnique().HasDatabaseName($"UX_{tabla}_Documento_Tipado");
    }
    public static void Configure(ModelBuilder model)
    {
        Configurar(model.Entity<Cliente>(),"Clientes",true,false,"IdentidadORTN");
        Configurar(model.Entity<Proveedor>(),"Proveedores",true,false,"Documento");
        Configurar(model.Entity<Empresa>(),"Empresas",false,true,"Rtn");
        Configurar(model.Entity<Usuario>(),"Usuarios",false,true,null);
        Configurar(model.Entity<EmpresaConfiguracion>(),"EmpresaConfiguraciones",false,true,"RTN");
    }
}
