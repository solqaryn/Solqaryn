using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Migrations.Oracle;
partial class OracleAppDbContextModelSnapshot
{
    private static void QaTiposCambio(ModelBuilder model)
    {
        const string par="Solqaryn.Domain.Entities.ParTipoCambio";
        const string tasa="Solqaryn.Domain.Entities.TipoCambioReferencia";
        const string unidad="Solqaryn.Domain.Entities.MonedaEspecificacion";
        model.Entity(par,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("OrigenEspecificacionId").HasColumnType("int");
            b.Property<int>("DestinoEspecificacionId").HasColumnType("int");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("DestinoEspecificacionId").HasDatabaseName("IX_ParTipoCambio_Destino");
            b.HasIndex("OrigenEspecificacionId","DestinoEspecificacionId").IsUnique().HasDatabaseName("UX_ParTipoCambio_Direccion");
            b.ToTable("ParesTipoCambio",t=>t.HasCheckConstraint("CK_ParTipoCambio_Unidades","OrigenEspecificacionId <> DestinoEspecificacionId AND Revision > 0"));
        });
        model.Entity(tasa,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("ParTipoCambioId").HasColumnType("int");
            b.Property<int>("FuenteId").HasColumnType("int");
            b.Property<int>("Version").HasColumnType("int");
            b.Property<decimal>("DestinoPorOrigen").HasPrecision(20,10).HasColumnType("decimal(20,10)");
            foreach(var f in new[]{"DesdeUtc","HastaUtc","FechaRegistroUtc"})b.Property<DateTime>(f).HasColumnType("datetime(6)");
            foreach(var f in new[]{"PublicadaUtc","RetiradaUtc"})b.Property<DateTime?>(f).HasColumnType("datetime(6)");
            b.Property<int?>("ClavePublicada").HasColumnType("int");
            b.Property<long>("Revision").IsConcurrencyToken().HasColumnType("bigint");
            b.HasKey("Id");
            b.HasIndex("FuenteId").HasDatabaseName("IX_TipoCambioReferencia_Fuente");
            b.HasIndex("ParTipoCambioId","Version").IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Version");
            b.HasIndex("ParTipoCambioId","ClavePublicada").IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Publicada");
            b.HasIndex("ParTipoCambioId","FuenteId","DestinoPorOrigen","DesdeUtc","HastaUtc").IsUnique().HasDatabaseName("UX_TipoCambioReferencia_Identidad");
            b.HasIndex("ParTipoCambioId","DesdeUtc","HastaUtc").HasDatabaseName("IX_TipoCambioReferencia_Vigencia");
            b.ToTable("TiposCambioReferencia",t=>{
                t.HasCheckConstraint("CK_TipoCambioReferencia_Valor","DestinoPorOrigen > 0 AND Version > 0 AND Revision > 0");
                t.HasCheckConstraint("CK_TipoCambioReferencia_Vigencia","DesdeUtc < HastaUtc");
                t.HasCheckConstraint("CK_TipoCambioReferencia_Estado",QaTiposCambioPhysicalContract.Estado);
            });
        });
        model.Entity(par,b=>{
            b.HasOne(unidad,null).WithMany().HasForeignKey("OrigenEspecificacionId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ParTipoCambio_Origen");
            b.HasOne(unidad,null).WithMany().HasForeignKey("DestinoEspecificacionId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_ParTipoCambio_Destino");
        });
        model.Entity(tasa,b=>{
            b.HasOne(par,null).WithMany().HasForeignKey("ParTipoCambioId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_TipoCambioReferencia_Par");
            b.HasOne("Solqaryn.Domain.Entities.FuenteCatalogoGeografico",null).WithMany().HasForeignKey("FuenteId").OnDelete(DeleteBehavior.Restrict).IsRequired().HasConstraintName("FK_TipoCambioReferencia_Fuente");
        });
    }
}
