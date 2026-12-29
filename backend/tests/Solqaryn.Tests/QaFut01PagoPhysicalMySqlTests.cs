using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using Solqaryn.Application.Exceptions;
using Xunit;

namespace Solqaryn.Tests;

[Trait("Category","Integration")]
public sealed class QaFut01PagoPhysicalMySqlTests
{
    private static byte[] H(string text)=>SHA256.HashData(Encoding.UTF8.GetBytes(text));

    [Fact]
    public async Task ContratoFisicoDescartable_AB_Idempotencia_CAS_EventoAtomico_SinPagosERP()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_fut01_{Guid.NewGuid():N};User=root;Password=root;",
                mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var ea=new Empresa("Pago QA sintético A");var eb=new Empresa("Pago QA sintético B");
            setup.AddRange(ea,eb);
            if(!await setup.EmpresaConfiguraciones.AnyAsync(x=>x.Activa))setup.Add(new EmpresaConfiguracion{Moneda="USD"});
            await setup.SaveChangesAsync();
            setup.Set<ConfigEmpresa>().AddRange(new ConfigEmpresa(ea.Id){Moneda="USD"},new ConfigEmpresa(eb.Id){Moneda="USD"});
            await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,ea.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,eb.Id);
                await tx.CommitAsync();
            }
            // Las referencias normalizadas se crean explícitamente solamente en esta base desechable.
            var fuente=new FuenteCatalogoGeografico{Proveedor="QA FUT01",Version="1",Documento="Solo fixture",
                Licencia="Prueba interna",Sha256=new string('e',64),FechaRegistroUtc=DateTime.UtcNow};
            setup.Add(fuente);await setup.SaveChangesAsync();
            var moneda=await setup.Monedas.SingleOrDefaultAsync(x=>x.Codigo=="USD");
            if(moneda is null)
            {
                moneda=new Moneda{Codigo="USD",Nombre="Dólar fixture",FuenteId=fuente.Id};
                setup.Add(moneda);await setup.SaveChangesAsync();
            }
            var esp=await setup.MonedaEspecificaciones.SingleOrDefaultAsync(x=>x.MonedaId==moneda.Id&&x.Activa);
            if(esp is null)
            {
                var version=(await setup.MonedaEspecificaciones.Where(x=>x.MonedaId==moneda.Id).Select(x=>(int?)x.Version).MaxAsync()??0)+1;
                esp=new MonedaEspecificacion{MonedaId=moneda.Id,FuenteId=fuente.Id,Version=version,Simbolo="$",Decimales=2,FechaRegistroUtc=DateTime.UtcNow};
                setup.Add(esp);await setup.SaveChangesAsync();esp.CambiarEstado(true);await setup.SaveChangesAsync();
            }
            var pais=await setup.PaisMonedas.Where(x=>x.MonedaId==moneda.Id).Select(x=>x.PaisId).FirstOrDefaultAsync();
            if(pais==0)
            {
                var region=new RegionGeografica{Codigo="998",Nombre="Región fixture",FuenteId=fuente.Id};
                setup.Add(region);await setup.SaveChangesAsync();
                var country=new Pais{IsoAlfa2="XX",IsoAlfa3="XXX",Nombre="País fixture",RegionId=region.Id,FuenteId=fuente.Id};
                setup.Add(country);await setup.SaveChangesAsync();
                setup.PaisMonedas.Add(new PaisMoneda{PaisId=country.Id,MonedaId=moneda.Id,FuenteId=fuente.Id});
                await setup.SaveChangesAsync();pais=country.Id;
            }
            async Task<PedidoVenta> CrearPedido(int empresa)
            {
                var http=new DefaultHttpContext();
                http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;
                var accessor=new Mock<IHttpContextAccessor>();
                accessor.SetupGet(x=>x.HttpContext).Returns(http);
                await using var db=new AppDbContext(options,httpContextAccessor:accessor.Object);
                var cli=new Cliente{Nombre="Comprador sintético",Activo=true,
                    TipoClienteId=await db.TipoClientes.Where(x=>x.EsPredeterminado).Select(x=>x.Id).SingleAsync()};
                var prod=new Producto{Nombre="Producto sintético",Precio=12m,Costo=6m,Cantidad=5};
                db.AddRange(cli,prod);await db.SaveChangesAsync();
                var fiscal=new FiscalCheckoutSnapshot(2,[new(prod.Id,null,2,12m,12m,2)],[],2,"USD",esp.Id);
                var pedido=PedidoVenta.CrearDesdeCheckout(cli,[new(prod.Id,null,"QA",null,null,2,12m)],3m,"USD","tarifa","{}",null,true,fiscal);
                db.Add(pedido);await db.SaveChangesAsync();
                Assert.Equal(27m,pedido.Total);
                return pedido;
            }
            var a=await CrearPedido(ea.Id);var b=await CrearPedido(eb.Id);
            var cuentaA=Guid.NewGuid().ToString("N");var cuentaB=Guid.NewGuid().ToString("N");
            var idA=Guid.NewGuid().ToString("N");var idB=Guid.NewGuid().ToString("N");
            var ahora=DateTime.UtcNow;
            var fin=ahora.AddMinutes(10);
            foreach(var sql in QaPagoExternoPhysicalContract.Sentencias())await setup.Database.ExecuteSqlRawAsync(sql);
            var pagosPrevios=await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM FacturaPagos").SingleAsync();
            var finanzasPrevias=await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM MovimientosFinancieros").SingleAsync();
            async Task CrearCuenta(int empresa,string cuenta)
            {
                await setup.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO CuentasPasarelaSandbox(EmpresaId,Id,ProveedorCodigo,PaisId,ReferenciaSecreto,CreadoUtc)
                    VALUES({empresa},{cuenta},'PAGADITO',{pais},{ "qa-test/"+cuenta },{ahora})
                    """);
                await setup.Database.ExecuteSqlInterpolatedAsync($"""
                    INSERT INTO CapacidadesPasarelaSandbox(EmpresaId,CuentaId,PaisId,MonedaId,MonedaEspecificacionId)
                    VALUES({empresa},{cuenta},{pais},{moneda.Id},{esp.Id})
                    """);
            }
            async Task ActivarFixture(int empresa,string cuenta)
            {
                await setup.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE CuentasPasarelaSandbox SET Habilitada=1,Version=Version+1,CertificadoSha256={H("certificado-ficticio")},MerchantUidSha256={H("merchant-fixture-"+cuenta)}
                    WHERE EmpresaId={empresa} AND Id={cuenta}
                    """);
                await setup.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE CapacidadesPasarelaSandbox SET Habilitada=1,AcreditadaUtc={ahora}
                    WHERE EmpresaId={empresa} AND CuentaId={cuenta}
                    """);
            }
            FormattableString Intento(int owner,string cuenta,PedidoVenta pedido,string id,string ern,int n,decimal monto,byte[] huellaKey)=>$"""
                INSERT INTO IntencionesPagoSandbox(EmpresaId,Id,CuentaId,PedidoId,ClienteId,Intento,Ern,HuellaIdempotencia,HuellaPedido,
                  MonedaId,MonedaEspecificacionId,Moneda,ImportePedido,ImporteCobro,CreadoUtc,ExpiraUtc)
                VALUES({owner},{id},{cuenta},{pedido.Id},{pedido.ClienteId},{n},{ern},{huellaKey},{H(pedido.EntregaCheckoutJson!)},
                  {moneda.Id},{esp.Id},'USD',{monto},{monto},{ahora},{fin})
                """;
            async Task Rechaza(FormattableString sql)
            {
                var error=await Assert.ThrowsAsync<MySqlException>(()=>setup.Database.ExecuteSqlInterpolatedAsync(sql));
                Assert.Contains(error.Number,new[]{1062,1452,1644,3819});
            }
            await CrearCuenta(ea.Id,cuentaA);await CrearCuenta(eb.Id,cuentaB);
            await Rechaza(Intento(ea.Id,cuentaA,a,idA,"synthetic-ern",1,27m,H("idem")));
            await ActivarFixture(ea.Id,cuentaA);await ActivarFixture(eb.Id,cuentaB);
            await Rechaza($"""
                UPDATE CuentasPasarelaSandbox SET MerchantUidSha256={H("merchant-fixture-"+cuentaA)},Version=Version+1
                WHERE EmpresaId={eb.Id} AND Id={cuentaB}
                """);
            await Rechaza($"""
                UPDATE CuentasPasarelaSandbox SET ReferenciaSecreto='wrong-reference',Version=Version+1
                WHERE EmpresaId={ea.Id} AND Id={cuentaA}
                """);
            await Rechaza(Intento(ea.Id,cuentaA,b,idA,"synthetic-ern",1,27m,H("idem")));
            await Rechaza(Intento(ea.Id,cuentaA,a,idA,"synthetic-ern",1,28m,H("idem")));
            Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync(Intento(ea.Id,cuentaA,a,idA,"synthetic-ern",1,27m,H("idem"))));
            Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync(Intento(eb.Id,cuentaB,b,idB,"synthetic-ern",1,27m,H("idem"))));
            await Rechaza(Intento(ea.Id,cuentaA,a,Guid.NewGuid().ToString("N"),"other-ern",2,27m,H("new-idem")));
            await Rechaza($"""
                UPDATE IntencionesPagoSandbox SET ImportePedido=99,ImporteCobro=99,Version=2
                WHERE EmpresaId={ea.Id} AND Id={idA}
                """);
            Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE IntencionesPagoSandbox SET EstadoRegistro=1,Version=2 WHERE EmpresaId={ea.Id} AND Id={idA} AND Version=1
                """));
            Assert.Equal(0,await setup.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE IntencionesPagoSandbox SET EstadoRegistro=1,Version=2 WHERE EmpresaId={ea.Id} AND Id={idA} AND Version=1
                """));
            var token=H("token-sintetico");var refHash=H("referencia-sintetica");
            Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE IntencionesPagoSandbox SET EstadoRegistro=2,Version=3,TokenSha256={token},TokenCifrado={new byte[32]},TokenClaveId='fixture-key'
                WHERE EmpresaId={ea.Id} AND Id={idA} AND Version=2
                """));
            await Rechaza($"""
                UPDATE IntencionesPagoSandbox SET Estado=2,Version=4,ReferenciaSha256={refHash}
                WHERE EmpresaId={ea.Id} AND Id={idA} AND Version=3
                """);
            FormattableString Evento(decimal monto,string idEvento,string idNotif)=>$"""
                INSERT INTO EventosPagoSandbox(EmpresaId,CuentaId,IntencionId,EventoSha256,NotificacionSha256,CuerpoSha256,
                  TokenSha256,ReferenciaSha256,Importe,Moneda,EstadoNotificacion,EstadoConsulta,EstadoOrigen,EstadoResultado,
                  VersionOrigen,VersionResultado,Accion,RecibidoUtc)
                VALUES({ea.Id},{cuentaA},{idA},{H(idEvento)},{H(idNotif)},{H("cuerpo-sintetico")},
                  {token},{refHash},{monto},'USD',2,2,0,2,3,4,1,{ahora})
                """;
            await Rechaza(Evento(27.01m,"event-one","notice-one"));
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync(Evento(27m,"event-one","notice-one")));
                await tx.RollbackAsync();
            }
            Assert.Equal(0,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM EventosPagoSandbox").SingleAsync());
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync(Evento(27m,"event-one","notice-one")));
                Assert.Equal(1,await setup.Database.ExecuteSqlInterpolatedAsync($"""
                    UPDATE IntencionesPagoSandbox SET Estado=2,Version=4,ReferenciaSha256={refHash}
                    WHERE EmpresaId={ea.Id} AND Id={idA} AND Version=3
                    """));
                await tx.CommitAsync();
            }
            await Rechaza(Evento(27m,"event-one","notice-one"));
            await Rechaza($"DELETE FROM EventosPagoSandbox WHERE EmpresaId={ea.Id} AND CuentaId={cuentaA}");
            await Rechaza(Intento(ea.Id,cuentaA,a,Guid.NewGuid().ToString("N"),"other-ern",2,27m,H("new-idem")));
            Assert.Equal(2,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM IntencionesPagoSandbox").SingleAsync());
            Assert.Equal(1,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM IntencionesPagoSandbox WHERE Estado=2 AND Version=4").SingleAsync());
            Assert.Equal(1,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM IntencionesPagoSandbox WHERE Estado=0 AND Version=1").SingleAsync());
            // Repositorios reales sin composición HTTP: dos solicitudes simultáneas para el mismo pedido.
            var tercero=await CrearPedido(eb.Id);
            var alcanceB=new AlcancePagoExterno(eb.Id,Guid.ParseExact(cuentaB,"N"));
            AppDbContext ContextoRepo(int empresa)
            {
                var http=new DefaultHttpContext();http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;
                var accessor=new Mock<IHttpContextAccessor>();accessor.SetupGet(x=>x.HttpContext).Returns(http);
                return new AppDbContext(options,httpContextAccessor:accessor.Object);
            }
            async Task<ReservaPagoSandbox> ReservarB()
            {
                await using var db=ContextoRepo(eb.Id);
                return await new PagoSandboxIntencionRepository(db,TimeProvider.System)
                    .ReservarAsync(alcanceB,tercero.Id,tercero.ClienteId,"idem-synthetic-third");
            }
            var reservas=await Task.WhenAll(ReservarB(),ReservarB());
            Assert.Equal(reservas[0],reservas[1]);var reserva=reservas[0];
            using var protector=new PagoSandboxTokenProtector("qa-key-fixture-v1",RandomNumberGenerator.GetBytes(32));
            const string tokenTercero="synthetic-provider-token-third";
            await using(var db=ContextoRepo(eb.Id))
            {
                var repo=new PagoSandboxIntencionRepository(db,TimeProvider.System);
                await Assert.ThrowsAsync<ConflictException>(()=>repo.ReservarAsync(alcanceB,tercero.Id,tercero.ClienteId,"different-key-00001"));
                Assert.True(await repo.MarcarEnvioInciertoAsync(alcanceB,reserva.Id,1));
                Assert.False(await repo.MarcarEnvioInciertoAsync(alcanceB,reserva.Id,1));
                Assert.True(await repo.VincularTokenAsync(alcanceB,reserva.Id,2,tokenTercero,protector));
                Assert.False(await repo.VincularTokenAsync(alcanceB,reserva.Id,2,tokenTercero,protector));
                Assert.Equal(tokenTercero,await repo.LeerTokenAsync(alcanceB,reserva.Id,protector));
            }
            var evidence=new EvidenciaPagoExterno(alcanceB,reserva.Ern,tokenTercero,"event-third",
                Convert.ToHexString(H("body-third")),reserva.Importe,reserva.Moneda,EstadoRespuestaPasarela.Completado,
                "reference-third","notice-third");
            var consult=new ConsultaPagoExterno(alcanceB,tokenTercero,EstadoRespuestaPasarela.Completado,"reference-third");
            async Task<DecisionPagoExterno> ProcesarB(EvidenciaPagoExterno e)
            {
                await using var db=ContextoRepo(eb.Id);
                return await new PagoSandboxEventoRepository(db,TimeProvider.System).RegistrarAsync(e,consult);
            }
            await using(var db=ContextoRepo(ea.Id))
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new PagoSandboxEventoRepository(db,TimeProvider.System).RegistrarAsync(evidence,consult));
            var decisiones=await Task.WhenAll(ProcesarB(evidence),ProcesarB(evidence));
            Assert.Single(decisiones,x=>x.Accion==AccionPagoExterno.Aplicar);
            Assert.Single(decisiones,x=>x.Accion==AccionPagoExterno.Ignorar);
            Assert.All(decisiones,x=>Assert.Equal(EstadoPagoExterno.CompletadoProveedor,x.Estado));
            Assert.Equal(AccionPagoExterno.Rechazar,(await ProcesarB(evidence with{HuellaCuerpo=Convert.ToHexString(H("body-conflict"))})).Accion);
            Assert.Equal(2,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM EventosPagoSandbox").SingleAsync());
            Assert.Equal(2,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM IntencionesPagoSandbox WHERE Estado=2 AND Version=4").SingleAsync());
            Assert.Equal(1,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM IntencionesPagoSandbox WHERE Estado=0 AND Version=1").SingleAsync());
            Assert.Equal(pagosPrevios,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM FacturaPagos").SingleAsync());
            Assert.Equal(finanzasPrevias,await setup.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM MovimientosFinancieros").SingleAsync());
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }
}
