using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence.Configurations;

public sealed class ParTipoCambioConfiguration:IEntityTypeConfiguration<ParTipoCambio>
{
    public void Configure(EntityTypeBuilder<ParTipoCambio> b)
    {
        b.ToTable("ParesTipoCambio",t=>t.HasCheckConstraint("CK_ParTipoCambio_Unidades",
            "OrigenEspecificacionId <> DestinoEspecificacionId AND Revision > 0"));
        b.HasKey(x=>x.Id);
        b.Property(x=>x.Revision).IsConcurrencyToken();
        b.HasIndex(x=>new{x.OrigenEspecificacionId,x.DestinoEspecificacionId}).IsUnique()
            .HasDatabaseName("UX_ParTipoCambio_Direccion");
        b.HasIndex(x=>x.DestinoEspecificacionId).HasDatabaseName("IX_ParTipoCambio_Destino");
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(x=>x.OrigenEspecificacionId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ParTipoCambio_Origen");
        b.HasOne<MonedaEspecificacion>().WithMany().HasForeignKey(x=>x.DestinoEspecificacionId)
            .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ParTipoCambio_Destino");
    }
}

public sealed class TipoCambioReferenciaConfiguration:IEntityTypeConfiguration<TipoCambioReferencia>
{
    public void Configure(EntityTypeBuilder<TipoCambioReferencia> b)
    {
        b.ToTable("TiposCambioReferencia",t=>{
            t.HasCheckConstraint("CK_TipoCambioReferencia_Valor","DestinoPorOrigen > 0 AND Version > 0 AND Revision > 0");
            t.HasCheckConstraint("CK_TipoCambioReferencia_Vigencia","DesdeUtc < HastaUtc");
            t.HasCheckConstraint("CK_TipoCambioReferencia_Estado",
                "(PublicadaUtc IS NULL OR (PublicadaUtc >= FechaRegistroUtc AND PublicadaUtc < HastaUtc)) AND (RetiradaUtc IS NULL OR (PublicadaUtc IS NOT NULL AND RetiradaUtc >= PublicadaUtc)) AND ((PublicadaUtc IS NOT NULL AND RetiradaUtc IS NULL AND ClavePublicada IS NOT NULL AND ClavePublicada=1) OR ((PublicadaUtc IS NULL OR RetiradaUtc IS NOT NULL) AND ClavePublicada IS NULL))");
        });
        b.HasKey(x=>x.Id);
        b.Property(x=>x.DestinoPorOrigen).HasPrecision(20,10);
        b.Property(x=>x.Revision).IsConcurrencyToken();
        b.HasIndex(x=>new{x.ParTipoCambioId,x.ClavePublicada}).IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Publicada");
        b.HasIndex(x=>new{x.ParTipoCambioId,x.Version}).IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Version");
        b.HasIndex(x=>new{x.ParTipoCambioId,x.FuenteId,x.DestinoPorOrigen,x.DesdeUtc,x.HastaUtc}).IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Identidad");
        b.HasIndex(x=>x.FuenteId).HasDatabaseName("IX_TipoCambioReferencia_Fuente");
        b.HasIndex(x=>new{x.ParTipoCambioId,x.DesdeUtc,x.HastaUtc}).HasDatabaseName("IX_TipoCambioReferencia_Vigencia");
        b.HasOne<ParTipoCambio>().WithMany().HasForeignKey(x=>x.ParTipoCambioId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_TipoCambioReferencia_Par");
        b.HasOne<FuenteCatalogoGeografico>().WithMany().HasForeignKey(x=>x.FuenteId).OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_TipoCambioReferencia_Fuente");
    }
}
