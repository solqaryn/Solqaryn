using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Entities.Catalogos;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category", "Integration")]
public sealed class QaInt05ExtractoSinteticoMySqlTests
{
    [Fact]
    public async Task ExtractoSintetico_AB_Replay_Conflicto_Moneda_Conciliacion_Sin_Operacion()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=127.0.0.1;Port=3306;Database=test_qa_int05_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var operacion = new Mock<IOperacionBancariaService>(MockBehavior.Strict);
        var auditoria = Mock.Of<IAuditoriaService>();
        AppDbContext Contexto(int empresa)
        {
            var ctx = new DefaultHttpContext();
            ctx.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"] = empresa;
            var accessor = new Mock<IHttpContextAccessor>();
            accessor.SetupGet(x => x.HttpContext).Returns(ctx);
            return new AppDbContext(options, httpContextAccessor: accessor.Object);
        }
        ConciliacionBancariaService Servicio(AppDbContext db, int empresa)
        {
            var scope = new Mock<IUsuarioScopeService>();
            scope.Setup(x => x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(7,1,"QA",true){EmpresaId=empresa});
            return new ConciliacionBancariaService(new ConciliacionBancariaRepository(db),
                new MovimientoFinancieroRepository(db,scope.Object), operacion.Object,
                new UnitOfWork(db), auditoria);
        }
        var fecha = new DateTime(2026,12,10,12,0,0,DateTimeKind.Utc).AddTicks(7);
        await using var setup = new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var ea=new Empresa("Banco sintético A");var eb=new Empresa("Banco sintético B");
            var banco=new Banco{Codigo="QA-INT05",Nombre="Banco sintético QA",Activo=true};
            setup.AddRange(ea,eb,banco);
            await setup.SaveChangesAsync();
            setup.Set<ConfigEmpresa>().AddRange(new ConfigEmpresa(ea.Id){Moneda="HNL"},
                new ConfigEmpresa(eb.Id){Moneda="USD"});
            await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,ea.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,eb.Id);
                await tx.CommitAsync();
            }
            async Task<int> Cuenta(int empresa,string moneda,decimal saldoFinal)
            {
                await using var db=Contexto(empresa);
                var cuenta=new CuentaBancaria(banco.Id,"Cuenta sintética",$"QA-INT05-{empresa}",moneda,100m);
                db.CuentasBancarias.Add(cuenta);
                await db.SaveChangesAsync();
                await Servicio(db,empresa).AbrirPeriodoAsync(new AbrirPeriodoConciliacionRequestDto
                {CuentaBancariaId=cuenta.Id,Mes=12,Anio=2026,SaldoInicialBanco=100m,SaldoFinalBanco=saldoFinal},7);
                return cuenta.Id;
            }
            var a=await Cuenta(ea.Id,"HNL",120m);
            var b=await Cuenta(eb.Id,"USD",135m);
            var ledgerInicial=await setup.MovimientosFinancieros.CountAsync();
            async Task<ImportarEstadoCuentaResponseDto> Importar(int empresa,int cuenta,string? moneda,
                params MovimientoEstadoCuentaDto[] filas)
            {
                await using var db=Contexto(empresa);
                return await Servicio(db,empresa).ImportarEstadoCuentaAsync(new ImportarEstadoCuentaRequestDto
                {CuentaBancariaId=cuenta,MonedaExtracto=moneda,IdempotencyKey="lote-sintetico",Movimientos=filas},7);
            }
            var fila=new MovimientoEstadoCuentaDto
            {
                IdentificadorExternoTransaccion="SYN-A-001",FechaOperacion=fecha,
                Monto=20m,Descripcion="Abono sintético",ReferenciaExterna="REF-SINTETICA"
            };

            var monedaErrada=await Importar(ea.Id,a,"USD",fila);
            Assert.Equal(0,monedaErrada.MovimientosImportados);
            Assert.Single(monedaErrada.Errores);

            // Dos instancias desacopladas, mismo extracto, una sola persistencia.
            var resultados=await Task.WhenAll(
                Task.Run(()=>Importar(ea.Id,a,"HNL",fila)),
                Task.Run(()=>Importar(ea.Id,a,"HNL",fila)));
            Assert.Equal(1,resultados.Sum(x=>x.MovimientosImportados));
            Assert.Equal(1,resultados.Sum(x=>x.MovimientosDuplicadosIgnorados));
            Assert.All(resultados,r=>Assert.Empty(r.Errores));

            // Mismo identificador puede existir en distinta cuenta/empresa con
            // su propia moneda y monto. Nunca se consulta ni modifica la otra.
            var otro=await Importar(eb.Id,b,"USD",fila with {Monto=35m});
            Assert.Equal(1,otro.MovimientosImportados);
            // Una referencia visible puede repetirse en partidas distintas (por
            // ejemplo reversión). La identidad es el ID externo, no referencia.
            var referencias=await Importar(eb.Id,b,"USD",
                fila with{IdentificadorExternoTransaccion="SYN-B-CRED",Monto=3m},
                fila with{IdentificadorExternoTransaccion="SYN-B-DEB",Monto=-3m});
            Assert.Equal(2,referencias.MovimientosImportados);
            Assert.Empty(referencias.Errores);
            var ajena=await Importar(eb.Id,a,"HNL",fila);
            Assert.Equal(0,ajena.MovimientosImportados);
            Assert.NotEmpty(ajena.Errores);

            foreach(var distinto in new[]{
                fila with {Monto=21m},
                fila with {Monto=-20m},
                fila with {FechaOperacion=fecha.AddDays(1)},
                fila with {ReferenciaExterna="REFERENCIA-DIFERENTE"},
                fila with {Descripcion="CONCEPTO-DIFERENTE"},
                fila with {IdentificadorExternoTransaccion="syn-a-001"}
            })
            {
                var conflicto=await Importar(ea.Id,a,"HNL",distinto);
                Assert.Equal(0,conflicto.MovimientosImportados);
                Assert.Equal(0,conflicto.MovimientosDuplicadosIgnorados);
                Assert.Single(conflicto.Errores);
                Assert.DoesNotContain("SYN-A-001",string.Join(" ",conflicto.Errores),StringComparison.OrdinalIgnoreCase);
            }
            var nueva=fila with{IdentificadorExternoTransaccion="SYN-CONFLICTO",Monto=3m};
            var mismoLote=await Importar(ea.Id,a,"HNL",nueva,nueva with{Monto=4m});
            Assert.Equal(0,mismoLote.MovimientosImportados);
            Assert.Equal(0,mismoLote.MovimientosDuplicadosIgnorados);
            Assert.Single(mismoLote.Errores);
            var invalidas=await Importar(ea.Id,a,"HNL",
                fila with{IdentificadorExternoTransaccion="SYN-CERO",Monto=0m},
                fila with{IdentificadorExternoTransaccion="SYN-PRECISION",Monto=0.001m},
                fila with{IdentificadorExternoTransaccion="SYN-FECHA",FechaOperacion=fecha.AddMonths(1)});
            Assert.Equal(0,invalidas.MovimientosImportados);
            Assert.Equal(3,invalidas.Errores.Count());

            int internoId;
            await using(var db=Contexto(ea.Id))
            {
                var agregado=await new ConciliacionBancariaRepository(db).GetActivaByCuentaAsync(a);
                Assert.NotNull(agregado);
                Assert.Single(agregado!.Movimientos);
                Assert.Equal(20m,agregado.Diferencia);
                // Fila sintética ya existente en ledger de base desechable:
                // conciliar no crea un depósito, retiro o transferencia.
                var interno=new MovimientoFinanciero{Tipo=TipoMovimientoFinanciero.Ingreso,
                    Categoria=CategoriaMovimientoFinanciero.Otro,Estado=EstadoMovimientoFinanciero.Pagado,
                    Concepto="Movimiento interno sintético",Descripcion="QA-INT05",ModuloOrigen="Bancos",
                    ReferenciaId=a,Monto=20m,Fecha=fecha};
                db.MovimientosFinancieros.Add(interno);
                await db.SaveChangesAsync();
                internoId=interno.Id;
            }
            await using(var db=Contexto(ea.Id))
            {
                var match=await Servicio(db,ea.Id).ConciliarMovimientosAsync(new ConciliarMovimientosRequestDto
                {CuentaBancariaId=a,IdempotencyKey="match-sintetico",Matches=new[]{
                    new MatchConciliacionDto{IdentificadorExternoTransaccion=fila.IdentificadorExternoTransaccion,MovimientoInternoId=internoId}
                }},7);
                Assert.Empty(match.Errores);
                Assert.Equal(1,match.MatchesExitosos);
            }
            var replay=await Importar(ea.Id,a,"HNL",fila);
            Assert.Equal(1,replay.MovimientosDuplicadosIgnorados);
            Assert.Equal(0,replay.MovimientosImportados);
            Assert.Empty(replay.Errores);
            await using(var db=Contexto(ea.Id))
            {
                var agregado=await new ConciliacionBancariaRepository(db).GetActivaByCuentaAsync(a);
                Assert.NotNull(agregado);
                Assert.Equal(0m,agregado!.Diferencia);
                var unico=Assert.Single(agregado.Movimientos);
                Assert.Single(unico.Matches);
                Assert.Equal(20m,unico.Monto);
            }
            await using(var db=Contexto(eb.Id))
            {
                var agregado=await new ConciliacionBancariaRepository(db).GetActivaByCuentaAsync(b);
                Assert.NotNull(agregado);
                Assert.Equal(35m,agregado!.Diferencia);
                Assert.Equal(3,agregado.Movimientos.Count);
                Assert.All(agregado.Movimientos,m=>Assert.Empty(m.Matches));
                Assert.Equal(35m,agregado.Movimientos.Single(m=>m.IdempotencyKey=="SYN-A-001").Monto);
                Assert.Equal(3m,agregado.Movimientos.Single(m=>m.IdempotencyKey=="SYN-B-CRED").Monto);
                Assert.Equal(Solqaryn.Domain.Enums.Bancos.TipoMovimientoEstadoCuenta.Debito,
                    agregado.Movimientos.Single(m=>m.IdempotencyKey=="SYN-B-DEB").Tipo);
            }
            Assert.Equal(4,await setup.Set<MovimientoEstadoCuenta>().CountAsync());
            Assert.Equal(1,await setup.MovimientosFinancieros.CountAsync(x=>x.Id==internoId));
            Assert.Equal(ledgerInicial+1,await setup.MovimientosFinancieros.CountAsync());
            operacion.VerifyNoOtherCalls();
        }
        finally
        {
            await setup.Database.EnsureDeletedAsync();
        }
    }
}
