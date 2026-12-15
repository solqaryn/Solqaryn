using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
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

// C07-01.M06.06: A3 causal de duplicacion comercial; Oracle EF/MySQL real.
// Identidad/tenant sinteticos del fixture; no constituye certificacion JWT/HTTP.
[Trait("Category", "Integration")]
public sealed class C0701CotizacionDuplicacionMySqlIntegrationTests
{
    private sealed record Seed(int QuoteId, int ReclassProductId);

    [Fact]
    public async Task DuplicateChecksCurrentCatalogAndTenant_RollsBackAuditFailure_PreservesSnapshot()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL 8.4 connection required.");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") || origin.Port != 3306)
            throw new InvalidOperationException("Only isolated MySQL localhost:3306 is allowed.");
        var isolated = new MySqlConnectionStringBuilder(origin.ConnectionString)
        {
            Database = "v44_c0701_quote_" + Guid.NewGuid().ToString("N")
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
                new Claim("nombreUsuario", "qa-quote"),
                new Claim("nombreCompleto", "QA Quote")
            }, "IntegrationFixture"));
            return new HttpContextAccessor { HttpContext = h };
        }

        CotizacionService Compose(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new CotizacionService(new CotizacionRepository(db), new ClienteRepository(db),
                new ProductoRepository(db), new ProductoVarianteRepository(db),
                new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                current, new UnitOfWork(db));
        }

        async Task<Seed> SeedAsync(int tenant, string suffix)
        {
            await using var db = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
            var type = new TipoCliente { Codigo = "QA_" + suffix, Nombre = "QA " + suffix,
                NombreNormalizado = "QA_" + suffix, Activo = true };
            db.TipoClientes.Add(type);
            await db.SaveChangesAsync();
            var client = new Cliente { Nombre = "QA " + suffix, TipoClienteId = type.Id };
            db.Clientes.Add(client);
            var products = Enumerable.Range(1, 2).Select(i => new Producto
            {
                Nombre = "QA " + suffix + i, Precio = 25m, Costo = 12m, Cantidad = 10,
                TipoInventario = TipoInventario.MercaderiaVenta
            }).ToArray();
            db.Productos.AddRange(products);
            await db.SaveChangesAsync();
            var marca = new Marca { Nombre = "QA Marca " + suffix };
            var modelo = new Modelo { Nombre = "QA Modelo " + suffix, Marca = marca };
            var color = new Color { Nombre = "QA Color " + suffix };
            var talla = new Talla { Nombre = "QA Talla " + suffix };
            db.AddRange(marca, modelo, color, talla);
            await db.SaveChangesAsync();
            var variants = products.Select((p, i) => new ProductoVariante
            {
                ProductoId = p.Id, Sku = "QA_" + suffix + i, Cantidad = 10, Precio = 25m, Costo = 12m,
                MarcaId = marca.Id, ModeloId = modelo.Id, ColorId = color.Id, TallaId = talla.Id
            }).ToArray();
            db.ProductoVariantes.AddRange(variants);
            await db.SaveChangesAsync();
            var quote = new Cotizacion { ClienteId = client.Id, Cliente = client, ClienteNombreSnapshot = client.Nombre };
            for (int i = 0; i < products.Length; i++)
            {
                var line = new CotizacionDetalle
                {
                    ProductoId = products[i].Id, Producto = products[i], ProductoVarianteId = variants[i].Id,
                    ProductoSkuSnapshot = variants[i].Sku, ProductoNombreSnapshot = products[i].Nombre,
                    ProductoMarcaSnapshot = marca.Nombre, ProductoModeloSnapshot = modelo.Nombre,
                    ProductoColorSnapshot = color.Nombre, ProductoTallaSnapshot = talla.Nombre
                };
                line.EstablecerValores(i == 0 ? 2m : 1m, 25m);
                quote.Detalles.Add(line);
            }
            db.Cotizaciones.Add(quote);
            await db.SaveChangesAsync();
            quote.Enviar(actor, DateTime.UtcNow);
            quote.Aceptar(actor, DateTime.UtcNow);
            await db.SaveChangesAsync();
            return new Seed(quote.Id, products[1].Id);
        }

        async Task VerifyAsync(int tenant, Seed seed, int? copyId = null)
        {
            await using var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
            var quotes = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).ToListAsync();
            Assert.Equal(copyId.HasValue ? 2 : 1, quotes.Count);
            var original = Assert.Single(quotes.Where(x => x.Id == seed.QuoteId));
            Assert.Equal(tenant, original.EmpresaId);
            Assert.Equal(EstadoCotizacion.Aceptada, original.Estado);
            Assert.Equal(2, original.Detalles.Count);
            Assert.All(original.Detalles, x => Assert.Equal(25m, x.PrecioUnitario));
            var receipts = await verify.RegistrosAuditoria.AsNoTracking()
                .Where(x => x.EmpresaId == tenant && x.Entidad == nameof(Cotizacion) &&
                    x.Accion == AccionPermiso.Duplicar).ToListAsync();
            if (!copyId.HasValue)
            {
                Assert.Empty(receipts);
                return;
            }
            var copy = Assert.Single(quotes.Where(x => x.Id == copyId.Value));
            Assert.NotEqual(original.Id, copy.Id);
            Assert.Equal(tenant, copy.EmpresaId);
            Assert.Equal(EstadoCotizacion.Borrador, copy.Estado);
            Assert.Equal(original.ClienteId, copy.ClienteId);
            Assert.Equal(original.ClienteNombreSnapshot, copy.ClienteNombreSnapshot);
            Assert.Equal(original.Total, copy.Total);
            var before = original.Detalles.OrderBy(x => x.ProductoId).Select(x =>
                (x.ProductoId, x.ProductoVarianteId, x.Cantidad, x.PrecioUnitario, x.ProductoSkuSnapshot, x.ProductoNombreSnapshot,
                 x.ProductoMarcaSnapshot, x.ProductoModeloSnapshot, x.ProductoColorSnapshot, x.ProductoTallaSnapshot)).ToArray();
            var after = copy.Detalles.OrderBy(x => x.ProductoId).Select(x =>
                (x.ProductoId, x.ProductoVarianteId, x.Cantidad, x.PrecioUnitario, x.ProductoSkuSnapshot, x.ProductoNombreSnapshot,
                 x.ProductoMarcaSnapshot, x.ProductoModeloSnapshot, x.ProductoColorSnapshot, x.ProductoTallaSnapshot)).ToArray();
            Assert.Equal(before, after);
            var receipt = Assert.Single(receipts);
            Assert.Equal(copy.Id, receipt.ReferenciaId);
            Assert.Equal(actor, receipt.UsuarioId);
            Assert.Equal("Exito", receipt.Resultado);
        }

        try
        {
            int a, b;
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var ea = new Empresa("QA Quote A");
                var eb = new Empresa("QA Quote B");
                setup.Set<Empresa>().AddRange(ea, eb);
                var role = new Rol { Nombre = "QA Quote", NombreNormalizado = "QA_QUOTE", EsSistema = true, Activo = true };
                setup.Roles.Add(role);
                await setup.SaveChangesAsync();
                a = ea.Id; b = eb.Id;
                var user = new Usuario { NombreUsuario = "qa-quote", NombreCompleto = "QA Quote",
                    PasswordHash = "fixture-no-login", RolId = role.Id, Activo = true };
                setup.Usuarios.Add(user);
                await setup.SaveChangesAsync();
                actor = user.Id;
                setup.UsuarioEmpresas.AddRange(new UsuarioEmpresa(actor, a, role.Id), new UsuarioEmpresa(actor, b, role.Id));
                await setup.SaveChangesAsync();
            }
            Assert.NotEqual(a, b);
            var sa = await SeedAsync(a, "A");
            var sb = await SeedAsync(b, "B");
            foreach (var (tenant, other) in new[] { (a, sb), (b, sa) })
            {
                var access = Access(tenant);
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: access);
                await Assert.ThrowsAsync<ResourceNotFoundException>(() => Compose(db, access).DuplicarComoBorradorAsync(other.QuoteId));
            }
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(a)))
            {
                var p = await db.Productos.SingleAsync(x => x.Id == sa.ReclassProductId);
                p.TipoInventario = TipoInventario.InsumoAdministrativo;
                await db.SaveChangesAsync();
            }
            var denied = Access(a);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: denied))
            {
                var error = await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(db, denied).DuplicarComoBorradorAsync(sa.QuoteId));
                Assert.Contains("no está habilitado para cotización comercial", error.Message);
            }
            await VerifyAsync(a, sa);
            await VerifyAsync(b, sb);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(a)))
            {
                var p = await db.Productos.SingleAsync(x => x.Id == sa.ReclassProductId);
                p.TipoInventario = TipoInventario.MercaderiaVenta;
                p.Precio = 999m;
                await db.SaveChangesAsync();
            }
            await using (var ddl = new AppDbContext(options))
                await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_quote_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-quote-rollback'");
            try
            {
                var access = Access(a);
                await using var db = new AppDbContext(options, tenantHttpContextAccessor: access);
                var error = await Assert.ThrowsAsync<DbUpdateException>(() => Compose(db, access).DuplicarComoBorradorAsync(sa.QuoteId));
                Assert.Contains("qa-quote-rollback", error.ToString());
            }
            finally
            {
                await using var ddl = new AppDbContext(options);
                await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_quote_audit_fail");
            }
            await VerifyAsync(a, sa);
            await VerifyAsync(b, sb);
            int copyA, copyB;
            var accessA = Access(a);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: accessA))
                copyA = (await Compose(db, accessA).DuplicarComoBorradorAsync(sa.QuoteId)).Id;
            await VerifyAsync(a, sa, copyA);
            await VerifyAsync(b, sb);
            var accessB = Access(b);
            await using (var db = new AppDbContext(options, tenantHttpContextAccessor: accessB))
                copyB = (await Compose(db, accessB).DuplicarComoBorradorAsync(sb.QuoteId)).Id;
            await VerifyAsync(a, sa, copyA);
            await VerifyAsync(b, sb, copyB);

            // Alta y edición reales usan el mismo contrato de locks sin habilitar HTTP.
            foreach (var (tenant, own, other) in new[] { (a, sa, sb), (b, sb, sa) })
            {
                int clientId, productId, variantId, draftId, lineId;
                var access = Access(tenant);
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var original = await db.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == own.QuoteId);
                    var line = original.Detalles.Single(x => x.ProductoId == own.ReclassProductId);
                    clientId = original.ClienteId; productId = line.ProductoId; variantId = line.ProductoVarianteId!.Value;
                    var service = Compose(db, access);
                    draftId = (await service.CrearAsync(new CreateCotizacionDto { ClienteId = clientId, Detalles = [new CreateCotizacionDetalleDto { ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 1m, PrecioUnitario = 25m }] })).Id;
                }
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var draft = await db.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == draftId);
                    Assert.Equal(tenant, draft.EmpresaId);
                    Assert.Equal(EstadoCotizacion.Borrador, draft.Estado);
                    lineId = draft.Detalles.Single().Id;
                    Assert.Equal(1m, draft.Detalles.Single().Cantidad);
                    Assert.Equal(1, await db.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.ReferenciaId == draftId && x.Accion == AccionPermiso.Crear));
                }
                var deniedAccess = Access(tenant);
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: deniedAccess))
                {
                    await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(db, deniedAccess).CrearAsync(new CreateCotizacionDto { ClienteId = clientId, Detalles = [new CreateCotizacionDetalleDto { ProductoId = other.ReclassProductId, Cantidad = 1m, PrecioUnitario = 25m }] }));
                }
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var product = await db.Productos.SingleAsync(x => x.Id == productId);
                    product.TipoInventario = TipoInventario.InsumoAdministrativo;
                    await db.SaveChangesAsync();
                }
                var editAccess = Access(tenant);
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: editAccess))
                {
                    await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(db, editAccess).ActualizarAsync(new UpdateCotizacionDto { Id = draftId, ClienteId = clientId, Detalles = [new UpdateCotizacionDetalleDto { Id = lineId, ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 2m, PrecioUnitario = 25m }] }));
                }
                await using (var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    Assert.Equal(3, await verify.Cotizaciones.CountAsync());
                    var draft = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == draftId);
                    Assert.Equal(1m, draft.Detalles.Single().Cantidad);
                    Assert.Equal(EstadoCotizacion.Borrador, draft.Estado);
                    Assert.Equal(0, await verify.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.ReferenciaId == draftId && x.Accion == AccionPermiso.Editar));
                }

                // Dos contextos independientes: el tracker del consumidor conserva la versión previa.
                // El writer confirma reclasificación antes de que Crear/Actualizar tomen el lock.
                foreach (var operationKind in new[] { 0, 1, 2 })
                {
                    var staleAccess = Access(tenant);
                    await using var stale = new AppDbContext(options, tenantHttpContextAccessor: staleAccess);
                    await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    {
                        var p = await restore.Productos.SingleAsync(x => x.Id == productId);
                        p.TipoInventario = TipoInventario.MercaderiaVenta;
                        await restore.SaveChangesAsync();
                    }
                    var cached = await stale.Productos.SingleAsync(x => x.Id == productId);
                    Assert.Equal(TipoInventario.MercaderiaVenta, cached.TipoInventario);
                    await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    {
                        var p = await writer.Productos.SingleAsync(x => x.Id == productId);
                        p.TipoInventario = TipoInventario.InsumoAdministrativo;
                        await writer.SaveChangesAsync();
                    }
                    var service = Compose(stale, staleAccess);
                    Func<Task> operation = operationKind switch
                    {
                        0 => () => service.CrearAsync(new CreateCotizacionDto { ClienteId = clientId, Detalles = [new CreateCotizacionDetalleDto { ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 1m, PrecioUnitario = 25m }] }),
                        1 => () => service.ActualizarAsync(new UpdateCotizacionDto { Id = draftId, ClienteId = clientId, Detalles = [new UpdateCotizacionDetalleDto { Id = lineId, ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 2m, PrecioUnitario = 25m }] }),
                        _ => () => service.DuplicarComoBorradorAsync(own.QuoteId)
                    };
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(operation);
                    Assert.Contains("no está habilitado para cotización comercial", error.Message);
                    await using var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
                    Assert.Equal(3, await verify.Cotizaciones.CountAsync());
                    var draft = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == draftId);
                    Assert.Equal(1m, draft.Detalles.Single().Cantidad);
                    Assert.Equal(0, await verify.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.ReferenciaId == draftId && x.Accion == AccionPermiso.Editar));
                    Assert.Equal(1, await verify.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.Accion == AccionPermiso.Duplicar));
                }

                // El precio comercial tampoco puede provenir de una entidad rastreada antigua.
                await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var product = await restore.Productos.SingleAsync(x => x.Id == productId);
                    product.TipoInventario = TipoInventario.MercaderiaVenta;
                    var variant = await restore.ProductoVariantes.SingleAsync(x => x.Id == variantId);
                    variant.Precio = 25m;
                    await restore.SaveChangesAsync();
                }
                var stalePriceAccess = Access(tenant);
                await using var stalePrice = new AppDbContext(options, tenantHttpContextAccessor: stalePriceAccess);
                var cachedVariant = await stalePrice.ProductoVariantes.Include(x => x.Marca).Include(x => x.Modelo)
                    .Include(x => x.Color).Include(x => x.Talla).SingleAsync(x => x.Id == variantId);
                Assert.Equal<decimal?>(25m, cachedVariant.Precio);
                var oldLabels = (cachedVariant.Marca!.Nombre, cachedVariant.Modelo!.Nombre,
                    cachedVariant.Color!.Nombre, cachedVariant.Talla!.Nombre);
                var currentLabels = (oldLabels.Item1 + " vigente", oldLabels.Item2 + " vigente",
                    oldLabels.Item3 + " vigente", oldLabels.Item4 + " vigente");
                await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var variant = await writer.ProductoVariantes.Include(x => x.Marca).Include(x => x.Modelo)
                        .Include(x => x.Color).Include(x => x.Talla).SingleAsync(x => x.Id == variantId);
                    variant.Precio = 80m;
                    variant.Marca!.Nombre = currentLabels.Item1;
                    variant.Modelo!.Nombre = currentLabels.Item2;
                    variant.Color!.Nombre = currentLabels.Item3;
                    variant.Talla!.Nombre = currentLabels.Item4;
                    await writer.SaveChangesAsync();
                }
                var freshQuote = await Compose(stalePrice, stalePriceAccess).CrearAsync(new CreateCotizacionDto
                {
                    ClienteId = clientId,
                    Detalles = [new CreateCotizacionDetalleDto { ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 1m, PrecioUnitario = 25m }]
                });
                Assert.Equal(80m, freshQuote.Detalles.Single().PrecioUnitario);
                var freshLine = freshQuote.Detalles.Single();
                Assert.Equal(TipoInventario.MercaderiaVenta, freshLine.TipoInventarioSnapshot);
                Assert.Equal(currentLabels, (freshLine.ProductoMarcaSnapshot, freshLine.ProductoModeloSnapshot,
                    freshLine.ProductoColorSnapshot, freshLine.ProductoTallaSnapshot));
                Assert.Equal(oldLabels, (cachedVariant.Marca!.Nombre, cachedVariant.Modelo!.Nombre,
                    cachedVariant.Color!.Nombre, cachedVariant.Talla!.Nombre));
                var edited = await Compose(stalePrice, stalePriceAccess).ActualizarAsync(new UpdateCotizacionDto
                {
                    Id = draftId, ClienteId = clientId, Detalles = [new UpdateCotizacionDetalleDto
                    { Id = lineId, ProductoId = productId, ProductoVarianteId = variantId, Cantidad = 1m, PrecioUnitario = 25m }]
                });
                var editedLine = edited.Detalles.Single();
                Assert.Equal(TipoInventario.MercaderiaVenta, editedLine.TipoInventarioSnapshot);
                Assert.Equal(80m, editedLine.PrecioUnitario);
                Assert.Equal(currentLabels, (editedLine.ProductoMarcaSnapshot, editedLine.ProductoModeloSnapshot,
                    editedLine.ProductoColorSnapshot, editedLine.ProductoTallaSnapshot));
                await using (var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    Assert.Equal(4, await verify.Cotizaciones.CountAsync());
                    var persisted = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == freshQuote.Id);
                    Assert.Equal(80m, persisted.Detalles.Single().PrecioUnitario);
                    var persistedEdit = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == draftId);
                    foreach (var line in new[] { persisted.Detalles.Single(), persistedEdit.Detalles.Single() })
                    {
                        Assert.Equal(TipoInventario.MercaderiaVenta, line.TipoInventarioSnapshot);
                        Assert.Equal(currentLabels, (line.ProductoMarcaSnapshot, line.ProductoModeloSnapshot,
                            line.ProductoColorSnapshot, line.ProductoTallaSnapshot));
                    }
                    var historical = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles)
                        .Where(x => x.Id == own.QuoteId || x.Id == (tenant == a ? copyA : copyB)).ToListAsync();
                    Assert.Equal(2, historical.Count);
                    Assert.All(historical.SelectMany(x => x.Detalles), line => Assert.Equal(oldLabels,
                        (line.ProductoMarcaSnapshot, line.ProductoModeloSnapshot, line.ProductoColorSnapshot, line.ProductoTallaSnapshot)));
                    Assert.Equal(1, await verify.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.ReferenciaId == freshQuote.Id && x.Accion == AccionPermiso.Crear));
                    Assert.Equal(1, await verify.RegistrosAuditoria.CountAsync(x => x.Entidad == nameof(Cotizacion) && x.ReferenciaId == draftId && x.Accion == AccionPermiso.Editar));
                }

                // Carrera real: dos conexiones abiertas a la vez. El escritor conserva
                // el lock hasta agotar los reintentos de UnitOfWork; sin sleeps de prueba.
                foreach (var operationKind in new[] { 0, 1, 2 })
                {
                    int quotesBefore, receiptsBefore;
                    await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    {
                        var product = await restore.Productos.SingleAsync(x => x.Id == productId);
                        product.TipoInventario = TipoInventario.MercaderiaVenta;
                        await restore.SaveChangesAsync();
                        quotesBefore = await restore.Cotizaciones.CountAsync();
                        receiptsBefore = await restore.RegistrosAuditoria.CountAsync(x =>
                            x.EmpresaId == tenant && x.Entidad == nameof(Cotizacion));
                    }
                    Func<CotizacionService, Task> attempt = operationKind switch
                    {
                        0 => service => service.CrearAsync(new CreateCotizacionDto
                        {
                            ClienteId = clientId, Detalles = [new CreateCotizacionDetalleDto
                            {
                                ProductoId = productId, ProductoVarianteId = variantId,
                                Cantidad = 1m, PrecioUnitario = 25m
                            }]
                        }),
                        1 => service => service.ActualizarAsync(new UpdateCotizacionDto
                        {
                            Id = draftId, ClienteId = clientId, Detalles = [new UpdateCotizacionDetalleDto
                            {
                                Id = lineId, ProductoId = productId, ProductoVarianteId = variantId,
                                Cantidad = 2m, PrecioUnitario = 25m
                            }]
                        }),
                        _ => service => service.DuplicarComoBorradorAsync(own.QuoteId)
                    };
                    await using (var writer = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    {
                        await using var writerTx = await writer.Database.BeginTransactionAsync();
                        var product = await writer.Productos.SingleAsync(x => x.Id == productId);
                        product.TipoInventario = TipoInventario.InsumoAdministrativo;
                        await writer.SaveChangesAsync(); // UPDATE real, sin COMMIT todavía.

                        var blockedAccess = Access(tenant);
                        await using (var blocked = new AppDbContext(options, tenantHttpContextAccessor: blockedAccess))
                        {
                            await blocked.Database.OpenConnectionAsync();
                            try
                            {
                                await blocked.Database.ExecuteSqlRawAsync("SET SESSION innodb_lock_wait_timeout = 1");
                                var error = await Record.ExceptionAsync(() => attempt(Compose(blocked, blockedAccess)));
                                Assert.NotNull(error);
                                var lockTimeout = false;
                                for (Exception? current = error; current is not null; current = current.InnerException)
                                    if (current is MySqlException mysql && mysql.Number == 1205)
                                        lockTimeout = true;
                                Assert.True(lockTimeout, "Se requiere timeout real MySQL 1205 mientras el escritor retiene el lock.");
                            }
                            finally
                            {
                                await blocked.Database.ExecuteSqlRawAsync("SET SESSION innodb_lock_wait_timeout = DEFAULT");
                                await blocked.Database.CloseConnectionAsync();
                            }
                        }
                        await writerTx.CommitAsync();
                    }
                    // Tras el COMMIT rival, una transacción fresca debe rechazar el nuevo estado.
                    var freshAccess = Access(tenant);
                    await using (var fresh = new AppDbContext(options, tenantHttpContextAccessor: freshAccess))
                    {
                        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => attempt(Compose(fresh, freshAccess)));
                        Assert.Contains("no está habilitado para cotización comercial", error.Message);
                    }
                    await using (var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    {
                        Assert.Equal(quotesBefore, await verify.Cotizaciones.CountAsync());
                        Assert.Equal(receiptsBefore, await verify.RegistrosAuditoria.CountAsync(x =>
                            x.EmpresaId == tenant && x.Entidad == nameof(Cotizacion)));
                        var draft = await verify.Cotizaciones.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == draftId);
                        Assert.Equal(1m, draft.Detalles.Single().Cantidad);
                        Assert.Equal(EstadoCotizacion.Borrador, draft.Estado);
                    }
                }
            }
            // Alta real por controlador y servicio; la fila persistente alimenta
            // cotización, duplicado y pedido en ambos tenants.
            PedidoVentaService ComposePedidos(AppDbContext db, HttpContextAccessor access)
            {
                var current = new CurrentUserService(access);
                return new PedidoVentaService(new PedidoVentaRepository(db), new CotizacionRepository(db),
                    new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                    current, new UnitOfWork(db), new ReservaInventarioRepository(db),
                    new ProductoVarianteRepository(db), productos: new ProductoRepository(db));
            }
            // Consumidor de ventas: repositorios/UnitOfWork reales, contexto sintético de
            // actor/tenant y cálculo fiscal controlado. No es certificación JWT ni fiscal.
            VentaService ComposeVentas(AppDbContext db, HttpContextAccessor access, int tenant,
                Action<List<DetalleCalculoInput>>? observarCalculo = null)
            {
                var current = new CurrentUserService(access);
                var scope = new Mock<IUsuarioScopeService>();
                scope.Setup(s => s.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(actor, 1, "Fixture", false));
                scope.Setup(s => s.ObtenerActualAsync(tenant, It.IsAny<CancellationToken>()))
                    .ReturnsAsync(new UsuarioTenantScopeActual(actor, tenant, 1, "Fixture", false));
                var config = new Mock<IEmpresaConfiguracionService>();
                config.Setup(s => s.GetTenantAsync(tenant, It.IsAny<CancellationToken>()))
                    .ReturnsAsync(new ConfigEmpresaTenantDto { EmpresaId = tenant, Nombre = "QA Venta " + tenant });
                var calculo = new Mock<ICalculoService>();
                calculo.Setup(s => s.CalcularVentaAsync(It.IsAny<List<DetalleCalculoInput>>(),
                    It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<int?>(),
                    It.IsAny<bool>(), It.IsAny<string?>()))
                    .ReturnsAsync((List<DetalleCalculoInput> lines, int? cliente, int? rol, string? promo,
                        int? envio, bool exonerado, string? motivo) =>
                    {
                        observarCalculo?.Invoke(lines);
                        var total = lines.Sum(l => l.Cantidad * l.PrecioUnitario);
                        return new ResultadoCalculoDto { ImporteBruto = total, ImporteProductos = total, Subtotal = total, Total = total };
                    });
                var productos = new ProductoRepository(db);
                var variantes = new ProductoVarianteRepository(db);
                return new VentaService(new VentaRepository(db, current, scope.Object), new ClienteRepository(db),
                    productos, variantes, new InventarioConcurrencyService(db, productos, variantes),
                    new FacturaRepository(db, scope.Object, access), new MovimientoInventarioRepository(db, scope.Object),
                    new MovimientoFinancieroRepository(db, scope.Object), config.Object, calculo.Object, current,
                    new UnitOfWork(db), new AuditoriaService(new AuditoriaRepository(db), current, access,
                        NullLogger<AuditoriaService>.Instance), Mock.Of<ITipoClientePredeterminadoResolver>(),
                    tenantHttpContextAccessor: access);
            }

            foreach (var (tenant, own) in new[] { (a, sa), (b, sb) })
            {
                var access = Access(tenant);
                int productoId, clienteId, pedidoId, segundoId;
                await using (var db = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    clienteId = (await db.Cotizaciones.AsNoTracking().SingleAsync(x => x.Id == own.QuoteId)).ClienteId;
                    var catalogoCurrent = new CurrentUserService(access);
                    var catalogoAuditoria = new AuditoriaService(new AuditoriaRepository(db), catalogoCurrent, access,
                        NullLogger<AuditoriaService>.Instance);
                    var catalogoStorage = new Mock<IImageStorageService>(MockBehavior.Strict);
                    var catalogoVariantes = new Mock<IProductoVarianteService>(MockBehavior.Strict);
                    var catalogo = new ProductoService(new ProductoRepository(db), new CategoriaRepository(db),
                        catalogoStorage.Object, catalogoCurrent, catalogoAuditoria, httpContextAccessor: access);
                    var controller = new ProductosController(catalogo, catalogoVariantes.Object, new UnitOfWork(db),
                        catalogoStorage.Object, catalogoAuditoria);
                    var nombre = "QA Servicio " + tenant;
                    await Assert.ThrowsAsync<BusinessRuleException>(() => controller.Create(new CreateProductoDto
                    {
                        Nombre = nombre, TipoInventario = TipoInventario.ServicioNoInventariable,
                        Precio = 75m, Cantidad = 1
                    }));
                    Assert.False(await db.Productos.AnyAsync(x => x.Nombre == nombre));
                    var creado = Assert.IsType<CreatedAtActionResult>(await controller.Create(new CreateProductoDto
                    {
                        Nombre = nombre, TipoInventario = TipoInventario.ServicioNoInventariable,
                        Precio = 70m, Costo = 0m
                    }));
                    var producto = Assert.IsType<ApiResponse<ProductoDto>>(creado.Value).Data!;
                    productoId = producto.Id;
                    Assert.Equal(70m, producto.Precio);
                    var editado = Assert.IsType<OkObjectResult>(await controller.Update(productoId, new UpdateProductoDto
                    {
                        Nombre = nombre, Precio = 75m, Costo = 0m
                    }));
                    producto = Assert.IsType<ApiResponse<ProductoDto>>(editado.Value).Data!;
                    Assert.Equal(75m, producto.Precio);
                    Assert.Equal("No inventariable", producto.EstadoInventario);
                    Assert.False(producto.EstaAgotado);
                    Assert.Empty(producto.Variantes);
                    catalogoVariantes.VerifyNoOtherCalls();
                    Assert.False(await db.ProductoVariantes.AnyAsync(x => x.ProductoId == productoId));
                    var privados = Assert.IsType<OkObjectResult>(await controller.GetPaged(new ProductoPagedRequest
                    {
                        Page = 1, PageSize = 30, Search = "QA Servicio", Activo = true,
                        TipoInventario = TipoInventario.ServicioNoInventariable
                    }));
                    var resultadoPrivado = Assert.IsType<ApiResponse<PagedResult<ProductoDto>>>(privados.Value).Data!;
                    Assert.Equal(productoId, Assert.Single(resultadoPrivado.Items).Id);
                    Assert.Equal(1, resultadoPrivado.TotalCount);
                    // La ordenación del ERP usa los importes propios persistidos de los servicios,
                    // no las variantes físicas inexistentes. El mismo filtro separa A/B.
                    var segundo = Assert.IsType<CreatedAtActionResult>(await controller.Create(new CreateProductoDto
                    {
                        Nombre = "QA Servicio orden " + tenant,
                        TipoInventario = TipoInventario.ServicioNoInventariable,
                        Precio = 25m, Costo = 10m
                    }));
                    segundoId = Assert.IsType<ApiResponse<ProductoDto>>(segundo.Value).Data!.Id;
                    foreach (var (campo, direccion, primero, ultimo) in new[]
                    {
                        ("precio", "asc", segundoId, productoId),
                        ("precio", "desc", productoId, segundoId),
                        ("costo", "asc", productoId, segundoId),
                        ("costo", "desc", segundoId, productoId)
                    })
                    {
                        foreach (var (pagina, esperado) in new[] { (1, primero), (2, ultimo) })
                        {
                            var ordenado = Assert.IsType<OkObjectResult>(await controller.GetPaged(new ProductoPagedRequest
                            {
                                Page = pagina, PageSize = 1, Search = "QA Servicio", Activo = true,
                                TipoInventario = TipoInventario.ServicioNoInventariable,
                                SortBy = campo, SortDirection = direccion
                            }));
                            var resultado = Assert.IsType<ApiResponse<PagedResult<ProductoDto>>>(ordenado.Value).Data!;
                            Assert.Equal(2, resultado.TotalCount);
                            Assert.Equal(esperado, Assert.Single(resultado.Items).Id);
                        }
                    }
                    // A service created through the private ERP catalog must not enter
                    // the public physical catalog, even in direct ID requests.
                    var publicRepo = new ProductoCatalogoPublicoRepository(db);
                    var physicalId = await db.Productos.Where(p => p.TipoInventario == TipoInventario.MercaderiaVenta)
                        .Select(p => p.Id).FirstAsync();
                    var filter = new ProductoPagedRequest { Page = 1, PageSize = 100, Activo = true };
                    Assert.Null(await publicRepo.GetByIdAsync(productoId, includeGalleries: true));
                    Assert.NotNull(await publicRepo.GetByIdAsync(physicalId, includeGalleries: true));
                    Assert.Equal(physicalId, Assert.Single(await publicRepo.GetByIdsAsync(
                        new[] { physicalId, productoId }, includeGalleries: true)).Id);
                    Assert.Equal(physicalId, Assert.Single(await publicRepo.GetSummariesByIdsAsync(
                        new[] { physicalId, productoId })).Id);
                    var idsPublicos = await publicRepo.GetOrderedIdsAsync(filter);
                    Assert.Contains(physicalId, idsPublicos);
                    Assert.DoesNotContain(productoId, idsPublicos);
                    var resumen = await publicRepo.GetPagedSummaryAsync(filter);
                    Assert.Contains(resumen.Items, p => p.Id == physicalId);
                    Assert.DoesNotContain(resumen.Items, p => p.Id == productoId);
                    var listado = await publicRepo.GetPagedAsync(filter);
                    Assert.Contains(listado.Items, p => p.Id == physicalId);
                    Assert.DoesNotContain(listado.Items, p => p.Id == productoId);
                    var service = Compose(db, access);
                    var quote = await service.CrearAsync(new CreateCotizacionDto
                    {
                        ClienteId = clienteId,
                        Detalles = [new CreateCotizacionDetalleDto
                        {
                            ProductoId = productoId, Cantidad = 2m, PrecioUnitario = 1m
                        }]
                    });
                    Assert.Equal(75m, quote.Detalles.Single().PrecioUnitario);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, quote.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Null(quote.Detalles.Single().ProductoVarianteId);
                    var copy = await service.DuplicarComoBorradorAsync(quote.Id);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, copy.Detalles.Single().TipoInventarioSnapshot);
                    await service.EnviarAsync(copy.Id);
                    await service.AceptarAsync(copy.Id);
                    var pedidos = ComposePedidos(db, access);
                    var pedido = await pedidos.CrearDesdeCotizacionAsync(new CreatePedidoVentaDto { CotizacionId = copy.Id },
                        "qa-servicio-" + tenant);
                    pedidoId = pedido.Id;
                }
                // Un tenant distinto no puede confirmar el pedido aunque
                // ambos usuarios de prueba tengan acceso a su propia empresa.
                var otro = Access(tenant == a ? b : a);
                await using (var cross = new AppDbContext(options, tenantHttpContextAccessor: otro))
                    await Assert.ThrowsAsync<ResourceNotFoundException>(() =>
                        ComposePedidos(cross, otro).ConfirmarAsync(pedidoId, new ConfirmarPedidoVentaDto()));

                // HttpContextAccessor comparte AsyncLocal entre instancias. La prueba
                // cruzada anterior invalida el contexto propio: restablecerlo sin
                // omitir los filtros reales de tenant ni las aserciones negativas.
                access = Access(tenant);
                Assert.Equal(tenant, VerifiedCommercialTenant.Resolve(access.HttpContext));
                // El snapshot histórico por sí solo no autoriza un catálogo
                // que haya adquirido stock o cambiado de clasificación.
                await using (var invalid = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var producto = await invalid.Productos.SingleAsync(x => x.Id == productoId);
                    producto.Cantidad = 1;
                    await invalid.SaveChangesAsync();
                }
                await using (var deniedService = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposePedidos(deniedService, access).ConfirmarAsync(pedidoId, new ConfirmarPedidoVentaDto()));
                await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var pedido = await restore.PedidosVenta.AsNoTracking().SingleAsync(x => x.Id == pedidoId);
                    Assert.Equal(EstadoPedidoVenta.Borrador, pedido.Estado);
                    Assert.False(await restore.Set<ReservaInventario>().AnyAsync(x => x.PedidoVentaId == pedidoId));
                    var producto = await restore.Productos.SingleAsync(x => x.Id == productoId);
                    producto.Cantidad = 0;
                    await restore.SaveChangesAsync();
                }
                // Un servicio legado con atributos físicos no es comercialmente compatible.
                await using (var invalid = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.Equal(1, await invalid.Productos.Where(x => x.Id == productoId)
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.Marca, "QA legado fisico")));
                }
                await using (var deniedLegacyService = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    await Assert.ThrowsAsync<BusinessRuleException>(() => Compose(deniedLegacyService, access).CrearAsync(
                        new CreateCotizacionDto
                        {
                            ClienteId = clienteId,
                            Detalles = [new CreateCotizacionDetalleDto
                            { ProductoId = productoId, Cantidad = 1m, PrecioUnitario = 1m }]
                        }));
                }
                await using (var deniedLegacyService = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposePedidos(deniedLegacyService, access).ConfirmarAsync(pedidoId, new ConfirmarPedidoVentaDto()));
                await using (var restore = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var pedido = await restore.PedidosVenta.AsNoTracking().SingleAsync(x => x.Id == pedidoId);
                    Assert.Equal(EstadoPedidoVenta.Borrador, pedido.Estado);
                    Assert.False(await restore.Set<ReservaInventario>().AnyAsync(x => x.PedidoVentaId == pedidoId));
                    Assert.False(await restore.RegistrosAuditoria.AnyAsync(x =>
                        x.EmpresaId == tenant && x.Entidad == nameof(PedidoVenta) &&
                        x.ReferenciaId == pedidoId && x.Accion == AccionPermiso.Confirmar));
                    Assert.Equal(1, await restore.Productos.Where(x => x.Id == productoId)
                        .ExecuteUpdateAsync(s => s.SetProperty(x => x.Marca, string.Empty)));
                }
                // Una variante física heredada no puede editarse ni reactivarse
                // por la ruta directa. La baja lógica autorizada conserva el precio
                // del servicio, en lugar de recalcularlo desde inventario legacy.
                ProductoVarianteService Variantes(AppDbContext db, HttpContextAccessor ctx)
                {
                    var current = new CurrentUserService(ctx);
                    var audit = new AuditoriaService(new AuditoriaRepository(db), current, ctx,
                        NullLogger<AuditoriaService>.Instance);
                    var uow = new UnitOfWork(db);
                    return new ProductoVarianteService(new ProductoVarianteRepository(db),
                        new ProductoRepository(db),
                        new CatalogoProductoService(new CatalogoProductoRepository(db), current, audit, uow),
                        current, uow, audit);
                }
                int legacyVariantId;
                await using (var legacySeed = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var repo = new ProductoRepository(legacySeed);
                    var unidades = await repo.GetTotalUnidadesAsync();
                    var costo = await repo.GetValorTotalCostoAsync();
                    var precio = await repo.GetValorTotalPrecioAsync();
                    var mercaderia = await repo.GetTotalUnidadesPorTipoAsync(TipoInventario.MercaderiaVenta);
                    var mercaderiaCosto = await repo.GetValorTotalCostoPorTipoAsync(TipoInventario.MercaderiaVenta);
                    var mercaderiaPrecio = await repo.GetValorTotalPrecioPorTipoAsync(TipoInventario.MercaderiaVenta);
                    var physical = await legacySeed.ProductoVariantes.AsNoTracking()
                        .Where(v => v.EmpresaId == tenant && !v.Eliminado &&
                            v.Producto.TipoInventario == TipoInventario.MercaderiaVenta &&
                            v.MarcaId.HasValue && v.ModeloId.HasValue && v.ColorId.HasValue && v.TallaId.HasValue)
                        .OrderBy(v => v.Id).FirstAsync();
                    var legacyVariant = new ProductoVariante
                    {
                        EmpresaId = tenant, ProductoId = productoId, Sku = "QA-SERVICIO-LEGACY-" + tenant,
                        MarcaId = physical.MarcaId, ModeloId = physical.ModeloId,
                        ColorId = physical.ColorId, TallaId = physical.TallaId,
                        Cantidad = 3, Costo = 8m, Precio = 12m, Activo = false
                    };
                    legacySeed.ProductoVariantes.Add(legacyVariant);
                    await legacySeed.SaveChangesAsync();
                    legacyVariantId = legacyVariant.Id;
                    // Una fila legacy corrupta no representa existencias ni valoración de un servicio.
                    Assert.Equal(unidades, await repo.GetTotalUnidadesAsync());
                    Assert.Equal(costo, await repo.GetValorTotalCostoAsync());
                    Assert.Equal(precio, await repo.GetValorTotalPrecioAsync());
                    Assert.Equal(mercaderia, await repo.GetTotalUnidadesPorTipoAsync(TipoInventario.MercaderiaVenta));
                    Assert.Equal(mercaderiaCosto, await repo.GetValorTotalCostoPorTipoAsync(TipoInventario.MercaderiaVenta));
                    Assert.Equal(mercaderiaPrecio, await repo.GetValorTotalPrecioPorTipoAsync(TipoInventario.MercaderiaVenta));
                    Assert.Equal(0, await repo.GetTotalUnidadesPorTipoAsync(TipoInventario.ServicioNoInventariable));
                    Assert.Equal(0m, await repo.GetValorTotalCostoPorTipoAsync(TipoInventario.ServicioNoInventariable));
                    Assert.Equal(0m, await repo.GetValorTotalPrecioPorTipoAsync(TipoInventario.ServicioNoInventariable));
                    // El mismo stock legacy tampoco puede contaminar el DTO ni el orden/paginación ERP.
                    // El detalle se mantiene disponible para la baja lógica autorizada.
                    var mappedLegacy = Solqaryn.Application.Mappings.ProductoMapper.ToDto(
                        Assert.IsType<Producto>(await repo.GetByIdAsync(productoId)));
                    Assert.Equal(0, mappedLegacy.Cantidad);
                    Assert.Equal(75m, mappedLegacy.Precio);
                    Assert.Equal("No inventariable", mappedLegacy.EstadoInventario);
                    Assert.Contains(mappedLegacy.Variantes, v => v.Id == legacyVariantId && v.Cantidad == 3 &&
                        v.MarcaId == physical.MarcaId && v.ModeloId == physical.ModeloId &&
                        v.ColorId == physical.ColorId && v.TallaId == physical.TallaId);
                    Assert.Null(mappedLegacy.MarcaId);
                    Assert.Null(mappedLegacy.ModeloId);
                    Assert.Null(mappedLegacy.ColorId);
                    Assert.Null(mappedLegacy.TallaId);
                    Assert.Empty(mappedLegacy.Marca);
                    Assert.Empty(mappedLegacy.Modelo);
                    // Cada dimensión continúa encontrando mercancía real, pero no el servicio legacy.
                    foreach (var request in new[]
                    {
                        new ProductoPagedRequest { Page = 1, PageSize = 100, MarcaId = physical.MarcaId },
                        new ProductoPagedRequest { Page = 1, PageSize = 100, ModeloId = physical.ModeloId },
                        new ProductoPagedRequest { Page = 1, PageSize = 100, ColorId = physical.ColorId },
                        new ProductoPagedRequest { Page = 1, PageSize = 100, TallaId = physical.TallaId }
                    })
                    {
                        var (matches, _) = await repo.GetPagedAsync(request);
                        Assert.Contains(matches, p => p.Id == physical.ProductoId);
                        Assert.DoesNotContain(matches, p => p.TipoInventario == TipoInventario.ServicioNoInventariable);
                        Assert.All(matches, p => Assert.Equal(tenant, p.EmpresaId));
                    }
                    foreach (var campo in new[] { "marca", "modelo", "color", "talla" })
                    foreach (var direccion in new[] { "asc", "desc" })
                    foreach (var (pagina, esperado) in new[] { (1, productoId), (2, segundoId) })
                    {
                        var (items, total) = await repo.GetPagedAsync(new ProductoPagedRequest
                        {
                            Page = pagina, PageSize = 1, Search = "QA Servicio", Activo = true,
                            TipoInventario = TipoInventario.ServicioNoInventariable,
                            SortBy = campo, SortDirection = direccion
                        });
                        Assert.Equal(2, total);
                        Assert.Equal(esperado, Assert.Single(items).Id);
                    }
                    foreach (var direccion in new[] { "asc", "desc" })
                    {
                        foreach (var (pagina, esperado) in new[] { (1, productoId), (2, segundoId) })
                        {
                            var (items, total) = await repo.GetPagedAsync(new ProductoPagedRequest
                            {
                                Page = pagina, PageSize = 1, Search = "QA Servicio", Activo = true,
                                TipoInventario = TipoInventario.ServicioNoInventariable,
                                SortBy = "cantidad", SortDirection = direccion
                            });
                            Assert.Equal(2, total);
                            var item = Assert.Single(items);
                            Assert.Equal(esperado, item.Id);
                            Assert.Equal(0, Solqaryn.Application.Mappings.ProductoMapper.ToDto(item).Cantidad);
                        }
                    }
                    // Restablecer la variante de cantidad cero para la regresión de baja lógica.
                    legacyVariant.Cantidad = 0;
                    await legacySeed.SaveChangesAsync();
                }
                await using (var deniedLegacyVariant = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var variants = Variantes(deniedLegacyVariant, access);
                    var edit = await Assert.ThrowsAsync<BusinessRuleException>(() => variants.UpdateAsync(
                        productoId, legacyVariantId, new UpdateProductoVarianteDto { Precio = 99m }));
                    Assert.Contains("no admite variantes físicas", edit.Message);
                    var activate = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        variants.CambiarEstadoAsync(productoId, legacyVariantId, true));
                    Assert.Contains("no admite variantes físicas", activate.Message);
                }
                var crossAccess = Access(tenant == a ? b : a);
                await using (var cross = new AppDbContext(options, tenantHttpContextAccessor: crossAccess))
                    Assert.Null(await Variantes(cross, crossAccess).CambiarEstadoAsync(productoId, legacyVariantId, true));
                access = Access(tenant);
                await using (var check = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var legacy = await check.ProductoVariantes.AsNoTracking().SingleAsync(v => v.Id == legacyVariantId);
                    Assert.False(legacy.Activo);
                    Assert.False(legacy.Eliminado);
                    Assert.Equal(12m, legacy.Precio);
                    Assert.False(await check.RegistrosAuditoria.AnyAsync(x => x.EmpresaId == tenant &&
                        x.Entidad == "ProductoVariante" && x.ReferenciaId == legacyVariantId));
                }
                await using (var cleanupVariant = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.True(await Variantes(cleanupVariant, access).DeleteAsync(productoId, legacyVariantId));
                await using (var check = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var catalogItem = await check.Productos.AsNoTracking().SingleAsync(p => p.Id == productoId);
                    Assert.Equal(75m, catalogItem.Precio);
                    Assert.Equal(0m, catalogItem.Costo);
                    Assert.Equal(0, catalogItem.Cantidad);
                    Assert.False(await check.ProductoVariantes.AnyAsync(v => v.Id == legacyVariantId && !v.Eliminado));
                    Assert.True(await check.RegistrosAuditoria.AnyAsync(x => x.EmpresaId == tenant &&
                        x.Entidad == "ProductoVariante" && x.ReferenciaId == legacyVariantId &&
                        x.Accion == AccionPermiso.EliminarLogico));
                }
                // El sincronizador interno tampoco puede reactivar una variante
                // técnica legacy ya existente de un servicio activo.
                int legacyTechId;
                await using (var seedTech = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var technical = new ProductoVariante
                    {
                        EmpresaId = tenant, ProductoId = productoId, Sku = "QA-SERVICIO-TECH-" + tenant,
                        Cantidad = 0, Costo = 8m, Precio = 12m, Activo = false, EsTecnica = true
                    };
                    seedTech.ProductoVariantes.Add(technical);
                    await seedTech.SaveChangesAsync();
                    legacyTechId = technical.Id;
                }
                await using (var deniedSync = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        Variantes(deniedSync, access).SincronizarTecnicaConProductoAsync(productoId));
                    Assert.Contains("no admite variantes físicas", error.Message);
                }
                await using (var check = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.False((await check.ProductoVariantes.AsNoTracking().SingleAsync(v => v.Id == legacyTechId)).Activo);
                await using (var cleanupTech = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Variantes(cleanupTech, access).EliminarTecnicaConProductoAsync(productoId);
                await using (var check = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.False(await check.ProductoVariantes.AnyAsync(v => v.Id == legacyTechId && !v.Eliminado));
                    Assert.Equal(75m, (await check.Productos.AsNoTracking().SingleAsync(p => p.Id == productoId)).Precio);
                }
                await using (var confirm = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var confirmado = await ComposePedidos(confirm, access).ConfirmarAsync(pedidoId, new ConfirmarPedidoVentaDto());
                    Assert.Equal(EstadoPedidoVenta.Confirmado, confirmado.Estado);
                    Assert.Equal(150m, confirmado.Total);
                }
                await using (var replay = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var confirmado = await ComposePedidos(replay, access).ConfirmarAsync(pedidoId, new ConfirmarPedidoVentaDto());
                    Assert.Equal(EstadoPedidoVenta.Confirmado, confirmado.Estado);
                }
                await using (var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var pedido = await verify.PedidosVenta.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == pedidoId);
                    Assert.Equal(EstadoPedidoVenta.Confirmado, pedido.Estado);
                    Assert.False(await verify.Set<ReservaInventario>().AnyAsync(x => x.PedidoVentaId == pedidoId));
                    Assert.Single(await verify.RegistrosAuditoria.AsNoTracking().Where(x =>
                        x.EmpresaId == tenant && x.Entidad == nameof(PedidoVenta) &&
                        x.ReferenciaId == pedidoId && x.Accion == AccionPermiso.Confirmar).ToListAsync());
                    var line = pedido.Detalles.Single();
                    Assert.Equal(TipoInventario.ServicioNoInventariable, line.TipoInventarioSnapshot);
                    Assert.Null(line.ProductoVarianteId);
                    Assert.Equal(75m, line.PrecioUnitario);
                    var productoPersistido = await verify.Productos.AsNoTracking().SingleAsync(x => x.Id == productoId);
                    Assert.Equal(tenant, productoPersistido.EmpresaId);
                    Assert.Equal(0, productoPersistido.Cantidad);
                    Assert.Equal(75m, productoPersistido.Precio);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, productoPersistido.TipoInventario);
                    // Las dos variantes legacy conservan historia, nunca inventario vigente.
                    var variantesHistoricas = await verify.ProductoVariantes.AsNoTracking()
                        .Where(x => x.ProductoId == productoId).OrderBy(x => x.Id).ToListAsync();
                    Assert.Equal(new[] { legacyVariantId, legacyTechId }.OrderBy(x => x).ToArray(),
                        variantesHistoricas.Select(x => x.Id).ToArray());
                    Assert.All(variantesHistoricas, v =>
                    {
                        Assert.Equal(tenant, v.EmpresaId);
                        Assert.True(v.Eliminado);
                        Assert.False(v.Activo);
                        Assert.Equal(0, v.Cantidad);
                    });
                    Assert.Single(await verify.RegistrosAuditoria.AsNoTracking().Where(x =>
                        x.EmpresaId == tenant && x.Entidad == nameof(Producto) &&
                        x.ReferenciaId == productoId && x.Accion == AccionPermiso.Crear).ToListAsync());
                }

                // También se facturan unidades comerciales fraccionarias sin
                // convertirlas en cantidades físicas. Conservar el escenario entero anterior.
                int pedidoFraccionarioId;
                access = Access(tenant);
                await using (var fraccionario = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var cotizaciones = Compose(fraccionario, access);
                    var cotizacion = await cotizaciones.CrearAsync(new CreateCotizacionDto
                    {
                        ClienteId = clienteId,
                        Detalles = [new CreateCotizacionDetalleDto
                        {
                            ProductoId = productoId, Cantidad = 1.5m, PrecioUnitario = 1m
                        }]
                    });
                    Assert.Equal(112.5m, cotizacion.Total);
                    await cotizaciones.EnviarAsync(cotizacion.Id);
                    await cotizaciones.AceptarAsync(cotizacion.Id);
                    var pedidos = ComposePedidos(fraccionario, access);
                    var pedido = await pedidos.CrearDesdeCotizacionAsync(
                        new CreatePedidoVentaDto { CotizacionId = cotizacion.Id },
                        "qa-servicio-fraccionario-" + tenant);
                    pedidoFraccionarioId = pedido.Id;
                    var confirmado = await pedidos.ConfirmarAsync(pedido.Id, new ConfirmarPedidoVentaDto());
                    Assert.Equal(EstadoPedidoVenta.Confirmado, confirmado.Estado);
                    Assert.Equal(112.5m, confirmado.Total);
                }
                await using (var verificarFraccionario = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var pedido = await verificarFraccionario.PedidosVenta.AsNoTracking()
                        .Include(x => x.Detalles).SingleAsync(x => x.Id == pedidoFraccionarioId);
                    var linea = Assert.Single(pedido.Detalles);
                    Assert.Equal(1.5m, linea.Cantidad);
                    Assert.Equal(75m, linea.PrecioUnitario);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, linea.TipoInventarioSnapshot);
                    Assert.Null(linea.ProductoVarianteId);
                    Assert.False(await verificarFraccionario.Set<ReservaInventario>()
                        .AnyAsync(x => x.PedidoVentaId == pedidoFraccionarioId));
                }

                // Crear la venta desde el servicio persistido, no desde una entidad
                // construida a mano; un precio enviado por cliente nunca es autoridad.
                int ventaId;
                string codigoPago;
                await using (var ventaDb = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var pago = await ventaDb.Set<Solqaryn.Domain.Entities.Catalogos.MetodoPago>()
                        .FirstOrDefaultAsync(x => x.Codigo == "QA_C0701" && x.Activo);
                    if (pago is null)
                    {
                        pago = new Solqaryn.Domain.Entities.Catalogos.MetodoPago
                        { Codigo = "QA_C0701", Nombre = "QA C0701", Tipo = "Efectivo", Activo = true };
                        ventaDb.Add(pago);
                        await ventaDb.SaveChangesAsync();
                    }
                    codigoPago = pago.Codigo;
                }
                int borradoresAntes;
                await using (var countDb = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    borradoresAntes = await countDb.Ventas.CountAsync();
                await using (var ddl = new AppDbContext(options))
                    await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_venta_draft_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-draft-rollback'");
                try
                {
                    access = Access(tenant);
                    await using var failedDb = new AppDbContext(options, tenantHttpContextAccessor: access);
                    var error = await Assert.ThrowsAsync<DbUpdateException>(() => ComposeVentas(failedDb, access, tenant).CreateAsync(new CreateVentaDto
                        {
                            ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                            Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 2, PrecioUnitario = 1m }]
                        }));
                    Assert.Contains("qa-draft-rollback", error.ToString());
                }
                finally
                {
                    await using var ddl = new AppDbContext(options);
                    await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_venta_draft_audit_fail");
                }
                await using (var verifyRollback = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    Assert.Equal(borradoresAntes, await verifyRollback.Ventas.CountAsync());
                    Assert.False(await verifyRollback.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                }
                access = Access(tenant);
                await using (var ventaDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    // Simular cambio de categoría después de cargar la entidad rastreada.
                    var rastreado = await new ProductoRepository(ventaDb).GetByIdAsync(productoId);
                    Assert.NotNull(rastreado);
                    int categoriaVigente;
                    await using (var cambioCategoria = new AppDbContext(options, tenantHttpContextAccessor: access))
                    {
                        var categoria = new Categoria { Nombre = "QA categoría servicio " + tenant, Activa = true };
                        cambioCategoria.Add(categoria);
                        await cambioCategoria.SaveChangesAsync();
                        categoriaVigente = categoria.Id;
                        Assert.NotEqual(rastreado!.CategoriaId, (int?)categoriaVigente);
                        Assert.Equal(1, await cambioCategoria.Productos.Where(x => x.Id == productoId)
                            .ExecuteUpdateAsync(s => s.SetProperty(x => x.CategoriaId, (int?)categoriaVigente)));
                    }
                    int? categoriaCalculada = null;
                    var controlador = new VentasController(ComposeVentas(ventaDb, access, tenant,
                            lines => categoriaCalculada = lines.Single().CategoriaId),
                        new ProductoRepository(ventaDb), Mock.Of<IProductoEscanerService>())
                    {
                        ControllerContext = new ControllerContext { HttpContext = access.HttpContext! }
                    };
                    var entrada = new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 2, PrecioUnitario = 1m };
                    var previo = Assert.IsType<OkObjectResult>(await controlador.Calcular(new CalcularVentaRequest
                    {
                        ClienteId = clienteId, Detalles = [entrada]
                    }));
                    Assert.Equal(150m, Assert.IsType<ApiResponse<ResultadoCalculoDto>>(previo.Value).Data!.Total);

                    var respuesta = Assert.IsType<CreatedAtActionResult>(await controlador.Create(new CreateVentaDto
                    {
                        ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                        Detalles = [entrada]
                    }));
                    var venta = Assert.IsType<ApiResponse<VentaDto>>(respuesta.Value).Data!;
                    Assert.NotNull(venta);
                    ventaId = venta.Id;
                    Assert.Equal((int?)categoriaVigente, categoriaCalculada);
                    Assert.Equal(150m, venta.Total);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, venta.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Null(venta.Detalles.Single().ProductoVarianteId);
                }
                await using (var verifyDraft = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                    Assert.Single(await verifyDraft.RegistrosAuditoria.Where(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.EmpresaId == tenant && x.Accion == AccionPermiso.Crear).ToListAsync());
                await using (var ddl = new AppDbContext(options))
                    await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_venta_draft_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-draft-rollback'");
                try
                {
                    access = Access(tenant);
                    await using var failedDb = new AppDbContext(options, tenantHttpContextAccessor: access);
                    var error = await Assert.ThrowsAsync<DbUpdateException>(() => ComposeVentas(failedDb, access, tenant).UpdateAsync(ventaId, new UpdateVentaDto
                        {
                            ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                            Notas = "QA edición rechazada",
                            Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 3, PrecioUnitario = 1m }]
                        }));
                    Assert.Contains("qa-draft-rollback", error.ToString());
                }
                finally
                {
                    await using var ddl = new AppDbContext(options);
                    await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_venta_draft_audit_fail");
                }
                await using (var verifyRollback = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var persisted = await verifyRollback.Ventas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == ventaId);
                    Assert.Equal(EstadoDocumento.Borrador, persisted.Estado);
                    Assert.Equal(150m, persisted.Total);
                    Assert.Equal(2m, persisted.Detalles.Single().Cantidad);
                    Assert.NotEqual("QA edición rechazada", persisted.Notas);
                    Assert.False(await verifyRollback.RegistrosAuditoria.AnyAsync(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.Accion == AccionPermiso.Editar));
                }
                access = Access(tenant);
                await using (var ventaDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.NotNull(await ComposeVentas(ventaDb, access, tenant).UpdateAsync(ventaId, new UpdateVentaDto
                        {
                            ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                            Notas = "QA edición auditada",
                            Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 2, PrecioUnitario = 1m }]
                        }));
                await using (var verifyDraft = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var persisted = await verifyDraft.Ventas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == ventaId);
                    Assert.Equal("QA edición auditada", persisted.Notas);
                    Assert.Equal(150m, persisted.Total);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, persisted.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Single(await verifyDraft.RegistrosAuditoria.Where(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.EmpresaId == tenant && x.Accion == AccionPermiso.Editar).ToListAsync());
                }
                // Baja lógica comercial: el recibo y la conservación de las líneas
                // son parte de la misma transacción, incluso cuando el INSERT falla.
                int ventaDescartadaId;
                access = Access(tenant);
                await using (var draftDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var descartada = await ComposeVentas(draftDb, access, tenant).CreateAsync(new CreateVentaDto
                    {
                        ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                        Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 2, PrecioUnitario = 1m }]
                    });
                    ventaDescartadaId = descartada.Id;
                }
                var contextoAjeno = Access(tenant == a ? b : a);
                await using (var ajenoDb = new AppDbContext(options, tenantHttpContextAccessor: contextoAjeno))
                    Assert.False(await ComposeVentas(ajenoDb, contextoAjeno, tenant == a ? b : a).DeleteBorradorAsync(ventaDescartadaId));
                // HttpContextAccessor comparte el contexto ambiental mediante AsyncLocal.
                // Restablecer el tenant legítimo tras la negativa cruzada; de otro modo
                // el repositorio deniega antes del INSERT y nunca alcanza el trigger.
                access = Access(tenant);
                Assert.Equal(tenant, access.HttpContext!.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey]);
                await using (var ddl = new AppDbContext(options))
                    await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_venta_delete_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-delete-rollback'");
                try
                {
                    await using var failedDb = new AppDbContext(options, tenantHttpContextAccessor: access);
                    var error = await Assert.ThrowsAsync<DbUpdateException>(() =>
                        ComposeVentas(failedDb, access, tenant).DeleteBorradorAsync(ventaDescartadaId));
                    Assert.Contains("qa-delete-rollback", error.ToString());
                }
                finally
                {
                    await using var ddl = new AppDbContext(options);
                    await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_venta_delete_audit_fail");
                }
                await using (var verifyRollback = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var borrador = await verifyRollback.Ventas.AsNoTracking().Include(x => x.Detalles)
                        .SingleAsync(x => x.Id == ventaDescartadaId);
                    Assert.False(borrador.Eliminado);
                    Assert.Equal(150m, borrador.Total);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, borrador.Detalles.Single().TipoInventarioSnapshot);
                    Assert.False(await verifyRollback.RegistrosAuditoria.AnyAsync(x => x.Entidad == "Venta" &&
                        x.ReferenciaId == ventaDescartadaId && x.EmpresaId == tenant &&
                        (x.Accion == AccionPermiso.EliminarLogico || x.Accion == AccionPermiso.Eliminar)));
                }
                await using (var deleteDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.True(await ComposeVentas(deleteDb, access, tenant).DeleteBorradorAsync(ventaDescartadaId));
                await using (var repeatDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.False(await ComposeVentas(repeatDb, access, tenant).DeleteBorradorAsync(ventaDescartadaId));
                await using (var verifyDelete = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    Assert.False(await verifyDelete.Ventas.AnyAsync(x => x.Id == ventaDescartadaId));
                    // Lectura de evidencia en laboratorio, con predicado explícito de empresa.
                    var descartada = await verifyDelete.Ventas.IgnoreQueryFilters().AsNoTracking()
                        .SingleAsync(x => x.Id == ventaDescartadaId && x.EmpresaId == tenant);
                    Assert.True(descartada.Eliminado);
                    Assert.Equal(actor, descartada.EliminadoPorUsuarioId);
                    var detalle = await verifyDelete.VentaDetalles.IgnoreQueryFilters().AsNoTracking()
                        .SingleAsync(x => x.VentaId == ventaDescartadaId && x.EmpresaId == tenant);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, detalle.TipoInventarioSnapshot);
                    Assert.Equal(2m, detalle.Cantidad);
                    Assert.Equal(75m, detalle.PrecioUnitario);
                    // AuditoriaService normaliza Eliminar de Ventas a EliminarLogico.
                    var reciboBaja = Assert.Single(await verifyDelete.RegistrosAuditoria.Where(x => x.Entidad == "Venta" &&
                        x.ReferenciaId == ventaDescartadaId && x.EmpresaId == tenant &&
                        (x.Accion == AccionPermiso.EliminarLogico || x.Accion == AccionPermiso.Eliminar)).ToListAsync());
                    Assert.Equal(AccionPermiso.EliminarLogico, reciboBaja.Accion);
                    Assert.Equal(actor, reciboBaja.UsuarioId);
                    Assert.Equal("Exito", reciboBaja.Resultado);
                    Assert.False(await verifyDelete.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                }
                // La lectura rastreada anterior no puede autorizar un precio ya modificado
                // por otra transacción. Reutilizar los consumidores reales y comprobar MySQL.
                access = Access(tenant);
                await using (var desactualizado = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var servicioAnterior = await new ProductoRepository(desactualizado).GetByIdAsync(productoId);
                    Assert.Equal(75m, servicioAnterior!.Precio);
                    var ventasAntes = await desactualizado.Ventas.CountAsync();
                    await using (var cambio = new AppDbContext(options, tenantHttpContextAccessor: access))
                        Assert.Equal(1, await cambio.Productos.Where(x => x.Id == productoId)
                            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Precio, 80m)));
                    try
                    {
                        var consumidor = ComposeVentas(desactualizado, access, tenant);
                        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => consumidor.CreateAsync(new CreateVentaDto
                        {
                            ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                            Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 2, PrecioUnitario = 1m }]
                        }));
                        Assert.Contains("catálogo del servicio cambió", error.Message);
                        await using var verificacion = new AppDbContext(options, tenantHttpContextAccessor: access);
                        Assert.Equal(ventasAntes, await verificacion.Ventas.CountAsync());
                        Assert.Equal(80m, await verificacion.Productos.Where(x => x.Id == productoId).Select(x => x.Precio).SingleAsync());
                    }
                    finally
                    {
                        await using var restaurar = new AppDbContext(options, tenantHttpContextAccessor: access);
                        Assert.Equal(1, await restaurar.Productos.Where(x => x.Id == productoId)
                            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Precio, 75m)));
                    }
                }
                await using (var desactualizado = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    Assert.Equal(75m, (await new ProductoRepository(desactualizado).GetByIdAsync(productoId))!.Precio);
                    await using (var cambio = new AppDbContext(options, tenantHttpContextAccessor: access))
                        Assert.Equal(1, await cambio.Productos.Where(x => x.Id == productoId)
                            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Precio, 80m)));
                    try
                    {
                        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                            ComposeVentas(desactualizado, access, tenant).UpdateAsync(ventaId, new UpdateVentaDto
                            {
                                ClienteId = clienteId, MetodoPago = codigoPago, EstadoPago = "Pagado",
                                Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 3, PrecioUnitario = 1m }]
                            }));
                        Assert.Contains("catálogo del servicio cambió", error.Message);
                        await using var verificacion = new AppDbContext(options, tenantHttpContextAccessor: access);
                        var sinCambios = await verificacion.Ventas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == ventaId);
                        Assert.Equal(150m, sinCambios.Total);
                        Assert.Equal(75m, sinCambios.Detalles.Single().PrecioUnitario);
                        Assert.Equal(2m, sinCambios.Detalles.Single().Cantidad);
                        Assert.Equal(TipoInventario.ServicioNoInventariable, sinCambios.Detalles.Single().TipoInventarioSnapshot);
                    }
                    finally
                    {
                        await using var restaurar = new AppDbContext(options, tenantHttpContextAccessor: access);
                        Assert.Equal(1, await restaurar.Productos.Where(x => x.Id == productoId)
                            .ExecuteUpdateAsync(s => s.SetProperty(x => x.Precio, 75m)));
                    }
                }
                // El guard de persistencia debe rechazar la manipulación de un snapshot
                // aunque se omita VentaService. Se conserva el borrador real de ambos tenants.
                foreach (var tipoFalso in new TipoInventario?[] { null, TipoInventario.MercaderiaVenta })
                {
                    await using var intento = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant));
                    var linea = await intento.VentaDetalles.SingleAsync(x => x.VentaId == ventaId);
                    linea.TipoInventarioSnapshot = tipoFalso;
                    await Assert.ThrowsAsync<BusinessRuleException>(() => intento.SaveChangesAsync());
                }
                await using (var verify = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var linea = await verify.VentaDetalles.AsNoTracking().SingleAsync(x => x.VentaId == ventaId);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, linea.TipoInventarioSnapshot);
                }
                otro = Access(tenant == a ? b : a);
                await using (var ventaAjena = new AppDbContext(options, tenantHttpContextAccessor: otro))
                    await Assert.ThrowsAsync<KeyNotFoundException>(() =>
                        ComposeVentas(ventaAjena, otro, tenant == a ? b : a).ConfirmarAsync(ventaId));
                await using (var ddl = new AppDbContext(options))
                    await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_venta_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-venta-rollback'");
                try
                {
                    access = Access(tenant);
                    await using var failedDb = new AppDbContext(options, tenantHttpContextAccessor: access);
                    var error = await Assert.ThrowsAsync<DbUpdateException>(() => ComposeVentas(failedDb, access, tenant).ConfirmarAsync(ventaId));
                    Assert.Contains("qa-venta-rollback", error.ToString());
                }
                finally
                {
                    await using var ddl = new AppDbContext(options);
                    await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_venta_audit_fail");
                }
                await using (var verifyRollback = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var persisted = await verifyRollback.Ventas.AsNoTracking().SingleAsync(x => x.Id == ventaId);
                    Assert.Equal(EstadoDocumento.Borrador, persisted.Estado);
                    Assert.False(await verifyRollback.Facturas.AnyAsync(x => x.VentaId == ventaId));
                    Assert.False(await verifyRollback.MovimientosFinancieros.AnyAsync(x => x.VentaId == ventaId));
                    Assert.False(await verifyRollback.RegistrosAuditoria.AnyAsync(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.Accion == AccionPermiso.Confirmar));
                    Assert.False(await verifyRollback.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                }
                access = Access(tenant);
                await using (var ventaDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                {
                    var controlador = new VentasController(ComposeVentas(ventaDb, access, tenant),
                        new ProductoRepository(ventaDb), Mock.Of<IProductoEscanerService>())
                    {
                        ControllerContext = new ControllerContext { HttpContext = access.HttpContext! }
                    };
                    var respuesta = Assert.IsType<OkObjectResult>(await controlador.Confirmar(ventaId));
                    var venta = Assert.IsType<ApiResponse<VentaDto>>(respuesta.Value).Data!;
                    Assert.Equal("Confirmada", venta.Estado);
                }
                // Un consumidor comercial que llega después de la confirmación
                // debe observar el estado bloqueado, sin reescribir factura ni snapshot.
                access = Access(tenant);
                await using (var editDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() => ComposeVentas(editDb, access, tenant)
                        .UpdateAsync(ventaId, new UpdateVentaDto
                        {
                            ClienteId = clienteId, MetodoPago = codigoPago, Notas = "QA edición posterior rechazada",
                            Detalles = [new VentaDetalleInputDto { ProductoId = productoId, Cantidad = 4, PrecioUnitario = 1m }]
                        }));
                await using (var deleteDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    await Assert.ThrowsAsync<BusinessRuleException>(() =>
                        ComposeVentas(deleteDb, access, tenant).DeleteBorradorAsync(ventaId));
                await using (var verifyVenta = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var venta = await verifyVenta.Ventas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.Id == ventaId);
                    Assert.Equal(EstadoDocumento.Confirmada, venta.Estado);
                    Assert.False(venta.Eliminado);
                    Assert.NotEqual("QA edición posterior rechazada", venta.Notas);
                    Assert.Equal(2m, venta.Detalles.Single().Cantidad);
                    var factura = await verifyVenta.Facturas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.VentaId == ventaId);
                    Assert.Equal(tenant, venta.EmpresaId);
                    Assert.Equal(tenant, factura.EmpresaId);
                    Assert.Equal(150m, factura.Total);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, venta.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, factura.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Null(factura.Detalles.Single().ProductoVarianteId);
                    Assert.False(await verifyVenta.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                    Assert.Single(await verifyVenta.MovimientosFinancieros.Where(x => x.VentaId == ventaId &&
                        x.Tipo == TipoMovimientoFinanciero.Ingreso && x.Monto == 150m).ToListAsync());
                    Assert.Single(await verifyVenta.RegistrosAuditoria.Where(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.EmpresaId == tenant && x.Accion == AccionPermiso.Confirmar).ToListAsync());
                }
                await using (var ddl = new AppDbContext(options))
                    await ddl.Database.ExecuteSqlRawAsync("CREATE TRIGGER qa_venta_audit_fail BEFORE INSERT ON RegistrosAuditoria FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'qa-venta-rollback'");
                try
                {
                    access = Access(tenant);
                    await using var failedDb = new AppDbContext(options, tenantHttpContextAccessor: access);
                    var error = await Assert.ThrowsAsync<DbUpdateException>(() => ComposeVentas(failedDb, access, tenant).AnularAsync(ventaId, "QA reversión"));
                    Assert.Contains("qa-venta-rollback", error.ToString());
                }
                finally
                {
                    await using var ddl = new AppDbContext(options);
                    await ddl.Database.ExecuteSqlRawAsync("DROP TRIGGER qa_venta_audit_fail");
                }
                await using (var verifyRollback = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var persisted = await verifyRollback.Ventas.AsNoTracking().SingleAsync(x => x.Id == ventaId);
                    Assert.Equal(EstadoDocumento.Confirmada, persisted.Estado);
                    Assert.Equal(EstadoFactura.Emitida, (await verifyRollback.Facturas.AsNoTracking().SingleAsync(x => x.VentaId == ventaId)).Estado);
                    Assert.Single(await verifyRollback.MovimientosFinancieros.Where(x => x.VentaId == ventaId && x.Tipo == TipoMovimientoFinanciero.Ingreso).ToListAsync());
                    Assert.False(await verifyRollback.MovimientosFinancieros.AnyAsync(x => x.VentaId == ventaId && x.Tipo == TipoMovimientoFinanciero.Egreso));
                    Assert.False(await verifyRollback.RegistrosAuditoria.AnyAsync(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.Accion == AccionPermiso.Anular));
                    Assert.False(await verifyRollback.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                }
                access = Access(tenant);
                await using (var ventaDb = new AppDbContext(options, tenantHttpContextAccessor: access))
                    Assert.Equal("Anulada", (await ComposeVentas(ventaDb, access, tenant).AnularAsync(ventaId, "QA reversión"))!.Estado);
                await using (var verifyVenta = new AppDbContext(options, tenantHttpContextAccessor: Access(tenant)))
                {
                    var factura = await verifyVenta.Facturas.AsNoTracking().Include(x => x.Detalles).SingleAsync(x => x.VentaId == ventaId);
                    Assert.Equal(EstadoFactura.Anulada, factura.Estado);
                    Assert.Equal(TipoInventario.ServicioNoInventariable, factura.Detalles.Single().TipoInventarioSnapshot);
                    Assert.Equal(0, (await verifyVenta.Productos.AsNoTracking().SingleAsync(x => x.Id == productoId)).Cantidad);
                    Assert.False(await verifyVenta.Set<MovimientoInventario>().AnyAsync(x => x.ProductoId == productoId));
                    Assert.Single(await verifyVenta.MovimientosFinancieros.Where(x => x.VentaId == ventaId &&
                        x.Tipo == TipoMovimientoFinanciero.Egreso && x.Monto == 150m).ToListAsync());
                    var recibo = Assert.Single(await verifyVenta.RegistrosAuditoria.Where(x => x.Entidad == "Venta" && x.ReferenciaId == ventaId && x.EmpresaId == tenant && x.Accion == AccionPermiso.Anular).ToListAsync());
                    Assert.Equal("QA reversión", recibo.Motivo);
                }
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task ServiceCatalogRequiresVerifiedOwnerEvenInSingleCompanyLegacyMode()
    {
        var raw = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
            ?? throw new InvalidOperationException("Ephemeral MySQL 8.4 connection required.");
        var origin = new MySqlConnectionStringBuilder(raw);
        if (origin.Server is not ("127.0.0.1" or "localhost") || origin.Port != 3306)
            throw new InvalidOperationException("Only isolated MySQL localhost:3306 is allowed.");
        var isolated = new MySqlConnectionStringBuilder(origin.ConnectionString)
        {
            Database = "v44_c0701_owner_" + Guid.NewGuid().ToString("N")
        };
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL(isolated.ConnectionString, x => x.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
            .Options;
        int tenant = 0, actor = 0;
        HttpContextAccessor Access(bool verified)
        {
            var h = new DefaultHttpContext();
            h.Request.Headers["X-Empresa-Id"] = tenant.ToString();
            if (verified)
                h.Items[VerifiedCommercialTenant.AuthorizedEmpresaIdItemKey] = tenant;
            h.TraceIdentifier = "qa-owner-" + Guid.NewGuid().ToString("N");
            h.User = new ClaimsPrincipal(new ClaimsIdentity(new[]
            {
                new Claim("id", actor.ToString()),
                new Claim("nombreUsuario", "qa-owner"),
                new Claim("nombreCompleto", "QA Owner")
            }, "IntegrationFixture"));
            return new HttpContextAccessor { HttpContext = h };
        }
        CotizacionService Quotes(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new CotizacionService(new CotizacionRepository(db), new ClienteRepository(db),
                new ProductoRepository(db), new ProductoVarianteRepository(db),
                new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                current, new UnitOfWork(db));
        }
        PedidoVentaService Orders(AppDbContext db, HttpContextAccessor access)
        {
            var current = new CurrentUserService(access);
            return new PedidoVentaService(new PedidoVentaRepository(db), new CotizacionRepository(db),
                new AuditoriaService(new AuditoriaRepository(db), current, access, NullLogger<AuditoriaService>.Instance),
                current, new UnitOfWork(db), new ReservaInventarioRepository(db),
                new ProductoVarianteRepository(db), productos: new ProductoRepository(db));
        }
        try
        {
            await using (var setup = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
                var companies = await setup.Set<Empresa>().ToListAsync();
                if (companies.Count == 0)
                {
                    var company = new Empresa("QA Owner");
                    setup.Set<Empresa>().Add(company);
                    await setup.SaveChangesAsync();
                    tenant = company.Id;
                }
                else
                    tenant = Assert.Single(companies).Id;
                Assert.Equal(1, await setup.Set<Empresa>().CountAsync());
                var role = new Rol { Nombre = "QA Owner", NombreNormalizado = "QA_OWNER", EsSistema = true, Activo = true };
                setup.Roles.Add(role);
                await setup.SaveChangesAsync();
                var user = new Usuario { NombreUsuario = "qa-owner", NombreCompleto = "QA Owner",
                    PasswordHash = "fixture-no-login", RolId = role.Id, Activo = true };
                setup.Usuarios.Add(user);
                await setup.SaveChangesAsync();
                actor = user.Id;
                setup.UsuarioEmpresas.Add(new UsuarioEmpresa(actor, tenant, role.Id));
                await setup.SaveChangesAsync();
            }
            int serviceId, physicalId, clientId;
            var authorized = Access(true);
            await using (var seed = new AppDbContext(options, tenantHttpContextAccessor: authorized))
            {
                var type = new TipoCliente { Codigo = "QA_OWNER", Nombre = "QA Owner", NombreNormalizado = "QA_OWNER", Activo = true };
                seed.TipoClientes.Add(type);
                await seed.SaveChangesAsync();
                var client = new Cliente { Nombre = "QA Owner", TipoClienteId = type.Id };
                var service = new Producto { Nombre = "QA Servicio", TipoInventario = TipoInventario.ServicioNoInventariable,
                    Precio = 50m, Costo = 0m, Cantidad = 0 };
                var physical = new Producto { Nombre = "QA Mercancia", TipoInventario = TipoInventario.MercaderiaVenta,
                    Precio = 25m, Costo = 10m, Cantidad = 3 };
                seed.Clientes.Add(client);
                seed.Productos.AddRange(service, physical);
                await seed.SaveChangesAsync();
                serviceId = service.Id; physicalId = physical.Id; clientId = client.Id;
                Assert.Equal(tenant, service.EmpresaId);
            }
            // El header no crea la marca server-side. La mercancía legacy conserva el contrato;
            // el servicio no se devuelve ni siquiera en la consulta SQL bloqueante de catálogo.
            var legacy = Access(false);
            Assert.Null(VerifiedCommercialTenant.Resolve(legacy.HttpContext));
            await using (var legacyLock = new AppDbContext(options, tenantHttpContextAccessor: legacy))
            {
                await using var tx = await legacyLock.Database.BeginTransactionAsync();
                var rows = await new ProductoRepository(legacyLock).GetByIdsForReadLockAsync(new[] { serviceId, physicalId });
                Assert.Equal(physicalId, Assert.Single(rows).Id);
                await tx.RollbackAsync();
            }
            CreateCotizacionDto Request() => new()
            {
                ClienteId = clientId,
                Detalles = [new CreateCotizacionDetalleDto { ProductoId = serviceId, Cantidad = 2m, PrecioUnitario = 1m }]
            };
            legacy = Access(false);
            await using (var legacyQuote = new AppDbContext(options, tenantHttpContextAccessor: legacy))
            {
                var error = await Assert.ThrowsAsync<BusinessRuleException>(() => Quotes(legacyQuote, legacy).CrearAsync(Request()));
                Assert.Contains($"Producto con Id {serviceId} no encontrado", error.Message);
                Assert.False(await legacyQuote.Cotizaciones.AnyAsync());
            }
            int orderId;
            authorized = Access(true);
            await using (var own = new AppDbContext(options, tenantHttpContextAccessor: authorized))
            {
                var quotes = Quotes(own, authorized);
                var quote = await quotes.CrearAsync(Request());
                Assert.Equal(TipoInventario.ServicioNoInventariable, Assert.Single(quote.Detalles).TipoInventarioSnapshot);
                await quotes.EnviarAsync(quote.Id);
                await quotes.AceptarAsync(quote.Id);
                orderId = (await Orders(own, authorized).CrearDesdeCotizacionAsync(
                    new CreatePedidoVentaDto { CotizacionId = quote.Id }, "qa-owner-servicio")).Id;
            }
            legacy = Access(false);
            await using (var legacyOrder = new AppDbContext(options, tenantHttpContextAccessor: legacy))
            {
                var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
                    Orders(legacyOrder, legacy).ConfirmarAsync(orderId, new ConfirmarPedidoVentaDto()));
                Assert.Contains("no disponibles para confirmación comercial", error.Message);
                Assert.Equal(EstadoPedidoVenta.Borrador,
                    (await legacyOrder.PedidosVenta.AsNoTracking().SingleAsync(x => x.Id == orderId)).Estado);
                Assert.False(await legacyOrder.Set<ReservaInventario>().AnyAsync(x => x.PedidoVentaId == orderId));
            }
            authorized = Access(true);
            await using (var own = new AppDbContext(options, tenantHttpContextAccessor: authorized))
            {
                var confirmed = await Orders(own, authorized).ConfirmarAsync(orderId, new ConfirmarPedidoVentaDto());
                Assert.Equal(EstadoPedidoVenta.Confirmado, confirmed.Estado);
                Assert.Equal(100m, confirmed.Total);
                Assert.False(await own.Set<ReservaInventario>().AnyAsync(x => x.PedidoVentaId == orderId));
                Assert.Equal(0, (await own.Productos.AsNoTracking().SingleAsync(x => x.Id == serviceId)).Cantidad);
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }

}
