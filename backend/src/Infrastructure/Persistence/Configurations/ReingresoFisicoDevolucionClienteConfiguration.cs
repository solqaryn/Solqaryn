using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class ReingresoFisicoDevolucionClienteConfiguration : IEntityTypeConfiguration<ReingresoFisicoDevolucionCliente>
{
    public void Configure(EntityTypeBuilder<ReingresoFisicoDevolucionCliente> builder)
    {
        builder.ToTable("ReingresosFisicosDevolucionCliente", table =>
        {
            table.HasCheckConstraint("CK_ReingresosCliente_CantidadCosto", "`Cantidad` > 0 AND `CostoUnitarioOriginal` >= 0");
            table.HasCheckConstraint("CK_ReingresosCliente_Movimientos", "`MovimientoSalidaId` <> `MovimientoEntradaId` AND (`MovimientoReversionId` IS NULL OR (`MovimientoReversionId` <> `MovimientoEntradaId` AND `MovimientoReversionId` <> `MovimientoSalidaId`))");
            table.HasCheckConstraint("CK_ReingresosCliente_MetodoCapas", "(`MetodoOriginal` = 2 AND `CapaCostoOriginalId` IS NOT NULL AND `CapaCostoReingresoId` IS NOT NULL AND `CapaCostoOriginalId` <> `CapaCostoReingresoId`) OR (`MetodoOriginal` IN (1, 3) AND `CapaCostoOriginalId` IS NULL AND `CapaCostoReingresoId` IS NULL)");
        });

        builder.HasKey(x => x.Id);
        builder.Ignore(x => x.Revertido);
        builder.Property(x => x.CostoUnitarioOriginal).HasPrecision(18, 4).IsRequired();
        builder.Property(x => x.MetodoOriginal).HasConversion<int>().IsRequired();

        builder.HasIndex(x => new { x.DevolucionDetalleId, x.AsignacionCostoSalidaId, x.MovimientoEntradaId })
            .IsUnique().HasDatabaseName("UX_ReingresosCliente_TramoEntrada");
        builder.HasIndex(x => new { x.EmpresaId, x.MovimientoSalidaId, x.MovimientoReversionId })
            .HasDatabaseName("IX_ReingresosCliente_SalidaActiva");
        builder.HasIndex(x => x.CapaCostoReingresoId).IsUnique().HasDatabaseName("UX_ReingresosCliente_CapaReingreso");

        builder.HasOne<Empresa>().WithMany().HasForeignKey(x => x.EmpresaId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Empresa");
        builder.HasOne<DevolucionClienteDetalle>().WithMany().HasForeignKey(x => x.DevolucionDetalleId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Detalle");
        builder.HasOne<MovimientoInventario>().WithMany().HasForeignKey(x => x.MovimientoSalidaId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexSalida");
        builder.HasOne<AsignacionCostoMovimientoInventario>().WithMany().HasForeignKey(x => x.AsignacionCostoSalidaId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_AsignacionSalida");
        builder.HasOne<MovimientoInventario>().WithMany().HasForeignKey(x => x.MovimientoEntradaId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexEntrada");
        builder.HasOne<MovimientoInventario>().WithMany().HasForeignKey(x => x.MovimientoReversionId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexReversion");
        builder.HasOne<ProductoVariante>().WithMany().HasForeignKey(x => x.ProductoVarianteId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Variante");
        builder.HasOne<Almacen>().WithMany().HasForeignKey(x => x.AlmacenDestinoId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_AlmacenDestino");
        builder.HasOne<UbicacionAlmacen>().WithMany().HasForeignKey(x => new { x.AlmacenDestinoId, x.UbicacionDestinoId })
            .HasPrincipalKey(x => new { x.AlmacenId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_UbicacionDestino");
        builder.HasOne<CapaCostoInventario>().WithMany()
            .HasForeignKey(x => new { x.ProductoVarianteId, x.CapaCostoOriginalId })
            .HasPrincipalKey(x => new { x.ProductoVarianteId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_CapaOriginal");
        builder.HasOne<CapaCostoInventario>().WithMany()
            .HasForeignKey(x => new { x.ProductoVarianteId, x.CapaCostoReingresoId })
            .HasPrincipalKey(x => new { x.ProductoVarianteId, x.Id })
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_CapaReingreso");
    }
}
