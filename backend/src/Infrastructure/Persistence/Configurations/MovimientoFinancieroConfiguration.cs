using Solqaryn.Domain.Entities;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public class MovimientoFinancieroConfiguration : IEntityTypeConfiguration<MovimientoFinanciero>
{
    public void Configure(EntityTypeBuilder<MovimientoFinanciero> builder)
    {
        builder.ToTable("MovimientosFinancieros");
        builder.Property(m => m.Tipo).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Categoria).HasConversion<string>().HasMaxLength(30);
        // El estado original participa en el UPDATE para impedir una segunda anulación concurrente.
        builder.Property(m => m.Estado).HasConversion<string>().HasMaxLength(20).IsConcurrencyToken();
        builder.Property(m => m.MetodoPago).HasConversion<string>().HasMaxLength(20);
        builder.Property(m => m.Concepto).IsRequired().HasMaxLength(300);
        builder.Property(m => m.Descripcion).HasMaxLength(500);
        // ModuloOrigen/ReferenciaId se conservan como snapshot de auditoría y
        // correlación. Las FKs tipadas de abajo son la autoridad relacional.
        builder.Property(m => m.ModuloOrigen).IsRequired().HasMaxLength(30);
        builder.Property(m => m.MotivoAnulacion).HasMaxLength(500);
        builder.Property(m => m.Monto).HasColumnType("decimal(18,2)");
        builder.Property(m => m.MontoCuenta).HasColumnType("decimal(18,2)");
        builder.HasOne<global::Solqaryn.Domain.Entities.Bancos.LiquidacionMonetariaRegistro>().WithMany()
            .HasForeignKey(m=>m.LiquidacionMonetariaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_MovFin_Liquidacion");
        builder.HasIndex(m=>new {m.LiquidacionMonetariaId,m.Tipo}).IsUnique().HasDatabaseName("UX_MovFin_Liquidacion_Tipo");
        builder.ToTable("MovimientosFinancieros",t=>t.HasCheckConstraint("CK_MovFin_Liquidacion_Importe",
            QaAud06LiquidacionPhysicalContract.Pata));

        builder.HasIndex(m => m.CompraId);
        builder.HasIndex(m => m.VentaId);
        builder.HasIndex(m => m.FacturaId);
        builder.HasIndex(m => m.CobroFacturaPagoId).IsUnique().HasDatabaseName("UX_MovFin_CobroFacturaPagoId");
        builder.HasIndex(m => m.PagoProveedorAplicacionId).IsUnique().HasDatabaseName("UX_MovFin_PagoProveedorAplicacionId");
        builder.Property(m=>m.ClaveTrasladoCajaHash).HasMaxLength(64);
        builder.HasIndex(m=>m.ClaveTrasladoCajaHash).IsUnique();
        builder.HasIndex(m=>m.TrasladoCajaMovimientoId).IsUnique();
        builder.HasOne<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>().WithMany()
            .HasForeignKey(m=>m.TrasladoCajaMovimientoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AplicacionCuentaPorPagar>().WithMany().HasForeignKey(m => m.PagoProveedorAplicacionId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<FacturaPago>().WithMany().HasForeignKey(m => m.CobroFacturaPagoId)
            .OnDelete(DeleteBehavior.Restrict);
        builder.HasIndex(m => m.MetodoPagoId)
            .HasDatabaseName("IX_MovimientosFinancieros_MetodoPagoId");
        builder.HasIndex(m => new { m.ModuloOrigen, m.ReferenciaId });
        builder.HasIndex(m => new { m.Estado, m.Fecha });

        builder.HasOne(m => m.MetodoPagoCatalogo)
            .WithMany()
            .HasForeignKey(m => m.MetodoPagoId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Compra>()
            .WithMany()
            .HasForeignKey(m => m.CompraId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Venta>()
            .WithMany()
            .HasForeignKey(m => m.VentaId)
            .OnDelete(DeleteBehavior.Restrict);

        builder.HasOne<Factura>()
            .WithMany()
            .HasForeignKey(m => m.FacturaId)
            .OnDelete(DeleteBehavior.Restrict);
    }
}
