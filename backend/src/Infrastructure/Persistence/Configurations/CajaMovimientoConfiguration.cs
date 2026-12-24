using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Cajas;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

/// <summary>
/// N4.1.C — persistencia grounded de movimientos de caja.
/// No enlaza movimientos con Venta/Factura/Pago de forma automática.
/// </summary>
public sealed class CajaMovimientoConfiguration : IEntityTypeConfiguration<CajaMovimiento>
{
    public void Configure(EntityTypeBuilder<CajaMovimiento> builder)
    {
        builder.ToTable("CajaMovimientos", table =>
        {
            table.HasCheckConstraint("CK_CajaMovimientos_CajaSesionId", "`CajaSesionId` > 0");
            table.HasCheckConstraint("CK_CajaMovimientos_UsuarioId", "`UsuarioId` > 0");
            table.HasCheckConstraint("CK_CajaMovimientos_Tipo", "`Tipo` IN (1, 2, 3, 4, 5)");
            table.HasCheckConstraint("CK_CajaMovimientos_Monto", "`Monto` > 0");
            table.HasCheckConstraint("CK_CajaMovimientos_Referencia", "CHAR_LENGTH(TRIM(`Referencia`)) > 0");
        });

        builder.Property(x => x.Tipo).IsRequired();
        builder.Property(x => x.Monto).HasColumnType("decimal(18,4)").IsRequired();
        builder.Property(x => x.Referencia).IsRequired();
        builder.Property(x => x.ClaveIdempotencia).HasMaxLength(36).IsFixedLength().HasColumnType("char(36)");
        builder.HasIndex(x => new { x.CajaSesionId, x.ClaveIdempotencia }).IsUnique()
            .HasDatabaseName("UX_CajaMovimientos_Sesion_Clave");
        builder.Property(x => x.FechaOperacion).IsRequired();

        builder.HasIndex(x => new { x.CajaSesionId, x.FechaOperacion })
            .HasDatabaseName("IX_CajaMovimientos_Sesion_Fecha");
        builder.HasIndex(x => x.UsuarioId)
            .HasDatabaseName("IX_CajaMovimientos_UsuarioId");
        builder.HasIndex(x => x.Tipo)
            .HasDatabaseName("IX_CajaMovimientos_Tipo");

        builder.HasIndex(x=>x.CobroFacturaPagoId).IsUnique();
        builder.HasIndex(x=>x.PagoProveedorAplicacionId).IsUnique();
        builder.HasIndex(x=>x.ReversionMovimientoId).IsUnique();
        builder.HasOne<FacturaPago>().WithMany().HasForeignKey(x=>x.CobroFacturaPagoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AplicacionCuentaPorPagar>().WithMany().HasForeignKey(x=>x.PagoProveedorAplicacionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<CajaMovimiento>().WithMany().HasForeignKey(x=>x.ReversionMovimientoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<Usuario>()
            .WithMany()
            .HasForeignKey(x => x.UsuarioId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
