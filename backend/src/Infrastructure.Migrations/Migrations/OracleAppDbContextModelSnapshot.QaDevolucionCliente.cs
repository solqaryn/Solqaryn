// Snapshot supplement for the isolated customer-return schema.
using Microsoft.EntityFrameworkCore;
using Solqaryn.Infrastructure.Persistence;

#nullable disable

namespace Solqaryn.Infrastructure.Migrations.Oracle;

partial class OracleAppDbContextModelSnapshot
{
    private static void BuildQaDevolucionCliente(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity("Solqaryn.Domain.Entities.MovimientoInventario", b =>
        {
            b.Property<int?>("DevolucionClienteId").HasColumnType("int");
            b.HasIndex("DevolucionClienteId","CorrelationId").IsUnique().HasDatabaseName("UX_MovInv_DevolucionCliente_Correlacion");
            b.ToTable("MovimientosInventario", null, t => t.HasCheckConstraint(
                "CK_MovInv_DevolucionCliente_Origen", QaDevolucionClientePhysicalContract.OrigenCliente));
            b.HasOne("Solqaryn.Domain.Entities.DevolucionCliente", null).WithMany()
                .HasForeignKey("DevolucionClienteId").OnDelete(DeleteBehavior.Restrict)
                .HasConstraintName("FK_MovInv_DevolucionesCliente_Origen");
        });

        modelBuilder.Entity("Solqaryn.Domain.Entities.ReingresoFisicoDevolucionCliente", b =>
        {
            b.Property<int>("Id").ValueGeneratedOnAdd().HasColumnType("int");
            b.Property<int>("EmpresaId").HasColumnType("int");
            b.Property<int>("DevolucionDetalleId").HasColumnType("int");
            b.Property<int>("MovimientoSalidaId").HasColumnType("int");
            b.Property<int>("AsignacionCostoSalidaId").HasColumnType("int");
            b.Property<int>("MovimientoEntradaId").HasColumnType("int");
            b.Property<int>("ProductoVarianteId").HasColumnType("int");
            b.Property<int>("AlmacenDestinoId").HasColumnType("int");
            b.Property<int>("MetodoOriginal").HasColumnType("int");
            b.Property<int>("Cantidad").HasColumnType("int");
            b.Property<int?>("MovimientoReversionId").HasColumnType("int");
            b.Property<int?>("UbicacionDestinoId").HasColumnType("int");
            b.Property<int?>("CapaCostoOriginalId").HasColumnType("int");
            b.Property<int?>("CapaCostoReingresoId").HasColumnType("int");
            b.Property<bool>("EnCuarentena").HasColumnType("tinyint(1)");
            b.Property<decimal>("CostoUnitarioOriginal").HasPrecision(18, 4).HasColumnType("decimal(18,4)");
            b.HasKey("Id");
            b.HasIndex("DevolucionDetalleId","AsignacionCostoSalidaId","MovimientoEntradaId").IsUnique().HasDatabaseName("UX_ReingresosCliente_TramoEntrada");
            b.HasIndex("EmpresaId","MovimientoSalidaId","MovimientoReversionId").HasDatabaseName("IX_ReingresosCliente_SalidaActiva");
            b.HasIndex("CapaCostoReingresoId").IsUnique().HasDatabaseName("UX_ReingresosCliente_CapaReingreso");
            b.HasIndex("MovimientoSalidaId");
            b.HasIndex("AsignacionCostoSalidaId");
            b.HasIndex("MovimientoEntradaId");
            b.HasIndex("MovimientoReversionId");
            b.HasIndex("AlmacenDestinoId", "UbicacionDestinoId");
            b.HasIndex("ProductoVarianteId", "CapaCostoOriginalId");
            b.HasIndex("ProductoVarianteId", "CapaCostoReingresoId").HasDatabaseName("IX_ReingresosFisicosDevolucionCliente_ProductoVarianteId_CapaC~1");
            b.ToTable("ReingresosFisicosDevolucionCliente", null, t =>
            {
                t.HasCheckConstraint("CK_ReingresosCliente_CantidadCosto", "`Cantidad` > 0 AND `CostoUnitarioOriginal` >= 0");
                t.HasCheckConstraint("CK_ReingresosCliente_Movimientos", "`MovimientoSalidaId` <> `MovimientoEntradaId` AND (`MovimientoReversionId` IS NULL OR (`MovimientoReversionId` <> `MovimientoEntradaId` AND `MovimientoReversionId` <> `MovimientoSalidaId`))");
                t.HasCheckConstraint("CK_ReingresosCliente_MetodoCapas", "(`MetodoOriginal` = 2 AND `CapaCostoOriginalId` IS NOT NULL AND `CapaCostoReingresoId` IS NOT NULL AND `CapaCostoOriginalId` <> `CapaCostoReingresoId`) OR (`MetodoOriginal` IN (1, 3) AND `CapaCostoOriginalId` IS NULL AND `CapaCostoReingresoId` IS NULL)");
            });
            b.HasOne("Solqaryn.Domain.Entities.Empresa", null).WithMany().HasForeignKey("EmpresaId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Empresa").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.DevolucionClienteDetalle", null).WithMany().HasForeignKey("DevolucionDetalleId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Detalle").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.MovimientoInventario", null).WithMany().HasForeignKey("MovimientoSalidaId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexSalida").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.AsignacionCostoMovimientoInventario", null).WithMany().HasForeignKey("AsignacionCostoSalidaId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_AsignacionSalida").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.MovimientoInventario", null).WithMany().HasForeignKey("MovimientoEntradaId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexEntrada").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.MovimientoInventario", null).WithMany().HasForeignKey("MovimientoReversionId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_KardexReversion");
            b.HasOne("Solqaryn.Domain.Entities.ProductoVariante", null).WithMany().HasForeignKey("ProductoVarianteId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_Variante").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.Almacen", null).WithMany().HasForeignKey("AlmacenDestinoId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_AlmacenDestino").IsRequired();
            b.HasOne("Solqaryn.Domain.Entities.UbicacionAlmacen", null).WithMany().HasForeignKey("AlmacenDestinoId", "UbicacionDestinoId").HasPrincipalKey("AlmacenId", "Id")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_UbicacionDestino");
            b.HasOne("Solqaryn.Domain.Entities.CapaCostoInventario", null).WithMany().HasForeignKey("ProductoVarianteId", "CapaCostoOriginalId").HasPrincipalKey("ProductoVarianteId", "Id")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_CapaOriginal");
            b.HasOne("Solqaryn.Domain.Entities.CapaCostoInventario", null).WithMany().HasForeignKey("ProductoVarianteId", "CapaCostoReingresoId").HasPrincipalKey("ProductoVarianteId", "Id")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName("FK_ReingresosCliente_CapaReingreso");
        });
        BuildQaNotaCreditoCliente(modelBuilder);
    }
}
