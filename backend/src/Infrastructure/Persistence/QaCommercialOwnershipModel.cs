using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Infrastructure.Persistence;

internal static class QaCommercialOwnershipModel
{
    internal static IReadOnlyList<QaCommercialOwnershipV1.Owned> OwnedTables { get; } = QaCommercialOwnershipV1.Tables.Concat(QaCommercialOwnershipV2.Tables).Concat(QaCommercialOwnershipV3.Tables).Concat(QaCommercialOwnershipV4.Tables).Concat(QaAccountingOwnershipV11.Tables).Concat(QaCargaMasivaOwnershipV12.Tables).ToArray();
    private static IReadOnlyList<QaCommercialOwnershipV1.Edge> Relations { get; } = QaCommercialOwnershipV1.Relations.Concat(QaCommercialOwnershipV2.Relations).Concat(QaCommercialOwnershipV3.Relations).Concat(QaCommercialOwnershipV4.Relations).Concat(QaAccountingOwnershipV11.Relations).ToArray();

    internal static void Configure(ModelBuilder model, AppDbContext db)
    {
        foreach (var entry in OwnedTables)
        {
            var b = model.Entity(entry.Entity);
            b.Property<int?>("EmpresaId").HasColumnType("int");
            b.HasIndex("EmpresaId", "Id").IsUnique().HasDatabaseName(QaCommercialOwnershipV3.Owns(entry.Table) ? QaCommercialOwnershipV3.OwnerIndex(entry.Table) : QaCommercialOwnershipV1.OwnerIndex(entry.Table));
            b.HasOne(typeof(Empresa)).WithMany().HasForeignKey("EmpresaId")
                .OnDelete(DeleteBehavior.Restrict).HasConstraintName(QaCommercialOwnershipV3.Owns(entry.Table) ? QaCommercialOwnershipV3.OwnerForeignKey(entry.Table) : QaCommercialOwnershipV1.OwnerForeignKey(entry.Table));
        }
        model.Entity<ProductoVariante>().HasIndex("EmpresaId", "ProductoId", "Id")
            .IsUnique().HasDatabaseName(QaCommercialOwnershipV1.VariantKey);
        foreach (var edge in Relations)
            model.Entity(OwnedTables.Single(t => t.Table == edge.Child).Entity)
                .HasIndex(edge.Columns).HasDatabaseName(edge.Index);
        foreach (var group in QaCommercialOwnershipV1.NaturalKeys.GroupBy(k => k.Table))
        {
            var b = model.Entity(OwnedTables.Single(t => t.Table == group.Key).Entity);
            b.Property<int>(QaCommercialOwnershipV1.ScopeColumn)
                .HasComputedColumnSql("COALESCE(`EmpresaId`, 0)", stored: true);
            foreach (var key in group)
            {
                var existing = b.Metadata.GetIndexes().Single(i =>
                    i.Properties.Count == 1 && i.Properties[0].Name == key.Column && i.IsUnique);
                b.Metadata.RemoveIndex(existing.Properties);
                b.HasIndex(QaCommercialOwnershipV1.ScopeColumn, key.Column).IsUnique().HasDatabaseName(key.Index);
            }
        }
        foreach (var group in QaCommercialOwnershipV3.NaturalKeys.GroupBy(k => k.Table))
        {
            var b = model.Entity(OwnedTables.Single(t => t.Table == group.Key).Entity);
            b.Property<int>(QaCommercialOwnershipV1.ScopeColumn)
                .HasComputedColumnSql("COALESCE(`EmpresaId`, 0)", stored: true);
            foreach (var key in group)
            {
                var existing = b.Metadata.GetIndexes().Single(i => i.IsUnique &&
                    i.Properties.Select(p => p.Name).SequenceEqual(key.Columns));
                b.Metadata.RemoveIndex(existing.Properties);
                b.HasIndex(new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns).ToArray())
                    .IsUnique().HasDatabaseName(key.Index);
            }
        }
        foreach (var key in QaAccountingOwnershipV11.NaturalKeys.Concat(QaCargaMasivaOwnershipV12.NaturalKeys))
        {
            var b = model.Entity(OwnedTables.Single(t => t.Table == key.Table).Entity);
            b.Property<int>(QaCommercialOwnershipV1.ScopeColumn)
                .HasComputedColumnSql("COALESCE(`EmpresaId`, 0)", stored: true);
            var existing = b.Metadata.GetIndexes().Single(i => i.IsUnique &&
                i.Properties.Select(p => p.Name).SequenceEqual(key.Columns));
            b.Metadata.RemoveIndex(existing.Properties);
            b.HasIndex(new[] { QaCommercialOwnershipV1.ScopeColumn }.Concat(key.Columns).ToArray())
                .IsUnique().HasDatabaseName(key.Index);
        }
        foreach (var key in QaCommercialOwnershipV4.UniqueKeys)
        {
            var b = model.Entity(OwnedTables.Single(t => t.Table == key.Table).Entity);
            var existing = b.Metadata.GetIndexes().Single(i => i.IsUnique &&
                i.Properties.Select(p => p.Name).SequenceEqual(key.Columns));
            b.Metadata.RemoveIndex(existing.Properties);
            b.HasIndex(new[] { "EmpresaId" }.Concat(key.Columns).ToArray())
                .IsUnique().HasDatabaseName(key.Index);
        }
        foreach (var key in QaCommercialOwnershipV3.ExtraKeys)
        {
            var entity = key.Table == "Roles" ? typeof(Rol) : OwnedTables.Single(t => t.Table == key.Table).Entity;
            model.Entity(entity).HasIndex(key.Columns).IsUnique().HasDatabaseName(key.Index);
        }
        var gallery = model.Entity<CategoriaGaleria>();
        gallery.Property<int?>(QaCommercialOwnershipV3.GalleryColumn).HasColumnType("int");
        gallery.HasIndex(QaCommercialOwnershipV3.GalleryRelation.Columns)
            .HasDatabaseName(QaCommercialOwnershipV3.GalleryRelation.Index);
        gallery.HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            g => !db.CommercialRequestRequiresTenant ||
                (db.CommercialReadEmpresaId.HasValue && g.EmpresaId == db.CommercialReadEmpresaId &&
                 EF.Property<int?>(g, QaCommercialOwnershipV3.GalleryColumn) == g.CategoriaId));
        Scope<Cotizacion>(model, db);
        Scope<CotizacionDetalle>(model, db);
        Scope<PedidoVenta>(model, db);
        Scope<PedidoVentaDetalle>(model, db);
        // Physical ownership is derived, never duplicated in a second column.
        // Verified commercial read authority supports the existing tenant read
        // paths; a raw header or an HTTP context without authority sees no rows.
        model.Entity<Almacen>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            a => !db.CommercialRequestRequiresTenant ||
                (db.CommercialReadEmpresaId.HasValue && a.Sucursal.EmpresaId == db.CommercialReadEmpresaId));
        model.Entity<UbicacionAlmacen>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            u => !db.CommercialRequestRequiresTenant ||
                (db.CommercialReadEmpresaId.HasValue && u.Almacen.Sucursal.EmpresaId == db.CommercialReadEmpresaId));
        Scope<ReservaInventario>(model, db);
        Scope<ReservaInventarioDetalle>(model, db);
        Scope<PreparacionPedidoVenta>(model, db);
        Scope<PreparacionPedidoVentaDetalle>(model, db);
        Scope<Producto>(model, db);
        Scope<ProductoVariante>(model, db);
        // Trace identities inherit the persisted variant owner. These records
        // are private ERP data; storefront/read-only authority cannot mutate them.
        model.Entity<LoteInventario>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            row => !db.CommercialRequestRequiresTenant ||
                (db.AuthorizedEmpresaId.HasValue &&
                 EF.Property<int?>(row.ProductoVariante, "EmpresaId") == db.AuthorizedEmpresaId));
        model.Entity<SerieInventario>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            row => !db.CommercialRequestRequiresTenant ||
                (db.AuthorizedEmpresaId.HasValue &&
                 EF.Property<int?>(row.ProductoVariante, "EmpresaId") == db.AuthorizedEmpresaId));
        Scope<ProductoImagen>(model, db);
        Scope<Cliente>(model, db);
        Scope<Proveedor>(model, db);
        Scope<Compra>(model, db);
        Scope<Venta>(model, db);
        Scope<CompraDetalle>(model, db);
        Scope<VentaDetalle>(model, db);
        Scope<Factura>(model, db);
        Scope<MovimientoInventario>(model, db);
        Scope<FacturaDetalle>(model, db);
        Scope<FacturaPago>(model, db);
        Scope<CompraDocumento>(model, db);
        Scope<ExistenciaVariante>(model, db);
        Scope<ConsumoInsumo>(model, db);
        Scope<ConsumoInsumoDetalle>(model, db);
        Scope<AjusteInventario>(model, db);
        Scope<AjusteInventarioDetalle>(model, db);
        Scope<TransferenciaInventario>(model, db);
        Scope<TransferenciaInventarioDetalle>(model, db);
        Scope<RecepcionCompra>(model, db);
        Scope<RecepcionCompraDetalle>(model, db);
        Scope<OrdenCompra>(model, db);
        Scope<OrdenCompraDetalle>(model, db);
        Scope<SolicitudCompra>(model, db);
        Scope<SolicitudCompraDetalle>(model, db);
        Scope<CostoEnvio>(model, db);
        Scope<DashboardKpiConfiguracion>(model, db);
        Scope<MovimientoFinanciero>(model, db);
        Scope<RevisionFinanciera>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Categoria>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Marca>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Modelo>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Color>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Talla>(model, db);
        Scope<global::Solqaryn.Domain.Entities.TipoCliente>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Catalogos.MetodoPago>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Descuento>(model, db);
        Scope<global::Solqaryn.Domain.Entities.DescuentoCategoria>(model, db);
        Scope<global::Solqaryn.Domain.Entities.DescuentoCliente>(model, db);
        Scope<global::Solqaryn.Domain.Entities.DescuentoProducto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.DescuentoRol>(model, db);
        Scope<global::Solqaryn.Domain.Entities.HistorialUsoDescuento>(model, db);
        Scope<global::Solqaryn.Domain.Entities.VentaDescuento>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Impuesto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ImpuestoCategoria>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ImpuestoCliente>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ImpuestoOperacion>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ImpuestoProducto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ImpuestoProveedor>(model, db);
        Scope<global::Solqaryn.Domain.Entities.HistorialAplicacionImpuesto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.VentaImpuesto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.CompraImpuesto>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ConteoInventario>(model, db);
        Scope<global::Solqaryn.Domain.Entities.ConteoInventarioDetalle>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Bancos.MatchConciliacion>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Bancos.CuentaBancaria>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Bancos.ConciliacionBancaria>(model, db);
        Scope<global::Solqaryn.Domain.Entities.Bancos.MovimientoEstadoCuenta>(model, db);
        PrivateAccountingScope<CuentaContable>(model, db);
        PrivateAccountingScope<PeriodoContable>(model, db);
        PrivateAccountingScope<AsientoContable>(model, db);
        PrivateAccountingScope<AsientoDetalle>(model, db);
        PrivateAccountingScope<ConfiguracionContable>(model, db);
        PrivateAccountingScope<CargaMasiva>(model, db);
        model.Entity<CargaMasivaError>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            error => !db.CommercialRequestRequiresTenant ||
                (db.AuthorizedEmpresaId.HasValue && error.CargaMasiva.EmpresaId == db.AuthorizedEmpresaId));
    }

    // Accounting is strictly private. Public storefront/read-only authority is insufficient.
    private static void PrivateAccountingScope<TEntity>(ModelBuilder model, AppDbContext db) where TEntity : class =>
        model.Entity<TEntity>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            row => !db.CommercialRequestRequiresTenant ||
                (db.AuthorizedEmpresaId.HasValue &&
                 EF.Property<int?>(row, "EmpresaId") == db.AuthorizedEmpresaId));

    private static void Scope<TEntity>(ModelBuilder model, AppDbContext db) where TEntity : class =>
        model.Entity<TEntity>().HasQueryFilter(QaCommercialOwnershipV1.TenantFilter,
            row => !db.CommercialRequestRequiresTenant ||
                (db.CommercialReadEmpresaId.HasValue &&
                 EF.Property<int?>(row, "EmpresaId") == db.CommercialReadEmpresaId));

    internal static async Task ValidateWritesAsync(AppDbContext db, CancellationToken ct)
    {
        await ValidarCustodiaDevolucionClienteAsync(db, ct);
        if (!db.CommercialRequestRequiresTenant) return;
        await ValidatePhysicalWritesAsync(db, ct);
        await ValidateTraceabilityWritesAsync(db, ct);
        await ValidateGalleryWritesAsync(db, ct);
        // Persisted validation errors are immutable. New errors are created only
        // as part of a new private parent graph, never attached to a foreign row.
        foreach (var error in db.ChangeTracker.Entries<CargaMasivaError>().Where(e =>
                     e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            if (error.State != EntityState.Added || error.Entity.CargaMasiva is null ||
                db.Entry(error.Entity.CargaMasiva).State != EntityState.Added ||
                !db.AuthorizedEmpresaId.HasValue ||
                (error.Entity.CargaMasiva.EmpresaId.HasValue && error.Entity.CargaMasiva.EmpresaId != db.AuthorizedEmpresaId))
                throw new ForbiddenAccessException("El error no pertenece a una nueva carga empresarial autorizada.");
        }
        var entries = db.ChangeTracker.Entries().Where(e =>
            OwnedTables.Any(t => t.Entity == e.Metadata.ClrType) &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        if (entries.Length == 0) return;
        var tenant = db.CommercialWriteEmpresaId;
        if (tenant is not > 0) throw new ForbiddenAccessException("No hay autoridad empresarial de escritura.");
        foreach (var entry in entries)
        {
            if (!db.CommercialPrivateWriteAuthorized &&
                (entry.State != EntityState.Added || !db.PermiteAltaComercialTienda(entry.Entity)))
                throw new ForbiddenAccessException("La autoridad de tienda no permite mutar este recurso.");
            var owner = entry.Property("EmpresaId");
            if (owner.CurrentValue is int supplied && supplied != tenant)
                throw new ForbiddenAccessException("No se puede escribir en otra empresa.");
            if (entry.State == EntityState.Added)
                owner.CurrentValue = tenant;
            else
            {
                var persisted = await entry.GetDatabaseValuesAsync(ct);
                if (persisted is null || persisted["EmpresaId"] is not int persistedOwner || persistedOwner != tenant)
                    throw new ForbiddenAccessException("El recurso no pertenece a la empresa autorizada.");
                owner.OriginalValue = tenant;
                owner.CurrentValue = tenant;
                owner.IsModified = false;
            }
        }

        // All new owners are set first, including tracked principals with
        // temporary IDs. Verify the graph before executing the database write.
        foreach (var entry in entries.Where(e => e.State != EntityState.Deleted))
        {
            var owned = OwnedTables.Single(t => t.Entity == entry.Metadata.ClrType);
            foreach (var edge in Relations.Where(e => e.Child == owned.Table))
            {
                if (edge.Columns.Skip(1).Any(col => entry.Property(col).CurrentValue is null))
                    continue; // nullable reference, never a nullable owner
                var id = entry.Property(edge.Columns[^1]).CurrentValue;
                if (id is not int)
                    throw new ForbiddenAccessException("Referencia comercial inválida.");
                var principalType = edge.Parent == "Roles" ? typeof(Rol) : OwnedTables.Single(t => t.Table == edge.Parent).Entity;
                var tracked = db.ChangeTracker.Entries().FirstOrDefault(p => p.Metadata.ClrType == principalType &&
                    Equals(p.Property("Id").CurrentValue, id));
                if (tracked is null)
                {
                    var entity = await db.FindAsync(principalType, new object?[] { id }, ct);
                    if (entity is not null) tracked = db.Entry(entity);
                }
                if (tracked is null || tracked.State == EntityState.Deleted ||
                    tracked.Property("EmpresaId").CurrentValue is not int ownerId || ownerId != tenant)
                    throw new ForbiddenAccessException("La referencia no pertenece a la empresa autorizada.");
                if (tracked.Entity is Rol rol && rol.Ambito != Solqaryn.Domain.Enums.AmbitoAutorizacion.Empresa)
                    throw new ForbiddenAccessException("El rol no es empresarial.");
                for (var i = 1; i < edge.Principal.Length - 1; i++)
                    if (!Equals(tracked.Property(edge.Principal[i]).CurrentValue, entry.Property(edge.Columns[i]).CurrentValue))
                        throw new ForbiddenAccessException("La variante no pertenece al producto indicado.");
            }
            if (entry.Entity is HistorialAplicacionImpuesto history)
            {
                var docType = history.DocumentoTipo switch
                {
                    "Venta" => typeof(Venta),
                    "Compra" => typeof(Compra),
                    _ => throw new ForbiddenAccessException("Tipo de documento fiscal no reconocido.")
                };
                var document = await db.FindAsync(docType, new object?[] { history.DocumentoId }, ct);
                if (document is null || db.Entry(document).Property("EmpresaId").CurrentValue is not int documentOwner || documentOwner != tenant)
                    throw new ForbiddenAccessException("El documento fiscal no pertenece a la empresa autorizada.");
            }
            foreach (var field in new[] { "AlmacenId", "AlmacenOrigenId", "AlmacenDestinoId" })
            {
                if (entry.Metadata.FindProperty(field) is null || entry.Property(field).CurrentValue is not int almacenId)
                    continue;
                if (!await db.Set<Almacen>().AnyAsync(a => a.Id == almacenId && a.Sucursal.EmpresaId == tenant, ct))
                    throw new ForbiddenAccessException("El almacén no pertenece a la empresa autorizada.");
            }
        }
    }

    private static async Task ValidateTraceabilityWritesAsync(AppDbContext db, CancellationToken ct)
    {
        var entries = db.ChangeTracker.Entries().Where(e =>
            (e.Entity is LoteInventario or SerieInventario) &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        if (entries.Length == 0) return;
        var tenant = db.AuthorizedEmpresaId;
        if (tenant is not > 0)
            throw new ForbiddenAccessException("La trazabilidad requiere autoridad empresarial privada.");

        async Task RequireOwnedVariantAsync(object? value)
        {
            if (value is not int variantId || variantId <= 0 ||
                !await db.Set<ProductoVariante>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(v => v.Id == variantId && EF.Property<int?>(v, "EmpresaId") == tenant, ct))
                throw new ForbiddenAccessException("La variante no pertenece a la empresa autorizada.");
        }

        foreach (var entry in entries)
        {
            var variant = entry.Property(nameof(LoteInventario.ProductoVarianteId)).CurrentValue;
            if (entry.State != EntityState.Added)
            {
                // A detached object cannot claim a different original parent.
                var persisted = await entry.GetDatabaseValuesAsync(ct);
                if (persisted is null ||
                    !Equals(persisted[nameof(LoteInventario.ProductoVarianteId)], variant))
                    throw new ForbiddenAccessException("La identidad trazable no pertenece a la variante indicada.");
                await RequireOwnedVariantAsync(persisted[nameof(LoteInventario.ProductoVarianteId)]);
            }
            if (entry.State == EntityState.Deleted) continue;
            await RequireOwnedVariantAsync(variant);
            if (entry.Entity is SerieInventario serie && serie.LoteInventarioId is int lotId &&
                !await db.Set<LoteInventario>().IgnoreQueryFilters().AsNoTracking()
                    .AnyAsync(l => l.Id == lotId && l.ProductoVarianteId == serie.ProductoVarianteId, ct))
                throw new ForbiddenAccessException("El lote no pertenece a la variante autorizada.");
        }
    }

    private static async Task ValidarCustodiaDevolucionClienteAsync(AppDbContext db, CancellationToken ct)
    {
        var movimientos = db.ChangeTracker.Entries<MovimientoInventario>().Where(e =>
            e.Entity.DevolucionClienteId.HasValue &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        var huellas = db.ChangeTracker.Entries<ReingresoFisicoDevolucionCliente>().Where(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        if (movimientos.Length == 0 && huellas.Length == 0) return;
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La custodia de la devolución requiere empresa privada y transacción.");
        foreach (var e in movimientos)
        {
            var m = e.Entity;
            if (e.State != EntityState.Added ||
                !await db.Set<DevolucionCliente>().AsNoTracking().AnyAsync(d => d.Id == m.DevolucionClienteId &&
                    EF.Property<int?>(d.Venta, "EmpresaId") == empresa && !d.Venta.Eliminado, ct))
                throw new ForbiddenAccessException("El Kardex de devolución no pertenece a la empresa autorizada o no es nuevo.");
        }
        foreach (var e in huellas)
        {
            var h = e.Entity;
            if (e.State == EntityState.Deleted || h.EmpresaId != empresa ||
                (e.State == EntityState.Modified && e.Properties.Any(x => x.IsModified &&
                    x.Metadata.Name != nameof(ReingresoFisicoDevolucionCliente.MovimientoReversionId))))
                throw new ForbiddenAccessException("No se puede alterar la identidad de la huella de devolución.");
            var origen = await db.Set<DevolucionClienteDetalle>().AsNoTracking().Where(d =>
                d.Id == h.DevolucionDetalleId && EF.Property<int?>(d.DevolucionCliente.Venta, "EmpresaId") == empresa &&
                d.ProductoVarianteId == h.ProductoVarianteId)
                .Select(d => new { d.DevolucionClienteId, d.DevolucionCliente.VentaId }).SingleOrDefaultAsync(ct);
            if (origen is null ||
                !await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                    EF.Property<int?>(m, "EmpresaId") == empresa && m.Id == h.MovimientoSalidaId &&
                    m.VentaId == origen.VentaId && m.ProductoVarianteId == h.ProductoVarianteId, ct) ||
                !await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                    EF.Property<int?>(m, "EmpresaId") == empresa && m.Id == h.MovimientoEntradaId &&
                    m.DevolucionClienteId == origen.DevolucionClienteId && m.ProductoVarianteId == h.ProductoVarianteId, ct))
                throw new ForbiddenAccessException("La huella no enlaza documentos y movimientos de la misma empresa.");
            if (h.MovimientoReversionId is int reversion &&
                !await db.Set<MovimientoInventario>().AsNoTracking().AnyAsync(m =>
                    EF.Property<int?>(m, "EmpresaId") == empresa && m.Id == reversion &&
                    m.DevolucionClienteId == origen.DevolucionClienteId && m.ProductoVarianteId == h.ProductoVarianteId &&
                    m.Causa == CausaMovimientoInventario.AnulacionDevolucionCliente, ct))
                throw new ForbiddenAccessException("No se acredita el movimiento inverso de la misma devolución.");
        }
    }

    private static async Task ValidatePhysicalWritesAsync(AppDbContext db, CancellationToken ct)
    {
        var entries = db.ChangeTracker.Entries().Where(e =>
            (e.Entity is Almacen or UbicacionAlmacen) &&
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted).ToArray();
        if (entries.Length == 0) return;
        var tenant = db.AuthorizedEmpresaId;
        if (tenant is not > 0)
            throw new ForbiddenAccessException("No hay autoridad empresarial de escritura física.");

        async Task RequireOwnedParentAsync(bool isWarehouse, object? value)
        {
            if (value is not int parentId || parentId <= 0)
                throw new ForbiddenAccessException("Referencia física no autorizada.");
            var owned = isWarehouse
                ? await db.Set<Sucursal>().AsNoTracking().AnyAsync(s => s.Id == parentId && s.EmpresaId == tenant && !s.Eliminado, ct)
                : await db.Set<Almacen>().AsNoTracking().AnyAsync(a => a.Id == parentId && a.Sucursal.EmpresaId == tenant && !a.Eliminado && !a.Sucursal.Eliminado, ct);
            if (!owned)
                throw new ForbiddenAccessException("La referencia física no pertenece a la empresa autorizada.");
        }

        foreach (var entry in entries)
        {
            var isWarehouse = entry.Entity is Almacen;
            var parent = isWarehouse ? nameof(Almacen.SucursalId) : nameof(UbicacionAlmacen.AlmacenId);
            if (entry.State != EntityState.Added)
            {
                // Do not trust detached objects or their claimed original owner.
                var persisted = await entry.GetDatabaseValuesAsync(ct);
                if (persisted is null)
                    throw new ForbiddenAccessException("El recurso físico no pertenece a la empresa autorizada.");
                await RequireOwnedParentAsync(isWarehouse, persisted[parent]);
            }
            if (entry.State != EntityState.Deleted)
                await RequireOwnedParentAsync(isWarehouse, entry.Property(parent).CurrentValue);
        }
    }

    private static async Task ValidateGalleryWritesAsync(AppDbContext db, CancellationToken ct)
    {
        foreach (var entry in db.ChangeTracker.Entries<CategoriaGaleria>().Where(e =>
            e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var tenant = db.AuthorizedEmpresaId;
            if (tenant is not > 0 || entry.Entity.EmpresaId != tenant)
                throw new ForbiddenAccessException("La galería no pertenece a la empresa autorizada.");
            if (entry.State != EntityState.Added)
            {
                var saved = await entry.GetDatabaseValuesAsync(ct);
                if (saved is null || saved["EmpresaId"] is not int owner || owner != tenant ||
                    saved[QaCommercialOwnershipV3.GalleryColumn] is not int verified || verified != entry.Entity.CategoriaId)
                    throw new ForbiddenAccessException("Galería histórica sin relación empresarial acreditada.");
            }
            if (entry.State == EntityState.Deleted) continue;
            if (!await db.Categorias.AnyAsync(c => c.Id == entry.Entity.CategoriaId &&
                EF.Property<int?>(c, "EmpresaId") == tenant, ct))
                throw new ForbiddenAccessException("La categoría no pertenece a la empresa autorizada.");
            entry.Property(QaCommercialOwnershipV3.GalleryColumn).CurrentValue = entry.Entity.CategoriaId;
        }
    }
}
