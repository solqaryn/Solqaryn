using Solqaryn.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public class CotizacionDetalleConfiguration : IEntityTypeConfiguration<CotizacionDetalle>
{
    public void Configure(EntityTypeBuilder<CotizacionDetalle> builder)
    {
        builder.ToTable("CotizacionDetalles", table =>
        {
            table.HasCheckConstraint("CK_CotizacionDetalles_Cantidad_Positiva", "`Cantidad` > 0");
            table.HasCheckConstraint("CK_CotizacionDetalles_PrecioUnitario_NoNegativo", "`PrecioUnitario` >= 0");
        });

        builder.HasOne<Empresa>().WithMany().HasForeignKey(x => x.EmpresaId)
            .OnDelete(DeleteBehavior.Restrict)
            .HasConstraintName("FK_CotizacionDetalles_Empresas_EmpresaId");
        builder.HasIndex(x => new { x.EmpresaId, x.CotizacionId })
            .HasDatabaseName("IX_CotizacionDetalles_Empresa_CotizacionId");
        builder.HasIndex(x => new { x.EmpresaId, x.ProductoId })
            .HasDatabaseName("IX_CotizacionDetalles_Empresa_ProductoId");
        builder.HasIndex(x => new { x.EmpresaId, x.ProductoVarianteId })
            .HasDatabaseName("IX_CotizacionDetalles_Empresa_ProductoVarianteId");

        builder.Property(d => d.Cantidad).HasPrecision(18, 4);
        builder.Property(d => d.PrecioUnitario).HasPrecision(18, 4);
        builder.Property(d => d.TipoInventarioSnapshot).HasConversion<int>().HasColumnType("int");
        builder.Property(d => d.ProductoSkuSnapshot).HasMaxLength(80);
        builder.Property(d => d.ProductoNombreSnapshot).HasMaxLength(150);
        builder.Property(d => d.ProductoMarcaSnapshot).HasMaxLength(100);
        builder.Property(d => d.ProductoModeloSnapshot).HasMaxLength(100);
        builder.Property(d => d.ProductoColorSnapshot).HasMaxLength(100);
        builder.Property(d => d.ProductoTallaSnapshot).HasMaxLength(100);

        builder.HasIndex(d => new { d.CotizacionId, d.ProductoId, d.ProductoVarianteId })
            .HasDatabaseName("IX_CotizacionDetalles_Cotizacion_Producto_Variante");
        builder.HasIndex(d => d.ProductoId).HasDatabaseName("IX_CotizacionDetalles_ProductoId");
        builder.HasIndex(d => d.ProductoVarianteId).HasDatabaseName("IX_CotizacionDetalles_ProductoVarianteId");

        builder.HasOne(d => d.Producto)
            .WithMany()
            .HasForeignKey(d => d.ProductoId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne(d => d.ProductoVariante)
            .WithMany()
            .HasForeignKey(d => d.ProductoVarianteId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
