using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class CampanaVitrinaConfiguration : IEntityTypeConfiguration<CampanaVitrina>
{
    public void Configure(EntityTypeBuilder<CampanaVitrina> b)
    {
        b.ToTable("CampanasVitrina", t=>{
            t.HasCheckConstraint("CK_CampanaVitrina_Tipo","Tipo BETWEEN 1 AND 6");
            t.HasCheckConstraint("CK_CampanaVitrina_Estado","Estado BETWEEN 1 AND 3");
            t.HasCheckConstraint("CK_CampanaVitrina_Modo","Modo BETWEEN 1 AND 2");
            t.HasCheckConstraint("CK_CampanaVitrina_Limites","Prioridad BETWEEN 1 AND 100 AND Limite BETWEEN 1 AND 50 AND Version>0");
            t.HasCheckConstraint("CK_CampanaVitrina_Vigencia","InicioUtc IS NULL OR FinUtc IS NULL OR InicioUtc<FinUtc");
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Id).ValueGeneratedOnAdd();
        b.HasAlternateKey(x=>new{x.EmpresaId,x.Id}).HasName("AK_CampanasVitrina_EmpresaId_Id");
        b.HasIndex(x=>new{x.EmpresaId,x.Estado,x.Prioridad,x.Id}).HasDatabaseName("IX_CampanasVitrina_EstadoOrden");
        b.Property(x=>x.Titulo).HasMaxLength(80).IsRequired();
        b.Property(x=>x.RankingDias).HasColumnType("int");
        b.Property(x=>x.RankingCanal).HasColumnType("int");
        b.Property(x=>x.RankingCriterio).HasColumnType("int");
        b.Property(x=>x.Version).IsConcurrencyToken();
        b.Property(x=>x.InicioUtc).HasColumnType("datetime(6)");
        b.Property(x=>x.FinUtc).HasColumnType("datetime(6)");
        b.Property(x=>x.ActualizadaUtc).HasColumnType("datetime(6)");
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_CampanasVitrina_Empresa");
        b.HasMany(x=>x.Productos).WithOne().HasForeignKey(x=>new{x.EmpresaId,x.CampanaId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.Id}).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_CampanaVitrinaProductos_Campana");
        b.HasMany(x=>x.Categorias).WithOne().HasForeignKey(x=>new{x.EmpresaId,x.CampanaId})
            .HasPrincipalKey(x=>new{x.EmpresaId,x.Id}).OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_CampanaVitrinaCategorias_Campana");
    }
}
public sealed class CampanaVitrinaProductoConfiguration : IEntityTypeConfiguration<CampanaVitrinaProducto>
{
    public void Configure(EntityTypeBuilder<CampanaVitrinaProducto> b)
    {
        b.ToTable("CampanaVitrinaProductos");
        b.HasKey(x=>new{x.EmpresaId,x.CampanaId,x.ProductoId});
        b.HasIndex(x=>new{x.EmpresaId,x.ProductoId}).HasDatabaseName("IX_CampanaVitrinaProductos_Producto");
        // FK compuesta de catálogo impuesta y verificada por el contrato físico QA;
        // sus columnas tenant son shadow nullable en el modelo ERP existente.
    }
}
public sealed class CampanaVitrinaCategoriaConfiguration : IEntityTypeConfiguration<CampanaVitrinaCategoria>
{
    public void Configure(EntityTypeBuilder<CampanaVitrinaCategoria> b)
    {
        b.ToTable("CampanaVitrinaCategorias");
        b.HasKey(x=>new{x.EmpresaId,x.CampanaId,x.CategoriaId});
        b.HasIndex(x=>new{x.EmpresaId,x.CategoriaId}).HasDatabaseName("IX_CampanaVitrinaCategorias_Categoria");
    }
}
