using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaFn03RecepcionKardexCosteadaMySqlTests
{
    [Theory]
    [InlineData(MetodoCosteoInventario.FIFO, 1280, false)]
    [InlineData(MetodoCosteoInventario.FIFO, 1000, true)]
    [InlineData(MetodoCosteoInventario.PromedioPonderado, 1440, false)]
    [InlineData(MetodoCosteoInventario.PromedioPonderado, 1000, true)]
    [InlineData(MetodoCosteoInventario.Estandar, 1320, false)]
    [InlineData(MetodoCosteoInventario.Estandar, 1100, true)]
    public async Task Recepciones_reales_valoran_salida_del_mismo_almacen(MetodoCosteoInventario metodo, int costoEsperado, bool anular)
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_fn03_rec_{Guid.NewGuid():N};User=root;Password=qa-local-fixture-only;SslMode=Required;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var http = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        try
        {
            int empresa, almacen;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var owner = new Empresa("QA recepción costeada");
                setup.Add(owner);
                await setup.SaveChangesAsync();
                empresa = owner.Id;
                await using var tx = await setup.Database.BeginTransactionAsync();
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup, empresa);
                var sucursal = new Sucursal { EmpresaId = empresa, Codigo = "QAFN03R", Nombre = "Sucursal sintética" };
                var bodega = new Almacen { Sucursal = sucursal, Codigo = "QAFN03R-A", Nombre = "Bodega sintética", Tipo = TipoAlmacen.Bodega };
                setup.AddRange(sucursal, bodega);
                await setup.SaveChangesAsync();
                almacen = bodega.Id;
                await tx.CommitAsync();
            }

            http.HttpContext!.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa;
            int varianteId, salidaId, primeraId, segundaId;
            await using (var db = new AppDbContext(options, httpContextAccessor: http))
            {
                var categoria = new Categoria { Nombre = "QA recepción" };
                var proveedor = new Proveedor { Nombre = "Proveedor ficticio" };
                var tipo = await db.TipoClientes.Where(x => x.EsPredeterminado).Select(x => x.Id).SingleAsync();
                var cliente = new Cliente { Nombre = "Cliente ficticio", TipoClienteId = tipo };
                db.AddRange(categoria, proveedor, cliente);
                await db.SaveChangesAsync();
                // Fixture histórico: sólo datos sintéticos pre-GEO04, fuera de la API.
                await using(var historico=new AppDbContext(options))
                {
                    var cLegado=await historico.Clientes.SingleAsync(x=>x.Id==cliente.Id);
                    var pLegado=await historico.Proveedores.SingleAsync(x=>x.Id==proveedor.Id);
                    cLegado.IdentidadORTN="0801199900001";pLegado.Documento="0801199900002";
                    await historico.SaveChangesAsync();
                }
                await db.Entry(cliente).ReloadAsync();await db.Entry(proveedor).ReloadAsync();
                var producto = new Producto { Nombre = "Producto QA recepción", CategoriaId = categoria.Id, Costo = 120m, Precio = 160m };
                db.Add(producto);
                await db.SaveChangesAsync();
                var variante = new ProductoVariante { ProductoId = producto.Id, Sku = "QAFN03-RECEPCION" };
                db.Add(variante);
                await db.SaveChangesAsync();
                varianteId = variante.Id;
                var existencia = new ExistenciaVariante { ProductoVarianteId = variante.Id, AlmacenId = almacen };
                existencia.EstablecerStocks(0, 0, 0, 0, null);
                db.Add(existencia);
                await new PoliticaCosteoInventarioRepository(db).AddAsync(
                    PoliticaCosteoInventario.Crear(empresa, metodo, DateTime.UtcNow.AddMinutes(-10), "QA sin despliegue"));
                if (metodo == MetodoCosteoInventario.Estandar)
                    db.Set<CostoEstandarInventario>().Add(CostoEstandarInventario.Crear(variante.Id, 110m, DateTime.UtcNow.AddMinutes(-10), "Estándar QA"));
                await db.SaveChangesAsync();

                var writer = new KardexMovimientoWriter(new MovimientoInventarioRepository(db, new ScopeNoUsado()));
                var registrar = new RecepcionCompraKardexRegistrar(writer, new UsuarioDePrueba(), new CosteoRecepcionConfirmada(db));
                var materializador = new RecepcionCompraExistenciaMaterializador(
                    new ExistenciaVarianteConcurrencyService(db, new ExistenciaVarianteRepository(db)));

                async Task<int> ConfirmarEntrada(string referencia, decimal costo)
                {
                    var oc = new OrdenCompra { NumeroOrden = $"OC-{referencia}", ProveedorId = proveedor.Id, ProveedorNombreSnapshot = proveedor.Nombre };
                    var linea = new OrdenCompraDetalle { OrdenCompra = oc, ProductoId = producto.Id, ProductoVarianteId = variante.Id };
                    linea.EstablecerValores(10m, costo);
                    db.AddRange(oc, linea);
                    await db.SaveChangesAsync();
                    var rec = new RecepcionCompra { NumeroRecepcion = $"REC-{referencia}", OrdenCompraId = oc.Id };
                    var detalle = new RecepcionCompraDetalle { RecepcionCompra = rec, OrdenCompraDetalleId = linea.Id,
                        ProductoId = producto.Id, ProductoVarianteId = variante.Id, AlmacenId = almacen, CostoUnitarioSnapshot = costo };
                    detalle.EstablecerCantidades(10m);
                    rec.Detalles.Add(detalle);
                    db.Add(rec);
                    await db.SaveChangesAsync();

                    await using var tx = await db.Database.BeginTransactionAsync();
                    await registrar.PrepararCosteoConfirmacionAsync();
                    var cambios = await materializador.AplicarAsync(rec.Detalles);
                    await registrar.RegistrarConfirmacionAsync(rec, cambios);
                    // El caso prueba la integración materializador/registrador, no el endpoint HTTP.
                    await tx.CommitAsync();
                    return rec.Id;
                }

                primeraId = await ConfirmarEntrada("QA1", 100m);
                if (anular)
                {
                    var rec = await db.Set<RecepcionCompra>().Include(x => x.Detalles).SingleAsync(x => x.Id == primeraId);
                    await using (var txPolitica = await db.Database.BeginTransactionAsync())
                    {
                    var politicas = new PoliticaCosteoInventarioRepository(db);
                    var original = (await politicas.GetVigenteAsync(empresa, tracking: true))!;
                    var corte = DateTime.UtcNow;
                    original.Cerrar(corte);
                    await db.SaveChangesAsync();
                    await politicas.AddAsync(PoliticaCosteoInventario.Crear(empresa,
                        metodo == MetodoCosteoInventario.FIFO ? MetodoCosteoInventario.Estandar : MetodoCosteoInventario.FIFO,
                        corte, "Cambio sintético después de recibir"));
                    await db.SaveChangesAsync();
                    await txPolitica.CommitAsync();
                    }
                    await using (var txAnulacion = await db.Database.BeginTransactionAsync())
                    {
                        var transiciones = await materializador.RevertirAsync(rec.Detalles);
                        await registrar.RegistrarAnulacionAsync(rec, transiciones);
                        await txAnulacion.CommitAsync();
                    }
                    await using var lectura = new AppDbContext(options, httpContextAccessor: http);
                    var mov = await lectura.MovimientosInventario.AsNoTracking()
                        .SingleAsync(x => x.RecepcionCompraId == primeraId && x.Causa == CausaMovimientoInventario.AnulacionRecepcionCompra);
                    Assert.Equal(10, mov.StockAnterior);
                    Assert.Equal(0, mov.StockNuevo);
                    Assert.Equal(0, await lectura.Set<ExistenciaVariante>().Where(x =>
                        x.ProductoVarianteId == varianteId && x.AlmacenId == almacen).Select(x => x.StockFisico).SingleAsync());
                    var revertido = await lectura.Set<AsignacionCostoMovimientoInventario>()
                        .Where(x => x.MovimientoInventarioId == mov.Id).SingleAsync();
                    Assert.Equal(metodo, revertido.Metodo);
                    Assert.Equal((decimal)costoEsperado, revertido.Cantidad * revertido.CostoUnitario);
                    var existenciasCapa = await lectura.Set<CapaCostoInventario>().Where(x => x.ProductoVarianteId == varianteId).ToListAsync();
                    if (metodo == MetodoCosteoInventario.FIFO) Assert.Equal(0, Assert.Single(existenciasCapa).CantidadRestante);
                    else Assert.Empty(existenciasCapa);
                    var reversas = await lectura.Set<VariacionCostoEstandarInventario>()
                        .Where(x => x.ProductoVarianteId == varianteId).OrderBy(x => x.Id).ToListAsync();
                    if (metodo == MetodoCosteoInventario.Estandar)
                        Assert.Equal(new[] { -100m, 100m }, reversas.Select(x => x.VariacionTotal));
                    else Assert.Empty(reversas);
                    return;
                }
                segundaId = await ConfirmarEntrada("QA2", 140m);

                var venta = new Venta { NumeroVenta = "QAFN03-RECEPCION-V1", ClienteId = cliente.Id, ClienteNombre = cliente.Nombre, Fecha = DateTime.UtcNow, Subtotal = 1920m, Total = 1920m };
                db.Add(venta);
                await db.SaveChangesAsync();
                await using var tx = await db.Database.BeginTransactionAsync();
                var salida = new MovimientoInventario { ProductoId = producto.Id, ProductoVarianteId = variante.Id, AlmacenId = almacen,
                    Tipo = TipoMovimientoInventario.Salida, Causa = CausaMovimientoInventario.Venta, Cantidad = 12,
                    StockAnterior = 20, StockNuevo = 8, Fecha = DateTime.UtcNow, ReferenciaId = venta.Id, VentaId = venta.Id,
                    ReferenciaTipo = "Venta", CorrelationId = "qafn03-recepcion-salida", CostoUnitario = 777m };
                db.Add(salida);
                await db.SaveChangesAsync();
                salidaId = salida.Id;
                Assert.Equal((decimal)costoEsperado, (await new CosteoSalidaMovimientoRepository(db).RegistrarSalidaAsync(salidaId)).CostoTotal);
                await tx.CommitAsync();
            }

            await using var verificacion = new AppDbContext(options, httpContextAccessor: http);
            var movimientos = await verificacion.MovimientosInventario.AsNoTracking()
                .Where(m => m.RecepcionCompraId == primeraId || m.RecepcionCompraId == segundaId)
                .OrderBy(m => m.RecepcionCompraId).ToListAsync();
            Assert.Equal(2, movimientos.Count);
            Assert.All(movimientos, m => Assert.Equal(almacen, m.AlmacenId));
            Assert.Equal(new[] { 10, 20 }, movimientos.Select(m => m.StockNuevo));
            Assert.Equal(20, await verificacion.Set<ExistenciaVariante>().AsNoTracking()
                .Where(e => e.ProductoVarianteId == varianteId && e.AlmacenId == almacen).Select(e => e.StockFisico).SingleAsync());
            var capas = await verificacion.Set<CapaCostoInventario>().AsNoTracking()
                .Where(c => c.ProductoVarianteId == varianteId && c.AlmacenId == almacen).OrderBy(c => c.Id).ToListAsync();
            if (metodo == MetodoCosteoInventario.FIFO)
            {
                Assert.Equal(movimientos.Select(m => (int?)m.Id), capas.Select(c => c.MovimientoInventarioOrigenId));
                Assert.Equal(new[] { 0, 8 }, capas.Select(c => c.CantidadRestante));
            }
            else Assert.Empty(capas);
            var variaciones = await verificacion.Set<VariacionCostoEstandarInventario>().AsNoTracking()
                .Where(v => v.ProductoVarianteId == varianteId).OrderBy(v => v.Id).ToListAsync();
            if (metodo == MetodoCosteoInventario.Estandar)
                Assert.Equal(new[] { -100m, 300m }, variaciones.Select(v => v.VariacionTotal));
            else Assert.Empty(variaciones);
            var asignaciones = await verificacion.Set<AsignacionCostoMovimientoInventario>().AsNoTracking()
                .Where(a => a.MovimientoInventarioId == salidaId).ToListAsync();
            Assert.Equal((decimal)costoEsperado, asignaciones.Sum(a => a.Cantidad * a.CostoUnitario));
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    private sealed class ScopeNoUsado : IUsuarioScopeService
    {
        public Task<UsuarioScopeActual?> ObtenerActualAsync() => Task.FromResult<UsuarioScopeActual?>(null);
    }

    private sealed class UsuarioDePrueba : ICurrentUserService
    {
        public int? UsuarioId => null;
        public string? NombreUsuario => "Prueba QA";
        public string? NombreCompleto => "Prueba QA";
        public int? RolId => null;
        public bool EsAdministrador => false;
        public bool EstaAutenticado => true;
    }
}
