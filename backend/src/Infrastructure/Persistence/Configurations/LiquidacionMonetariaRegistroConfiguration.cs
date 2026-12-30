using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class LiquidacionMonetariaRegistroConfiguration : IEntityTypeConfiguration<LiquidacionMonetariaRegistro>
{
    public void Configure(EntityTypeBuilder<LiquidacionMonetariaRegistro> b)
    {
        b.ToTable("LiquidacionesMonetarias",t=>
        {
            t.HasCheckConstraint("CK_Liquidacion_Fin_Enlaces",QaAud06LiquidacionPhysicalContract.Forma);
            t.HasCheckConstraint("CK_Liquidacion_Unidad_Importe",QaAud06LiquidacionPhysicalContract.Importe);
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Id).ValueGeneratedOnAdd();
        b.Property(x=>x.Tasa).HasColumnType("decimal(20,10)");
        b.Property(x=>x.ImporteOrigen).HasColumnType("decimal(18,2)");
        b.Property(x=>x.ImporteDestino).HasColumnType("decimal(18,2)");
        b.Property(x=>x.ImporteBase).HasColumnType("decimal(18,2)");
        b.Property(x=>x.FechaOperacionUtc).HasColumnType("datetime(6)");
        b.Property(x=>x.ClaveIdempotenciaHash).HasMaxLength(64).IsRequired();
        b.Property(x=>x.HuellaSolicitud).HasMaxLength(64).IsRequired();
        b.HasIndex(x=>new{x.EmpresaId,x.ActorId,x.ClaveIdempotenciaHash}).IsUnique().HasDatabaseName("UX_Liquidacion_Empresa_Actor_Clave");
        b.HasIndex(x=>x.FacturaPagoId).IsUnique().HasDatabaseName("UX_Liquidacion_FacturaPago");
        b.HasIndex(x=>x.PagoProveedorAplicacionId).IsUnique().HasDatabaseName("UX_Liquidacion_PagoProveedor");
        b.HasIndex(x=>x.ActorId).HasDatabaseName("IX_Liquidacion_ActorId");
        b.HasIndex(x=>x.TasaId).HasDatabaseName("IX_Liquidacion_TasaId");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_Liquidacion_FuenteId");
        b.HasIndex(x=>x.BaseEspecificacionId).HasDatabaseName("IX_Liquidacion_BaseEspecificacionId");
        b.HasIndex(x=>x.OrigenEspecificacionId).HasDatabaseName("IX_Liquidacion_OrigenEspecificacionId");
        b.HasIndex(x=>x.DestinoEspecificacionId).HasDatabaseName("IX_Liquidacion_DestinoEspecificacionId");
        b.HasIndex(x=>x.CuentaOrigenId).HasDatabaseName("IX_Liquidacion_CuentaOrigenId");
        b.HasIndex(x=>x.CuentaDestinoId).HasDatabaseName("IX_Liquidacion_CuentaDestinoId");
        b.HasOne<Empresa>().WithMany().HasForeignKey(x=>x.EmpresaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.EmpresaId)));
        b.HasOne<Usuario>().WithMany().HasForeignKey(x=>x.ActorId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.ActorId)));
        b.HasOne<TipoCambioReferencia>().WithMany().HasForeignKey(x=>x.TasaId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.TasaId)));
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.FuenteId)));
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(x=>x.BaseEspecificacionId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.BaseEspecificacionId)));
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(x=>x.OrigenEspecificacionId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.OrigenEspecificacionId)));
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(x=>x.DestinoEspecificacionId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.DestinoEspecificacionId)));
        b.HasOne<CuentaBancaria>().WithMany().HasForeignKey(x=>x.CuentaOrigenId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.CuentaOrigenId)));
        b.HasOne<CuentaBancaria>().WithMany().HasForeignKey(x=>x.CuentaDestinoId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.CuentaDestinoId)));
        b.HasOne<FacturaPago>().WithMany().HasForeignKey(x=>x.FacturaPagoId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.FacturaPagoId)));
        b.HasOne<AplicacionCuentaPorPagar>().WithMany().HasForeignKey(x=>x.PagoProveedorAplicacionId).OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(nameof(LiquidacionMonetariaRegistro.PagoProveedorAplicacionId)));
    }
}
