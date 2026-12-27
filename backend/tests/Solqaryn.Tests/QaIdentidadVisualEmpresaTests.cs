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
    public void Redes_normalizadas_no_se_mezclan_con_tema_ni_otra_empresa()
    {
        var a=new ConfigEmpresa(1);var b=new ConfigEmpresa(2);
        IdentidadVisualEmpresaCodec.AplicarConfig(a,IdentidadVisualEmpresaCodec.Guardar(new(){
            TikTok="https://www.tiktok.com/@qa-a", SitioWeb="https://qa-a.example/",
            Facebook="https://www.facebook.com/qa-a",
            Tema=new TemaVisualDto{ColorPrimario="#123456"}
        }));
        IdentidadVisualEmpresaCodec.AplicarConfig(b,IdentidadVisualEmpresaCodec.Guardar(new(){
            TikTok="https://www.tiktok.com/@qa-b", SitioWeb="https://qa-b.example/", Instagram="https://www.instagram.com/qa-b"
        }));
        Assert.Equal("https://www.tiktok.com/@qa-a",a.TikTok);
        Assert.Equal("https://www.tiktok.com/@qa-b",b.TikTok);
        Assert.Equal("https://qa-a.example/",IdentidadVisualEmpresaCodec.LeerConfig(a)!.SitioWeb);
        Assert.Equal("https://qa-b.example/",IdentidadVisualEmpresaCodec.LeerConfig(b)!.SitioWeb);
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.SitioWebSeguro("javascript:alert(1)"));
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.SitioWebSeguro("https://user:password@qa-a.example/"));
        Assert.DoesNotContain("TikTok",a.IdentidadVisualJson!);
        Assert.Equal("#123456",IdentidadVisualEmpresaCodec.LeerConfig(a)!.Tema!.ColorPrimario);
        Assert.Null(IdentidadVisualEmpresaCodec.LeerConfig(a)!.Instagram);
        Assert.Null(IdentidadVisualEmpresaCodec.LeerConfig(b)!.Facebook);
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.TikTokSeguro("https://tiktok.com.evil.invalid/qa"));
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.TikTokSeguro("javascript:alert(1)"));
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.TikTokSeguro("http://tiktok.com/qa"));
    }

    [Fact]
    public void Pie_publico_aislado_y_validado_sin_alterar_las_redes()
    {
        var a = new ConfigEmpresa(1); var b = new ConfigEmpresa(2);
        IdentidadVisualEmpresaCodec.AplicarConfig(a, IdentidadVisualEmpresaCodec.Guardar(new() {
            PiePaginaActivo=true, PiePaginaTexto="Empresa A QA", MostrarCopyright=false,
            Copyright="© A", UsarAnioAutomaticoCopyright=true, Facebook="https://www.facebook.com/qa-a",
            Tema=new TemaVisualDto{ColorPrimario="#123456"}
        }));
        IdentidadVisualEmpresaCodec.AplicarConfig(b, IdentidadVisualEmpresaCodec.Guardar(new() {
            PiePaginaActivo=false, PiePaginaTexto="Empresa B QA", MostrarCopyright=true
        }));
        var va=IdentidadVisualEmpresaCodec.LeerConfig(a)!; var vb=IdentidadVisualEmpresaCodec.LeerConfig(b)!;
        Assert.True(va.PiePaginaActivo); Assert.False(vb.PiePaginaActivo);
        Assert.Equal("Empresa A QA",va.PiePaginaTexto); Assert.Equal("Empresa B QA",vb.PiePaginaTexto);
        Assert.False(va.MostrarCopyright); Assert.True(vb.MostrarCopyright);
        Assert.Equal("#123456", va.Tema!.ColorPrimario); Assert.Null(vb.Tema);
        Assert.Equal("https://www.facebook.com/qa-a",va.Facebook); Assert.Null(vb.Facebook);
        Assert.Throws<BusinessRuleException>(()=>IdentidadVisualEmpresaCodec.Guardar(new(){PiePaginaTexto=new string('x',501)}));
    }

    [Fact]
    public async Task Guardar_tarjeta_global_no_escribe_campos_ajenos_y_rechaza_revision_vencida()
    {
        var registro = new EmpresaConfiguracion
        {
            Id=1, NombreComercial="SOLQARYN", Correo="qa@example.invalid", Moneda="HNL",
            TikTok="https://www.tiktok.com/@qa-inicial", FechaActualizacion=new DateTime(2026,12,24,0,0,0,DateTimeKind.Utc)
        };
        var repo = new Mock<IEmpresaConfiguracionRepository>();
        repo.Setup(x=>x.GetActivaAsync()).ReturnsAsync(registro);
        repo.Setup(x=>x.SaveChangesAsync()).ReturnsAsync(true);
        var servicio = new EmpresaConfiguracionService(repo.Object,Mock.Of<IImageStorageService>(),Mock.Of<IAuditoriaService>());
        var anterior = await servicio.GetActivaAsync();
        var guardado = await servicio.UpdateAsync(new()
        {
            Seccion="redes",Revision=anterior.Revision,NombreComercial="NO DEBE CAMBIAR",Correo="otro@example.invalid",
            Moneda="USD",TikTok="https://www.tiktok.com/@qa-nuevo",Facebook="https://www.facebook.com/qa-global"
        });
        Assert.Equal("SOLQARYN",guardado.NombreComercial);
        Assert.Equal("qa@example.invalid",guardado.Correo);
        Assert.Equal("HNL",guardado.Moneda);
        Assert.Equal("https://www.tiktok.com/@qa-nuevo",guardado.TikTok);
        Assert.NotEqual(anterior.Revision,guardado.Revision);
        await Assert.ThrowsAsync<ConflictException>(()=>servicio.UpdateAsync(new(){Seccion="redes",Revision=anterior.Revision,TikTok="https://www.tiktok.com/@qa-obsoleto"}));
        Assert.Equal("https://www.tiktok.com/@qa-nuevo",registro.TikTok);
        await Assert.ThrowsAsync<BusinessRuleException>(()=>servicio.UpdateAsync(new(){Seccion="redes",Revision=guardado.Revision,Facebook="javascript:alert(1)"}));
        await Assert.ThrowsAsync<BusinessRuleException>(()=>servicio.UpdateAsync(new(){Seccion="contacto",Revision=guardado.Revision,SitioWeb="http://qa.example/"}));
        repo.Verify(x=>x.SaveChangesAsync(),Times.Once);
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
            // Fixture fisico de la version QA inmediatamente anterior a las dos migraciones.
            // La prueba historica de identidad de 2026-12-22 ya fue certificada; este caso
            // demuestra que las nuevas migraciones preservan sus datos sin intentar un Down
            // destructivo de respaldos. Solo la base descartable creada por este test.
            var nombreBase = db.Database.GetDbConnection().Database;
            Assert.StartsWith("test_qa_identidad_",nombreBase);
            var a = new Empresa("Empresa A QA identidad");
            var b = new Empresa("Empresa B QA identidad");
            db.AddRange(a, b);
            await db.SaveChangesAsync();
            db.AddRange(new ConfigEmpresa(a.Id) { Moneda = "HNL", Version = 2,
                IdentidadVisualJson=IdentidadVisualEmpresaCodec.Guardar(new() {
                    Facebook="https://www.facebook.com/qa-a", TikTok="https://www.tiktok.com/@qa-a",
                    SitioWeb="https://qa-a.example/",Tema=new TemaVisualDto {ColorPrimario="#112233"}}) },
                new ConfigEmpresa(b.Id) { Moneda = "USD", Version = 3,
                IdentidadVisualJson=IdentidadVisualEmpresaCodec.Guardar(new() {
                    Instagram="https://www.instagram.com/qa-b/",Tema=new TemaVisualDto {ColorPrimario="#445566"}}) });
            await db.SaveChangesAsync();
            db.ChangeTracker.Clear();
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT (SELECT COUNT(*) FROM AgendasRespaldoEmpresa)+(SELECT COUNT(*) FROM TrabajosRespaldoEmpresa)+(SELECT COUNT(*) FROM TiendasPublicadas)+(SELECT COUNT(*) FROM EmpresaConfiguraciones) AS Value").SingleAsync());
            Assert.Equal(0L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ConfigEmpresas WHERE Facebook IS NOT NULL OR Instagram IS NOT NULL OR WhatsApp IS NOT NULL OR TikTok IS NOT NULL OR SitioWeb IS NOT NULL").SingleAsync());
            await db.Database.ExecuteSqlRawAsync("DROP TABLE TrabajosRespaldoEmpresa");
            await db.Database.ExecuteSqlRawAsync("DROP TABLE AgendasRespaldoEmpresa");
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE TiendasPublicadas DROP COLUMN SlugAutorizado,DROP COLUMN SubdominioAutorizado,DROP COLUMN DominioPropioAutorizado,DROP COLUMN SlugHabilitado,DROP COLUMN DominioPropioHabilitado,DROP COLUMN SlugPrivadoHabilitado,DROP COLUMN SubdominioPrivadoHabilitado,DROP COLUMN DominioPropioPrivadoHabilitado,DROP COLUMN DominioProveedorVerificado,DROP COLUMN DominioProveedorPreparado,DROP COLUMN DominioDnsAcreditadoHastaUtc");
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE ConfigEmpresas DROP COLUMN Facebook,DROP COLUMN Instagram,DROP COLUMN WhatsApp,DROP COLUMN TikTok,DROP COLUMN SitioWeb");
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE EmpresaConfiguraciones DROP COLUMN TikTok");
            await db.Database.ExecuteSqlRawAsync("ALTER TABLE Empresas DROP COLUMN RazonSocial,DROP COLUMN CorreoContacto");
            await db.Database.ExecuteSqlRawAsync("DELETE FROM __EFMigrationsHistory WHERE MigrationId IN ('20261225200000_QaModalidadesRedesEmpresa','20261225202000_QaRespaldoEmpresa')");
            Assert.Equal(new[]{"20261225200000_QaModalidadesRedesEmpresa","20261225202000_QaRespaldoEmpresa"},(await db.Database.GetPendingMigrationsAsync()).ToArray());
            await db.Database.MigrateAsync();
            Assert.Empty(await db.Database.GetPendingMigrationsAsync());
            var repository = new EmpresaConfiguracionRepository(db);
            var configA = (await repository.GetTenantAsync(a.Id))!;
            var configB = (await repository.GetTenantAsync(b.Id))!;
            Assert.Equal("HNL", configA.Moneda);
            Assert.Equal("USD", configB.Moneda);
            Assert.Equal(2L, configA.Version);
            Assert.Equal(3L, configB.Version);
            Assert.Equal("https://www.facebook.com/qa-a",configA.Facebook);
            Assert.Equal("https://www.tiktok.com/@qa-a",configA.TikTok);
            Assert.Equal("https://qa-a.example/",configA.SitioWeb);
            Assert.Equal("https://www.instagram.com/qa-b/",configB.Instagram);
            Assert.Null(configA.Instagram);
            Assert.Null(configB.Facebook);
            Assert.Null(configB.TikTok);
            Assert.Null(configB.SitioWeb);
            Assert.Equal("#112233", IdentidadVisualEmpresaCodec.Leer(configA.IdentidadVisualJson)!.Tema!.ColorPrimario);
            Assert.Equal("#445566", IdentidadVisualEmpresaCodec.Leer(configB.IdentidadVisualJson)!.Tema!.ColorPrimario);
            Assert.DoesNotContain("TikTok",configA.IdentidadVisualJson!);
        }
        finally
        {
            await using var cleanup = new AppDbContext(options);
            await cleanup.Database.EnsureDeletedAsync();
        }
    }
}
