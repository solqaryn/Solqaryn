using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void QaLiquidacion(ModelBuilder model)
    {
        const string raiz="Solqaryn.Domain.Entities.Bancos.LiquidacionMonetariaRegistro";
        const string mov="Solqaryn.Domain.Entities.MovimientoFinanciero";
        model.Entity(raiz,b=>{
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            foreach(var p in new[]{"EmpresaId","ActorId","Finalidad","TasaId","FuenteId","BaseEspecificacionId","OrigenEspecificacionId","DestinoEspecificacionId","DecimalesOrigen","DecimalesDestino"})
                b.Property<int>(p).HasColumnType("int");
            b.Property<long>("TasaRevision").HasColumnType("bigint");
            b.Property<decimal>("Tasa").HasColumnType("decimal(20,10)");
            foreach(var p in new[]{"ImporteOrigen","ImporteDestino","ImporteBase"})b.Property<decimal>(p).HasColumnType("decimal(18,2)");
            b.Property<DateTime>("FechaOperacionUtc").HasColumnType("datetime(6)");
            foreach(var p in new[]{"CuentaOrigenId","CuentaDestinoId","FacturaPagoId","PagoProveedorAplicacionId"})b.Property<int?>(p).HasColumnType("int");
            foreach(var p in new[]{"ClaveIdempotenciaHash","HuellaSolicitud"})b.Property<string>(p).IsRequired().HasMaxLength(64).HasColumnType("varchar(64)");
            b.HasKey("Id");
            b.HasIndex("EmpresaId","ActorId","ClaveIdempotenciaHash").IsUnique().HasDatabaseName("UX_Liquidacion_Empresa_Actor_Clave");
            b.HasIndex("FacturaPagoId").IsUnique().HasDatabaseName("UX_Liquidacion_FacturaPago");
            b.HasIndex("PagoProveedorAplicacionId").IsUnique().HasDatabaseName("UX_Liquidacion_PagoProveedor");
            foreach(var f in QaAud06LiquidacionPhysicalContract.Vinculos.Where(v=>v.Columna is not ("EmpresaId" or "FacturaPagoId" or "PagoProveedorAplicacionId")))
                b.HasIndex(f.Columna).HasDatabaseName("IX_Liquidacion_"+f.Columna);
            b.ToTable("LiquidacionesMonetarias",t=>{
                t.HasCheckConstraint("CK_Liquidacion_Fin_Enlaces",QaAud06LiquidacionPhysicalContract.Forma);
                t.HasCheckConstraint("CK_Liquidacion_Unidad_Importe",QaAud06LiquidacionPhysicalContract.Importe);
            });
        });
        model.Entity(raiz,b=>{
            (string Columna,string Entidad,bool Obligatorio)[] relaciones=[
                ("EmpresaId","Empresa",true),("ActorId","Usuario",true),("TasaId","TipoCambioReferencia",true),("FuenteId","FuenteCatalogoGeografico",true),
                ("BaseEspecificacionId","MonedaEspecificacion",true),("OrigenEspecificacionId","MonedaEspecificacion",true),("DestinoEspecificacionId","MonedaEspecificacion",true),
                ("CuentaOrigenId","Bancos.CuentaBancaria",false),("CuentaDestinoId","Bancos.CuentaBancaria",false),("FacturaPagoId","FacturaPago",false),
                ("PagoProveedorAplicacionId","AplicacionCuentaPorPagar",false)];
            foreach(var f in relaciones)
                b.HasOne("Solqaryn.Domain.Entities."+f.Entidad,null).WithMany().HasForeignKey(f.Columna).OnDelete(DeleteBehavior.Restrict)
                    .IsRequired(f.Obligatorio).HasConstraintName(QaAud06LiquidacionPhysicalContract.NombreFk(f.Columna));
        });
        model.Entity(mov,b=>{
            b.Property<int?>("LiquidacionMonetariaId").HasColumnType("int");
            b.Property<decimal?>("MontoCuenta").HasColumnType("decimal(18,2)");
            b.HasOne(raiz,null).WithMany().HasForeignKey("LiquidacionMonetariaId").OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_MovFin_Liquidacion");
            b.HasIndex("LiquidacionMonetariaId","Tipo").IsUnique().HasDatabaseName("UX_MovFin_Liquidacion_Tipo");
            b.ToTable("MovimientosFinancieros",t=>t.HasCheckConstraint("CK_MovFin_Liquidacion_Importe",QaAud06LiquidacionPhysicalContract.Pata));
        });
    }
}
