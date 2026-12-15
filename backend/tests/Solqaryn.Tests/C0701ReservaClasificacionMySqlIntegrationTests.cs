using System.Security.Claims;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Security;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

// C07-01.M06.06: real service, repositories, transactions, audit and Oracle MySQL.
// The server-side tenant marker and actor claims are synthetic fixture inputs.
// This is A3 persistence/service integration, not HTTP JWT/RBAC certification.
[Trait("Category", "Integration")]
public sealed class C0701ReservaClasificacionMySqlIntegrationTests
{
    private sealed record Seed(int OrderId, int WarehouseId, int[] Products, int[] Variants, int[] Stocks, string Suffix, int ServiceId);

    [Fact]
    public async Task MixedClassification_DeniesWithoutEffects_ThenAuditFailureRollsBack_AndReplayIsIdempotent()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL 8.4 connection required.");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") || origin.Port != 3306)
            throw new InvalidOperationException("Only isolated MySQL localhost:3306 is allowed.");
        var isolated = new MySqlConnectionStringBuilder(origin.ConnectionString)
        {
            Database = "v44_c0701_reserva_" + Guid.NewGuid().ToString("N")
        };
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        int actor = 0;
        HttpContextAccessor Access(int tenant)
        {
            var h = new DefaultHttpContext();
            h.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
            h.TraceIdentifier = "qa-" + Guid.NewGuid().ToString("N");
            h.User = new ClaimsPrincipal(new ClaimsIdentity(new[]
            {
                new Claim("id", actor.ToString()),
                new Claim("nombreUsuario", "qa-reserva"),
                new Claim("nombreCompleto", "QA Reserva")
            }, "IntegrationFixture"));
            return new HttpContextAccessor { HttpContext = h };
        }

        PedidoVentaService Compose(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new PedidoVentaService(new PedidoVentaRepository(db), new CotizacionRepository(db),
                new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                current, new UnitOfWork(db), new ReservaInventarioRepository(db),
                new ProductoVarianteRepository(db),
                new ExistenciaVarianteConcurrencyService(db, new ExistenciaVarianteRepository(db)),
                new ProductoRepository(db));
        }

        ReservaInventarioService ComposeReserva(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new ReservaInventarioService(new ReservaInventarioRepository(db),
                new ProductoVarianteRepository(db),
                new ExistenciaVarianteConcurrencyService(db, new ExistenciaVarianteRepository(db)),
                current, new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                new UnitOfWork(db), new ProductoRepository(db));
        }

        PreparacionPedidoVentaService ComposePreparacion(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new PreparacionPedidoVentaService(new PreparacionPedidoVentaRepository(db),
                new PedidoVentaRepository(db), new ReservaInventarioRepository(db),
                new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                current, new UnitOfWork(db));
        }

        async Task<Seed> AddOrderAsync(int tenant, string suffix)
        {
            await using var db = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
            var type = new TipoCliente { Codigo = "QA_" + suffix, Nombre = "QA " + suffix,
                NombreNormalizado = "QA_" + suffix, Activo = true };
            db.TipoClientes.Add(type);
            var branch = new Sucursal { EmpresaId = tenant, Codigo = "QA_" + suffix, Nombre = "QA " + suffix };
            db.Set<Sucursal>().Add(branch);
            await db.SaveChangesAsync();
            var client = new Cliente { Nombre = "QA " + suffix, TipoClienteId = type.Id };
            var warehouse = new Almacen { SucursalId = branch.Id, Codigo = "QA_WH_" + suffix,
                Nombre = "QA " + suffix, Tipo = TipoAlmacen.Bodega };
            db.Clientes.Add(client);
            db.Set<Almacen>().Add(warehouse);
            var products = Enumerable.Range(1, 2).Select(i => new Producto {
                Nombre = "QA " + suffix + i, Precio = 25m, Costo = 12m, Cantidad = 10,
                TipoInventario = TipoInventario.MercaderiaVenta }).ToArray();
            db.Productos.AddRange(products);
            await db.SaveChangesAsync();
            var marca = new Marca { Nombre = "QA Marca " + suffix };
            var modelo = new Modelo { Nombre = "QA Modelo " + suffix, Marca = marca };
            var color = new Color { Nombre = "QA Color " + suffix };
            var talla = new Talla { Nombre = "QA Talla " + suffix };
            db.AddRange(marca, modelo, color, talla);
            await db.SaveChangesAsync();
            var variants = products.Select((p, i) => new ProductoVariante {
                ProductoId = p.Id, Sku = "QA_" + suffix + i, Cantidad = 10, Precio = 25m, Costo = 12m,
                MarcaId = marca.Id, ModeloId = modelo.Id, ColorId = color.Id, TallaId = talla.Id }).ToArray();
            db.ProductoVariantes.AddRange(variants);
            await db.SaveChangesAsync();
            var stocks = variants.Select(v => {
                var e = new ExistenciaVariante { ProductoVarianteId = v.Id, AlmacenId = warehouse.Id };
                e.EstablecerStocks(10, 0, 0, 0, null);
                return e;
            }).ToArray();
            db.ExistenciasVariante.AddRange(stocks);
            var quote = new Cotizacion { ClienteId = client.Id, Cliente = client, ClienteNombreSnapshot = client.Nombre };
            for (int i = 0; i < products.Length; i++)
            {
                var line = new CotizacionDetalle { ProductoId = products[i].Id, Producto = products[i],
                    ProductoVarianteId = variants[i].Id, ProductoSkuSnapshot = variants[i].Sku,
                    ProductoNombreSnapshot = products[i].Nombre, TipoInventarioSnapshot = products[i].TipoInventario };
                line.EstablecerValores(i == 0 ? 2m : 1m, 25m);
                quote.Detalles.Add(line);
            }
            // Servicio persistente sin variante: su cantidad fraccionaria es comercial.
            var servicio = new Producto { Nombre = "QA Servicio " + suffix, Precio = 40m,
                Cantidad = 0, TipoInventario = TipoInventario.ServicioNoInventariable };
            db.Productos.Add(servicio);
            await db.SaveChangesAsync();
            var lineaServicio = new CotizacionDetalle { ProductoId = servicio.Id, Producto = servicio,
                ProductoNombreSnapshot = servicio.Nombre, TipoInventarioSnapshot = servicio.TipoInventario };
            lineaServicio.EstablecerValores(1.5m, 40m);
            quote.Detalles.Add(lineaServicio);
            db.Cotizaciones.Add(quote);
            await db.SaveChangesAsync();
            quote.Enviar(actor, DateTime.UtcNow);
            quote.Aceptar(actor, DateTime.UtcNow);
            await db.SaveChangesAsync();
            var order = PedidoVenta.CrearDesdeCotizacion(quote);
            order.EstablecerIdempotencia("qa-reserva-" + suffix, new string('a', 64));
            db.PedidosVenta.Add(order);
            await db.SaveChangesAsync();
            return new Seed(order.Id, warehouse.Id, products.Select(p => p.Id).ToArray(),
                variants.Select(v => v.Id).ToArray(), stocks.Select(e => e.Id).ToArray(), suffix, servicio.Id);
        }

        static ConfirmarPedidoVentaDto Request(Seed s)
        {
            var dto = new ConfirmarPedidoVentaDto();
            for (int i = 0; i < s.Variants.Length; i++)
                dto.Asignaciones.Add(new AsignacionReservaPedidoDto {
                    ProductoVarianteId = s.Variants[i], AlmacenId = s.WarehouseId, Cantidad = i == 0 ? 2 : 1 });
            return dto;
        }

        async Task AssertConflictoBloqueoInventarioAsync(AppDbContext stale, Seed seed)
        {
            await using var tx = await stale.Database.BeginTransactionAsync();
            var inventario = new InventarioConcurrencyService(stale,
                new ProductoRepository(stale), new ProductoVarianteRepository(stale));
            var conflict = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                inventario.BloquearYValidarInventarioAsync(new[]
                {
                    new Solqaryn.Application.Interfaces.InventarioDemanda(
                        seed.Products[1], seed.Variants[1], 1)
                }));
            Assert.Contains("inventario cambió", conflict.Message, StringComparison.OrdinalIgnoreCase);
            await tx.RollbackAsync();
        }

        async Task ConfirmWithRenamedLabelsAsync(int tenant, Seed s)
        {
            var access = Access(tenant);
            await using var stale = new AppDbContext(options, tenantHttpContextAccessor: access);
            var tracked = await stale.ProductoVariantes.Include(v => v.Marca).Include(v => v.Modelo)
                .Include(v => v.Color).Include(v => v.Talla).SingleAsync(v => v.Id == s.Variants[0]);
            Assert.Equal("QA Marca " + s.Suffix, tracked.Marca!.Nombre);
            Assert.Equal("QA Modelo " + s.Suffix, tracked.Modelo!.Nombre);
            Assert.Equal("QA Color " + s.Suffix, tracked.Color!.Nombre);
            Assert.Equal("QA Talla " + s.Suffix, tracked.Talla!.Nombre);
            await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: access))
            {
                (await writer.Marcas.SingleAsync(x => x.Id == tracked.MarcaId)).Nombre += " vigente";
                (await writer.Modelos.SingleAsync(x => x.Id == tracked.ModeloId)).Nombre += " vigente";
                (await writer.Colores.SingleAsync(x => x.Id == tracked.ColorId)).Nombre += " vigente";
                (await writer.Tallas.SingleAsync(x => x.Id == tracked.TallaId)).Nombre += " vigente";
                await writer.SaveChangesAsync();
            }
            Assert.Equal("QA Marca " + s.Suffix, tracked.Marca.Nombre);
            Assert.Equal("QA Modelo " + s.Suffix, tracked.Modelo.Nombre);
            Assert.Equal("QA Color " + s.Suffix, tracked.Color.Nombre);
            Assert.Equal("QA Talla " + s.Suffix, tracked.Talla.Nombre);
            await Compose(stale, access).ConfirmarAsync(s.OrderId, Request(s));
        }

        async Task VerifyAsync(int tenant, Seed s, bool confirmed)
        {
            await using var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
            var order = await verify.PedidosVenta.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == s.OrderId);
            Assert.Equal(135m, order.Total);
            Assert.Equal(3, order.Detalles.Count);
            var servicio = Assert.Single(order.Detalles.Where(x => x.ProductoId == s.ServiceId));
            Assert.Equal(TipoInventario.ServicioNoInventariable, servicio.TipoInventarioSnapshot);
            Assert.Null(servicio.ProductoVarianteId);
            Assert.Equal(1.5m, servicio.Cantidad);
            Assert.Equal(40m, servicio.PrecioUnitario);
            Assert.False(await verify.ProductoVariantes.AnyAsync(x => x.ProductoId == s.ServiceId));
            Assert.Equal(0, (await verify.Productos.SingleAsync(x => x.Id == s.ServiceId)).Cantidad);
            Assert.Equal(tenant, order.EmpresaId);
            Assert.Equal(confirmed ? EstadoPedidoVenta.Confirmado : EstadoPedidoVenta.Borrador, order.Estado);
            for (int i = 0; i < s.Stocks.Length; i++)
            {
                var e = await verify.ExistenciasVariante.AsNoTracking().SingleAsync(x => x.Id == s.Stocks[i]);
                var expected = confirmed ? (i == 0 ? 2 : 1) : 0;
                Assert.Equal(10, e.StockFisico);
                Assert.Equal(expected, e.StockReservado);
                Assert.Equal(10 - expected, e.StockDisponible);
            }
            var reservations = await verify.ReservasInventario.AsNoTracking().Include(x => x.Detalles)
                .Where(x => x.PedidoVentaId == s.OrderId).ToListAsync();
            var audit = await verify.RegistrosAuditoria.AsNoTracking()
                .Where(x => x.EmpresaId == tenant && x.Accion == AccionPermiso.Confirmar &&
                    ((x.Entidad == nameof(PedidoVenta) && x.ReferenciaId == s.OrderId) ||
                     x.Entidad == nameof(ReservaInventario))).ToListAsync();
            if (!confirmed)
            {
                Assert.Empty(reservations);
                Assert.Empty(audit);
            }
            else
            {
                var reservation = Assert.Single(reservations);
                Assert.Equal(EstadoReservaInventario.Activa, reservation.Estado);
                Assert.Equal(2, reservation.Detalles.Count);
                Assert.All(reservation.Detalles, detail =>
                {
                    Assert.Equal("QA Marca " + s.Suffix + " vigente", detail.ProductoMarcaSnapshot);
                    Assert.Equal("QA Modelo " + s.Suffix + " vigente", detail.ProductoModeloSnapshot);
                    Assert.Equal("QA Color " + s.Suffix + " vigente", detail.ProductoColorSnapshot);
                    Assert.Equal("QA Talla " + s.Suffix + " vigente", detail.ProductoTallaSnapshot);
                });
                Assert.Equal(2, audit.Count);
                Assert.Contains(audit, x => x.Entidad == nameof(PedidoVenta) && x.ReferenciaId == s.OrderId);
                Assert.Contains(audit, x => x.Entidad == nameof(ReservaInventario) && x.ReferenciaId == reservation.Id);
            }
        }

        try
        {
            int a, b;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var ea = new Empresa("QA Reserva A");
                var eb = new Empresa("QA Reserva B");
                setup.Set<Empresa>().AddRange(ea, eb);
                var role = new Rol { Nombre = "QA Reserva", NombreNormalizado = "QA_RESERVA",
                    EsSistema = true, Activo = true };
                setup.Roles.Add(role);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var user = new Usuario { NombreUsuario = "qa-reserva", NombreCompleto = "QA Reserva",
                    PasswordHash = "fixture-no-login", RolId = role.Id, Activo = true };
                setup.Usuarios.Add(user);
                await setup.SaveChangesAsync();
                actor = user.Id;
                setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(actor, a, role.Id), new UsuarioEmpresa(actor, b, role.Id));
                await setup.SaveChangesAsync();
            }
            Assert.NotEqual(a, b);
            var sa = await AddOrderAsync(a, "A");
            var sb = await AddOrderAsync(b, "B");

            // Cross-tenant order cannot be resolved by the real SQL locking repository.
            var cross = Access(a);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: cross))
                await Assert.ThrowsAsync<ResourceNotFoundException>(() => Compose(db, cross).ConfirmarAsync(sb.OrderId, Request(sb)));

            // A historical non-commercial line must not reserve even if the current catalog is merchandise.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.Equal(1, await writer.Set<PedidoVentaDetalle>()
                        .Where(x => x.PedidoVentaId == seed.OrderId && x.ProductoId == seed.Products[1])
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.TipoInventarioSnapshot, (TipoInventario?)TipoInventario.InsumoAdministrativo)));
                }
                await using (var deniedSnapshot = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(deniedSnapshot, access).ConfirmarAsync(seed.OrderId, Request(seed)));
                    Assert.Contains("snapshot comercial", error.Message);
                }
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.Equal(1, await writer.Set<PedidoVentaDetalle>()
                        .Where(x => x.PedidoVentaId == seed.OrderId && x.ProductoId == seed.Products[1])
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.TipoInventarioSnapshot, (TipoInventario?)TipoInventario.MercaderiaVenta)));
                }
            }

            // La reclasificación vigente del servicio debe impedir toda reserva física.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var servicio = await writer.Productos.SingleAsync(x => x.Id == seed.ServiceId);
                    servicio.TipoInventario = TipoInventario.InsumoAdministrativo;
                    await writer.SaveChangesAsync();
                }
                await using (var deniedService = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        Compose(deniedService, access).ConfirmarAsync(seed.OrderId, Request(seed)));
                    Assert.Contains("no disponibles para reserva comercial", error.Message);
                }
                await VerifyAsync(tenant, seed, false);
                access = Access(tenant);
                await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var servicio = await restore.Productos.SingleAsync(x => x.Id == seed.ServiceId);
                    servicio.TipoInventario = TipoInventario.ServicioNoInventariable;
                    await restore.SaveChangesAsync();
                }
            }

            // Un servicio legado incompatible tampoco permite reservar la mercancía de un pedido mixto.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.Equal(1, await writer.Productos.Where(x => x.Id == seed.ServiceId)
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.Modelo, "QA legado fisico")));
                }
                await using (var deniedLegacyService = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        Compose(deniedLegacyService, access).ConfirmarAsync(seed.OrderId, Request(seed)));
                    Assert.Contains("no disponibles para reserva comercial", error.Message);
                }
                await VerifyAsync(a, sa, false);
                await VerifyAsync(b, sb, false);
                access = Access(tenant);
                await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal(1, await restore.Productos.Where(x => x.Id == seed.ServiceId)
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.Modelo, string.Empty)));
            }

            // A stale tracked product must not override the SQL row acquired under lock.
            // Prove both tenant directions before the existing fresh-context cases.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using var stale = new AppDbContext(options, tenantHttpContextAccessor: access);
                var cached = await stale.Productos.SingleAsync(x => x.Id == seed.Products[1]);
                Assert.Equal(TipoInventario.MercaderiaVenta, cached.TipoInventario);

                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.Productos.SingleAsync(x => x.Id == seed.Products[1]);
                    current.TipoInventario = TipoInventario.InsumoAdministrativo;
                    await writer.SaveChangesAsync();
                }
                Assert.Equal(TipoInventario.MercaderiaVenta, cached.TipoInventario);

                await AssertConflictoBloqueoInventarioAsync(stale, seed);
                var deniedStale = await Assert.ThrowsAsync<BusinessRuleException>(
                    () => Compose(stale, access).ConfirmarAsync(seed.OrderId, Request(seed)));
                Assert.Contains("no disponibles para reserva comercial", deniedStale.Message);
                await VerifyAsync(a, sa, false);
                await VerifyAsync(b, sb, false);

                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.Productos.SingleAsync(x => x.Id == seed.Products[1]);
                    current.TipoInventario = TipoInventario.MercaderiaVenta;
                    await writer.SaveChangesAsync();
                }
            }

            // A variant tracked before deactivation must not be accepted by a later locking query.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using var stale = new AppDbContext(options, tenantHttpContextAccessor: access);
                var cached = await stale.ProductoVariantes.SingleAsync(x => x.Id == seed.Variants[1]);
                Assert.True(cached.Activo);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.ProductoVariantes.SingleAsync(x => x.Id == seed.Variants[1]);
                    current.Activo = false;
                    await writer.SaveChangesAsync();
                }
                Assert.True(cached.Activo);
                await AssertConflictoBloqueoInventarioAsync(stale, seed);
                var deniedVariant = await Assert.ThrowsAsync<BusinessRuleException>(
                    () => Compose(stale, access).ConfirmarAsync(seed.OrderId, Request(seed)));
                Assert.Contains("no está activa para reservar inventario", deniedVariant.Message);
                await VerifyAsync(a, sa, false);
                await VerifyAsync(b, sb, false);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.ProductoVariantes.SingleAsync(x => x.Id == seed.Variants[1]);
                    current.Activo = true;
                    await writer.SaveChangesAsync();
                }
            }

            // Identical tracked rows must still pass; computed shadow variant keys
            // must not be mistaken for a conflict. A later quantity change must fail closed.
            foreach (var (tenant, seed) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                await using var stale = new AppDbContext(options, tenantHttpContextAccessor: access);
                var product = await stale.Productos.SingleAsync(x => x.Id == seed.Products[1]);
                var variant = await stale.ProductoVariantes.SingleAsync(x => x.Id == seed.Variants[1]);
                var quantity = variant.Cantidad;
                await using (var tx = await stale.Database.BeginTransactionAsync())
                {
                    var inventario = new InventarioConcurrencyService(stale,
                        new ProductoRepository(stale), new ProductoVarianteRepository(stale));
                    var locked = await inventario.BloquearYValidarInventarioAsync(new[]
                    {
                        new Solqaryn.Application.Interfaces.InventarioDemanda(product.Id, variant.Id, 1)
                    });
                    Assert.Same(product, locked.Productos[product.Id]);
                    Assert.Same(variant, locked.Variantes[variant.Id]);
                    await tx.RollbackAsync();
                }

                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.ProductoVariantes.SingleAsync(x => x.Id == variant.Id);
                    current.Cantidad = quantity - 1;
                    await writer.SaveChangesAsync();
                }
                Assert.Equal(quantity, variant.Cantidad);
                await AssertConflictoBloqueoInventarioAsync(stale, seed);
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var current = await writer.ProductoVariantes.SingleAsync(x => x.Id == variant.Id);
                    Assert.Equal(quantity - 1, current.Cantidad);
                    current.Cantidad = quantity;
                    await writer.SaveChangesAsync();
                }
                await VerifyAsync(a, sa, false);
                await VerifyAsync(b, sb, false);
            }

            // A draft exists before a product is reclassified; its other line stays commercial.
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(a)))
            {
                var p = await db.Productos.SingleAsync(x => x.Id == sa.Products[1]);
                p.TipoInventario = TipoInventario.InsumoAdministrativo;
                await db.SaveChangesAsync();
            }
            var denied = Access(a);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: denied))
            {
                var error = await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(db, denied).ConfirmarAsync(sa.OrderId, Request(sa)));
                Assert.Contains("no disponibles para reserva comercial", error.Message);
            }
            await VerifyAsync(a, sa, false);
            await VerifyAsync(b, sb, false);

            // Restore the synthetic product; fail a real audit INSERT after reservation and stock writes.
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(a)))
            {
                var p = await db.Productos.SingleAsync(x => x.Id == sa.Products[1]);
                p.TipoInventario = TipoInventario.MercaderiaVenta;
                await db.SaveChangesAsync();
            }
            await using (var ddl = new AppDbContext(options))
                await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_reserva_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-reserva-rollback'");
            try
            {
                var failure = Access(a);
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: failure);
                var error = await Assert.ThrowsAsync<DbUpdateException>(() => Compose(db, failure).ConfirmarAsync(sa.OrderId, Request(sa)));
                Assert.Contains("qa-reserva-rollback", error.ToString());
            }
            finally
            {
                await using var ddl = new AppDbContext(options);
                await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_reserva_audit_fail");
            }
            await VerifyAsync(a, sa, false);
            await VerifyAsync(b, sb, false);

            // After rollback, same request succeeds; a committed replay cannot reserve again.
            for (int attempt = 0; attempt < 2; attempt++)
            {
                if (attempt == 0)
                    await ConfirmWithRenamedLabelsAsync(a, sa);
                else
                {
                    var access = Access(a);
                    await using var db = new AppDbContext(options, tenantHttpContextAccessor: access);
                    await Compose(db, access).ConfirmarAsync(sa.OrderId, Request(sa));
                }
                await VerifyAsync(a, sa, true);
                await VerifyAsync(b, sb, false);
            }

            // Reverse denial and independent success/replay in company B.
            var reverse = Access(b);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: reverse))
                await Assert.ThrowsAsync<ResourceNotFoundException>(() => Compose(db, reverse).ConfirmarAsync(sa.OrderId, Request(sa)));
            await VerifyAsync(a, sa, true);
            await VerifyAsync(b, sb, false);
            for (int attempt = 0; attempt < 2; attempt++)
            {
                if (attempt == 0)
                    await ConfirmWithRenamedLabelsAsync(b, sb);
                else
                {
                    var access = Access(b);
                    await using var db = new AppDbContext(options, tenantHttpContextAccessor: access);
                    await Compose(db, access).ConfirmarAsync(sb.OrderId, Request(sb));
                }
                await VerifyAsync(a, sa, true);
                await VerifyAsync(b, sb, true);
            }

            // Actual mixed-order logistics consumer, A/B and idempotent replay.
            foreach (var (tenant, seed, foreign) in new[] { (a, sa, sb), (b, sb, sa) })
            {
                var access = Access(tenant);
                await using (var deniedPreparation = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<ResourceNotFoundException>(() =>
                        ComposePreparacion(deniedPreparation, access).IniciarAsync(foreign.OrderId));

                int preparationId;
                await using (var create = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var result = await ComposePreparacion(create, access).IniciarAsync(seed.OrderId);
                    preparationId = result.Id;
                    Assert.Equal(2, result.Detalles.Count());
                    Assert.Equal(2, result.Detalles.Single(x => x.ProductoVarianteId == seed.Variants[0]).CantidadPreparar);
                    Assert.Equal(1, result.Detalles.Single(x => x.ProductoVarianteId == seed.Variants[1]).CantidadPreparar);
                }

                var replayAccess = Access(tenant);
                await using (var replay = new AppDbContext(options, tenantHttpContextAccessor: replayAccess))
                {
                    var result = await ComposePreparacion(replay, replayAccess).IniciarAsync(seed.OrderId);
                    Assert.Equal(preparationId, result.Id);
                    var persisted = await replay.Set<PreparacionPedidoVenta>().AsNoTracking()
                        .Include(x => x.Detalles).SingleAsync(x => x.PedidoVentaId == seed.OrderId);
                    Assert.Equal(preparationId, persisted.Id);
                    Assert.Equal(2, persisted.Detalles.Count);
                    Assert.All(persisted.Detalles, x => Assert.Contains(x.ProductoVarianteId, seed.Variants));
                    Assert.Equal(1, await replay.RegistrosAuditoria.CountAsync(x =>
                        x.EmpresaId == tenant && x.Accion == AccionPermiso.Crear &&
                        x.Entidad == nameof(PreparacionPedidoVenta) && x.ReferenciaId == preparationId));
                }
                await VerifyAsync(tenant, seed, true);
            }
            // Direct reservations: the same physical row must not allow a legacy
            // service variant to acquire stock after the draft has been created.
            foreach (var (tenant, seed, foreign) in new[] { (a, sa, sb), (b, sb, sa) })
            {
                var access = Access(tenant);
                List<ReservaInventarioDetalleInputDto> Inputs(Seed source) => new()
                {
                    new() { ProductoVarianteId = source.Variants[0], AlmacenId = source.WarehouseId, Cantidad = 1 }
                };
                int reservaId;
                int stockInicial;
                await using (var create = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    stockInicial = await create.ExistenciasVariante.Where(x => x.Id == seed.Stocks[0])
                        .Select(x => x.StockReservado).SingleAsync();
                    var draft = await ComposeReserva(create, access).CreateAsync(new() { Detalles = Inputs(seed) });
                    reservaId = draft.Id;
                    Assert.Equal(EstadoReservaInventario.Borrador.ToString(), draft.Estado);
                }

                async Task ReclasificarAsync(TipoInventario tipo)
                {
                    await using var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
                    var current = await writer.Productos.SingleAsync(x => x.Id == seed.Products[0]);
                    current.TipoInventario = tipo;
                    await writer.SaveChangesAsync();
                }

                await using (var stale = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var cached = await stale.Productos.SingleAsync(x => x.Id == seed.Products[0]);
                    Assert.Equal(TipoInventario.MercaderiaVenta, cached.TipoInventario);
                    await ReclasificarAsync(TipoInventario.ServicioNoInventariable);
                    // HttpContextAccessor shares an AsyncLocal holder: the writer's
                    // new fixture context clears the caller's old holder. Rebind
                    // in this execution context, not inside the async writer.
                    access = Access(tenant);
                    var authenticated = new CurrentUserService(access);
                    Assert.True(authenticated.EstaAutenticado);
                    Assert.Equal(actor, authenticated.UsuarioId);
                    Assert.Equal(TipoInventario.MercaderiaVenta, cached.TipoInventario);
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposeReserva(stale, access).ActivarAsync(reservaId));
                    Assert.Contains("productos inventariables activos", error.Message);
                }
                await using (var deniedDraft = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposeReserva(deniedDraft, access).CreateAsync(new() { Detalles = Inputs(seed) }));
                await using (var deniedEdit = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposeReserva(deniedEdit, access).UpdateAsync(reservaId, new() { Detalles = Inputs(seed) }));
                await using (var deniedForeign = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposeReserva(deniedForeign, access).CreateAsync(new() { Detalles = Inputs(foreign) }));

                await using (var read = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var persisted = await read.Set<ReservaInventario>().AsNoTracking().Include(x => x.Detalles)
                        .SingleAsync(x => x.Id == reservaId);
                    Assert.Equal(EstadoReservaInventario.Borrador, persisted.Estado);
                    Assert.Equal(seed.Variants[0], Assert.Single(persisted.Detalles).ProductoVarianteId);
                    Assert.Equal(stockInicial, await read.ExistenciasVariante.Where(x => x.Id == seed.Stocks[0])
                        .Select(x => x.StockReservado).SingleAsync());
                    Assert.Equal(0, await read.RegistrosAuditoria.CountAsync(x => x.EmpresaId == tenant &&
                        x.Entidad == nameof(ReservaInventario) && x.ReferenciaId == reservaId &&
                        x.Accion == AccionPermiso.Confirmar));
                }

                await ReclasificarAsync(TipoInventario.MercaderiaVenta);
                access = Access(tenant);
                await using (var activate = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal(EstadoReservaInventario.Activa.ToString(),
                        (await ComposeReserva(activate, access).ActivarAsync(reservaId)).Estado);
                await using (var read = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal(stockInicial + 1, await read.ExistenciasVariante.Where(x => x.Id == seed.Stocks[0])
                        .Select(x => x.StockReservado).SingleAsync());
                // A historic reservation remains releasable after reclassification.
                await ReclasificarAsync(TipoInventario.ServicioNoInventariable);
                access = Access(tenant);
                await using (var release = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal(EstadoReservaInventario.Liberada.ToString(),
                        (await ComposeReserva(release, access).LiberarAsync(reservaId, new() { Motivo = "QA rollback" })).Estado);
                await ReclasificarAsync(TipoInventario.MercaderiaVenta);
                access = Access(tenant);
                await using (var read = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal(stockInicial, await read.ExistenciasVariante.Where(x => x.Id == seed.Stocks[0])
                        .Select(x => x.StockReservado).SingleAsync());
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
