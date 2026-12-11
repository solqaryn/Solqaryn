using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Http;
using Moq;
using Xunit;

namespace Solqaryn.Tests;

public class PerfilServiceTests
{
    private readonly Mock<IUsuarioRepository> _usuarioRepository = new();
    private readonly Mock<ICurrentUserService> _currentUser = new();
    private readonly Mock<IAuditoriaService> _auditoria = new();
    private readonly Mock<IPerfilImagenStorageService> _imagenStorage = new();
    private readonly PerfilService _service;

    public PerfilServiceTests()
    {
        _currentUser.Setup(c => c.UsuarioId).Returns(25);
        _usuarioRepository.Setup(r => r.SaveChangesAsync()).ReturnsAsync(true);

        _service = new PerfilService(
            _usuarioRepository.Object,
            _currentUser.Object,
            _auditoria.Object,
            _imagenStorage.Object);
    }

    [Fact]
    public async Task GetPerfilAsync_Usa_Exclusivamente_El_Usuario_Autenticado()
    {
        var usuario = CrearUsuario();
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuario);

        var perfil = await _service.GetPerfilAsync();

        Assert.Equal(25, perfil.Id);
        Assert.Equal("javier", perfil.NombreUsuario);
        _usuarioRepository.Verify(r => r.GetByIdAsync(25), Times.Once);
        _usuarioRepository.Verify(r => r.GetByIdAsync(It.Is<int>(id => id != 25)), Times.Never);
    }

    [Fact]
    public async Task ActualizarPerfilAsync_Rechaza_Nombre_De_Usuario_Duplicado()
    {
        var usuarioActual = CrearUsuario();
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuarioActual);
        _usuarioRepository.Setup(r => r.GetByNombreUsuarioAsync("vendedor2"))
            .ReturnsAsync(new Usuario { Id = 40, NombreUsuario = "vendedor2", NombreCompleto = "Otro usuario" });

        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.ActualizarPerfilAsync(new ActualizarPerfilDto
        {
            NombreUsuario = "vendedor2",
            NombreCompleto = "Javier Mejía"
        }));

        _usuarioRepository.Verify(r => r.Update(It.IsAny<Usuario>()), Times.Never);
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task ActualizarPerfilAsync_Normaliza_Datos_Y_Actualiza_El_Usuario_Actual()
    {
        var usuario = CrearUsuario();
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuario);
        _usuarioRepository.Setup(r => r.GetByNombreUsuarioAsync("javier.mejia")).ReturnsAsync((Usuario?)null);

        var perfil = await _service.ActualizarPerfilAsync(new ActualizarPerfilDto
        {
            NombreUsuario = "  javier.mejia  ",
            NombreCompleto = "  Javier   Mejía  "
        });

        Assert.Equal("javier.mejia", perfil.NombreUsuario);
        Assert.Equal("Javier Mejía", perfil.NombreCompleto);
        Assert.Equal(25, usuario.ActualizadoPorUsuarioId);
        Assert.NotNull(usuario.FechaActualizacion);
        _usuarioRepository.Verify(r => r.Update(It.IsAny<Usuario>()), Times.Never);
    }

    [Fact]
    public async Task CambiarPasswordAsync_Rechaza_Contrasena_Debil()
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.CambiarPasswordAsync(new CambiarPasswordPropiaDto
        {
            PasswordActual = "ActualSegura#123",
            PasswordNueva = "debil"
        }));

        _usuarioRepository.Verify(r => r.GetByIdAsync(It.IsAny<int>()), Times.Never);
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task CambiarPasswordAsync_Valida_Actual_Y_Guarda_Hash_Nuevo()
    {
        var usuario = CrearUsuario();
        const string actual = "ActualSegura#123";
        const string nueva = "NuevaSegura#456";
        usuario.PasswordHash = BCrypt.Net.BCrypt.HashPassword(actual);
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuario);

        await _service.CambiarPasswordAsync(new CambiarPasswordPropiaDto
        {
            PasswordActual = actual,
            PasswordNueva = nueva
        });

        Assert.True(BCrypt.Net.BCrypt.Verify(nueva, usuario.PasswordHash));
        Assert.False(BCrypt.Net.BCrypt.Verify(actual, usuario.PasswordHash));
        Assert.Equal(25, usuario.ActualizadoPorUsuarioId);
        _usuarioRepository.Verify(r => r.Update(It.IsAny<Usuario>()), Times.Never);
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Once);
    }

    [Fact]
    public async Task GetPerfilAsync_IdentidadInconsistente_Rechazada()
    {
        var otro = CrearUsuario();
        otro.Id = 26;
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(otro);
        await Assert.ThrowsAsync<BusinessRuleException>(() => _service.GetPerfilAsync());
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task ActualizarPerfilAsync_SinCambios_NoEscribe()
    {
        var usuario = CrearUsuario();
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuario);
        var result = await _service.ActualizarPerfilAsync(new ActualizarPerfilDto
        {
            NombreUsuario = usuario.NombreUsuario, NombreCompleto = usuario.NombreCompleto
        });
        Assert.Equal(25, result.Id);
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task ActualizarPerfilAsync_SinConfirmacion_NoDevuelveExito()
    {
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(CrearUsuario());
        _usuarioRepository.Setup(r => r.SaveChangesAsync()).ReturnsAsync(false);
        await Assert.ThrowsAsync<ConflictException>(() => _service.ActualizarPerfilAsync(new ActualizarPerfilDto
        {
            NombreUsuario = "cuenta.modificada", NombreCompleto = "Cuenta de prueba"
        }));
        Assert.Empty(_auditoria.Invocations);
    }

    [Fact]
    public async Task CambiarPasswordAsync_SinConfirmacion_NoDevuelveExito()
    {
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(CrearUsuario());
        _usuarioRepository.Setup(r => r.SaveChangesAsync()).ReturnsAsync(false);
        await Assert.ThrowsAsync<ConflictException>(() => _service.CambiarPasswordAsync(new CambiarPasswordPropiaDto
        {
            PasswordActual = "ActualSegura#123", PasswordNueva = "NuevaSegura#456"
        }));
        Assert.Empty(_auditoria.Invocations);
    }

    [Fact]
    public async Task EliminarFotoAsync_SinConfirmacion_ConservaRecursoExterno()
    {
        var usuario = CrearUsuario();
        usuario.FotoPerfilUrl = "https://example.invalid/profile.webp";
        usuario.FotoPerfilPublicId = "profile-test";
        _usuarioRepository.Setup(r => r.GetByIdAsync(25)).ReturnsAsync(usuario);
        _usuarioRepository.Setup(r => r.SaveChangesAsync()).ReturnsAsync(false);
        await Assert.ThrowsAsync<ConflictException>(() => _service.EliminarFotoAsync());
        _imagenStorage.Verify(r => r.DeleteAsync(It.IsAny<string>()), Times.Never);
        Assert.Empty(_auditoria.Invocations);
    }

    [Fact]
    public async Task ActualizarPerfilAsync_NoSobrescribeCamposDeSeguridadConcurrentes()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new AppDbContext(options);
        db.Roles.AddRange(
            new Rol { Id = 11, Nombre = "Operador", NombreNormalizado = "OPERADOR" },
            new Rol { Id = 12, Nombre = "Consulta", NombreNormalizado = "CONSULTA" });
        var usuario = CrearUsuario();
        usuario.RolId = 11;
        db.Usuarios.Add(usuario);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var real = new UsuarioRepository(db);
        var repo = new Mock<IUsuarioRepository>();
        repo.Setup(r => r.GetByIdAsync(25)).Returns(() => real.GetByIdAsync(25));
        repo.Setup(r => r.GetByNombreUsuarioAsync("cuenta.qa")).Returns(() => real.GetByNombreUsuarioAsync("cuenta.qa"));
        repo.Setup(r => r.SaveChangesAsync()).Returns(async () =>
        {
            await using var concurrente = new AppDbContext(options);
            var vigente = await concurrente.Usuarios.SingleAsync(u => u.Id == 25);
            vigente.RolId = 12;
            vigente.Bloqueado = true;
            vigente.PasswordHash = "hash-externo-fixture";
            await concurrente.SaveChangesAsync();
            db.ChangeTracker.DetectChanges();
            var entry = db.Entry(await db.Usuarios.SingleAsync(u => u.Id == 25));
            Assert.True(entry.Property(u => u.NombreUsuario).IsModified);
            Assert.False(entry.Property(u => u.RolId).IsModified);
            Assert.False(entry.Property(u => u.Bloqueado).IsModified);
            Assert.False(entry.Property(u => u.PasswordHash).IsModified);
            return await real.SaveChangesAsync();
        });
        var service = new PerfilService(repo.Object, _currentUser.Object, _auditoria.Object, _imagenStorage.Object);
        await service.ActualizarPerfilAsync(new ActualizarPerfilDto
        {
            NombreUsuario = "cuenta.qa", NombreCompleto = "Cuenta QA"
        });
        await using var lectura = new AppDbContext(options);
        var persisted = await lectura.Usuarios.SingleAsync(u => u.Id == 25);
        Assert.Equal("cuenta.qa", persisted.NombreUsuario);
        Assert.Equal(12, persisted.RolId);
        Assert.True(persisted.Bloqueado);
        Assert.Equal("hash-externo-fixture", persisted.PasswordHash);
        repo.Verify(r => r.Update(It.IsAny<Usuario>()), Times.Never);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(ActualizarFotoPerfilDto.MaxBytes + 1)]
    public async Task ActualizarFotoAsync_TamanoInvalido_NoInvocaStorage(int bytes)
    {
        using var stream = new MemoryStream(new byte[bytes]);
        var foto = new FormFile(stream, 0, bytes, "foto", "foto.png");
        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            _service.ActualizarFotoAsync(new ActualizarFotoPerfilDto { Foto = foto }));
        Assert.Empty(_imagenStorage.Invocations);
        _usuarioRepository.Verify(r => r.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task Fotografia_AltaReemplazoYRetiro_ConfirmaPersistenciaAntesDeEliminar()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options;
        await using var db = new AppDbContext(options);
        db.Roles.Add(new Rol { Id = 11, Nombre = "Operador", NombreNormalizado = "OPERADOR" });
        var propio = CrearUsuario();
        propio.RolId = 11;
        var otro = CrearUsuario();
        otro.Id = 26;
        otro.RolId = 11;
        otro.NombreUsuario = "otra.cuenta.fixture";
        otro.FotoPerfilUrl = "https://example.invalid/foreign.png";
        otro.FotoPerfilPublicId = "foreign-fixture";
        db.Usuarios.AddRange(propio, otro);
        await db.SaveChangesAsync();
        db.ChangeTracker.Clear();
        var storage = new Mock<IPerfilImagenStorageService>(MockBehavior.Strict);
        const string first = "https://example.invalid/first.png", second = "https://example.invalid/second.png";
        storage.SetupSequence(s => s.UploadAsync(It.IsAny<IFormFile>()))
            .ReturnsAsync((first, "first-fixture")).ReturnsAsync((second, "second-fixture"));
        async Task AssertStored(string? url, string? publicId)
        {
            await using var read = new AppDbContext(options);
            var persisted = await read.Usuarios.AsNoTracking().SingleAsync(u => u.Id == 25);
            var foreign = await read.Usuarios.AsNoTracking().SingleAsync(u => u.Id == 26);
            Assert.Equal(url, persisted.FotoPerfilUrl);
            Assert.Equal(publicId, persisted.FotoPerfilPublicId);
            Assert.Equal("foreign-fixture", foreign.FotoPerfilPublicId);
            Assert.Equal("https://example.invalid/foreign.png", foreign.FotoPerfilUrl);
            Assert.Equal(11, persisted.RolId);
            Assert.Equal(25, persisted.ActualizadoPorUsuarioId);
        }
        storage.Setup(s => s.DeleteAsync("first-fixture")).Returns(() => AssertStored(second, "second-fixture"));
        storage.Setup(s => s.DeleteAsync("second-fixture")).Returns(() => AssertStored(null, null));
        var service = new PerfilService(new UsuarioRepository(db), _currentUser.Object, _auditoria.Object, storage.Object);
        using var stream = new MemoryStream(new byte[] { 1, 2, 3 });
        var photo = new FormFile(stream, 0, stream.Length, "foto", "fixture.png");
        var dto = new ActualizarFotoPerfilDto { Foto = photo };
        Assert.Equal(first, (await service.ActualizarFotoAsync(dto)).FotoPerfilUrl);
        await AssertStored(first, "first-fixture");
        Assert.Equal(second, (await service.ActualizarFotoAsync(dto)).FotoPerfilUrl);
        await AssertStored(second, "second-fixture");
        Assert.Null((await service.EliminarFotoAsync()).FotoPerfilUrl);
        await AssertStored(null, null);
        Assert.Null((await service.EliminarFotoAsync()).FotoPerfilUrl);
        storage.Verify(s => s.UploadAsync(It.IsAny<IFormFile>()), Times.Exactly(2));
        storage.Verify(s => s.DeleteAsync("first-fixture"), Times.Once);
        storage.Verify(s => s.DeleteAsync("second-fixture"), Times.Once);
        storage.VerifyNoOtherCalls();
    }

    private static Usuario CrearUsuario() => new()
    {
        Id = 25,
        NombreUsuario = "javier",
        NombreCompleto = "Javier Mejía",
        PasswordHash = BCrypt.Net.BCrypt.HashPassword("ActualSegura#123"),
        Activo = true,
        Bloqueado = false,
        Eliminado = false,
        FechaCreacion = DateTime.UtcNow.AddDays(-10)
    };
}
