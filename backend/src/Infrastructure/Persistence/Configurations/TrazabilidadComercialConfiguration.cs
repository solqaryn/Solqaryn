using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class PartidaTrazabilidadComercialConfiguration : IEntityTypeConfiguration<PartidaTrazabilidadComercial>
{
    public void Configure(EntityTypeBuilder<PartidaTrazabilidadComercial> b)
    {
        b.ToTable("PartidasTrazabilidadComercial", t => t.HasCheckConstraint("CK_PartidaTraza_Identidad",
            "CantidadInicial > 0 AND (LoteInventarioId IS NOT NULL OR SerieInventarioId IS NOT NULL) AND (SerieInventarioId IS NULL OR CantidadInicial = 1)"));
        b.Ignore(x => x.Identidad);
        b.Property(x => x.CreadoPorNombreUsuario).HasMaxLength(150);
        b.Property(x => x.ActualizadoPorNombreUsuario).HasMaxLength(150);
        b.HasAlternateKey(x => new { x.EmpresaId, x.Id }).HasName("AK_PartidaTraza_Empresa_Id");
        b.HasIndex(x => new { x.EmpresaId, x.ProductoVarianteId, x.AlmacenId, x.UbicacionAlmacenId })
            .HasDatabaseName("IX_PartidaTraza_AmbitoFisico");
        b.HasIndex(x => new { x.EmpresaId, x.RecepcionCompraDetalleId }).HasDatabaseName("IX_PartidaTraza_Recepcion");
        b.HasOne<Empresa>().WithMany().HasForeignKey(x => x.EmpresaId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<ProductoVariante>().WithMany().HasForeignKey(x => x.ProductoVarianteId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<Almacen>().WithMany().HasForeignKey(x => x.AlmacenId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<UbicacionAlmacen>().WithMany().HasForeignKey(x => new { x.AlmacenId, x.UbicacionAlmacenId })
            .HasPrincipalKey(x => new { x.AlmacenId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<RecepcionCompraDetalle>().WithMany().HasForeignKey(x => x.RecepcionCompraDetalleId).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<LoteInventario>().WithMany().HasForeignKey(x => new { x.ProductoVarianteId, x.LoteInventarioId })
            .HasPrincipalKey(x => new { x.ProductoVarianteId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<SerieInventario>().WithMany().HasForeignKey(x => x.SerieInventarioId).OnDelete(DeleteBehavior.Restrict);
    }
}

public sealed class TransicionTrazabilidadComercialConfiguration : IEntityTypeConfiguration<TransicionTrazabilidadComercial>
{
    public void Configure(EntityTypeBuilder<TransicionTrazabilidadComercial> b)
    {
        b.ToTable("TransicionesTrazabilidadComercial", t => t.HasCheckConstraint("CK_TransicionTraza_Origen",
            "Cantidad > 0 AND DetalleOrigenId > 0 AND ((Etapa IN (1, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15) AND MovimientoInventarioId IS NOT NULL) OR (Etapa IN (2, 3) AND MovimientoInventarioId IS NULL)) AND (Etapa NOT IN (9, 10, 11, 12) OR (DetalleSalidaOriginalId IS NOT NULL AND DetalleReservaId IS NULL)) AND (Etapa NOT IN (13, 14, 15) OR (Cantidad = 1 AND DetalleReservaId IS NULL AND DetalleSalidaOriginalId IS NULL))"));
        b.Ignore(x => x.Evento);
        b.Property(x => x.CreadoPorNombreUsuario).HasMaxLength(150);
        b.Property(x => x.ActualizadoPorNombreUsuario).HasMaxLength(150);
        b.Property(x => x.Etapa).HasConversion<int>();
        b.HasOne<PartidaTrazabilidadComercial>().WithMany()
            .HasForeignKey(x => new { x.EmpresaId, x.PartidaTrazabilidadComercialId })
            .HasPrincipalKey(x => new { x.EmpresaId, x.Id }).OnDelete(DeleteBehavior.Restrict);
        b.HasOne<MovimientoInventario>().WithMany().HasForeignKey(x => x.MovimientoInventarioId).OnDelete(DeleteBehavior.Restrict);
        b.HasIndex(x => new { x.EmpresaId, x.PartidaTrazabilidadComercialId, x.Etapa, x.DetalleOrigenId })
            .IsUnique().HasDatabaseName("UX_TransicionTraza_Origen");
    }
}
