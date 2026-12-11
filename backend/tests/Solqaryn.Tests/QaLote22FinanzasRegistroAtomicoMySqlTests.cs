using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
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
public sealed class QaLote22FinanzasRegistroAtomicoMySqlTests
{
    [Fact]
    public async Task SolicitudRepetida_ConcurrenciaReinicioConflictoAislamientoYRollback()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_finanzas_atomico_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        const string clave = "fixture-finanzas-misma-solicitud";
        const string fallo = "fixture-finanzas-rollback";
        try
        {
            int empresaA, empresaB;
            await using (var seed = new AppDbContext(options))
            {
                await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
                var a = new Empresa("Finanzas registro A");
                var b = new Empresa("Finanzas registro B");
                seed.Set<Empresa>().AddRange(a,b);
                await seed.SaveChangesAsync();
                empresaA = a.Id; empresaB = b.Id;
            }

            async Task<T> Ejecutar<T>(int empresa, int usuario, Func<FinanzasService, Task<T>> fn, bool errorAuditoria = false)
            {
                var accessor = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
                accessor.HttpContext.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa;
                accessor.HttpContext.TraceIdentifier = Guid.NewGuid().ToString("N");
                await using var db = new AppDbContext(options, httpContextAccessor: accessor);
                var current = new Mock<ICurrentUserService>();
                current.SetupGet(x => x.EstaAutenticado).Returns(true);
                current.SetupGet(x => x.UsuarioId).Returns(usuario);
                current.SetupGet(x => x.NombreUsuario).Returns("fixture-" + usuario);
                var scope = new Mock<IUsuarioScopeService>();
                scope.Setup(x => x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(usuario,1,"Administrador",true));
                scope.Setup(x => x.ObtenerActualAsync(empresa, It.IsAny<CancellationToken>()))
                    .ReturnsAsync(new UsuarioTenantScopeActual(usuario,empresa,1,"Administrador",true));
                var permiso = new Mock<IPermisoService>();
                permiso.Setup(x => x.VerificarPermisoAsync(empresa, ModuloSistema.Finanzas, AccionPermiso.Crear))
                    .Returns(Task.CompletedTask);
                IAuditoriaService audit = new AuditoriaService(new AuditoriaRepository(db),current.Object,accessor,
                    NullLogger<AuditoriaService>.Instance);
                if (errorAuditoria)
                {
                    var error = new Mock<IAuditoriaService>();
                    error.Setup(x => x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(), It.IsAny<AccionPermiso>(),
                        It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(), It.IsAny<object?>(),
                        It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
                        .ThrowsAsync(new InvalidOperationException("fixture fallo de auditoría"));
                    audit = error.Object;
                }
                var atomico = new FinanzasRegistroAtomico(db,new UnitOfWork(db),audit,current.Object,scope.Object,permiso.Object);
                var service = new FinanzasService(new MovimientoFinancieroRepository(db,scope.Object),
                    new RevisionFinancieraRepository(db),Mock.Of<IVentaRepository>(),Mock.Of<ICompraRepository>(),
                    Mock.Of<IProductoRepository>(),current.Object,scope.Object,atomico);
                return await fn(service);
            }

            Task<MovimientoFinancieroDto> Movimiento(int empresa, int usuario, string key = clave, decimal monto = 15m, bool error = false) =>
                Ejecutar(empresa,usuario,s => s.RegistrarMovimientoManualAsync(new CreateMovimientoManualDto
                    { Concepto = "Pago fixture", Monto = monto, ClaveIdempotencia = key }),error);
            Task<RevisionFinancieraDto> Revision(int empresa, int usuario, string key = clave, string observaciones = "fixture") =>
                Ejecutar(empresa,usuario,s => s.RegistrarRevisionAsync(new CreateRevisionFinancieraDto
                    { FechaDesde = new DateTime(2026,12,1), FechaHasta = new DateTime(2026,12,10),
                        Observaciones = observaciones, ClaveIdempotencia = key }));

            var altas = await Task.WhenAll(Movimiento(empresaA,9),Movimiento(empresaA,9));
            Assert.True(altas[0].Id > 0);
            Assert.Equal(altas[0].Id,altas[1].Id);
            Assert.Equal(altas[0].Id,(await Movimiento(empresaA,9)).Id);
            await Assert.ThrowsAsync<ConflictException>(() => Movimiento(empresaA,9,monto:16m));
            Assert.NotEqual(altas[0].Id,(await Movimiento(empresaB,9)).Id);
            Assert.NotEqual(altas[0].Id,(await Movimiento(empresaA,10)).Id);

            var revisiones = await Task.WhenAll(Revision(empresaA,9),Revision(empresaA,9));
            Assert.True(revisiones[0].Id > 0);
            Assert.Equal(revisiones[0].Id,revisiones[1].Id);
            Assert.Equal(revisiones[0].Id,(await Revision(empresaA,9)).Id);
            await Assert.ThrowsAsync<ConflictException>(() => Revision(empresaA,9,observaciones:"otros datos"));
            Assert.NotEqual(revisiones[0].Id,(await Revision(empresaB,9)).Id);

            await Assert.ThrowsAsync<InvalidOperationException>(() => Movimiento(empresaA,9,fallo,error:true));
            await using (var read = new AppDbContext(options))
            {
                Assert.Equal(3,await read.MovimientosFinancieros.CountAsync(m => m.Concepto == "Pago fixture"));
                Assert.Equal(2,await read.RevisionesFinancieras.CountAsync(r => r.Observaciones == "fixture"));
                Assert.Equal(5,await read.RegistrosAuditoria.CountAsync(r => r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear));
            }
            var recuperado = await Movimiento(empresaA,9,fallo);
            Assert.Equal(recuperado.Id,(await Movimiento(empresaA,9,fallo)).Id);
            var anulado = await Ejecutar(empresaA,9,s => s.AnularMovimientoAsync(altas[0].Id,"Motivo fixture"));
            Assert.Equal("Anulado",anulado!.Estado);
            Assert.Equal("Anulado",(await Movimiento(empresaA,9)).Estado);

            await using (var read = new AppDbContext(options))
            {
                Assert.Equal(4,await read.MovimientosFinancieros.CountAsync(m => m.Concepto == "Pago fixture"));
                Assert.Equal(6,await read.RegistrosAuditoria.CountAsync(r => r.Modulo == ModuloSistema.Finanzas && r.Accion == AccionPermiso.Crear));
                var evidence = await read.RegistrosAuditoria.AsNoTracking().Where(r => r.Modulo == ModuloSistema.Finanzas &&
                    r.Accion == AccionPermiso.Crear).ToListAsync();
                Assert.All(evidence,r => {
                    Assert.NotNull(r.EmpresaId);
                    Assert.NotNull(r.UsuarioId);
                    Assert.NotNull(r.ReferenciaId);
                    Assert.Equal(AmbitoAutorizacion.Empresa,r.AmbitoAutoridad);
                    Assert.Contains("ClaveSolicitudHash",r.ValoresNuevos!);
                    Assert.DoesNotContain(clave,r.ValoresNuevos!);
                });
            }
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
