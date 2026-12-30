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
    private static async Task<(DbContextOptions<AppDbContext> Options,string User)> CrearRuntimeAud06Async(AppDbContext seed,CancellationToken ct)
    {
        var db=seed.Database.GetDbConnection();
        var schema=db.Database;
        if(!System.Text.RegularExpressions.Regex.IsMatch(schema,@"^test_qa_aud06_(fx|docfx)_[a-f0-9]{32}$"))
            throw new InvalidOperationException("Sólo fixture AUD06 desechable.");
        var user="qa6_"+Guid.NewGuid().ToString("N")[..20];
        var pwd=Guid.NewGuid().ToString("N");
        await seed.Database.OpenConnectionAsync(ct);
        async Task Ejecutar(string sql)
        {
            await using var command=db.CreateCommand();command.CommandText=sql;await command.ExecuteNonQueryAsync(ct);
        }
        try
        {
            await Ejecutar($"CREATE USER '{user}'@'%' IDENTIFIED BY '{pwd}'");
            try
            {
                var tablas=new List<string>();
                await using(var cmd=db.CreateCommand())
                {
                    cmd.CommandText="SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'";
                    await using var reader=await cmd.ExecuteReaderAsync(ct);
                    while(await reader.ReadAsync(ct))tablas.Add(reader.GetString(0));
                }
                foreach(var t in tablas)
                {
                    if(!System.Text.RegularExpressions.Regex.IsMatch(t,@"^[A-Za-z0-9_]+$"))throw new InvalidOperationException("Identidad de tabla no permitida.");
                    // Reproduce el límite del runtime en el catálogo de divisas y la raíz inmutable.
                    // El resto del esquema desechable se usa para las operaciones ordinarias del fixture.
                    var permisos=t switch
                    {
                        "Monedas" or "MonedaEspecificaciones" or "ParesTipoCambio" or "TiposCambioReferencia" => "SELECT",
                        "LiquidacionesMonetarias" => "SELECT, INSERT",
                        _ => "SELECT, INSERT, UPDATE, DELETE"
                    };
                    await Ejecutar($"GRANT {permisos} ON `{schema}`.`{t}` TO '{user}'@'%'");
                }
                var opciones=new DbContextOptionsBuilder<AppDbContext>()
                    .UseMySQL($"Server=localhost;Port=3306;Database={schema};User={user};Password={pwd};",
                        mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
                await using var restringido=new AppDbContext(opciones);
                await restringido.Database.OpenConnectionAsync(ct);
                foreach(var t in new[]{"Monedas","MonedaEspecificaciones","ParesTipoCambio","TiposCambioReferencia","LiquidacionesMonetarias"})
                {
                    await using var cmd=restringido.Database.GetDbConnection().CreateCommand();
                    cmd.CommandText=$"UPDATE `{t}` SET Id=Id WHERE 1=0";
                    await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>cmd.ExecuteNonQueryAsync(ct));
                }
                return (opciones,user);
            }
            catch{await Ejecutar($"DROP USER '{user}'@'%'");throw;}
        }
        finally{await seed.Database.CloseConnectionAsync();}
    }
    private static async Task EliminarRuntimeAud06Async(AppDbContext seed,string user,CancellationToken ct)
    {
        if(!System.Text.RegularExpressions.Regex.IsMatch(user,@"^qa6_[a-f0-9]{20}$"))throw new InvalidOperationException("Identidad de fixture inválida.");
        await seed.Database.OpenConnectionAsync(ct);
        try
        {
            await using var cmd=seed.Database.GetDbConnection().CreateCommand();
            cmd.CommandText=$"DROP USER '{user}'@'%'";
            await cmd.ExecuteNonQueryAsync(ct);
        }
        finally{await seed.Database.CloseConnectionAsync();}
    }

    [Fact,Trait("Category","Integration")]
    public async Task AUD06_transferencia_multimoneda_AB_saldo_reintento_reversion()
    {
        var opts=Opciones("test_qa_aud06_fx_"+Guid.NewGuid().ToString("N"));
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
            int paisA,paisB;MonedaEspecificacionPlataformaDto hnl,gtq,usd;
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
            await Elegir(a.Id,paisA,hnl);await Elegir(b.Id,paisB,gtq);
            CreateCuentaBancariaDto Solicitud(MonedaEspecificacionPlataformaDto e,string n,decimal inicial=0,string? codigo=null,long? revision=null)=>new(){BancoId=banco.Id,Nombre=n,NumeroCuenta=n,Moneda=codigo??e.Regla.Codigo,SaldoInicial=inicial,MonedaEspecificacionId=e.Regla.Id,MonedaRevision=revision??e.Regla.Revision};
            IAuditoriaService Auditoria(bool fallo=false)
            {
                var audit=new Mock<IAuditoriaService>();
                audit.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                    .Returns(fallo?Task.FromException(new InvalidOperationException("Auditoría de prueba fallida")):Task.CompletedTask);
                return audit.Object;
            }
            var runtime=await CrearRuntimeAud06Async(seed,ct);runtimeUser=runtime.User;
            async Task<int> Alta(int empresa,CreateCuentaBancariaDto dto,bool permiso=true,bool fallo=false)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));var s=Servicios(db,empresa,permiso);
                var svc=new CuentaBancariaService(new CuentaBancariaRepository(db),Auditoria(fallo),s.Base,s.Cuenta,new UnitOfWork(db));
                var result=await svc.AddAsync(dto);return result.Id;
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var unidades=await Servicios(db,a.Id).Cuenta.ListarAsync(ct);
                Assert.Equal(3,unidades.Count);Assert.Equal(hnl.Regla.Id,unidades.Single(x=>x.EsBase).EspecificacionId);
            }
            var cuentaA=await Alta(a.Id,Solicitud(usd,"AUD06-A-USD"));var cuentaB=await Alta(b.Id,Solicitud(usd,"AUD06-B-USD"));
            var baseA=await Alta(a.Id,new CreateCuentaBancariaDto{BancoId=banco.Id,Nombre="AUD06-A-HNL",NumeroCuenta="AUD06-A-HNL",Moneda=hnl.Regla.Codigo,SaldoInicial=500m});
            var baseB=await Alta(b.Id,new CreateCuentaBancariaDto{BancoId=banco.Id,Nombre="AUD06-B-GTQ",NumeroCuenta="AUD06-B-GTQ",Moneda=gtq.Regla.Codigo,SaldoInicial=80m});
            var scope=new Mock<IUsuarioScopeService>();
            scope.Setup(x=>x.ObtenerActualAsync(a.Id,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(actorA,a.Id,2,"QA",true));
            scope.Setup(x=>x.ObtenerActualAsync(b.Id,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(actorB,b.Id,2,"QA",true));
            var permiso=new Mock<IPermisoService>();
            permiso.Setup(x=>x.VerificarPermisoAsync(It.IsAny<int>(),ModuloSistema.Finanzas,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
            permiso.Setup(x=>x.VerificarPermisoAsync(ModuloSistema.Finanzas,It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
            MovimientoFinancieroRepository Repo(AppDbContext db,int empresa)
            {
                scope.Setup(x=>x.ObtenerActualAsync()).ReturnsAsync(new UsuarioScopeActual(Actor(empresa),2,"QA",true){EmpresaId=empresa});
                return new(db,scope.Object,permiso.Object);
            }
            async Task<VistaTransferenciaFxDto> Cotizar(int empresa,int origen,int destino,string monto)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                return await Repo(db,empresa).CotizarTransferenciaFxAsync(new(origen,destino,monto),Actor(empresa));
            }
            async Task Ejecutar(int empresa,TransferenciaBancariaDto dto,bool falla=false)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                await Servicios(db,empresa).Base.ResolverOperacionAsync(ct);
                await new OperacionBancariaService(new CuentaBancariaRepository(db),Repo(db,empresa),new UnitOfWork(db),Auditoria(falla))
                    .RegistrarTransferenciaAsync(dto,Actor(empresa));
            }
            static TransferenciaBancariaDto SolicitudFx(int origen,int destino,decimal monto,string clave,VistaTransferenciaFxDto cotizacion)
                => new(){CuentaId=origen,CuentaDestinoId=destino,Monto=monto,Referencia="QA sintética",IdempotencyKey=clave,
                    Conversion=new(cotizacion.TasaId,cotizacion.Revision,cotizacion.ImporteDestino)};
            var cotA=await Cotizar(a.Id,baseA,cuentaA,"100");Assert.Equal("4",cotA.ImporteDestino);
            var petA=SolicitudFx(baseA,cuentaA,100m,"QA-A-1",cotA);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Ejecutar(a.Id,petA with {Conversion=petA.Conversion! with {ImporteDestinoEsperado="4.01"}}));
            await Assert.ThrowsAsync<ConflictException>(()=>Ejecutar(a.Id,petA with {Conversion=petA.Conversion! with {Revision=cotA.Revision+1}}));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Cotizar(a.Id,baseA,cuentaB,"100"));
            await Assert.ThrowsAsync<InvalidOperationException>(()=>Ejecutar(a.Id,petA with {IdempotencyKey="QA-A-rollback"},true));
            Assert.Equal(0L,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            await Ejecutar(a.Id,petA);await Ejecutar(a.Id,petA);
            await Assert.ThrowsAsync<ConflictException>(()=>Ejecutar(a.Id,petA with {Referencia="Modificada"}));
            var invA=await Cotizar(a.Id,cuentaA,baseA,"4");Assert.Equal("100",invA.ImporteDestino);
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Ejecutar(a.Id,SolicitudFx(cuentaA,baseA,5m,"QA-sin-saldo",invA with {ImporteDestino="125"})));
            await Ejecutar(a.Id,SolicitudFx(cuentaA,baseA,4m,"QA-A-2",invA));
            var cotB=await Cotizar(b.Id,baseB,cuentaB,"80");Assert.Equal("10",cotB.ImporteDestino);
            var petB=SolicitudFx(baseB,cuentaB,80m,"QA-B-1",cotB);await Ejecutar(b.Id,petB);
            var invB=await Cotizar(b.Id,cuentaB,baseB,"10");Assert.Equal("80",invB.ImporteDestino);
            await Ejecutar(b.Id,SolicitudFx(cuentaB,baseB,10m,"QA-B-2",invB));
            int movimiento;
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var registros=await db.LiquidacionesMonetarias.AsNoTracking().OrderBy(x=>x.Id).ToListAsync(ct);
                Assert.Equal(2,registros.Count);Assert.All(registros,x=>Assert.Equal(a.Id,x.EmpresaId));
                var movimientos=await db.MovimientosFinancieros.AsNoTracking().OrderBy(x=>x.Id).ToListAsync(ct);
                Assert.Equal(4,movimientos.Count);Assert.All(movimientos,x=>Assert.Equal(100m,x.Monto));
                Assert.Equal(new decimal?[]{100m,4m,4m,100m},movimientos.Select(x=>x.MontoCuenta).ToArray());
                movimiento=movimientos.Last().Id;
            }
            async Task Revertir(int empresa,int id,string motivo)
            {
                await using var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,empresa));
                await Servicios(db,empresa).Base.ResolverOperacionAsync(ct);
                await new OperacionBancariaService(new CuentaBancariaRepository(db),Repo(db,empresa),new UnitOfWork(db),Auditoria())
                    .AnularOperacionAsync(id,motivo,Actor(empresa));
            }
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Revertir(b.Id,movimiento,"Ajena"));
            await Revertir(a.Id,movimiento,"QA reversión");await Revertir(a.Id,movimiento,"QA reversión");
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Revertir(a.Id,movimiento,"Motivo cambiado"));
            Assert.Equal(4L,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM LiquidacionesMonetarias").SingleAsync(ct));
            Assert.Equal(8,await seed.MovimientosFinancieros.CountAsync(ct));
            Assert.Equal(2,await seed.MovimientosFinancieros.CountAsync(m=>m.Estado==EstadoMovimientoFinanciero.Anulado,ct));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync($"UPDATE MovimientosFinancieros SET MontoCuenta=1 WHERE Id={movimiento}",ct));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlRawAsync("UPDATE LiquidacionesMonetarias SET Tasa=Tasa",ct));
            var baseA2=await Alta(a.Id,new CreateCuentaBancariaDto{BancoId=banco.Id,Nombre="AUD06-A-HNL-2",NumeroCuenta="AUD06-A-HNL-2",Moneda=hnl.Regla.Codigo,SaldoInicial=0m});
            var ordinaria=new TransferenciaBancariaDto{CuentaId=baseA,CuentaDestinoId=baseA2,Monto=40m,Referencia="QA base",IdempotencyKey="QA-BASE-1"};
            await Assert.ThrowsAsync<ConflictException>(()=>Ejecutar(a.Id,ordinaria with {IdempotencyKey=petA.IdempotencyKey}));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Ejecutar(a.Id,ordinaria with {Monto=10000m}));
            await Ejecutar(a.Id,ordinaria);await Ejecutar(a.Id,ordinaria);
            Assert.Equal(10,await seed.MovimientosFinancieros.CountAsync(ct));
            await Assert.ThrowsAsync<ConflictException>(()=>Ejecutar(a.Id,petA with {IdempotencyKey=ordinaria.IdempotencyKey}));
            int baseMovimiento;
            await using(var db=new AppDbContext(runtime.Options,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var patas=await db.MovimientosFinancieros.AsNoTracking().Where(x=>x.Descripcion=="IdempotencyKey: QA-BASE-1-Ingreso"||x.Descripcion=="IdempotencyKey: QA-BASE-1-Egreso").ToListAsync(ct);
                Assert.Equal(2,patas.Count);Assert.All(patas,x=>{Assert.Equal(40m,x.Monto);Assert.Null(x.MontoCuenta);Assert.Null(x.LiquidacionMonetariaId);});
                baseMovimiento=patas.Single(x=>x.Tipo==TipoMovimientoFinanciero.Ingreso).Id;
            }
            await Revertir(a.Id,baseMovimiento,"QA base revertida");await Revertir(a.Id,baseMovimiento,"QA base revertida");
            Assert.Equal(4,await seed.MovimientosFinancieros.CountAsync(m=>m.Estado==EstadoMovimientoFinanciero.Anulado,ct));
            var concurrente=ordinaria with {Monto=30m,IdempotencyKey="QA-BASE-CONCURRENTE"};
            await Task.WhenAll(Ejecutar(a.Id,concurrente),Ejecutar(a.Id,concurrente));
            Assert.Equal(12,await seed.MovimientosFinancieros.CountAsync(ct));
            async Task<bool> Intentar(string clave)
            {
                try{await Ejecutar(a.Id,ordinaria with {Monto=300m,IdempotencyKey=clave});return true;}
                catch(BusinessRuleException){return false;}
            }
            var resultados=await Task.WhenAll(Intentar("QA-SALDO-1"),Intentar("QA-SALDO-2"));
            Assert.Equal(1,resultados.Count(x=>x));Assert.Equal(14,await seed.MovimientosFinancieros.CountAsync(ct));


        }
        finally{if(runtimeUser is not null)await EliminarRuntimeAud06Async(seed,runtimeUser,ct);await seed.Database.EnsureDeletedAsync(ct);}
    }
}
