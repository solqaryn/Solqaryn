using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public class TipoClienteServiceTests
{
    private readonly Mock<ITipoClienteRepository> _repoMock = new();
    private readonly Mock<ICurrentUserService> _currentUserMock = new();
    private readonly Mock<IAuditoriaService> _auditoriaMock = new();
    private readonly TipoClienteService _service;

    public TipoClienteServiceTests()
    {
        _currentUserMock.Setup(c => c.UsuarioId).Returns(1);
        _currentUserMock.Setup(c => c.NombreUsuario).Returns("admin");
        _service = new TipoClienteService(_repoMock.Object, _currentUserMock.Object, _auditoriaMock.Object, new FakeUnitOfWork());
    }

    [Fact]
    public async Task CreateAsync_Nombre_Duplicado_Lanza_Excepcion()
    {
        _repoMock.Setup(r => r.ExisteNombreNormalizadoAsync("VIP", null)).ReturnsAsync(true);

        var dto = new CreateTipoClienteDto { Nombre = "VIP", ColorHex = "#FF0000" };

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.CreateAsync(dto));
    }

    [Fact]
    public async Task CreateAsync_Genera_Codigo_Unico()
    {
        _repoMock.Setup(r => r.ExisteNombreNormalizadoAsync("MAYORISTA NUEVO", null)).ReturnsAsync(false);
        _repoMock.Setup(r => r.ExisteCodigoAsync("MAYORISTA_NUEVO", null)).ReturnsAsync(false);
        
        TipoCliente? creado = null;
        _repoMock.Setup(r => r.AddAsync(It.IsAny<TipoCliente>()))
            .Callback<TipoCliente>(t => creado = t)
            .Returns(Task.CompletedTask);
        _repoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);

        var dto = new CreateTipoClienteDto { Nombre = "Mayorista Nuevo", ColorHex = "#00FF00" };
        await _service.CreateAsync(dto);

        Assert.NotNull(creado);
        Assert.Equal("MAYORISTA_NUEVO", creado!.Codigo);
        Assert.False(creado.EsSistema);
        Assert.Equal("Mayorista Nuevo", creado.Nombre);
    }

    [Fact]
    public async Task UpdateAsync_Sin_Clasificar_Bloquea_Desactivar_O_Desmarcar_Predeterminado()
    {
        var tipo = new TipoCliente { Id = 2, Codigo = "SIN_CLASIFICAR", Nombre = "Sin clasificar", EsSistema = true, EsPredeterminado = true, Activo = true };
        _repoMock.Setup(r => r.GetByIdAsync(2)).ReturnsAsync(tipo);

        var dtoDesactivar = new UpdateTipoClienteDto { Nombre = "Sin clasificar", ColorHex = "#9E9E9E", Activo = false, EsPredeterminado = true };
        var dtoNoPredet = new UpdateTipoClienteDto { Nombre = "Sin clasificar", ColorHex = "#9E9E9E", Activo = true, EsPredeterminado = false };

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.UpdateAsync(2, dtoDesactivar));
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.UpdateAsync(2, dtoNoPredet));
    }

    [Fact]
    public async Task UpdateAsync_Sin_Clasificar_No_Predeterminado_Permite_Editar_Sin_Reasignar()
    {
        var tipo = new TipoCliente { Id = 2, Codigo = "SIN_CLASIFICAR", Nombre = "Sin clasificar", EsSistema = true, EsPredeterminado = false, Activo = true };
        _repoMock.Setup(r => r.GetByIdAsync(2)).ReturnsAsync(tipo);
        _repoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);
        var dto = new UpdateTipoClienteDto { Nombre = "Sin clasificar", Descripcion = "Editado", ColorHex = "#355C7D", Activo = true, EsPredeterminado = false };

        var resultado = await _service.UpdateAsync(2, dto);

        Assert.NotNull(resultado);
        Assert.True(resultado!.Activo);
        Assert.True(resultado.EsSistema);
        Assert.False(resultado.EsPredeterminado);
        Assert.Equal("Editado", resultado.Descripcion);
        _repoMock.Verify(r => r.UpdateDatos(tipo), Times.Once);
        _repoMock.Verify(r => r.SaveChangesAsync(), Times.Once);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task UpdateAsync_No_Puede_Cambiar_Estado_Con_Permiso_Editar(bool activo)
    {
        var tipo = new TipoCliente { Id = 9, Codigo = "QA_CUSTOM", Nombre = "Original", Activo = activo };
        _repoMock.Setup(r => r.GetByIdAsync(9)).ReturnsAsync(tipo);
        var dto = new UpdateTipoClienteDto { Nombre = "Editado", ColorHex = "#355C7D", Activo = !activo };

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => _service.UpdateAsync(9, dto));

        Assert.Contains("Activar o Desactivar", error.Message);
        Assert.Equal(activo, tipo.Activo);
        Assert.Equal("Original", tipo.Nombre);
        _repoMock.Verify(r => r.Update(It.IsAny<TipoCliente>()), Times.Never);
        _repoMock.Verify(r => r.UpdateDatos(It.IsAny<TipoCliente>()), Times.Never);
        _repoMock.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public async Task UpdateAsync_Permite_Editar_Datos_Sin_Modificar_Estado(bool activo)
    {
        var tipo = new TipoCliente { Id = 10, Codigo = "QA_CUSTOM", Nombre = "Original", Activo = activo };
        _repoMock.Setup(r => r.GetByIdAsync(10)).ReturnsAsync(tipo);
        _repoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);
        var dto = new UpdateTipoClienteDto { Nombre = "Editado", ColorHex = "#355C7D", Activo = activo };

        var resultado = await _service.UpdateAsync(10, dto);

        Assert.NotNull(resultado);
        Assert.Equal("Editado", resultado!.Nombre);
        Assert.Equal(activo, resultado.Activo);
        _repoMock.Verify(r => r.UpdateDatos(tipo), Times.Once);
        _repoMock.Verify(r => r.Update(It.IsAny<TipoCliente>()), Times.Never);
        _repoMock.Verify(r => r.SaveChangesAsync(), Times.Once);
    }

    [Theory]
    [InlineData(2, 91)]
    [InlineData(91, 2)]
    public async Task UpdateAsync_ReasignaPredeterminado_LiberaAntesDeAsignar(int destinoId, int anteriorId)
    {
        var destino = new TipoCliente { Id = destinoId, Codigo = "DESTINO", Nombre = "Destino", Activo = true };
        var anterior = new TipoCliente { Id = anteriorId, Codigo = "ANTERIOR", Nombre = "Anterior", Activo = true, EsPredeterminado = true };
        _repoMock.Setup(r => r.GetByIdAsync(destinoId)).ReturnsAsync(destino);
        _repoMock.Setup(r => r.GetAllAsync()).ReturnsAsync(new List<TipoCliente> { destino, anterior });
        var escrituras = new List<(bool Anterior, bool Destino, string Nombre)>();
        _repoMock.Setup(r => r.SaveChangesAsync()).Callback(() =>
            escrituras.Add((anterior.EsPredeterminado, destino.EsPredeterminado, destino.Nombre))).ReturnsAsync(true);

        var resultado = await _service.UpdateAsync(destinoId, new UpdateTipoClienteDto
        {
            Nombre = "Destino editado", ColorHex = "#355C7D", Activo = true, EsPredeterminado = true
        });

        Assert.NotNull(resultado);
        Assert.True(resultado!.EsPredeterminado);
        Assert.Equal(new[] { (false, false, "Destino"), (false, true, "Destino editado") }, escrituras.ToArray());
        _repoMock.Verify(r => r.SaveChangesAsync(), Times.Exactly(2));
    }

    [Fact]
    public async Task CreateAsync_ReasignaPredeterminado_LiberaAntesDeInsertar()
    {
        var anterior = new TipoCliente { Id = 2, Codigo = "SIN_CLASIFICAR", Nombre = "Sin clasificar", Activo = true, EsPredeterminado = true };
        _repoMock.Setup(r => r.GetAllAsync()).ReturnsAsync(new List<TipoCliente> { anterior });
        var etapas = new List<string>();
        TipoCliente? nuevo = null;
        _repoMock.Setup(r => r.AddAsync(It.IsAny<TipoCliente>())).Callback<TipoCliente>(t =>
        {
            Assert.False(anterior.EsPredeterminado);
            nuevo = t;
            etapas.Add("insertar");
        }).Returns(Task.CompletedTask);
        _repoMock.Setup(r => r.SaveChangesAsync()).Callback(() =>
        {
            Assert.False(anterior.EsPredeterminado);
            etapas.Add(nuevo is null ? "liberar" : "guardar");
        }).ReturnsAsync(true);

        var resultado = await _service.CreateAsync(new CreateTipoClienteDto
        {
            Nombre = "Nueva predeterminada", ColorHex = "#355C7D", Activo = true, EsPredeterminado = true
        });

        Assert.True(resultado.EsPredeterminado);
        Assert.Equal(new[] { "liberar", "insertar", "guardar" }, etapas.ToArray());
    }

    [Fact]
    public async Task UpdateAsync_LiberacionNoPersistida_NoActivaDestino()
    {
        var anterior = new TipoCliente { Id = 91, Nombre = "Anterior", Activo = true, EsPredeterminado = true };
        var destino = new TipoCliente { Id = 2, Nombre = "Destino", Activo = true };
        _repoMock.Setup(r => r.GetByIdAsync(2)).ReturnsAsync(destino);
        _repoMock.Setup(r => r.GetAllAsync()).ReturnsAsync(new List<TipoCliente> { anterior, destino });
        _repoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(false);

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.UpdateAsync(2, new UpdateTipoClienteDto
        {
            Nombre = "Destino editado", ColorHex = "#355C7D", Activo = true, EsPredeterminado = true
        }));

        Assert.False(destino.EsPredeterminado);
        Assert.Equal("Destino", destino.Nombre);
        _repoMock.Verify(r => r.UpdateDatos(destino), Times.Never);
        _repoMock.Verify(r => r.SaveChangesAsync(), Times.Once);
    }

    [Fact]
    public async Task DeleteAsync_Bloquea_Tipos_Sistema()
    {
        var tipo = new TipoCliente { Id = 3, Codigo = "VIP", Nombre = "VIP", EsSistema = true };
        _repoMock.Setup(r => r.GetByIdAsync(3)).ReturnsAsync(tipo);

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.DeleteAsync(3));
    }

    [Fact]
    public async Task DeleteAsync_Bloquea_Tipos_Con_Clientes_Asignados()
    {
        var tipo = new TipoCliente { Id = 4, Codigo = "MAYORISTA", Nombre = "Mayorista", EsSistema = false };
        _repoMock.Setup(r => r.GetByIdAsync(4)).ReturnsAsync(tipo);
        _repoMock.Setup(r => r.TieneClientesAsignadosAsync(4)).ReturnsAsync(true);

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.DeleteAsync(4));
    }

    [Fact]
    public async Task DeleteAsync_Aplica_Eliminacion_Logica_Si_Es_Valido()
    {
        var tipo = new TipoCliente { Id = 5, Codigo = "MAYORISTA", Nombre = "Mayorista", EsSistema = false, Activo = true };
        _repoMock.Setup(r => r.GetByIdAsync(5)).ReturnsAsync(tipo);
        _repoMock.Setup(r => r.TieneClientesAsignadosAsync(5)).ReturnsAsync(false);
        _repoMock.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);

        var resultado = await _service.DeleteAsync(5);

        Assert.True(resultado);
        Assert.True(tipo.Eliminado);
        Assert.False(tipo.Activo);
        Assert.NotNull(tipo.FechaEliminacion);
        Assert.Equal(1, tipo.EliminadoPorUsuarioId);
    }

    [Fact]
    public async Task CreateAsync_Predeterminado_Inactivo_Lanza_Excepcion()
    {
        var dto = new CreateTipoClienteDto
        {
            Nombre = "VIP",
            ColorHex = "#FF0000",
            Activo = false,
            EsPredeterminado = true
        };

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _service.CreateAsync(dto));
        Assert.Equal("El tipo de cliente predeterminado debe estar activo.", ex.Message);
    }

    [Fact]
    public async Task UpdateAsync_Predeterminado_Inactivo_Lanza_Excepcion()
    {
        var dto = new UpdateTipoClienteDto
        {
            Nombre = "VIP",
            ColorHex = "#FF0000",
            Activo = false,
            EsPredeterminado = true
        };

        var ex = await Assert.ThrowsAsync<BusinessRuleException>(() => _service.UpdateAsync(1, dto));
        Assert.Equal("El tipo de cliente predeterminado debe estar activo.", ex.Message);
    }
}
