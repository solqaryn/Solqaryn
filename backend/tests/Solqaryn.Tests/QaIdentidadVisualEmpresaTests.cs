using Microsoft.AspNetCore.Mvc;
using Moq;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Interfaces;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaIdentidadVisualEmpresaTests
{
    [Fact]
    public async Task Lectura_global_sin_fila_devuelve_predeterminados_sin_persistir()
    {
        var repositorio = new Mock<ITemaVisualRepository>(MockBehavior.Strict);
        repositorio.Setup(x => x.GetAsync()).ReturnsAsync((TemaVisual?)null);
        var servicio = new TemaVisualService(repositorio.Object,
            new Mock<IAuditoriaService>(MockBehavior.Strict).Object,
            new Mock<ICurrentUserService>(MockBehavior.Strict).Object);
        var resultado = await servicio.GetAsync();
        Assert.Equal(new TemaVisual().ColorPrimario, resultado.ColorPrimario);
        repositorio.Verify(x => x.GetAsync(), Times.Once);
    }

    [Fact]
    public void Normaliza_redes_y_colores_cuando_son_publicos_y_validos()
    {
        var identidad = IdentidadVisualEmpresaCodec.Leer(IdentidadVisualEmpresaCodec.Guardar(new()
        {
            Facebook = "https://www.facebook.com/qa-empresa",
            Instagram = "https://www.instagram.com/qa-empresa/",
            WhatsApp = "+504 0000-0000",
            Tema = new TemaVisualDto { ColorPrimario = "#112233" }
        }))!;
        Assert.Equal("+50400000000", identidad.WhatsApp);
        var basePlataforma = new TemaVisualDto { ColorPrimario = "#FFFFFF", BarraSuperior = "#123456" };
        var tema = IdentidadVisualEmpresaCodec.CombinarTema(identidad.Tema, basePlataforma);
        Assert.Equal("#112233", tema.ColorPrimario);
        Assert.Equal("#123456", tema.BarraSuperior);
        Assert.Equal("#FFFFFF", basePlataforma.ColorPrimario);
    }

    [Fact]
    public void Rechaza_datos_no_validos_sin_convertirlos_en_configuracion()
    {
        Assert.Throws<BusinessRuleException>(() => IdentidadVisualEmpresaCodec.Guardar(new() { Facebook = "https://otro.invalid/qa" }));
        Assert.Throws<BusinessRuleException>(() => IdentidadVisualEmpresaCodec.Guardar(new() { WhatsApp = "97227403" }));
        Assert.Throws<BusinessRuleException>(() => IdentidadVisualEmpresaCodec.Guardar(new() { Tema = new TemaVisualDto { BarraSuperior = "rojo" } }));
    }

    [Fact]
    public async Task Tema_de_otra_empresa_se_rechaza_antes_de_leer_configuracion()
    {
        var alcance = new Mock<IUsuarioScopeService>();
        alcance.Setup(x => x.ObtenerActualAsync(2, It.IsAny<CancellationToken>()))
            .ReturnsAsync((UsuarioTenantScopeActual?)null);
        var config = new Mock<IEmpresaConfiguracionRepository>(MockBehavior.Strict);
        var tema = new Mock<ITemaVisualService>(MockBehavior.Strict);
        var endpoint = new TenantContextController(alcance.Object);
        Assert.IsType<ForbidResult>(await endpoint.ObtenerTema(2, config.Object, tema.Object, default));
        config.Verify(x => x.GetTenantAsync(It.IsAny<int>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact, Trait("Category","Integration")]
    public async Task Migracion_aditiva_preserva_empresas_y_sus_paletas_separadas()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_identidad_{Guid.NewGuid():N};User=root;Password=root;",
                mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using var db = new AppDbContext(options);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            const string anterior = "20261220154434_QaTesoreriaP5";
            const string actual = "20261222170500_QaIdentidadVisualEmpresa";
            var a = new Empresa("Empresa A QA identidad");
            var b = new Empresa("Empresa B QA identidad");
            db.AddRange(a, b);
            await db.SaveChangesAsync();
            db.AddRange(new ConfigEmpresa(a.Id) { Moneda = "HNL", Version = 2 },
                new ConfigEmpresa(b.Id) { Moneda = "USD", Version = 3 });
            await db.SaveChangesAsync();
            var migrator = db.GetService<IMigrator>();
            await migrator.MigrateAsync(anterior);
            await migrator.MigrateAsync(actual);
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
            db.ChangeTracker.Clear();
            var repository = new EmpresaConfiguracionRepository(db);
            var configA = (await repository.GetTenantAsync(a.Id))!;
            var configB = (await repository.GetTenantAsync(b.Id))!;
            Assert.Equal("HNL", configA.Moneda);
            Assert.Equal("USD", configB.Moneda);
            Assert.Equal(2L, configA.Version);
            Assert.Equal(3L, configB.Version);
            Assert.Null(configA.IdentidadVisualJson);
            Assert.Null(configB.IdentidadVisualJson);
            configA.IdentidadVisualJson = IdentidadVisualEmpresaCodec.Guardar(new() {
                Facebook = "https://www.facebook.com/qa-a",
                Tema = new TemaVisualDto { ColorPrimario = "#112233" }
            });
            configB.IdentidadVisualJson = IdentidadVisualEmpresaCodec.Guardar(new() {
                Instagram = "https://www.instagram.com/qa-b/",
                Tema = new TemaVisualDto { ColorPrimario = "#445566" }
            });
            configA.Version++;
            configB.Version++;
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            var marcaA = IdentidadVisualEmpresaCodec.Leer((await repository.GetTenantAsync(a.Id))!.IdentidadVisualJson)!;
            var marcaB = IdentidadVisualEmpresaCodec.Leer((await repository.GetTenantAsync(b.Id))!.IdentidadVisualJson)!;
            Assert.Equal("#112233", marcaA.Tema!.ColorPrimario);
            Assert.Equal("#445566", marcaB.Tema!.ColorPrimario);
            Assert.Null(marcaA.Instagram);
            Assert.Null(marcaB.Facebook);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
