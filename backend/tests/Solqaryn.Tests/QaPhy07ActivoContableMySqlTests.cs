using Microsoft.AspNetCore.Http;
using System.Security.Cryptography;
using Solqaryn.Application.Services;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Infrastructure.Services;
using System.Data;
using Xunit;

namespace Solqaryn.Tests;

public sealed class Phy07FactAttribute:FactAttribute
{
    public Phy07FactAttribute(){if(Environment.GetEnvironmentVariable("QA_PHY07_MYSQL")!="true")Skip="PHY07 requiere MySQL descartable QA.";}
}

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Phy07Fact,Trait("Category","Integration")]
    public async Task PHY07_Contrato_Depreciacion_Reversion_Periodo_Aislamiento()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var cs=new MySqlConnectionStringBuilder(Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection"));
        Assert.Equal("127.0.0.1",cs.Server);Assert.Equal("solqaryn_qa_route_audit",cs.Database);Assert.Equal("root",cs.UserID);
        cs.Database="test_qa_phy07_"+Guid.NewGuid().ToString("N");
        var opts=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(cs.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        var ct=CancellationToken.None;
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaActivoContablePhysicalContract.VerificarAsync(seed,ct);
            var a=new Empresa("PHY07 A");var b=new Empresa("PHY07 B");seed.AddRange(a,b);await seed.SaveChangesAsync(ct);
            seed.AddRange(new ConfigEmpresa(a.Id),new ConfigEmpresa(b.Id));await seed.SaveChangesAsync(ct);
            int pais;MonedaEspecificacionPlataformaDto regla;
            await using(var global=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(true)))
            {
                var s=Servicio(global,true);
                var fuente=(await s.RegistrarFuenteAsync(new("QA fixture","PHY07","Synthetic","Prueba interna",new string('e',64)),ct)).Id;
                var region=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("901","QA",fuente,null),ct)).Id;
                var prefijo=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("504",null,fuente,null),ct)).Id;
                var idioma=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("es","Español",fuente,null),ct)).Id;
                var zona=(await s.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/Tegucigalpa",null,fuente,null),ct)).Id;
                var moneda=(await s.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("HNL","Lempira",fuente,null),ct)).Id;
                pais=(await s.GuardarPaisAsync(null,new("HN","HND","Honduras QA",region,fuente,null,[new(prefijo,fuente)],[new(idioma,fuente)],[new(moneda,fuente)],[new(zona,fuente)]),ct)).Pais.Id;
                regla=await s.RegistrarEspecificacionAsync(new(moneda,"L",2,fuente),ct);
                regla=await s.CambiarEstadoEspecificacionAsync(regla.Regla.Id,true,regla.Regla.Revision,ct);
            }
            var fiscal=new FuenteNormativaFiscal{Autoridad="QA SINTETICO",Documento="Fixture",Version="1",UrlOficial="https://example.invalid/qa",HuellaSha256=new string('a',64),RevisadoUtc=DateTime.UtcNow};
            seed.Add(fiscal);await seed.SaveChangesAsync(ct);
            var perfil=new PerfilFiscalRegional{PaisId=pais,FuenteId=fiscal.Id,CodigoRegimen="QA",Version="1",Nombre="QA PHY07",VigenteDesdeUtc=DateTime.UtcNow.AddDays(-2)};
            seed.Add(perfil);await seed.SaveChangesAsync(ct);perfil.Publicado=true;perfil.ClavePublicada=pais+":QA";perfil.Revision++;await seed.SaveChangesAsync(ct);
            var hoy=DateOnly.FromDateTime(DateTime.UtcNow.AddHours(-6));var inicio=hoy.AddMonths(-2);
            var datos=new Dictionary<int,(int Actor,int Asset,int[] Cuentas,int Asiento,int Periodo)>();
            void Own(AppDbContext d,object x,int e)=>d.Entry(x).Property("EmpresaId").CurrentValue=e;
            async Task Auditar(AppDbContext d,int e,int u,ModuloSistema m,AccionPermiso accion,int? id,string? entidad,string? motivo)
            {
                d.Add(new RegistroAuditoria{EmpresaId=e,UsuarioId=u,NombreUsuario="QA",AmbitoAutoridad=AmbitoAutorizacion.Empresa,OrigenAutorizacion=OrigenAutorizacion.MembresiaEmpresa,
                    Modulo=m,Accion=accion,ReferenciaId=id,Entidad=entidad,Motivo=motivo,Descripcion="QA evidencia",Resultado="Exito"});
                await d.SaveChangesAsync(ct);
            }
            foreach(var e in new[]{a.Id,b.Id})
            {
                var rol=new Rol{Nombre="PHY07 "+e,NombreNormalizado="PHY07-"+e,Activo=true};seed.Add(rol);await seed.SaveChangesAsync(ct);
                var u=new Usuario{NombreUsuario="phy07"+e,NombreCompleto="Custodio "+e,PasswordHash="synthetic-disabled",RolId=rol.Id};seed.Add(u);await seed.SaveChangesAsync(ct);
                seed.Add(new UsuarioEmpresa(u.Id,e,rol.Id));await seed.SaveChangesAsync(ct);
                var su=new Sucursal{EmpresaId=e,Codigo="PHY7",Nombre="QA"};seed.Add(su);await seed.SaveChangesAsync(ct);
                var cur=new Mock<ICurrentUserService>();cur.SetupGet(x=>x.EstaAutenticado).Returns(true);cur.SetupGet(x=>x.UsuarioId).Returns(u.Id);cur.SetupGet(x=>x.EmpresaEntradaId).Returns(e);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(e,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(u.Id,e,rol.Id,"QA",true));
                var permisos=new Mock<IPermisoService>();permisos.Setup(x=>x.VerificarPermisoAsync(e,It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
                await using(var ctx=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,e)))
                {
                    var dinero=new MonedaBaseService(ctx,cur.Object,scope.Object,permisos.Object);
                    await using(var tx=await ctx.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct))
                    {
                        var co=await ctx.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==e,ct);
                        await dinero.AplicarEmpresaAsync(co,new(pais,regla.Regla.Id,regla.Regla.Revision),ct);co.ZonaHoraria="America/Tegucigalpa";co.Version++;await ctx.SaveChangesAsync(ct);await tx.CommitAsync(ct);
                    }
                }
                var config=await seed.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==e,ct);await seed.Entry(config).ReloadAsync(ct);config.PerfilFiscalRegionalId=perfil.Id;await seed.SaveChangesAsync(ct);
                await using var entidad=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,e));
                var repo=new ActivoFijoRepository(entidad,new MonedaBaseService(entidad,cur.Object,scope.Object,permisos.Object),TimeProvider.System);
                var tipo=await repo.GuardarTipoAsync(e,null,new("EQUIPO","Equipo QA",3,false,false,0),_=>Task.CompletedTask,(_,_)=>Task.CompletedTask,ct);
                var activo=await repo.GuardarAsync(e,null,new(tipo.Id,"AF","Equipo QA",null,null,inicio,120m,1,su.Id,null,null,u.Id,null,null,"DOC-QA",null,0),_=>Task.CompletedTask,(_,_)=>Task.CompletedTask,ct);
                var cuentas=new[]{new CuentaContable{Codigo="101",Nombre="Activo",Tipo=TipoCuentaContable.Activo},new CuentaContable{Codigo="102",Nombre="Acumulada",Tipo=TipoCuentaContable.Activo},new CuentaContable{Codigo="501",Nombre="Gasto",Tipo=TipoCuentaContable.Gasto},new CuentaContable{Codigo="502",Nombre="Pérdida",Tipo=TipoCuentaContable.Gasto}};
                var period=new PeriodoContable(DateTime.SpecifyKind(inicio.AddDays(-1).ToDateTime(TimeOnly.MinValue),DateTimeKind.Utc),DateTime.SpecifyKind(hoy.AddDays(2).ToDateTime(TimeOnly.MinValue),DateTimeKind.Utc));
                seed.AddRange(cuentas);foreach(var cuenta in cuentas)Own(seed,cuenta,e);seed.Add(period);Own(seed,period,e);await seed.SaveChangesAsync(ct);
                foreach(var cuenta in cuentas)await Auditar(seed,e,u.Id,ModuloSistema.Finanzas,AccionPermiso.Crear,cuenta.Id,"CuentaContable",ContabilidadEvidencia.MotivoTitularidad);
                await Auditar(seed,e,u.Id,ModuloSistema.Configuracion,AccionPermiso.Crear,period.Id,"PeriodoContable",ContabilidadEvidencia.MotivoTitularidad);
                var asiento=new AsientoContable{Numero="ACQ",Concepto="Adquisición QA",Fecha=DateTime.SpecifyKind(inicio.ToDateTime(TimeOnly.MinValue),DateTimeKind.Utc)};
                asiento.AgregarDetalle(new(cuentas[0].Id,120m,0m,"DOC-QA"));asiento.AgregarDetalle(new(cuentas[1].Id,0m,120m,"DOC-QA"));
                seed.Add(asiento);Own(seed,asiento,e);foreach(var li in asiento.Detalles)Own(seed,li,e);await seed.SaveChangesAsync(ct);
                await Auditar(seed,e,u.Id,ModuloSistema.Finanzas,AccionPermiso.Crear,asiento.Id,"AsientoContable",ContabilidadEvidencia.MotivoTitularidad);
                datos[e]=(u.Id,activo.Id,cuentas.Select(x=>x.Id).ToArray(),asiento.Id,period.Id);
            }
            ActivoContableService Svc(AppDbContext ctx,int e,bool negar=false)
            {
                var d=datos[e];var cur=new Mock<ICurrentUserService>();cur.SetupGet(x=>x.EstaAutenticado).Returns(true);cur.SetupGet(x=>x.UsuarioId).Returns(d.Actor);cur.SetupGet(x=>x.EmpresaEntradaId).Returns(e);
                var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(e,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(d.Actor,e,1,"QA",true));
                var perm=new Mock<IPermisoService>();perm.Setup(x=>x.VerificarPermisoAsync(e,It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>())).Returns(Task.CompletedTask);
                if(negar)perm.Setup(x=>x.VerificarPermisoAsync(e,ModuloSistema.Finanzas,AccionPermiso.Crear)).ThrowsAsync(new ForbiddenAccessException("QA"));
                var aud=new Mock<IAuditoriaService>();aud.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                    .Returns((ModuloSistema m,AccionPermiso ac,string _,int? id,string? en,object? _1,object? _2,string? motivo,string _3,string? _4)=>Auditar(ctx,e,d.Actor,m,ac,id,en,motivo));
                return new(ctx,new ContabilidadTransaccional(ctx,new UnitOfWork(ctx),cur.Object,scope.Object,perm.Object),scope.Object,perm.Object,cur.Object,aud.Object,new MonedaBaseService(ctx,cur.Object,scope.Object,perm.Object),TimeProvider.System);
            }
            await using var adb=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id));
            await using var bdb=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,b.Id));
            var sa=Svc(adb,a.Id);var sb=Svc(bdb,b.Id);var x=datos[a.Id];var y=datos[b.Id];
            ConfigurarActivoContableDto C((int Actor,int Asset,int[] Cuentas,int Asiento,int Periodo) t)=>new(t.Asiento,t.Cuentas[0],t.Cuentas[1],t.Cuentas[2],t.Cuentas[3],1,inicio,3,null,0,perfil.Id,"Regla QA autorizada",Guid.NewGuid().ToString("N"),1);
            var opciones=await sa.OpcionesAsync(a.Id,x.Asset,ct);Assert.Equal(a.Id,opciones.EmpresaId);Assert.Equal(perfil.Id,opciones.PerfilFiscalId);
            var refCuentas=await sa.ReferenciasAsync(a.Id,x.Asset,"activo",null,1,30,ct);
            Assert.Equal(2,refCuentas.TotalCount);Assert.DoesNotContain(refCuentas.Items,t=>y.Cuentas.Contains(t.Id));
            Assert.Equal(x.Asiento,Assert.Single((await sa.ReferenciasAsync(a.Id,x.Asset,"adquisicion",null,1,30,ct)).Items).Id);
            var ca=C(x);await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Svc(adb,a.Id,true).ConfigurarAsync(a.Id,x.Asset,ca,ct));
            await Assert.ThrowsAsync<BusinessRuleException>(()=>sa.ConfigurarAsync(a.Id,x.Asset,ca with{CuentaActivoId=y.Cuentas[0]},ct));
            var contrato=await sa.ConfigurarAsync(a.Id,x.Asset,ca,ct);Assert.Equal(120m,contrato.ValorLibro);
            Assert.Equal(contrato,await sa.ConfigurarAsync(a.Id,x.Asset,ca,ct));
            Assert.Null(await sb.ObtenerAsync(b.Id,y.Asset,ct));
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>sa.ObtenerAsync(b.Id,y.Asset,ct));
            var op=new RegistrarDepreciacionActivoDto(hoy,null,Guid.NewGuid().ToString("N"),1,"Cuota QA");
            var dep=await sa.DepreciarAsync(a.Id,x.Asset,op,ct);Assert.Equal(40m,dep.Importe);Assert.Equal(80m,dep.ValorLibroNuevo);Assert.NotNull(dep.AsientoId);
            Assert.Equal(dep,await sa.DepreciarAsync(a.Id,x.Asset,op,ct));
            await Assert.ThrowsAsync<ConflictException>(()=>sa.DepreciarAsync(a.Id,x.Asset,op with{Motivo="Alterado"},ct));
            // Dos contextos y dos claves distintas compiten por la misma versión.
            var inicioCompetencia=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            async Task<(ActivoContableEventoDto? Evento,ConflictException? Conflicto,RevertirActivoContableDto Entrada)> Competir(RevertirActivoContableDto solicitud)
            {
                await using var competidor=new AppDbContext(opts,httpContextAccessor:ContextoMonetario(false,a.Id));
                await inicioCompetencia.Task.WaitAsync(ct);
                try{return (await Svc(competidor,a.Id).RevertirAsync(a.Id,x.Asset,solicitud,ct),null,solicitud);}
                catch(ConflictException conflicto){return (null,conflicto,solicitud);}
            }
            var r1=Competir(new(hoy,dep.Id,Guid.NewGuid().ToString("N"),2,"Reversión QA competencia A"));
            var r2=Competir(new(hoy,dep.Id,Guid.NewGuid().ToString("N"),2,"Reversión QA competencia B"));
            inicioCompetencia.SetResult(true);
            var resultados=await Task.WhenAll(r1,r2);
            var ganador=Assert.Single(resultados.Where(r=>r.Evento is not null));
            Assert.Single(resultados.Where(r=>r.Conflicto is not null));
            var rev=ganador.Entrada;var revertido=ganador.Evento!;
            Assert.Equal(120m,revertido.ValorLibroNuevo);
            Assert.Equal(revertido,await sa.RevertirAsync(a.Id,x.Asset,rev,ct));
            await Assert.ThrowsAsync<ConflictException>(()=>sa.RevertirAsync(a.Id,x.Asset,rev with{OperacionId=Guid.NewGuid().ToString("N"),Version=3},ct));
            Assert.Equal(2,(await sa.HistorialAsync(a.Id,x.Asset,1,20,ct)).TotalCount);
            // Nueva cuota tras reversión; disposición física documentada, luego baja
            // contable explícita con débito de acumulada/pérdida y crédito del costo.
            var otra=await sa.DepreciarAsync(a.Id,x.Asset,op with{OperacionId=Guid.NewGuid().ToString("N"),Version=3},ct);
            Assert.Equal(40m,otra.AcumuladoNuevo);
            var monedaFisica=new MonedaBaseService(adb,Mock.Of<ICurrentUserService>(),Mock.Of<IUsuarioScopeService>(),Mock.Of<IPermisoService>());
            var repoFisico=new ActivoFijoRepository(adb,monedaFisica,TimeProvider.System);
            var docs=new ActivoDocumentoRepository(adb,Mock.Of<IAuditoriaService>(),TimeProvider.System);
            var tenant=StorageTenantContext.Desde(new UsuarioTenantScopeActual(x.Actor,a.Id,1,"QA",true));
            using var bytes=new MemoryStream("synthetic evidence bytes"u8.ToArray());
            using var contenido=new EvidenciaLotePreparada(new MemoryStream(bytes.ToArray()),"image/png",Convert.ToHexString(SHA256.HashData(bytes.ToArray())).ToLowerInvariant());
            var carga=new ActivoDocumentoUpload{Id=Guid.NewGuid().ToString("N"),Nombre="Anexo QA baja",Tipo=1,RetencionDias=0,
                Archivo=new FormFile(bytes,0,bytes.Length,"Archivo","qa.png"){Headers=new HeaderDictionary(),ContentType="image/png"}};
            Task Auth(CancellationToken token){token.ThrowIfCancellationRequested();return Task.CompletedTask;}
            var reserva=await docs.ReservarAsync(tenant,x.Asset,carga,contenido,Auth,ct);
            var doc=await docs.ConfirmarAsync(tenant,reserva,(_,_)=>Task.CompletedTask,Auth,ct);
            var fisico=await repoFisico.ObtenerAsync(a.Id,x.Asset,ct);Assert.NotNull(fisico);
            var eventoFisico=new RegistrarActivoEventoDto(Guid.NewGuid().ToString("N"),fisico!.Version,10,hoy,"Disposición QA",null,null,null,null,null,null,null,null,null,null,null,null,doc.Id);
            var bajaFisica=await repoFisico.RegistrarEventoAsync(a.Id,x.Asset,x.Actor,eventoFisico,Auth,_=>Task.CompletedTask,ct);
            var opcionesBaja=await sa.OpcionesAsync(a.Id,x.Asset,ct);Assert.Equal(bajaFisica.Id,opcionesBaja.EventoDisposicionId);
            var entradaBaja=new RegistrarBajaContableActivoDto(hoy,bajaFisica.Id,Guid.NewGuid().ToString("N"),4,"Baja sin contraprestación");
            var baja=await sa.DisponerAsync(a.Id,x.Asset,entradaBaja,ct);
            Assert.Equal(0m,baja.ValorLibroNuevo);Assert.True(baja.DispuestoNuevo);Assert.NotNull(baja.AsientoId);
            var asientoBaja=await seed.AsientosContables.AsNoTracking().Include(s=>s.Detalles).SingleAsync(s=>s.Id==baja.AsientoId,ct);
            Assert.Equal(120m,asientoBaja.Detalles.Sum(l=>l.Debe));Assert.Equal(120m,asientoBaja.Detalles.Sum(l=>l.Haber));
            Assert.Equal(40m,asientoBaja.Detalles.Single(l=>l.CuentaContableId==x.Cuentas[1]).Debe);
            Assert.Equal(80m,asientoBaja.Detalles.Single(l=>l.CuentaContableId==x.Cuentas[3]).Debe);
            Assert.Equal(baja,await sa.DisponerAsync(a.Id,x.Asset,entradaBaja,ct));
            var revBaja=await sa.RevertirAsync(a.Id,x.Asset,new(hoy,baja.Id,Guid.NewGuid().ToString("N"),5,"Reversión baja"),ct);
            Assert.Equal(80m,revBaja.ValorLibroNuevo);Assert.False(revBaja.DispuestoNuevo);
            Assert.False((await repoFisico.ObtenerAsync(a.Id,x.Asset,ct))!.Activo);
            Assert.Equal(5,(await sa.HistorialAsync(a.Id,x.Asset,1,20,ct)).TotalCount);
            var historia=new HistorialComercialRepository(adb);
            var eventos=await historia.ConsultarAsync(a.Id,"activos-fijos",x.Asset,"eventos-contables-activo",1,20,null,null,ct);
            Assert.Equal(5,eventos.Items.Count);Assert.Equal(5,eventos.Items.Select(i=>i.ClaveFila).Distinct().Count());
            Assert.Contains(eventos.Items,i=>i.DocumentoId==dep.AsientoId&&i.Importe==dep.Importe);
            var asientos=await historia.ConsultarAsync(a.Id,"activos-fijos",x.Asset,"asientos-activo",1,20,null,null,ct);
            Assert.Equal(6,asientos.Items.Count);Assert.Equal(6,asientos.Items.Select(i=>i.Id).Distinct().Count());
            Assert.Contains(asientos.Items,i=>i.Id==x.Asiento);Assert.All(asientos.Items,i=>Assert.Null(i.Importe));
            Assert.Empty((await historia.ConsultarAsync(a.Id,"activos-fijos",y.Asset,"asientos-activo",1,20,null,null,ct)).Items);
            Assert.Empty((await new HistorialComercialRepository(bdb).ConsultarAsync(b.Id,"activos-fijos",y.Asset,"eventos-contables-activo",1,20,null,null,ct)).Items);
            Assert.Equal(doc.Id,Assert.Single((await historia.ConsultarAsync(a.Id,"activos-fijos",x.Asset,"evidencias-activo",1,20,null,null,ct)).Items).ClaveDocumento);
            // El retiro del documento no destruye el vínculo al evento físico.
            var reservadoRetiro=await docs.IniciarRetiroAsync(tenant,doc,Auth,ct);
            Assert.Equal(2,reservadoRetiro.Estado);
            var retirado=await docs.TerminarRetiroAsync(tenant,reservadoRetiro,Auth,ct);
            Assert.Equal(3,retirado.Estado);
            Assert.Contains((await repoFisico.HistorialAsync(a.Id,x.Asset,1,20,ct)).Items,h=>h.Id==bajaFisica.Id&&h.DocumentoId==doc.Id);
            Assert.Equal(5,(await sa.HistorialAsync(a.Id,x.Asset,1,20,ct)).TotalCount);
            Assert.Equal(3,(await docs.ObtenerAsync(tenant,x.Asset,doc.Id,ct))!.Estado);
            var evidenciaRetirada=Assert.Single((await historia.ConsultarAsync(a.Id,"activos-fijos",x.Asset,"evidencias-activo",1,20,null,null,ct)).Items);
            Assert.Equal("Retirada",evidenciaRetirada.Estado);Assert.Null(evidenciaRetirada.ClaveDocumento);
            var eventoHistorico=Assert.Single((await historia.ConsultarAsync(a.Id,"activos-fijos",x.Asset,"eventos-activo",1,20,null,null,ct)).Items);
            Assert.Equal(bajaFisica.Id.ToString(),eventoHistorico.ClaveFila);Assert.Null(eventoHistorico.ClaveDocumento);

            await Assert.ThrowsAnyAsync<Exception>(()=>seed.Database.ExecuteSqlRawAsync("UPDATE ActivosFijosContabilidadEventos SET Motivo='alterado' WHERE EmpresaId={0}",a.Id));
            await Assert.ThrowsAnyAsync<Exception>(()=>seed.Database.ExecuteSqlRawAsync("UPDATE ActivosFijos SET ValorAdquisicion=999,Version=Version+1 WHERE Id={0}",x.Asset));
            var periodo=await seed.PeriodosContables.SingleAsync(p=>p.Id==x.Periodo,ct);periodo.Cerrar(DateTime.UtcNow);await seed.SaveChangesAsync(ct);
            await Assert.ThrowsAsync<ConflictException>(()=>sa.DepreciarAsync(a.Id,x.Asset,op with{OperacionId=Guid.NewGuid().ToString("N"),Version=6},ct));
            Assert.Equal(7,await seed.AsientosContables.CountAsync(ct));
            Assert.Equal(0,await seed.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosInventario").SingleAsync(ct));
        }
        finally{await seed.Database.EnsureDeletedAsync(ct);}
    }
}
