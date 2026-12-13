using Solqaryn.API.Controllers;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Mvc;
using Xunit;

namespace Solqaryn.Tests;

public class M9CargaMasivaProfesionalTests
{
    [Fact]
    public void Configuracion_M9_ExponeVersionLoteVistaPreviaYEtapas()
    {
        var dto = new CargaMasivaConfiguracionDto();

        Assert.Equal("M9.1", dto.VersionPlantillaActual);
        Assert.Equal(250, dto.TamanoLoteProcesamiento);
        Assert.Equal(200, dto.MaximoFilasVistaPrevia);
        Assert.Equal(new[] { "Carga", "Lectura", "Validacion", "VistaPrevia", "Confirmacion" }, dto.EtapasProceso);
    }

    [Fact]
    public void TipoCarga_ConservaVersionDePlantillaExplicita()
    {
        var dto = new CargaMasivaTipoDto();

        Assert.Equal("M9.1", dto.VersionPlantilla);
    }

    [Fact]
    public void Progreso_ExponeCorrectosErroresOmitidosYEtapas()
    {
        var dto = new CargaMasivaProgresoDto
        {
            TotalFilas = 10,
            FilasCorrectas = 7,
            FilasConError = 2,
            FilasOmitidas = 1,
            Etapas =
            [
                new CargaMasivaEtapaDto { Codigo = "Carga", Estado = "Completada", Porcentaje = 100 },
                new CargaMasivaEtapaDto { Codigo = "Validacion", Estado = "Completada", Porcentaje = 100 }
            ]
        };

        Assert.Equal(dto.TotalFilas, dto.FilasCorrectas + dto.FilasConError + dto.FilasOmitidas);
        Assert.All(dto.Etapas, etapa => Assert.InRange(etapa.Porcentaje, 0, 100));
    }

    [Fact]
    public void Controller_PublicaEndpointDeProgresoProtegidoPorIdEntero()
    {
        var metodo = typeof(CargasMasivasController).GetMethod(nameof(CargasMasivasController.Progreso));
        Assert.NotNull(metodo);

        var httpGet = metodo!.GetCustomAttributes(typeof(HttpGetAttribute), inherit: true)
            .Cast<HttpGetAttribute>()
            .Single();

        Assert.Equal("{id:int}/progreso", httpGet.Template);
    }

    [Fact]
    public void VariantesInventario_SigueSiendoTipoOficialDeCarga()
    {
        Assert.True(Enum.IsDefined(TipoCargaMasiva.VariantesInventario));
    }

    [Fact]
    public async Task ConfirmarAsync_DenegacionAntesDeAplicar_NoMarcaLaCarga()
    {
        var options = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString("N")).Options;
        await using var db = new AppDbContext(options);
        var carga = new CargaMasiva
        {
            Tipo = TipoCargaMasiva.Clientes, Estado = EstadoCargaMasiva.Validada,
            NombreArchivo = "fixture.csv", CreadoPorUsuarioId = 1
        };
        db.CargasMasivas.Add(carga);
        await db.SaveChangesAsync();
        var id = carga.Id;
        var uow = new Mock<IUnitOfWork>();
        uow.Setup(x => x.ExecuteInTransactionAsync(It.IsAny<Func<Task>>()))
            .ThrowsAsync(new ForbiddenAccessException("Denegado."));
        var actor = new Mock<ICurrentUserService>();
        actor.SetupGet(x => x.UsuarioId).Returns(2);
        actor.SetupGet(x => x.EsAdministrador).Returns(false);
        var service = new CargaMasivaService(db, uow.Object, actor.Object,
            Mock.Of<IAuditoriaService>(), Mock.Of<ILogger<CargaMasivaService>>(), Mock.Of<ITipoClientePredeterminadoResolver>());

        await Assert.ThrowsAsync<ForbiddenAccessException>(() => service.ConfirmarAsync(id));
        db.ChangeTracker.Clear();
        var persisted = await db.CargasMasivas.SingleAsync(x => x.Id == id);
        Assert.Equal(EstadoCargaMasiva.Validada, persisted.Estado);
        Assert.Null(persisted.ErrorGeneral);
        Assert.Null(persisted.ActualizadoPorUsuarioId);
    }

}
