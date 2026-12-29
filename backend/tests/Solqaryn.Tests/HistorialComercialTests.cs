using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;

public sealed class HistorialComercialTests
{
    [Theory]
    [InlineData("sucursales", ModuloSistema.Sucursales)]
    [InlineData("almacenes", ModuloSistema.Almacenes)]
    [InlineData("ubicaciones-almacen", ModuloSistema.UbicacionesAlmacen)]
    [InlineData("proveedores", ModuloSistema.Proveedores)]
    [InlineData("clientes", ModuloSistema.Clientes)]
    [InlineData("productos", ModuloSistema.Productos)]
    [InlineData("variantes", ModuloSistema.Productos)]
    [InlineData("categorias", ModuloSistema.Categorias)]
    [InlineData("cajas", ModuloSistema.Caja)]
    [InlineData("activos-fijos", ModuloSistema.ActivosFijos)]
    public void RegistroYFuentesSonCerrados(string tipo, ModuloSistema modulo)
    {
        Assert.Equal(modulo, HistorialComercialCatalogo.ModuloRegistro(tipo));
        var fuentes = HistorialComercialCatalogo.Fuentes(tipo);
        Assert.NotEmpty(fuentes);
        Assert.Equal(fuentes.Count, fuentes.Select(f => f.Codigo).Distinct().Count());
        Assert.Null(HistorialComercialCatalogo.ModuloRegistro("../usuarios"));
        Assert.Empty(HistorialComercialCatalogo.Fuentes("usuarios"));
    }

    [Fact]
    public async Task PermisoDeProveedorNoAutorizaFinanzasNiCompras()
    {
        var repo = new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        var permisos = new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(p => p.VerificarPermisoAsync(7, ModuloSistema.Proveedores, AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(p => p.VerificarPermisoAsync(7, ModuloSistema.Finanzas, AccionPermiso.Ver))
            .ThrowsAsync(new ForbiddenAccessException("Sin permiso."));
        var servicio = new HistorialComercialService(repo.Object, permisos.Object);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => servicio.ConsultarAsync(7, "proveedores", 1, "cuentas-por-pagar", 1, 20, null, null, default));
        repo.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CatalogoNoExponeFuentesSinPermiso()
    {
        var repo = new Mock<IHistorialComercialRepository>();
        var permisos = new Mock<IPermisoService>();
        permisos.Setup(p => p.VerificarPermisoAsync(7, ModuloSistema.Proveedores, AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(p => p.TienePermisoAsync(7, ModuloSistema.Compras, AccionPermiso.Ver)).ReturnsAsync(true);
        permisos.Setup(p => p.TienePermisoAsync(7, ModuloSistema.Finanzas, AccionPermiso.Ver)).ReturnsAsync(false);
        repo.Setup(r => r.ExisteAsync(7, "proveedores", 1, default)).ReturnsAsync(true);
        var resultado = await new HistorialComercialService(repo.Object, permisos.Object).CatalogoAsync(7, "proveedores", 1, default);
        Assert.NotNull(resultado);
        Assert.NotEmpty(resultado.Fuentes);
        Assert.All(resultado.Fuentes, f => Assert.Equal(ModuloSistema.Compras, f.Modulo));
    }

    [Fact]
    public void SqlFisicoExactoDelEnsayo()
    {
        var ddl = Solqaryn.Infrastructure.Persistence.QaHistorialCategoriaPhysicalContract.Sentencias();
        Assert.Equal(54,ddl.Count);
        var sql = string.Join(";\n",ddl)+";\nINSERT INTO __EFMigrationsHistory (MigrationId,ProductVersion) VALUES ('20261229155000_QaHistorialCategoria','10.0.12');\n";
        var sha=Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(sql))).ToLowerInvariant();
        Assert.Equal("9616aafa5b03caeb20ccaf5ea4587a5088127af1789151b90865d5feb63346b2",sha);
    }

    [Theory]
    [InlineData("categorias","compras","origen",true)]
    [InlineData("categorias","compras","no-determinable",true)]
    [InlineData("categorias","existencias","origen",false)]
    [InlineData("productos","compras","origen",false)]
    [InlineData("categorias","compras","desconocido",false)]
    public void ModoClasificacionCerrado(string tipo,string fuente,string modo,bool esperado) =>
        Assert.Equal(esperado,HistorialComercialCatalogo.ModoCategoriaValido(tipo,fuente,modo));

    [Fact]
    public async Task PaginacionInvalidaNoLlegaAlRepositorio()
    {
        var repo = new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        var permisos = new Mock<IPermisoService>();
        permisos.Setup(p => p.VerificarPermisoAsync(It.IsAny<int>(), It.IsAny<ModuloSistema>(), AccionPermiso.Ver)).Returns(Task.CompletedTask);
        var servicio = new HistorialComercialService(repo.Object, permisos.Object);
        await Assert.ThrowsAsync<BusinessRuleException>(() => servicio.ConsultarAsync(1, "almacenes", 1, "existencias", 0, 20, null, null, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => servicio.ConsultarAsync(1, "almacenes", 1, "existencias", 1, 101, null, null, default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => servicio.ConsultarAsync(1, "almacenes", 1, "existencias", 1, 20, new DateOnly(2026, 2, 1), new DateOnly(2026, 1, 1), default));
        repo.VerifyNoOtherCalls();
    }

    [Theory]
    [InlineData("ubicaciones-almacen","descendientes",true)]
    [InlineData("ubicaciones-almacen","exacto",true)]
    [InlineData("almacenes","descendientes",false)]
    [InlineData("categorias","descendientes",false)]
    [InlineData("ubicaciones-almacen","otro",false)]
    public void AlcanceUbicacionCerrado(string tipo,string alcance,bool esperado) =>
        Assert.Equal(esperado,HistorialComercialCatalogo.AlcanceUbicacionValido(tipo,alcance));

    [Fact]
    public async Task DescendientesExigenPermisoAlmacenAntesDeConsultar()
    {
        var repo=new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        var permisos=new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(p=>p.VerificarPermisoAsync(1,ModuloSistema.UbicacionesAlmacen,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(p=>p.VerificarPermisoAsync(1,ModuloSistema.MovimientosInventario,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(p=>p.VerificarPermisoAsync(1,ModuloSistema.Almacenes,AccionPermiso.Ver)).ThrowsAsync(new ForbiddenAccessException("Sin permiso"));
        var servicio=new HistorialComercialService(repo.Object,permisos.Object);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.ConsultarAsync(1,"ubicaciones-almacen",2,"movimientos",1,20,null,null,default,"actual","descendientes"));
        repo.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task CatalogoNoConcedeDescendientesSinPermisoDeAlmacen()
    {
        var repo=new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        repo.Setup(r=>r.ExisteAsync(1,"ubicaciones-almacen",2,default)).ReturnsAsync(true);
        var permisos=new Mock<IPermisoService>();
        permisos.Setup(p=>p.VerificarPermisoAsync(1,ModuloSistema.UbicacionesAlmacen,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(p=>p.TienePermisoAsync(1,ModuloSistema.MovimientosInventario,AccionPermiso.Ver)).ReturnsAsync(true);
        var catalogo=await new HistorialComercialService(repo.Object,permisos.Object).CatalogoAsync(1,"ubicaciones-almacen",2,default);
        Assert.NotNull(catalogo);
        Assert.False(catalogo.PuedeDescendientes);
        Assert.Contains(catalogo.Fuentes,x=>x.Codigo=="movimientos");
        permisos.Setup(p=>p.TienePermisoAsync(1,ModuloSistema.Almacenes,AccionPermiso.Ver)).ReturnsAsync(true);
        catalogo=await new HistorialComercialService(repo.Object,permisos.Object).CatalogoAsync(1,"ubicaciones-almacen",2,default);
        Assert.True(catalogo!.PuedeDescendientes);
    }

    [Fact]
    public async Task ActivoNoHeredaPermisosDeHistorialOFinanzas()
    {
        var repo=new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        repo.Setup(x=>x.ExisteAsync(7,"activos-fijos",9,default)).ReturnsAsync(true);
        var p=new Mock<IPermisoService>();
        p.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.ActivosFijos,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        p.Setup(x=>x.TienePermisoAsync(7,ModuloSistema.ActivosFijos,AccionPermiso.Ver)).ReturnsAsync(true);
        p.Setup(x=>x.TienePermisoAsync(7,ModuloSistema.Finanzas,AccionPermiso.Ver)).ReturnsAsync(true);
        var service=new HistorialComercialService(repo.Object,p.Object);
        var visible=await service.CatalogoAsync(7,"activos-fijos",9,default);
        Assert.NotNull(visible);Assert.Equal("evidencias-activo",Assert.Single(visible.Fuentes).Codigo);
        p.Setup(x=>x.TienePermisoAsync(7,ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial)).ReturnsAsync(true);
        visible=await service.CatalogoAsync(7,"activos-fijos",9,default);
        Assert.NotNull(visible);Assert.Equal(5,visible.Fuentes.Count);Assert.DoesNotContain(visible.Fuentes,x=>x.Codigo=="compra-activo");
        p.Setup(x=>x.TienePermisoAsync(7,ModuloSistema.Finanzas,AccionPermiso.Ver)).ReturnsAsync(false);
        visible=await service.CatalogoAsync(7,"activos-fijos",9,default);
        Assert.NotNull(visible);Assert.Equal(3,visible.Fuentes.Count);
    }

    [Theory]
    [InlineData("eventos-activo",ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial)]
    [InlineData("mantenimiento-activo",ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial)]
    [InlineData("asientos-activo",ModuloSistema.Finanzas,AccionPermiso.Ver)]
    [InlineData("eventos-contables-activo",ModuloSistema.Finanzas,AccionPermiso.Ver)]
    [InlineData("compra-activo",ModuloSistema.Compras,AccionPermiso.Ver)]
    public async Task DocumentoSinPermisoNoConsultaExistencia(string fuente,ModuloSistema modulo,AccionPermiso accion)
    {
        var repo=new Mock<IHistorialComercialRepository>(MockBehavior.Strict);
        var permisos=new Mock<IPermisoService>(MockBehavior.Strict);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,ModuloSistema.ActivosFijos,AccionPermiso.Ver)).Returns(Task.CompletedTask);
        permisos.Setup(x=>x.VerificarPermisoAsync(7,modulo,accion)).ThrowsAsync(new ForbiddenAccessException("Sin permiso."));
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>new HistorialComercialService(repo.Object,permisos.Object)
            .ConsultarAsync(7,"activos-fijos",9,fuente,1,20,null,null,default));
        repo.VerifyNoOtherCalls();
    }
}
