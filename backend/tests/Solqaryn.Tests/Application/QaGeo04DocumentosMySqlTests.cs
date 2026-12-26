using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Configuration;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using System.Security.Cryptography;
using System.Text.Json;
using Xunit;

namespace Solqaryn.Tests;

public sealed partial class QaGeo01CatalogoMySqlTests
{
    [Fact,Trait("Category","Integration")]
    public async Task GEO04_migracion_reglas_documentos_reales_privacidad_y_AB()
    {
        var opts=Opciones("test_qa_geo04_"+Guid.NewGuid().ToString("N"));var ct=CancellationToken.None;
        int a,b,clienteA,clienteB,otroA,legadoA;
        var clave=RandomNumberGenerator.GetBytes(32);var huella=RandomNumberGenerator.GetBytes(32);
        var conf=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
            ["Documentos:VersionActiva"]="1",["Documentos:ClavesCifrado:1"]=Convert.ToBase64String(clave),
            ["Documentos:ClaveHuella"]=Convert.ToBase64String(huella)}).Build();
        await using var seed=new AppDbContext(opts);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(seed);
            await QaDocumentosPaisPhysicalContract.VerificarAsync(seed,ct);
            var ea=new Empresa("Empresa fixture documentos A");var eb=new Empresa("Empresa fixture documentos B");
            seed.AddRange(ea,eb);await seed.SaveChangesAsync(ct);a=ea.Id;b=eb.Id;
            await using(var tx=await seed.Database.BeginTransactionAsync(ct))
            {await QaCommercialOwnershipV3.ProvisionDefaultsAsync(seed,a);await QaCommercialOwnershipV3.ProvisionDefaultsAsync(seed,b);await tx.CommitAsync(ct);}
            // Exact DOWN/UP on disposable schema before any protected document exists; preserve both tenants.
            await seed.Database.GetService<IMigrator>().MigrateAsync(QaTelefoniaInternacionalPhysicalContract.MigrationId,ct);
            Assert.Contains(QaDocumentosPaisPhysicalContract.MigrationId,await seed.Database.GetPendingMigrationsAsync(ct));
            await seed.Database.MigrateAsync(ct);await QaDocumentosPaisPhysicalContract.VerificarAsync(seed,ct);
            Assert.Empty(await seed.Database.GetPendingMigrationsAsync(ct));
            Assert.Equal(2,await seed.Set<Empresa>().CountAsync(x=>x.Id==a||x.Id==b,ct));
            async Task<int> Contacto(int empresa,string nombre)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:Contexto(false,empresa));
                var tipo=await db.TipoClientes.Where(x=>x.EsPredeterminado).Select(x=>x.Id).SingleAsync(ct);
                var cliente=new Cliente{Nombre=nombre,TipoClienteId=tipo};db.Clientes.Add(cliente);await db.SaveChangesAsync(ct);return cliente.Id;
            }
            clienteA=await Contacto(a,"Contacto A");clienteB=await Contacto(b,"Contacto B");
            otroA=await Contacto(a,"Contacto A2");legadoA=await Contacto(a,"Histórico A");
            var legado=await seed.Clientes.SingleAsync(x=>x.Id==legadoA,ct);legado.IdentidadORTN="FIXTUREHISTORICO";await seed.SaveChangesAsync(ct);
            ReglaDocumentoPlataformaDto ra,rb,ra2;
            await using(var global=new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var catalogo=Servicio(global,true);
                var f=(await catalogo.RegistrarFuenteAsync(new("Fixture sintético QA","1","geo04-fixture","Prueba interna",new string('e',64)),ct)).Id;
                var r=(await catalogo.GuardarReferenciaAsync(GeoTipoReferencia.Region,null,new("029","Región QA",f,null),ct)).Id;
                var p=(await catalogo.GuardarReferenciaAsync(GeoTipoReferencia.Prefijo,null,new("1",null,f,null),ct)).Id;
                var i=(await catalogo.GuardarReferenciaAsync(GeoTipoReferencia.Idioma,null,new("en","Inglés",f,null),ct)).Id;
                var m=(await catalogo.GuardarReferenciaAsync(GeoTipoReferencia.Moneda,null,new("USD","Moneda QA",f,null),ct)).Id;
                var z=(await catalogo.GuardarReferenciaAsync(GeoTipoReferencia.ZonaHoraria,null,new("America/New_York",null,f,null),ct)).Id;
                GeoPaisGuardarDto Pais(string x,string y)=>new(x,y,"País fixture "+x,r,f,null,[new(p,f)],[new(i,f)],[new(m,f)],[new(z,f)]);
                var pa=(await catalogo.GuardarPaisAsync(null,Pais("XX","XXX"),ct)).Pais.Id;
                var pb=(await catalogo.GuardarPaisAsync(null,Pais("YY","YYY"),ct)).Pais.Id;
                var ta=await catalogo.RegistrarTipoAsync(new(pa,"FISCAL_QA","Fiscal QA",true,false,f),ct);
                var tb=await catalogo.RegistrarTipoAsync(new(pb,"FISCAL_QA","Fiscal QA",true,false,f),ct);
                ReglaDocumentoGuardarDto Regla(int tipo)=>new(tipo,f,"AANNNN","-",6,6,null,false);
                ra=await catalogo.RegistrarReglaAsync(Regla(ta.Id),ct);rb=await catalogo.RegistrarReglaAsync(Regla(tb.Id),ct);
                ra2=await catalogo.RegistrarReglaAsync(Regla(ta.Id),ct);
                Assert.False(ra.Activa);Assert.Equal(2,ra2.Regla.Version);
                ra=await catalogo.CambiarEstadoAsync(ra.Regla.ReglaId,true,ra.Regla.Revision,ct);
                rb=await catalogo.CambiarEstadoAsync(rb.Regla.ReglaId,true,rb.Regla.Revision,ct);
                await Assert.ThrowsAsync<ConflictException>(()=>catalogo.CambiarEstadoAsync(ra2.Regla.ReglaId,true,ra2.Regla.Revision,ct));
                Assert.Equal(2,(await catalogo.ListarVigentesAsync(null,true,null,null,1,25,ct)).Total);
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio(global,true,solo:AccionPermiso.Ver).RegistrarReglaAsync(Regla(ta.Id),ct));
            }
            DocumentoIdentidadService ServicioDoc(AppDbContext db,int empresa,bool permitir=true,bool global=false,bool sinClave=false)
            {
                var current=new Mock<ICurrentUserService>();current.SetupGet(x=>x.EstaAutenticado).Returns(true);
                current.SetupGet(x=>x.UsuarioId).Returns(10);current.SetupGet(x=>x.EsSesionPlataforma).Returns(global);
                current.SetupGet(x=>x.EmpresaEntradaId).Returns(global?null:empresa);
                var scope=new Mock<IUsuarioScopeService>();
                if(permitir)scope.Setup(x=>x.ObtenerActualAsync(empresa,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(10,empresa,2,"QA",false));
                var permisos=new Mock<IPermisoService>();
                permisos.Setup(x=>x.VerificarPermisoAsync(empresa,It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>())).Returns(permitir?Task.CompletedTask:Task.FromException(new ForbiddenAccessException("Denegado")));
                var audit=new Mock<IAuditoriaService>();
                audit.Setup(x=>x.RegistrarEstrictoAsync(It.IsAny<ModuloSistema>(),It.IsAny<AccionPermiso>(),It.IsAny<string>(),It.IsAny<int?>(),It.IsAny<string?>(),It.IsAny<object?>(),It.IsAny<object?>(),It.IsAny<string?>(),It.IsAny<string>(),It.IsAny<string?>()))
                  .Callback((ModuloSistema mod,AccionPermiso acc,string desc,int? id,string? ent,object? ant,object? nuevo,string? motivo,string res,string? err)=>{
                    Assert.DoesNotContain("AB0012",JsonSerializer.Serialize(nuevo));Assert.DoesNotContain("AB0012",desc);
                  }).Returns(Task.CompletedTask);
                return new DocumentoIdentidadService(db,current.Object,scope.Object,permisos.Object,audit.Object,
                    new DocumentoProtegidoStorage(db,new DocumentoClavesProvider(sinClave?new ConfigurationBuilder().Build():conf)));
            }
            DocumentoEntradaDto Entrada(ReglaDocumentoPlataformaDto regla,long? revision=null)=>new(regla.Regla.ReglaId,revision??regla.Regla.Revision,"ab-0012");
            async Task Registrar(int empresa,int cliente,ReglaDocumentoPlataformaDto regla)
            {
                await using var db=new AppDbContext(opts,httpContextAccessor:Contexto(false,empresa));
                var d=ServicioDoc(db,empresa);var uow=new UnitOfWork(db);
                await uow.ExecuteInTransactionAsync(async()=>{
                    var c=await db.Clientes.SingleAsync(x=>x.Id==cliente,ct);
                    await d.AplicarClienteAsync(c,Entrada(regla),AccionPermiso.Editar,ct);
                });
            }
            await Registrar(a,clienteA,ra);await Registrar(b,clienteB,ra);await Registrar(a,otroA,rb);
            await using(var db=new AppDbContext(opts,httpContextAccessor:Contexto(false,a)))
            {
                var ca=await db.Clientes.SingleAsync(x=>x.Id==clienteA,ct);var d=ServicioDoc(db,a);
                Assert.Null(ca.IdentidadORTN);Assert.Equal(ra.Regla.Tipo.Id,ca.DocumentoTipoId);
                Assert.Equal("****",(await d.ResumenClienteAsync(ca,ct))!.ValorEnmascarado);
                Assert.False((await d.ResumenClienteAsync(ca,ct))!.VerificacionTitularidad);
                Assert.False(await db.Clientes.AnyAsync(x=>x.Id==clienteB,ct));
                Assert.NotEqual(System.Text.Encoding.ASCII.GetBytes("AB0012"),(byte[])db.Entry(ca).Property("DocumentoCifrado").CurrentValue!);
                var uow=new UnitOfWork(db);
                await uow.ExecuteInTransactionAsync(async()=>Assert.Equal("AB0012",await d.FiscalClienteParaEmisionAsync(ca,ct)));
                await Assert.ThrowsAsync<ConflictException>(()=>uow.ExecuteInTransactionAsync(async()=>{
                    var otro=await db.Clientes.SingleAsync(x=>x.Id==otroA,ct);await d.AplicarClienteAsync(otro,Entrada(ra),AccionPermiso.Editar,ct);
                }));
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>ServicioDoc(db,a,permitir:false).ResumenClienteAsync(ca,ct));
                var cLegado=await db.Clientes.SingleAsync(x=>x.Id==legadoA,ct);cLegado.IdentidadORTN="NO-PROTEGIDO";
                await Assert.ThrowsAsync<BusinessRuleException>(()=>db.SaveChangesAsync(ct));
            }
            await using(var db=new AppDbContext(opts,httpContextAccessor:Contexto(true)))
            {
                var catalogo=Servicio(db,true);
                ra=await catalogo.CambiarEstadoAsync(ra.Regla.ReglaId,false,ra.Regla.Revision,ct);
                ra2=await catalogo.CambiarEstadoAsync(ra2.Regla.ReglaId,true,ra2.Regla.Revision,ct);
            }
            await Assert.ThrowsAsync<ConflictException>(()=>Registrar(a,otroA,ra2));
            await using(var db=new AppDbContext(opts,httpContextAccessor:Contexto(false,a)))
            {
                var uow=new UnitOfWork(db);var d=ServicioDoc(db,a);
                await Assert.ThrowsAsync<ConflictException>(()=>uow.ExecuteInTransactionAsync(async()=>{
                    var c=await db.Clientes.SingleAsync(x=>x.Id==clienteA,ct);await d.AplicarClienteAsync(c,Entrada(ra),AccionPermiso.Editar,ct);
                }));
                await Assert.ThrowsAnyAsync<CryptographicException>(()=>uow.ExecuteInTransactionAsync(async()=>{
                    var c=await db.Clientes.SingleAsync(x=>x.Id==legadoA,ct);await ServicioDoc(db,a,sinClave:true).AplicarClienteAsync(c,Entrada(ra2),AccionPermiso.Editar,ct);
                }));
                var historico=await db.Clientes.SingleAsync(x=>x.Id==legadoA,ct);Assert.Equal("FIXTUREHISTORICO",historico.IdentidadORTN);
            }
            var contrato=TenantBackupContract.Cargar();Assert.Equal(182,contrato.Tablas);
            var consultas=contrato.Preparar(contrato.EsquemaEsperado(),contrato.MigracionBase);
            Assert.DoesNotContain(consultas,q=>q.Tabla is "TiposDocumentoPais" or "ReglasDocumentoPais");
            Assert.DoesNotContain(Assert.Single(consultas,q=>q.Tabla=="Usuarios").Columnas,c=>c.StartsWith("Documento",StringComparison.Ordinal));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(clave);CryptographicOperations.ZeroMemory(huella);
            await seed.Database.EnsureDeletedAsync(ct);
        }
    }
}
