using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Infrastructure.Repositories;
using System.Data;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests;
public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task GEO09_esquema_fiscal_versionado_y_preservacion_HN_GT()
    {
        var opts=Opciones("test_qa_geo09_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        await using var db=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            await QaFiscalRegionalPhysicalContract.VerificarAsync(db,ct);
            await db.Database.GetService<IMigrator>().MigrateAsync(QaLocalizacionRegionalPhysicalContract.MigrationId,ct);
            Assert.Contains(QaFiscalRegionalPhysicalContract.MigrationId,await db.Database.GetPendingMigrationsAsync(ct));
            await db.Database.MigrateAsync(ct);
            await QaFiscalRegionalPhysicalContract.VerificarAsync(db,ct);
            Assert.False(db.Database.HasPendingModelChanges());
            var a=new Empresa("QA fiscal A");var b=new Empresa("QA fiscal B");db.AddRange(a,b);await db.SaveChangesAsync(ct);
            db.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await db.SaveChangesAsync(ct);
            await new SeedFiscalService(db).SeedDefaultsAsync();
            Assert.Empty(await db.Impuestos.ToListAsync(ct));
            var fuente=new FuenteCatalogoGeografico{Proveedor="QA",Version="GEO09",Documento="Fixture",Licencia="Sintético",Sha256=new string('b',64),FechaRegistroUtc=DateTime.UtcNow};db.Add(fuente);await db.SaveChangesAsync(ct);
            var region=new RegionGeografica{Codigo="901",Nombre="QA",FuenteId=fuente.Id};db.Add(region);await db.SaveChangesAsync(ct);
            async Task<PerfilFiscalRegional> Crear(string iso2,string iso3,decimal tasa,bool incluido)
            {
                var pais=new Pais{IsoAlfa2=iso2,IsoAlfa3=iso3,Nombre=iso2,RegionId=region.Id,FuenteId=fuente.Id};db.Add(pais);await db.SaveChangesAsync(ct);
                var f=new FuenteNormativaFiscal{Autoridad="QA SINTETICO",Documento="Fixture",Version="1",UrlOficial="https://example.invalid/qa",HuellaSha256=new string('a',64),RevisadoUtc=DateTime.UtcNow};db.Add(f);await db.SaveChangesAsync(ct);
                var p=new PerfilFiscalRegional{PaisId=pais.Id,FuenteId=f.Id,CodigoRegimen="QA",Version="1",Nombre="QA "+iso2,VigenteDesdeUtc=DateTime.UtcNow.AddDays(-1)};
                p.Impuestos.Add(new(){Codigo="QA",Nombre="Impuesto sintético",Tasa=tasa,IncluidoEnPrecio=incluido,PermiteExencion=true,Decimales=2,MetodoRedondeo="AWAY_FROM_ZERO",CategoriaFiscal="GENERAL"});
                p.Documentos.Add(new(){TipoDocumento="FACTURA",PrefijoInterno=iso2,LongitudCorrelativo=6,ModalidadReferenciaExterna="NINGUNA",RequiereSerie=true});
                db.Add(p);await db.SaveChangesAsync(ct);p.Publicado=true;p.ClavePublicada=p.PaisId+":QA";p.Revision++;await db.SaveChangesAsync(ct);return p;
            }
            var hn=await Crear("HN","HND",15,true);var gt=await Crear("GT","GTM",12,false);
            var ac=await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==a.Id,ct);var bc=await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==b.Id,ct);
            ac.PerfilFiscalRegionalId=hn.Id;bc.PerfilFiscalRegionalId=gt.Id;await db.SaveChangesAsync(ct);
            Assert.NotEqual(ac.PerfilFiscalRegionalId,bc.PerfilFiscalRegionalId);
            var impA=new Impuesto{Codigo="REG-A",Nombre="Regla A",Tasa=15m,Tipo=TipoImpuesto.Porcentaje,Activo=true,IncluidoEnPrecio=true,ReglaImpuestoPerfilFiscalId=hn.Impuestos.Single().Id};
            var impB=new Impuesto{Codigo="REG-B",Nombre="Regla B",Tasa=12m,Tipo=TipoImpuesto.Porcentaje,Activo=true,IncluidoEnPrecio=false,ReglaImpuestoPerfilFiscalId=gt.Impuestos.Single().Id};
            db.AddRange(impA,impB);db.Entry(impA).Property("EmpresaId").CurrentValue=a.Id;db.Entry(impB).Property("EmpresaId").CurrentValue=b.Id;
            await db.SaveChangesAsync(ct);
            var sucA=new Sucursal{EmpresaId=a.Id,Codigo="FIS-A",Nombre="Fiscal A",Activa=true};
            var sucB=new Sucursal{EmpresaId=b.Id,Codigo="FIS-B",Nombre="Fiscal B",Activa=true};
            db.AddRange(sucA,sucB);await db.SaveChangesAsync(ct);
            PerfilFiscalRegionalService ServicioFiscal(AppDbContext ctx,int empresa,bool global=false,bool revision=false)
            {
                var u=new Mock<ICurrentUserService>();u.SetupGet(x=>x.EstaAutenticado).Returns(true);u.SetupGet(x=>x.UsuarioId).Returns(10);u.SetupGet(x=>x.EsSesionPlataforma).Returns(global);u.SetupGet(x=>x.EmpresaEntradaId).Returns(global?null:empresa);u.SetupGet(x=>x.RevisionPlataformaId).Returns(revision?"revision-qa":null);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false){EsRevisionPlataforma=revision});scope.Setup(x=>x.TienePermisoPlataformaAsync(ModuloSistema.ConfiguracionPlataforma,It.IsAny<AccionPermiso>(),It.IsAny<CancellationToken>())).ReturnsAsync(global);
                var moneda=new Mock<IMonedaBaseService>();moneda.Setup(x=>x.ResolverEmpresaAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new MonedaBaseResumenDto(hn.PaisId,1,"QA1","Q",2,false,1));
                return new(ctx,u.Object,scope.Object,Mock.Of<IPermisoService>(),new UnitOfWork(ctx),Mock.Of<IAuditoriaService>(),moneda.Object);
            }
            async Task Seleccionar(int empresa,PerfilFiscalRegional perfil,Impuesto impuesto,Sucursal sucursal,Sucursal ajena)
            {
                await using var ctx=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                var svc=ServicioFiscal(ctx,empresa);
                var original=await svc.EmpresaAsync(ct);Assert.Single(original.ImpuestosDisponibles);Assert.Equal(impuesto.Id,original.ImpuestosDisponibles.Single().Id);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>svc.ListarAsync(true,null,1,25,ct));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>ServicioFiscal(ctx,empresa,revision:true).EmpresaAsync(ct));
                await Assert.ThrowsAsync<BusinessRuleException>(()=>svc.SeleccionarAsync(new(perfil.Id,original.VersionConfiguracion,[new(impuesto.Id,perfil.Impuestos.Single().Id)],ajena.Id),ct));
                var seleccion=await svc.SeleccionarAsync(new(perfil.Id,original.VersionConfiguracion,[new(impuesto.Id,perfil.Impuestos.Single().Id)],sucursal.Id),ct);
                Assert.Equal(sucursal.Id,seleccion.SucursalFiscalId);Assert.Equal(perfil.Id,seleccion.PerfilId);Assert.False(seleccion.EmisionExternaHabilitada);
            }
            await Seleccionar(a.Id,hn,impA,sucA,sucB);await Seleccionar(b.Id,gt,impB,sucB,sucA);
            FiscalInternoService Resolver(AppDbContext ctx)
            {
                var moneda=new Mock<IMonedaOperacionService>();moneda.Setup(x=>x.ResolverOperacionAsync(It.IsAny<CancellationToken>())).ReturnsAsync(new MonedaBaseResumenDto(1,1,"QA1","Q",2,false,1));
                return new(ctx,moneda.Object,Mock.Of<IAuditoriaService>(),Mock.Of<IDocumentoIdentidadService>());
            }
            async Task Calcular(int empresa,Impuesto impuesto,decimal precio,decimal totalEsperado)
            {
                await using var ctx=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));var fiscal=Resolver(ctx);
                var repo=new Mock<IImpuestoRepository>();repo.Setup(x=>x.GetVigentesConRelacionesAsync(It.IsAny<DateTime>(),OperacionImpuesto.Compra)).ReturnsAsync([impuesto]);
                var motor=new CalculoService(Mock.Of<IDescuentoRepository>(),repo.Object,Mock.Of<ICostoEnvioRepository>(),fiscalInterno:fiscal);
                var lineas=new List<DetalleCalculoInput>{new(){ProductoId=1,Cantidad=1,PrecioUnitario=precio}};
                var resultado=await motor.CalcularCompraAsync(lineas,null);
                Assert.Equal(totalEsperado,resultado.Total);Assert.Equal(impuesto.ReglaImpuestoPerfilFiscalId,Assert.Single(resultado.ImpuestosAplicados).ReglaImpuestoPerfilFiscalId);
                impuesto.ProveedoresExentos.Add(new ImpuestoProveedor{ProveedorId=123});
                Assert.Empty((await motor.CalcularCompraAsync(lineas,123)).ImpuestosAplicados);
                impuesto.ProveedoresExentos.Clear();
            }
            await Calcular(a.Id,impA,115m,115m);await Calcular(b.Id,impB,100m,112m);
            async Task<int> VentaPrueba(int empresa,int perfil,string numero)
            {
                await using var ctx=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                var v=new Venta{NumeroVenta=numero,PerfilFiscalRegionalId=perfil,ClienteNombre="QA",Subtotal=100m,Total=100m};ctx.Ventas.Add(v);await ctx.SaveChangesAsync(ct);return v.Id;
            }
            var va=await VentaPrueba(a.Id,hn.Id,"QA-FIS-A");var vb=await VentaPrueba(b.Id,gt.Id,"QA-FIS-B");
            async Task<long> Reservar(int empresa,int perfil,int venta,bool confirmar)
            {
                await using var ctx=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,empresa));
                await using var tx=await ctx.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
                var reserva=await Resolver(ctx).ReservarAsync(new Venta{Id=venta,PerfilFiscalRegionalId=perfil},ct);
                Assert.NotNull(reserva);if(confirmar)await tx.CommitAsync(ct);else await tx.RollbackAsync(ct);return reserva!.Correlativo;
            }
            Assert.Equal(1,await Reservar(a.Id,hn.Id,va,false));
            Assert.Equal(1,await Reservar(a.Id,hn.Id,va,true));
            Assert.Equal(1,await Reservar(b.Id,gt.Id,vb,true));
            Assert.Equal(2,await Reservar(a.Id,hn.Id,va,true));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Reservar(a.Id,hn.Id,vb,false));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>db.Database.ExecuteSqlInterpolatedAsync($"UPDATE ReglasImpuestoPerfilFiscal SET Tasa=99 WHERE Id={hn.Impuestos.Single().Id}",ct));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>db.Database.ExecuteSqlInterpolatedAsync($"DELETE FROM PerfilesFiscalesRegionales WHERE Id={gt.Id}",ct));
            await Assert.ThrowsAnyAsync<System.Data.Common.DbException>(()=>db.Database.ExecuteSqlInterpolatedAsync($"UPDATE FuentesNormativasFiscales SET Documento='alterado' WHERE Id={hn.FuenteId}",ct));
            hn.Publicado=false;hn.Retirado=true;hn.ClavePublicada=null;hn.Revision++;await db.SaveChangesAsync(ct);
            Assert.Equal(15m,(await db.Set<ReglaImpuestoPerfilFiscal>().AsNoTracking().SingleAsync(x=>x.Id==hn.Impuestos.Single().Id,ct)).Tasa);
            Assert.Equal(hn.Id,(await db.Set<ConfigEmpresa>().AsNoTracking().SingleAsync(x=>x.EmpresaId==a.Id,ct)).PerfilFiscalRegionalId);
            Assert.Equal(182,TenantBackupContract.Cargar().Tablas);
        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
}
