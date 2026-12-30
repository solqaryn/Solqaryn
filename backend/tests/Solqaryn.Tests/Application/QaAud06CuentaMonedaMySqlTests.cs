using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.DTOs;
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
    [Fact,Trait("Category","Integration")]
    public async Task AUD06_cuenta_secundaria_explicita_AB_autoridad_rollback_y_esquema()
    {
        var opts=Opciones("test_qa_aud06_cuenta_"+Guid.NewGuid().ToString("N"));
        var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaAud06CuentaMonedaPhysicalContract.VerificarAsync(seed,ct);
            Assert.False(seed.Database.HasPendingModelChanges());
            var a=new Empresa("QA AUD06 moneda A");var b=new Empresa("QA AUD06 moneda B");
            seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            var banco=new Solqaryn.Domain.Entities.Catalogos.Banco{Codigo="AUD06-QA",Nombre="Banco sintético AUD06"};
            seed.Add(banco);await seed.SaveChangesAsync(ct);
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
            }
            (MonedaBaseService Base,MonedaCuentaBancariaService Cuenta) Servicios(AppDbContext db,int empresa,bool crear=true)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(c=>c.EstaAutenticado).Returns(true);current.SetupGet(c=>c.EmpresaEntradaId).Returns(empresa);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(c=>c.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false));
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
            async Task<int> Alta(int empresa,CreateCuentaBancariaDto dto,bool permiso=true,bool fallo=false)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));var s=Servicios(db,empresa,permiso);
                var svc=new CuentaBancariaService(new CuentaBancariaRepository(db),Auditoria(fallo),s.Base,s.Cuenta,new UnitOfWork(db));
                var result=await svc.AddAsync(dto);return result.Id;
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                var unidades=await Servicios(db,a.Id).Cuenta.ListarAsync(ct);
                Assert.Equal(3,unidades.Count);Assert.Equal(hnl.Regla.Id,unidades.Single(x=>x.EsBase).EspecificacionId);
            }
            var cuentaA=await Alta(a.Id,Solicitud(usd,"AUD06-A-USD"));var cuentaB=await Alta(b.Id,Solicitud(usd,"AUD06-B-USD"));
            Assert.True(cuentaA>0&&cuentaB>0&&cuentaA!=cuentaB);
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Alta(a.Id,Solicitud(usd,"AUD06-A-DENEGADA"),false));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>Alta(a.Id,Solicitud(usd,"AUD06-A-INICIAL",1m)));
            await Assert.ThrowsAsync<ConflictException>(()=>Alta(a.Id,Solicitud(usd,"AUD06-A-CODIGO",codigo:"GTQ")));
            await Assert.ThrowsAsync<ConflictException>(()=>Alta(a.Id,Solicitud(usd,"AUD06-A-REVISION",revision:usd.Regla.Revision+1)));
            await Assert.ThrowsAsync<InvalidOperationException>(()=>Alta(a.Id,Solicitud(usd,"AUD06-A-ROLLBACK"),true,true));
            await using(var directa=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                await Servicios(directa,a.Id).Base.ResolverOperacionAsync(ct);
                var t=new CuentaBancaria(banco.Id,"Sin autoridad","AUD06-A-DIRECTA","USD",0);
                t.VincularMonedaSecundaria(usd.Regla.MonedaId,usd.Regla.Id,hnl.Regla.Id);directa.CuentasBancarias.Add(t);
                await Assert.ThrowsAsync<BusinessRuleException>(()=>directa.SaveChangesAsync(ct));
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id)))
            {
                Assert.False(await db.CuentasBancarias.AnyAsync(x=>x.Id==cuentaB,ct));
                var x=await db.CuentasBancarias.SingleAsync(y=>y.Id==cuentaA,ct);Assert.Equal(0m,x.SaldoInicial);Assert.Equal(hnl.Regla.Id,x.MonedaBaseAltaEspecificacionId);Assert.Equal(usd.Regla.Id,x.MonedaEspecificacionId);
                Assert.Equal(1,await db.CuentasBancarias.CountAsync(ct));
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id)))
            {
                Assert.False(await db.CuentasBancarias.AnyAsync(x=>x.Id==cuentaA,ct));
                var x=await db.CuentasBancarias.SingleAsync(y=>y.Id==cuentaB,ct);Assert.Equal(gtq.Regla.Id,x.MonedaBaseAltaEspecificacionId);Assert.Equal("USD",x.Moneda);
                Assert.Equal(1,await db.CuentasBancarias.CountAsync(ct));
            }
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>seed.Database.ExecuteSqlInterpolatedAsync($"UPDATE CuentasBancarias SET MonedaBaseAltaEspecificacionId={gtq.Regla.Id} WHERE Id={cuentaA}",ct));
            Assert.Equal(0,await seed.MovimientosFinancieros.CountAsync(ct));
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
