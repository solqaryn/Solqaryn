using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Bancos;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using System.Data;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Theory,Trait("Category","Integration")]
    [InlineData(false)]
    [InlineData(true)]
    public async Task AUD06_documentos_multimoneda_y_conciliacion_nativa_AB(bool inverso)
    {
        var opts=Opciones("test_qa_aud06_docfx_"+Guid.NewGuid().ToString("N"));
        var ct=CancellationToken.None;
        string? runtimeUser=null;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaAud06LiquidacionPhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA AUD06 moneda A");var b=new Empresa("QA AUD06 moneda B");
            seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            var banco=new Solqaryn.Domain.Entities.Catalogos.Banco{Codigo="AUD06-QA",Nombre="Banco sintético AUD06"};
            seed.Add(banco);await seed.SaveChangesAsync(ct);
            async Task<int> Operador(Empresa empresa)
            {
                var rol=new Rol{Nombre="QA FX "+empresa.Id,NombreNormalizado="QA FX "+empresa.Id,EmpresaId=empresa.Id,Ambito=AmbitoAutorizacion.Empresa};
                seed.Add(rol);await seed.SaveChangesAsync(ct);
                var u=new Usuario{NombreUsuario="aud06-fx-"+empresa.Id,NombreCompleto="Operador sintético QA",PasswordHash="NO-LOGIN-SYNTHETIC-TEST",RolId=rol.Id};
                seed.Add(u);await seed.SaveChangesAsync(ct);
                seed.Add(new UsuarioEmpresa(u.Id,empresa.Id,rol.Id));await seed.SaveChangesAsync(ct);return u.Id;
            }
            var actorA=await Operador(a);var actorB=await Operador(b);
            int Actor(int empresa)=>empresa==a.Id?actorA:actorB;
            int paisA,paisB,paisUsd;MonedaEspecificacionPlataformaDto hnl,gtq,usd;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                var fuente=(await s.RegistrarFuenteAsync(new("QA AUD06 NO NORMATIVO","1","aud06","prueba interna",new string('a',64)),ct)).Id;
                var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","QA",fuente,null),ct)).Id;
                var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,fuente,null),ct)).Id;
                var idioma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","QA",fuente,null),ct)).Id;
                var zona=(await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,fuente,null),ct)).Id;
                async Task<MonedaEspecificacionPlataformaDto> Especificar(string codigo,string simbolo)
                {
                    var id=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new(codigo,"QA "+codigo,fuente,null),ct)).Id;
                    var e=await s.RegistrarEspecificacionAsync(new(id,simbolo,2,fuente),ct);
                    return await s.CambiarEstadoEspecificacionAsync(e.Regla.Id,true,e.Regla.Revision,ct);
                }
                hnl=await Especificar("HNL","L");gtq=await Especificar("GTQ","Q");usd=await Especificar("USD","$");
                GeoPaisGuardarDto Pais(string i2,string i3,int m)=>new(i2,i3,"País QA "+i2,region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(m,fuente)],[new(zona,fuente)]);
                paisA=(await s.GuardarPaisAsync(null,Pais("XX","XXX",hnl.Regla.MonedaId),ct)).Pais.Id;
                paisB=(await s.GuardarPaisAsync(null,Pais("YY","YYY",gtq.Regla.MonedaId),ct)).Pais.Id;
                paisUsd=(await s.GuardarPaisAsync(null,Pais("ZZ","ZZZ",usd.Regla.MonedaId),ct)).Pais.Id;
                var ahora=DateTime.UtcNow;ahora=new DateTime(ahora.Ticks/10*10,DateTimeKind.Utc);
                foreach(var (origen,destino,tasa) in new[]{(hnl.Regla.Id,usd.Regla.Id,"0.04"),(usd.Regla.Id,hnl.Regla.Id,"25"),
                    (gtq.Regla.Id,usd.Regla.Id,"0.125"),(usd.Regla.Id,gtq.Regla.Id,"8")})
                {
                    var t=await s.RegistrarTipoCambioAsync(new(origen,destino,fuente,tasa,ahora.AddMinutes(-3),ahora.AddHours(1)),ct);
                    await s.CambiarEstadoTipoCambioAsync(t.Id,true,t.Revision,ct);
                }
            }
            (MonedaBaseService Base,MonedaCuentaBancariaService Cuenta) Servicios(AppDbContext db,int empresa,bool crear=true)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(c=>c.EstaAutenticado).Returns(true);current.SetupGet(c=>c.EmpresaEntradaId).Returns(empresa);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(c=>c.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(Actor(empresa),empresa,2,"QA",false));
                var permiso=new Mock<IPermisoService>();permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Configuracion,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
                permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,AccionPermiso.Ver)).Returns(Task.CompletedTask);
                permiso.Setup(c=>c.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,AccionPermiso.Crear)).Returns(crear?Task.CompletedTask:Task.FromException(new ForbiddenAccessException("Sin permiso")));
                var unidad=new MonedaBaseService(db,current.Object,scope.Object,permiso.Object);
                return (unidad,new MonedaCuentaBancariaService(db,current.Object,scope.Object,permiso.Object,unidad));
            }
            async Task Elegir(int empresa,int pais,MonedaEspecificacionPlataformaDto e)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
                var config=await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==empresa,ct);
                await Servicios(db,empresa).Base.AplicarEmpresaAsync(config,new(pais,e.Regla.Id,e.Regla.Revision),ct);
                config.Version++;await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
            }
            await Elegir(a.Id,inverso?paisUsd:paisA,inverso?usd:hnl);await Elegir(b.Id,inverso?paisUsd:paisB,inverso?usd:gtq);
            CreateCuentaBancariaDto Solicitud(MonedaEspecificacionPlataformaDto e,string n,decimal inicial=0,string? codigo=null,long? revision=null)=>new(){BancoId=banco.Id,Nombre=n,NumeroCuenta=n,Moneda=codigo??e.Regla.Codigo,SaldoInicial=inicial,MonedaEspecificacionId=e.Regla.Id,MonedaRevision=revision??e.Regla.Revision};
            IAuditoriaService Auditoria(bool fallo=false)
            {
                var audit=new Mock<IAuditoriaService>();
                audit.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                    .Returns(fallo?Task.FromException(new InvalidOperationException("Auditoría de prueba fallida")):Task.CompletedTask);
                return audit.Object;
            }
            async Task<int> Alta(int empresa,CreateCuentaBancariaDto dto,bool permiso=true,bool fallo=false)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));var s=Servicios(db,empresa,permiso);
                var svc=new CuentaBancariaService(new CuentaBancariaRepository(db),Auditoria(fallo),s.Base,s.Cuenta,new UnitOfWork(db));
                var result=await svc.AddAsync(dto);return result.Id;
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var unidades=await Servicios(db,a.Id).Cuenta.ListarAsync(ct);
                Assert.Equal(3,unidades.Count);Assert.Equal((inverso?usd:hnl).Regla.Id,unidades.Single(x=>x.EsBase).EspecificacionId);
            }
            var cuentaA=await Alta(a.Id,Solicitud(inverso?hnl:usd,"AUD06-A-SEC"));var cuentaB=await Alta(b.Id,Solicitud(inverso?gtq:usd,"AUD06-B-SEC"));
            var baseA=await Alta(a.Id,new CreateCuentaBancariaDto{BancoId=banco.Id,Nombre="AUD06-A-HNL",NumeroCuenta="AUD06-A-HNL",Moneda=(inverso?usd:hnl).Regla.Codigo,SaldoInicial=500m});
            var baseB=await Alta(b.Id,new CreateCuentaBancariaDto{BancoId=banco.Id,Nombre="AUD06-B-GTQ",NumeroCuenta="AUD06-B-GTQ",Moneda=(inverso?usd:gtq).Regla.Codigo,SaldoInicial=80m});
            var scope=new Mock<IUsuarioScopeService>();
            scope.Setup(x=>x.ObtenerActualAsync(a.Id,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(actorA,a.Id,2,"QA",true));
            scope.Setup(x=>x.ObtenerActualAsync(b.Id,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(actorB,b.Id,2,"QA",true));
            var permiso=new Mock<IPermisoService>();
            permiso.Setup(x=>x.VerificarPermisoAsync(It.IsAny<int>(),ModuloSistema.Finanzas,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
            permiso.Setup(x=>x.TienePermisoAsync(It.IsAny<int>(),ModuloSistema.Finanzas,AccionPermiso.Ver)).ReturnsAsync(true);
            permiso.Setup(x=>x.VerificarPermisoAsync(ModuloSistema.Finanzas,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
            MovimientoFinancieroRepository Repo(AppDbContext db,int empresa)
            {
                scope.Setup(x=>x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(Actor(empresa),2,"QA",true){EmpresaId=empresa});
                return new(db,scope.Object,permiso.Object);
            }
            async Task<(Factura Factura,CuentaPorPagar Obligacion)> Documentos(int empresa,string moneda,decimal importe,decimal obligacion)
            {
                var medio=new Solqaryn.Domain.Entities.Catalogos.MetodoPago{Codigo="QA-FX-BANCO",Nombre="QA FX banco",Tipo="Transferencia",RequiereBanco=true,RequiereReferencia=true};
                seed.Add(medio);seed.Entry(medio).Property("EmpresaId").CurrentValue=empresa;
                var venta=new Venta{NumeroVenta="QA-FX-V-"+empresa,Estado=EstadoDocumento.Confirmada,FechaConfirmacion=DateTime.UtcNow,ConfirmadoPorUsuarioId=Actor(empresa),
                    CreadoPorUsuarioId=Actor(empresa),Total=importe,Subtotal=importe,ImporteBruto=importe,ImporteProductos=importe};
                seed.Add(venta);seed.Entry(venta).Property("EmpresaId").CurrentValue=empresa;
                var proveedor=new Proveedor{Nombre="Proveedor sintético "+empresa};
                seed.Add(proveedor);seed.Entry(proveedor).Property("EmpresaId").CurrentValue=empresa;
                await seed.SaveChangesAsync(ct);
                var f=new Factura{VentaId=venta.Id,NumeroFactura="QA-FX-F-"+empresa,Moneda=moneda,Estado=EstadoFactura.Emitida,
                    EmpresaNombre="QA sintética",ClienteNombre="Cliente sintético",VendedorUsuarioId=Actor(empresa),Total=importe,Subtotal=importe,
                    ImporteBruto=importe,SaldoPendiente=importe};
                seed.Add(f);seed.Entry(f).Property("EmpresaId").CurrentValue=empresa;
                var orden=new OrdenCompra{NumeroOrden="QA-FX-O-"+empresa,ProveedorId=proveedor.Id,ProveedorNombreSnapshot=proveedor.Nombre,Moneda=moneda};
                seed.Add(orden);seed.Entry(orden).Property("EmpresaId").CurrentValue=empresa;
                await seed.SaveChangesAsync(ct);
                // Expedientes sintéticos preexistentes: esta prueba cubre liquidación y no recepción/registro de compras.
                var fp=new FacturaProveedor{NumeroFactura="QA-FX-P-"+empresa,ProveedorId=proveedor.Id,OrdenCompraId=orden.Id,
                    ProveedorNombreSnapshot=proveedor.Nombre,Moneda=moneda,FechaEmisionUtc=DateTime.UtcNow};
                seed.Add(fp);await seed.SaveChangesAsync(ct);
                var ahora=DateTime.UtcNow;
                var cp=new CuentaPorPagar{FacturaProveedorId=fp.Id,ProveedorId=proveedor.Id,Moneda=moneda,FechaEmisionUtc=ahora,
                    FechaVencimientoUtc=ahora.AddDays(5),CondicionPago=CondicionPagoProveedor.Credito,MontoOriginal=obligacion};
                cp.Validar();seed.Add(cp);await seed.SaveChangesAsync(ct);return(f,cp);
            }
            var importeA=inverso?4m:100m;var importeB=inverso?10m:80m;
            var nativoA=inverso?100m:4m;var nativoB=inverso?80m:10m;
            var docA=await Documentos(a.Id,inverso?"USD":"HNL",importeA,importeA/2);
            var docB=await Documentos(b.Id,inverso?"USD":"GTQ",importeB,importeB/2);
            var runtime=await CrearRuntimeAud06Async(seed,ct);runtimeUser=runtime.User;
            async Task<VistaTransferenciaFxDto> CotizarDoc(int empresa,int cuenta,string monto)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                return await Repo(db,empresa).CotizarDocumentoFxAsync(new(cuenta,monto),Actor(empresa));
            }
            var ca=await CotizarDoc(a.Id,cuentaA,inverso?"4":"100");Assert.Equal(inverso?"100":"4",ca.ImporteDestino);
            var cb=await CotizarDoc(b.Id,cuentaB,inverso?"10":"80");Assert.Equal(inverso?"80":"10",cb.ImporteDestino);
            var config=new Mock<IEmpresaConfiguracionService>();
            async Task<FacturaDto> Cobrar(int empresa,int factura,RegistrarFacturaPagoDto dto,bool falla=false)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                var repo=Repo(db,empresa);
                var unidad=Servicios(db,empresa).Base;await unidad.ResolverOperacionAsync(ct);
                var svc=new FacturaService(new FacturaRepository(db,scope.Object),config.Object,repo,auditoria:Auditoria(falla),monedaOperacion:unidad);
                return await svc.RegistrarPagoAsync(factura,dto,Actor(empresa),"QA sintético");
            }
            async Task<FacturaDto?> Recuperar(int empresa,int factura,string clave)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                var repo=Repo(db,empresa);var unidad=Servicios(db,empresa).Base;
                var svc=new FacturaService(new FacturaRepository(db,scope.Object),config.Object,repo,auditoria:Auditoria(),monedaOperacion:unidad);
                return await svc.RecuperarPagoAsync(factura,clave);
            }
            RegistrarFacturaPagoDto Cobro(int cuenta,decimal saldo,VistaTransferenciaFxDto cot)=>new(){
                CuentaBancariaDestinoId=cuenta,BancoId=banco.Id,MetodoPago="QA-FX-BANCO",Monto=saldo,SaldoEsperado=saldo,
                ClaveIdempotencia=Guid.NewGuid().ToString("D"),Referencia="QA interna",Conversion=new(cot.TasaId,cot.Revision,cot.ImporteDestino)};
            var cobroA=Cobro(cuentaA,importeA,ca);var cobroB=Cobro(cuentaB,importeB,cb);
            await Assert.ThrowsAsync<InvalidOperationException>(()=>Cobrar(a.Id,docA.Factura.Id,cobroA,true));
            Assert.Equal(0L,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            var resultadoA=await Cobrar(a.Id,docA.Factura.Id,cobroA);
            Assert.Equal(0m,resultadoA.SaldoPendiente);Assert.Single(resultadoA.Pagos);Assert.Equal(ca.ImporteDestino,resultadoA.Pagos.Single().LiquidacionFx!.ImporteNativo);Assert.Equal(resultadoA.Pagos.Single().Id,resultadoA.PagoConfirmadoId);
            var recuperadoA=await Cobrar(a.Id,docA.Factura.Id,cobroA);Assert.Single(recuperadoA.Pagos);Assert.Equal(resultadoA.PagoConfirmadoId,recuperadoA.PagoConfirmadoId);
            var porClave=await Recuperar(a.Id,docA.Factura.Id,cobroA.ClaveIdempotencia!);
            Assert.NotNull(porClave);Assert.Equal(resultadoA.PagoConfirmadoId,porClave!.PagoConfirmadoId);
            Assert.Equal(ca.ImporteDestino,porClave.Pagos.Single(x=>x.Id==porClave.PagoConfirmadoId).LiquidacionFx!.ImporteNativo);
            var resultadoB=await Cobrar(b.Id,docB.Factura.Id,cobroB);Assert.Equal(0m,resultadoB.SaldoPendiente);
            var pa=await CotizarDoc(a.Id,cuentaA,inverso?"2":"50");var pb=await CotizarDoc(b.Id,cuentaB,inverso?"5":"40");
            Assert.Equal(inverso?"50":"2",pa.ImporteDestino);Assert.Equal(inverso?"40":"5",pb.ImporteDestino);
            AplicarCuentaPorPagarDto SolicitudPago(int cuenta,decimal monto,VistaTransferenciaFxDto cot)=>new(){CuentaBancariaOrigenId=cuenta,
                Tipo=TipoAplicacionCuentaPorPagar.Pago,Monto=monto,IdempotencyKey=Guid.NewGuid().ToString("D"),
                Conversion=new(cot.TasaId,cot.Revision,cot.ImporteDestino),ReferenciaExterna="QA interna"};
            async Task<CuentaPorPagarDto> Pagar(int empresa,int obligacion,AplicarCuentaPorPagarDto dto)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                var usuario=new Mock<ICurrentUserService>();usuario.SetupGet(x=>x.EstaAutenticado).Returns(true);usuario.SetupGet(x=>x.UsuarioId).Returns(Actor(empresa));
                await Servicios(db,empresa).Base.ResolverOperacionAsync(ct);
                var svc=new CuentaPorPagarService(new CuentaPorPagarRepository(db),new FacturaProveedorRepository(db),
                    usuario.Object,new UnitOfWork(db),Auditoria(),tesoreria:Repo(db,empresa));
                return await svc.AplicarAsync(obligacion,dto);
            }
            var pagoA=SolicitudPago(cuentaA,importeA/2,pa);var pagoB=SolicitudPago(cuentaB,importeB/2,pb);
            var pagoAplicado=await Pagar(a.Id,docA.Obligacion.Id,pagoA);Assert.Equal(0m,pagoAplicado.Saldo);Assert.Equal(pa.ImporteDestino,pagoAplicado.Aplicaciones.Single().LiquidacionFx!.ImporteNativo);
            Assert.Equal(0m,(await Pagar(b.Id,docB.Obligacion.Id,pagoB)).Saldo);
            Assert.Single((await Pagar(a.Id,docA.Obligacion.Id,pagoA)).Aplicaciones);
            pagoA.Conversion=new(pa.TasaId,pa.Revision,inverso?"50.01":"2.01");
            await Assert.ThrowsAsync<ConflictException>(()=>Pagar(a.Id,docA.Obligacion.Id,pagoA));
            int ingresoA,egresoA,ingresoB;
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var m=await db.MovimientosFinancieros.AsNoTracking().ToListAsync(ct);Assert.Equal(2,m.Count);
                ingresoA=m.Single(x=>x.CobroFacturaPagoId.HasValue).Id;egresoA=m.Single(x=>x.PagoProveedorAplicacionId.HasValue).Id;
                Assert.Equal(nativoA,m.Single(x=>x.Id==ingresoA).MontoCuenta);Assert.Equal(importeA,m.Single(x=>x.Id==ingresoA).Monto);
                Assert.Equal(nativoA/2,m.Single(x=>x.Id==egresoA).MontoCuenta);Assert.Equal(importeA/2,m.Single(x=>x.Id==egresoA).Monto);
            }
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                var m=await db.MovimientosFinancieros.AsNoTracking().ToListAsync(ct);Assert.Equal(2,m.Count);
                ingresoB=m.Single(x=>x.CobroFacturaPagoId.HasValue).Id;Assert.Equal(nativoB,m.Single(x=>x.Id==ingresoB).MontoCuenta);
            }
            var hoy=DateTime.UtcNow;
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await Servicios(db,a.Id).Base.ResolverOperacionAsync(ct);
                var repo=Repo(db,a.Id);var uow=new UnitOfWork(db);
                var conciliacion=new ConciliacionBancariaService(new ConciliacionBancariaRepository(db),repo,
                    new OperacionBancariaService(new CuentaBancariaRepository(db),repo,uow,Auditoria()),uow,Auditoria());
                await conciliacion.AbrirPeriodoAsync(new(){CuentaBancariaId=cuentaA,Mes=hoy.Month,Anio=hoy.Year,SaldoInicialBanco=0m,SaldoFinalBanco=nativoA/2},actorA,ct);
                var importado=await conciliacion.ImportarEstadoCuentaAsync(new(){CuentaBancariaId=cuentaA,MonedaExtracto=inverso?"HNL":"USD",IdempotencyKey="QA-doc-extracto",
                    Movimientos=new[]{new MovimientoEstadoCuentaDto{IdentificadorExternoTransaccion="QA-CREDITO",Descripcion="Cobro",FechaOperacion=hoy,Monto=nativoA},
                        new MovimientoEstadoCuentaDto{IdentificadorExternoTransaccion="QA-DEBITO",Descripcion="Pago",FechaOperacion=hoy,Monto=-nativoA/2}}},actorA,ct);
                Assert.Equal(2,importado.MovimientosImportados);
                var match=await conciliacion.ConciliarMovimientosAsync(new(){CuentaBancariaId=cuentaA,IdempotencyKey="QA-doc-match",
                    Matches=new[]{new MatchConciliacionDto{IdentificadorExternoTransaccion="QA-CREDITO",MovimientoInternoId=ingresoB},
                        new MatchConciliacionDto{IdentificadorExternoTransaccion="QA-CREDITO",MovimientoInternoId=ingresoA},
                        new MatchConciliacionDto{IdentificadorExternoTransaccion="QA-DEBITO",MovimientoInternoId=egresoA}}},actorA,ct);
                Assert.Equal(2,match.MatchesExitosos);Assert.Single(match.Errores);
            }
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await Servicios(db,a.Id).Base.ResolverOperacionAsync(ct);
                var svc=new FacturaService(new FacturaRepository(db,scope.Object),config.Object,Repo(db,a.Id),auditoria:Auditoria());
                await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.AnularPagoAsync(docA.Factura.Id,resultadoA.Pagos.Single().Id,new(){Motivo="QA conciliado"},actorA,"QA"));
            }
            Assert.Equal(4L,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            Assert.Equal(2L,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MatchesConciliacion").SingleAsync(ct));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlRawAsync("UPDATE MatchesConciliacion SET MontoAplicado=1",ct));

        }
        finally{if(runtimeUser is not null)await EliminarRuntimeAud06Async(seed,runtimeUser,ct);await seed.Database.EnsureDeletedAsync(ct);}
    }
}
