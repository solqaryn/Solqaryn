using Solqaryn.Application.Services;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class TiendaDireccionResolverTests
{
    private sealed class Lectura : ITiendaDireccionLectura
    {
        public int Llamadas { get; private set; }
        public Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
            ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct)
        {
            Llamadas++;
            var empresa = (modalidad, clave) switch
            {
                (ModalidadDireccionTienda.Slug or ModalidadDireccionTienda.Subdominio, "empresa-uno") => 1,
                (ModalidadDireccionTienda.Dominio, "empresa-uno.example.org") => 1,
                (ModalidadDireccionTienda.Slug, "empresa-dos") => 2,
                _ => 0
            };
            return Task.FromResult<DireccionTiendaResuelta?>(empresa == 0 ? null :
                new(empresa, empresa == 1 ? "empresa-uno" : "empresa-dos", modalidad));
        }
    }

    [Theory]
    [InlineData(ModalidadDireccionTienda.Slug, "empresa-uno")]
    [InlineData(ModalidadDireccionTienda.Subdominio, "empresa-uno")]
    [InlineData(ModalidadDireccionTienda.Dominio, "empresa-uno.example.org")]
    public async Task LasTresDireccionesResuelvenElMismoTitular(ModalidadDireccionTienda modalidad, string clave)
    {
        var consulta = new Lectura();
        var r = await new TiendaDireccionResolver(consulta, TimeProvider.System)
            .ResolverAsync(modalidad, clave, default);
        Assert.NotNull(r);
        Assert.Equal(1, r.EmpresaId);
        Assert.Equal("empresa-uno", r.Slug);
        Assert.Equal(modalidad, r.Modalidad);
    }

    [Theory]
    [InlineData(ModalidadDireccionTienda.Slug, "api")]
    [InlineData(ModalidadDireccionTienda.Slug, "Empresa-uno")]
    [InlineData(ModalidadDireccionTienda.Slug, "empresa-uno/")]
    [InlineData(ModalidadDireccionTienda.Dominio, "https://empresa-uno.example.org")]
    [InlineData(ModalidadDireccionTienda.Dominio, "empresa.sin-verificar.vercel.app")]
    public async Task InvalidaNoConsultaElRegistro(ModalidadDireccionTienda modalidad, string clave)
    {
        var consulta = new Lectura();
        Assert.Null(await new TiendaDireccionResolver(consulta, TimeProvider.System)
            .ResolverAsync(modalidad, clave, default));
        Assert.Equal(0, consulta.Llamadas);
    }

    [Theory]
    [InlineData(ModalidadDireccionTienda.Subdominio, "empresa-dos")]
    [InlineData(ModalidadDireccionTienda.Dominio, "desconocido.example.org")]
    public async Task AusenciaNoAdoptaOtraEmpresa(ModalidadDireccionTienda modalidad, string clave)
    {
        var consulta = new Lectura();
        Assert.Null(await new TiendaDireccionResolver(consulta, TimeProvider.System)
            .ResolverAsync(modalidad, clave, default));
        Assert.Equal(1, consulta.Llamadas);
    }
}
