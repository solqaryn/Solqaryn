using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Abstractions;
using Microsoft.AspNetCore.Mvc.Filters;
using Microsoft.AspNetCore.Routing;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using System.Reflection;
using Xunit;
namespace Solqaryn.Tests;
public sealed class QaPhy02GaleriaActivationTests
{
    private static Dictionary<string,string?> Shared() => new()
    {
        ["RegistroGaleria:Enabled"]="true",["RENDER"]="true",["ASPNETCORE_ENVIRONMENT"]="Staging",
        ["SOLQARYN_ENV"]="QA",["SOLQARYN_QA_SHARED_DB_ACTIVE"]="true",["Database:ApplyMigrationsOnStartup"]="false",
        ["TiendaPublicacion:ProveedorHosting"]="vercel-qa",["MediaStorage:Provider"]="r2",["MediaStorage:Environment"]="qa"
    };
    [Theory]
    [InlineData("SHARED",true)]
    [InlineData("HOSTINGER",true)]
    [InlineData("NO_SHARED_DB",false)]
    [InlineData("RENDER_WRONG_HOST",false)]
    [InlineData("HOSTINGER_WRONG_ENV",false)]
    [InlineData("AUTO_MIGRATION",false)]
    [InlineData("PRODUCTION",false)]
    [InlineData("DISABLED",false)]
    [InlineData("CLOUDINARY",false)]
    public async Task CajaSoloR2Autorizado_NoResuelveAdaptadorFueraDeQA(string escenario,bool habilitada)
    {
        var settings=Shared();
        switch(escenario)
        {
            case "HOSTINGER":settings["RENDER"]="false";settings["TiendaPublicacion:ProveedorHosting"]="hostinger-vps";break;
            case "RENDER_WRONG_HOST":settings["TiendaPublicacion:ProveedorHosting"]="hostinger-vps";break;
            case "HOSTINGER_WRONG_ENV":settings["RENDER"]="false";settings["TiendaPublicacion:ProveedorHosting"]="hostinger-vps";settings["SOLQARYN_ENV"]="PROD";break;
            case "NO_SHARED_DB":settings["SOLQARYN_QA_SHARED_DB_ACTIVE"]="false";break;
            case "AUTO_MIGRATION":settings["Database:ApplyMigrationsOnStartup"]="true";break;
            case "PRODUCTION":settings["MediaStorage:Environment"]="production";settings["ASPNETCORE_ENVIRONMENT"]="Production";settings["SOLQARYN_ENV"]="PROD";break;
            case "DISABLED":settings["RegistroGaleria:Enabled"]="false";break;
            case "CLOUDINARY":settings["MediaStorage:Provider"]="cloudinary";settings["Cloudinary:EnvironmentPrefix"]="solqaryn_qa";break;
        }
        var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(7,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(2,7,1,"QA",false));
        var gallery=new Mock<IRegistroGaleriaService>();
        gallery.Setup(x=>x.ObtenerAsync(It.Is<StorageTenantContext>(t=>t.EmpresaId==7),new RegistroGaleriaClave(TipoRegistroGaleria.Caja,4),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaDto("",Array.Empty<RegistroImagenDto>(),0));
        using var services=new ServiceCollection().AddSingleton(gallery.Object).BuildServiceProvider();
        var http=new DefaultHttpContext();http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=7;
        var controller=new CajaRegistroGaleriaController(new ConfigurationBuilder().AddInMemoryCollection(settings).Build(),scope.Object,services)
            {ControllerContext=new ControllerContext{HttpContext=http}};
        var result=await controller.Obtener(4,7,default);
        if(habilitada)Assert.IsType<OkObjectResult>(result);
        else Assert.Equal(503,Assert.IsType<ObjectResult>(result).StatusCode);
        gallery.Verify(x=>x.ObtenerAsync(It.IsAny<StorageTenantContext>(),It.IsAny<RegistroGaleriaClave>(),It.IsAny<CancellationToken>()),habilitada?Times.Once():Times.Never());
    }
    [Theory]
    [InlineData(nameof(CajaRegistroGaleriaController.Obtener),AccionPermiso.Ver)]
    [InlineData(nameof(CajaRegistroGaleriaController.Descargar),AccionPermiso.Ver)]
    [InlineData(nameof(CajaRegistroGaleriaController.Guardar),AccionPermiso.Actualizar)]
    public async Task CajaGate_DeniegaSinPermisoYNoEjecutaAccion(string method,AccionPermiso accion)
    {
        var permissions=new Mock<IPermisoService>();
        permissions.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.Caja,accion)).ThrowsAsync(new ForbiddenAccessException("fixture"));
        using var services=new ServiceCollection().AddSingleton(permissions.Object).BuildServiceProvider();
        var http=new DefaultHttpContext{RequestServices=services};
        http.Request.Headers["X-Empresa-Id"]="7";http.Request.Method=accion==AccionPermiso.Ver?"GET":"PUT";
        var route=new RouteData();route.Values["empresaId"]="7";
        var action=new ActionContext(http,route,new ActionDescriptor());
        var executing=new ActionExecutingContext(action,new List<IFilterMetadata>(),new Dictionary<string,object?>(),new object());
        var filter=typeof(CajaRegistroGaleriaController).GetMethod(method)!.GetCustomAttribute<RequierePermisoAttribute>()!;
        Assert.True(filter.VincularEmpresaRuta);
        bool llamado=false;
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>filter.OnActionExecutionAsync(executing,()=>{llamado=true;return Task.FromResult(new ActionExecutedContext(action,new List<IFilterMetadata>(),new object()));}));
        Assert.False(llamado);
        Assert.False(http.Items.ContainsKey("SOLQARYN_AUTHORIZED_EMPRESA_ID"));
        permissions.Verify(x=>x.VerificarPermisoAsync(7,ModuloSistema.Caja,accion),Times.Once);
    }

    [Theory]
    [InlineData(TipoRegistroGaleria.Almacen)]
    [InlineData(TipoRegistroGaleria.UbicacionAlmacen)]
    [InlineData(TipoRegistroGaleria.Proveedor)]
    public async Task GaleriasHistoricas_UsanMismaAutoridadR2QACompartida(TipoRegistroGaleria tipo)
    {
        var scope=new Mock<IUsuarioScopeService>();scope.Setup(x=>x.ObtenerActualAsync(7,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(2,7,1,"QA",false));
        var gallery=new Mock<IRegistroGaleriaService>();
        gallery.Setup(x=>x.ObtenerAsync(It.Is<StorageTenantContext>(t=>t.EmpresaId==7),new RegistroGaleriaClave(tipo,4),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegistroGaleriaDto("",Array.Empty<RegistroImagenDto>(),0));
        using var services=new ServiceCollection().AddSingleton(gallery.Object).BuildServiceProvider();
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(Shared()).Build();
        var http=new DefaultHttpContext();http.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=7;
        var ctx=new ControllerContext{HttpContext=http};
        IActionResult result=tipo switch
        {
            TipoRegistroGaleria.Almacen=>await new AlmacenRegistroGaleriaController(cfg,scope.Object,services){ControllerContext=ctx}.Obtener(4,7,default),
            TipoRegistroGaleria.UbicacionAlmacen=>await new UbicacionAlmacenRegistroGaleriaController(cfg,scope.Object,services){ControllerContext=ctx}.Obtener(4,7,default),
            TipoRegistroGaleria.Proveedor=>await new ProveedorRegistroGaleriaController(cfg,scope.Object,services){ControllerContext=ctx}.Obtener(4,7,default),
            _=>throw new InvalidOperationException()
        };
        Assert.IsType<OkObjectResult>(result);
        gallery.Verify(x=>x.ObtenerAsync(It.IsAny<StorageTenantContext>(),new RegistroGaleriaClave(tipo,4),It.IsAny<CancellationToken>()),Times.Once);
    }
}
