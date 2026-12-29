using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>Instantánea de clasificación por línea, nunca una reconstrucción de fechas antiguas.</summary>
public static class QaHistorialCategoriaPhysicalContract
{
    public const string MigrationId = "20261229155000_QaHistorialCategoria";
    public const string Columna = "CategoriaOrigenId";
    public sealed record Fuente(Type Entity, string Table, string Source, bool VarianteSolamente = false,
        string? OwnerSql = null, string? ParentKey = null);
    public static IReadOnlyList<Fuente> Fuentes { get; } =
    [
        new(typeof(MovimientoInventario), "MovimientosInventario", "movimientos"),
        new(typeof(TransferenciaInventarioDetalle), "TransferenciaInventarioDetalles", "transferencias", true, ParentKey: "TransferenciaInventarioId"),
        new(typeof(ReservaInventarioDetalle), "ReservaInventarioDetalles", "reservas", true, ParentKey: "ReservaInventarioId"),
        new(typeof(ConteoInventarioDetalle), "ConteoInventarioDetalles", "conteos", true, ParentKey: "ConteoInventarioId"),
        new(typeof(AjusteInventarioDetalle), "AjusteInventarioDetalles", "ajustes", ParentKey: "AjusteInventarioId"),
        new(typeof(ConsumoInsumoDetalle), "ConsumoInsumoDetalles", "consumos", ParentKey: "ConsumoInsumoId"),
        new(typeof(CompraDetalle), "CompraDetalles", "compras", ParentKey: "CompraId"),
        new(typeof(SolicitudCompraDetalle), "SolicitudCompraDetalles", "solicitudes", ParentKey: "SolicitudCompraId"),
        new(typeof(OrdenCompraDetalle), "OrdenCompraDetalles", "ordenes", ParentKey: "OrdenCompraId"),
        new(typeof(RecepcionCompraDetalle), "RecepcionCompraDetalles", "recepciones", ParentKey: "RecepcionCompraId"),
        new(typeof(FacturaProveedorDetalle), "FacturaProveedorDetalles", "facturas-proveedor", false,
            "(SELECT o.EmpresaId FROM FacturasProveedor f JOIN OrdenesCompra o ON o.Id=f.OrdenCompraId JOIN Proveedores t ON t.Id=f.ProveedorId AND t.EmpresaId=o.EmpresaId JOIN OrdenCompraDetalles l ON l.Id=NEW.OrdenCompraDetalleId AND l.OrdenCompraId=o.Id AND l.EmpresaId=o.EmpresaId AND l.ProductoId=NEW.ProductoId AND l.ProductoVarianteId <=> NEW.ProductoVarianteId WHERE f.Id=NEW.FacturaProveedorId)", "FacturaProveedorId"),
        new(typeof(DevolucionProveedorDetalle), "DevolucionProveedorDetalles", "devoluciones-proveedor", false,
            "(SELECT o.EmpresaId FROM DevolucionesProveedor d JOIN OrdenesCompra o ON o.Id=d.OrdenCompraId JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.OrdenCompraId=o.Id AND r.EmpresaId=o.EmpresaId JOIN RecepcionCompraDetalles l ON l.Id=NEW.RecepcionCompraDetalleId AND l.RecepcionCompraId=r.Id AND l.EmpresaId=o.EmpresaId AND l.OrdenCompraDetalleId=NEW.OrdenCompraDetalleId AND l.ProductoId=NEW.ProductoId AND l.ProductoVarianteId <=> NEW.ProductoVarianteId WHERE d.Id=NEW.DevolucionProveedorId)", "DevolucionProveedorId"),
        new(typeof(CotizacionDetalle), "CotizacionDetalles", "cotizaciones", ParentKey: "CotizacionId"),
        new(typeof(PedidoVentaDetalle), "PedidoVentaDetalles", "pedidos", ParentKey: "PedidoVentaId"),
        new(typeof(PreparacionPedidoVentaDetalle), "PreparacionPedidoVentaDetalles", "preparaciones", true, ParentKey: "PreparacionPedidoVentaId"),
        new(typeof(VentaDetalle), "VentaDetalles", "ventas", ParentKey: "VentaId"),
        new(typeof(FacturaDetalle), "FacturaDetalles", "facturas", ParentKey: "FacturaId"),
        new(typeof(DevolucionClienteDetalle), "DevolucionClienteDetalles", "devoluciones-cliente", false,
            "(SELECT v.EmpresaId FROM DevolucionesCliente d JOIN Ventas v ON v.Id=d.VentaId JOIN VentaDetalles l ON l.Id=NEW.VentaDetalleId AND l.VentaId=v.Id AND l.EmpresaId=v.EmpresaId AND l.ProductoId=NEW.ProductoId AND l.ProductoVarianteId <=> NEW.ProductoVarianteId WHERE d.Id=NEW.DevolucionClienteId)", "DevolucionClienteId")
    ];

    internal static void Configure(ModelBuilder model)
    {
        for (var i=0;i<Fuentes.Count;i++)
        {
            var f=Fuentes[i];
            var entity=model.Entity(f.Entity);
            var property = entity.Property<int?>(Columna).HasColumnType("int").Metadata;
            entity.HasIndex(Columna).HasDatabaseName($"IX_QAHC_{i+1:00}");
            // Sólo los triggers establecen este dato; EF tampoco puede sobrescribirlo.
            property.SetBeforeSaveBehavior(PropertySaveBehavior.Ignore);
            property.SetAfterSaveBehavior(PropertySaveBehavior.Ignore);
        }
    }

    private static string Captura(Fuente f)
    {
        var owner = f.OwnerSql ?? "NEW.EmpresaId";
        var producto = f.VarianteSolamente
            ? "EXISTS(SELECT 1 FROM ProductoVariantes v WHERE v.Id=NEW.ProductoVarianteId AND v.ProductoId=p.Id AND v.EmpresaId=p.EmpresaId)"
            : "p.Id=NEW.ProductoId AND (NEW.ProductoVarianteId IS NULL OR EXISTS(SELECT 1 FROM ProductoVariantes v WHERE v.Id=NEW.ProductoVarianteId AND v.ProductoId=p.Id AND v.EmpresaId=p.EmpresaId))";
        // Null is unknown, zero is a positively established uncategorized product.
        return $"(SELECT COALESCE(p.CategoriaId,0) FROM Productos p WHERE p.EmpresaId={owner} AND p.EmpresaId>0 AND {producto} AND (p.CategoriaId IS NULL OR EXISTS(SELECT 1 FROM Categorias c WHERE c.Id=p.CategoriaId AND c.EmpresaId=p.EmpresaId)) FOR SHARE)";
    }

    public static IReadOnlyList<string> Sentencias()
    {
        var sql = new List<string>();
        for (var i=0;i<Fuentes.Count;i++)
        {
            var f=Fuentes[i];
            var capture=Captura(f);
            var identity=f.VarianteSolamente ? "NOT (NEW.ProductoVarianteId <=> OLD.ProductoVarianteId)" :
                "NOT (NEW.ProductoId <=> OLD.ProductoId) OR NOT (NEW.ProductoVarianteId <=> OLD.ProductoVarianteId)";
            sql.Add($"ALTER TABLE `{f.Table}` ADD COLUMN `{Columna}` int NULL, ADD INDEX `IX_QAHC_{i+1:00}` (`{Columna}`)");
            sql.Add($"CREATE TRIGGER `TR_QAHC_{i+1:00}_BI` BEFORE INSERT ON `{f.Table}` FOR EACH ROW SET NEW.{Columna}={capture}");
            // Changes of owner/parent must never carry an old category into another document.
            // Same line, same product: preserve previous evidence including legacy null.
            var boundary = new List<string>();
            if(f.OwnerSql is null) boundary.Add("NOT (NEW.EmpresaId <=> OLD.EmpresaId)");
            if(f.ParentKey is not null) boundary.Add($"NOT (NEW.{f.ParentKey} <=> OLD.{f.ParentKey})");
            sql.Add($"CREATE TRIGGER `TR_QAHC_{i+1:00}_BU` BEFORE UPDATE ON `{f.Table}` FOR EACH ROW SET NEW.{Columna}=CASE WHEN {string.Join(" OR ",boundary)} THEN NULL WHEN {identity} THEN {capture} ELSE OLD.{Columna} END");
        }
        return sql;
    }

    public static async Task VerificarAsync(AppDbContext db,CancellationToken ct=default)
    {
        for(var i=0;i<Fuentes.Count;i++)
        {
            var f=Fuentes[i];
            var indice=$"IX_QAHC_{i+1:00}";
            var triggerIns=$"TR_QAHC_{i+1:00}_BI";
            var triggerUpd=$"TR_QAHC_{i+1:00}_BU";
            var col=await db.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={f.Table} AND COLUMN_NAME={Columna} AND DATA_TYPE='int' AND IS_NULLABLE='YES'").SingleAsync(ct);
            var idx=await db.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME={f.Table} AND INDEX_NAME={indice} AND COLUMN_NAME={Columna} AND SEQ_IN_INDEX=1").SingleAsync(ct);
            var trg=await db.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND EVENT_OBJECT_TABLE={f.Table} AND ACTION_TIMING='BEFORE' AND ((TRIGGER_NAME={triggerIns} AND EVENT_MANIPULATION='INSERT') OR (TRIGGER_NAME={triggerUpd} AND EVENT_MANIPULATION='UPDATE')) AND ACTION_STATEMENT LIKE '%CategoriaOrigenId%'").SingleAsync(ct);
            if(col!=1||idx!=1||trg!=2)throw new InvalidOperationException($"PHY08: contrato incompleto en {f.Table}.");
        }
    }

    public static async Task AdoptarFreshAsync(AppDbContext db,CancellationToken ct=default)
    {
        if((await db.Database.GetAppliedMigrationsAsync(ct)).Contains(MigrationId) ||
            await db.Database.SqlQueryRaw<long>("SELECT ((SELECT COUNT(*) FROM Empresas)+(SELECT COUNT(*) FROM Usuarios)) AS Value").SingleAsync(ct)!=0)
            throw new InvalidOperationException("PHY08: adopción sólo en base nueva y vacía.");
        // EnsureCreated already created the model's nullable columns and indices.
        foreach(var ddl in Sentencias().Where(x=>x.StartsWith("CREATE TRIGGER",StringComparison.Ordinal)))
            await db.Database.ExecuteSqlRawAsync(ddl,ct);
        await VerificarAsync(db,ct);
        await db.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ({0},{1})",new object[]{MigrationId,"10.0.12"},ct);
    }
}
