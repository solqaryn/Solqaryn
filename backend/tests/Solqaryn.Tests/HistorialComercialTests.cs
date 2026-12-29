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
}
