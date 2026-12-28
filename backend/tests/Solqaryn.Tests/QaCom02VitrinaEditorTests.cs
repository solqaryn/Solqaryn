using Moq;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;
public sealed class QaCom02VitrinaEditorTests
{
    private readonly Mock<ICampanaVitrinaRepository> repo=new(MockBehavior.Strict);
    private readonly Mock<IUsuarioScopeService> scope=new(MockBehavior.Strict);
    private readonly Mock<IPermisoService> permisos=new(MockBehavior.Strict);
    private readonly Mock<IAuditoriaService> auditoria=new(MockBehavior.Strict);
    private readonly Mock<IInventarioPublicoService> stock=new(MockBehavior.Strict);
    private CampanaVitrinaService Servicio()=>new(repo.Object,scope.Object,permisos.Object,auditoria.Object,TimeProvider.System);
    private void Lector()
    {
        scope.Setup(x=>x.ObtenerActualAsync(7,It.IsAny<CancellationToken>())).ReturnsAsync(new UsuarioTenantScopeActual(1,7,9,"Sintético",false));
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.VitrinaComercial,AccionPermiso.Ver)).Returns(Task.CompletedTask);
    }

    [Fact] public async Task PaginaFiltraSinCambiarAutoridadNiPersistir()
    {
        Lector();
        var filas=Enumerable.Range(1,12).Select(i=>new CampanaVitrina{Id=i,EmpresaId=7,Titulo=i==12?"Otra":"QA "+i,Tipo=TipoSeccionVitrina.Oferta,Modo=ModoCampanaVitrina.Manual,Estado=EstadoCampanaVitrina.Borrador,Prioridad=i,Limite=10,Version=1}).ToArray();
        repo.Setup(x=>x.ListarAsync(7,It.IsAny<CancellationToken>())).ReturnsAsync(filas);
        var p=await Servicio().PaginaAsync(7,2,10,"qa");
        Assert.Equal(11,p.TotalCount);Assert.Equal(2,p.TotalPages);Assert.Equal(11,Assert.Single(p.Items).Id);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>Servicio().PaginaAsync(7,0,10,null));
        await Assert.ThrowsAsync<BusinessRuleException>(()=>Servicio().PaginaAsync(7,1,51,null));
        repo.Verify(x=>x.ListarAsync(7,It.IsAny<CancellationToken>()),Times.Once);
        auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task OpcionesSoloNombreEstadoYStockOperativoSinInventarDisponibilidad()
    {
        Lector();
        var filas=new List<ReferenciaCampanaVitrina>{new(1,"A",true,[11,12]),new(2,"B",true,[]),new(3,"C",true,[13])};
        repo.Setup(x=>x.BuscarReferenciasAsync(7,true,"",1,12,It.IsAny<CancellationToken>()))
            .ReturnsAsync(new PagedResult<ReferenciaCampanaVitrina>{Items=filas,Page=1,PageSize=12,TotalCount=3});
        repo.Setup(x=>x.LeerReferenciasAsync(7,true,It.IsAny<IReadOnlyList<int>>(),It.IsAny<CancellationToken>()))
            .ReturnsAsync(new ReferenciaCampanaVitrina[]{new(4,"Inactivo",false,[])});
        stock.Setup(x=>x.ObtenerPorVariantesAsync(It.Is<IEnumerable<int>>(v=>v.OrderBy(x=>x).SequenceEqual(new[]{11,12,13}))))
            .ReturnsAsync(new Dictionary<int,InventarioPublicoVarianteDto>{
                [11]=new(){CantidadDisponible=2,TieneFuenteAutoritativa=true},[12]=new(){CantidadDisponible=3,TieneFuenteAutoritativa=true},
                [13]=new(){CantidadDisponible=0,TieneFuenteAutoritativa=false}});
        var p=await Servicio().OpcionesAsync(7,"productos",1,12,null,[4],stock.Object);
        Assert.Equal(5,p.Pagina.Items[0].StockDisponible);Assert.Null(p.Pagina.Items[1].StockDisponible);
        Assert.Null(p.Pagina.Items[2].StockDisponible);Assert.False(Assert.Single(p.Seleccionadas).Activa);
        auditoria.VerifyNoOtherCalls();
    }
    [Fact] public async Task RechazaSeleccionDuplicadaClaseAjenaYPlataformaSinMembresia()
    {
        Lector();
        await Assert.ThrowsAsync<BusinessRuleException>(()=>Servicio().OpcionesAsync(7,"productos",1,12,null,[4,4],stock.Object));
        await Assert.ThrowsAsync<BusinessRuleException>(()=>Servicio().OpcionesAsync(7,"privado",1,12,null,[],stock.Object));
        scope.Setup(x=>x.ObtenerActualAsync(8,It.IsAny<CancellationToken>())).ReturnsAsync((UsuarioTenantScopeActual?)null);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().PaginaAsync(8,1,10,null));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>Servicio().OpcionesAsync(8,"productos",1,12,null,[],stock.Object));
        repo.VerifyNoOtherCalls();stock.VerifyNoOtherCalls();auditoria.VerifyNoOtherCalls();
    }
}
