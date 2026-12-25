using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class TiendaPublicacionTests
{
    [Theory]
    [InlineData(" API ")]
    [InlineData("admin")]
    [InlineData(" periodos-contables ")]
    [InlineData("slug-con-punto.com")]
    [InlineData("-borde")]
    [InlineData("ábc")]
    public void Slug_rechaza_reservados_e_invalidos(string slug) =>
        Assert.Throws<BusinessRuleException>(() => TiendaPublicacionService.NormalizarSlug(slug));

    [Theory]
    [InlineData("https://comercio.com")]
    [InlineData("comercio.com:443")]
    [InlineData("comercio.com/ruta")]
    [InlineData("127.0.0.1")]
    [InlineData("www.solqaryn.com")]
    [InlineData("qa.vercel.app")]
    [InlineData("tienda.internal")]
    public void Dominio_rechaza_destinos_invalidos_o_de_plataforma(string dominio) =>
        Assert.Throws<BusinessRuleException>(() => TiendaPublicacionService.NormalizarDominio(dominio));

    [Fact]
    public void Canoniza_antes_de_aplicar_unicidad()
    {
        Assert.Equal("mi-comercio", TiendaPublicacionService.NormalizarSlug(" MI-Comercio "));
        Assert.Equal("www.comercio.com", TiendaPublicacionService.NormalizarDominio(" WWW.Comercio.Com. "));
        Assert.Equal("xn--cafs-dpa.com", TiendaPublicacionService.NormalizarDominio("CAFÉS.com"));
    }

    [Fact]
    public async Task Estado_predeterminado_y_subdominio_respetan_contexto()
    {
        var s = new TiendaPublicacionService(new Store(), new Proof(), new Clock());
        var a = await s.LeerAsync(1, default);
        Assert.Equal("empresa-1", a.Slug);
        Assert.False(a.Publicada);
        Assert.Null(a.Version);
        await Assert.ThrowsAsync<BusinessRuleException>(() => s.GuardarAsync(2,
            new("empresa-1", false, false, null, "slug", null, true, false, true, false, false, true, false, false), default));
        await Assert.ThrowsAsync<BusinessRuleException>(() => s.GuardarAsync(1,
            new("comercio-a", true, false, null, "subdominio", null, true, false, true, false, false, true, false, false), default));
        var vigente = await s.GuardarAsync(1, new("comercio-a", true, true, null, "subdominio", null, true, false, true, true, false, true, true, false), default);
        Assert.True(vigente.Publicada);
        Assert.Equal("subdominio", vigente.Principal);
        Assert.False((await s.LeerAsync(2, default)).Publicada);
        await Assert.ThrowsAsync<ForbiddenAccessException>(() => s.LeerAsync(3, default));
    }

    [Fact]
    public async Task Dominio_requiere_evidencia_expira_y_reclamo_nuevo_no_hereda_verificacion()
    {
        var proof = new Proof();
        var clock = new Clock();
        var s = new TiendaPublicacionService(new Store(), proof, clock);
        var edit = new EditarPublicacionTienda("comercio-a", true, false, "tienda-uno.com", "slug", null, true, true, true, false, true, true, false, true);
        var pending = await s.GuardarAsync(1, edit, default);
        Assert.Equal("pendiente", pending.EstadoDominio);
        Assert.Equal("_solqaryn-verificacion.tienda-uno.com", pending.DesafioNombre);
        Assert.NotNull(pending.DesafioValor);
        await Assert.ThrowsAsync<BusinessRuleException>(() => s.GuardarAsync(1,
            edit with { Principal = "dominio", Version = pending.Version }, default));
        var fallido = await s.VerificarDominioAsync(1, pending.Version, default);
        Assert.Equal("pendiente", fallido.EstadoDominio);
        proof.Completo = true;
        var verified = await s.VerificarDominioAsync(1, fallido.Version, default);
        var principal = await s.GuardarAsync(1, edit with { Principal = "dominio", Version = verified.Version }, default);
        Assert.Equal("dominio", principal.Principal);
        await Assert.ThrowsAsync<ConflictException>(() => s.VerificarDominioAsync(1, verified.Version, default));
        clock.Utc = clock.Utc.AddDays(2);
        var vencida = await s.LeerAsync(1, default);
        Assert.Equal("pendiente", vencida.EstadoDominio);
        Assert.Equal("slug", vencida.Principal);
        var reemplazo = await s.GuardarAsync(1, edit with { DominioPropio = "tienda-dos.com", Version = principal.Version }, default);
        Assert.Equal("pendiente", reemplazo.EstadoDominio);
        Assert.NotEqual(pending.DesafioValor, reemplazo.DesafioValor);
        Assert.Null(reemplazo.DominioVerificadoUtc);
    }

    [Fact]
    public async Task No_permite_habilitar_modalidad_no_contratada_ni_fallback_no_autorizado()
    {
        var s = new TiendaPublicacionService(new Store(), new Proof { Completo=true }, new Clock());
        var edit = new EditarPublicacionTienda("comercio-a", false, false, "tienda-uno.com", "dominio", null,
            false, true, false, false, true, false, false, true);
        await Assert.ThrowsAsync<BusinessRuleException>(() => s.GuardarAsync(1, edit with { SlugHabilitado=true }, default));
        var pendiente=await s.GuardarAsync(1, edit, default);
        Assert.Equal("ninguna",pendiente.Principal);
        var verificado=await s.VerificarDominioAsync(1,pendiente.Version,default);
        var activo=await s.GuardarAsync(1,edit with { Publicada=true,Version=verificado.Version },default);
        Assert.Equal("dominio",activo.Principal);
        var tenant=await s.LeerTenantAsync(1,default);
        Assert.Equal("",tenant.Slug);
        Assert.Null(tenant.DesafioNombre);Assert.Null(tenant.DesafioValor);Assert.Null(tenant.Version);
        var deshabilitado=await s.GuardarAsync(1,edit with { DominioPropioHabilitado=false,Principal="ninguna",Version=activo.Version },default);
        Assert.Equal("tienda-uno.com",deshabilitado.DominioPropio);
        Assert.True(deshabilitado.DominioPropioAutorizado);Assert.False(deshabilitado.DominioPropioHabilitado);
        Assert.Equal(activo.DesafioValor,deshabilitado.DesafioValor);
        Assert.Equal("ninguna",deshabilitado.Principal);
    }

    private sealed class Proof : ITiendaDominioVerifier
    {
        public bool Completo { get; set; }
        public Task<bool> VerificarAsync(string dominio, string desafio, CancellationToken ct) => Task.FromResult(Completo);
    }

    private sealed class Clock : TimeProvider
    {
        public DateTimeOffset Utc { get; set; } = new(2026, 12, 23, 0, 0, 0, TimeSpan.Zero);
        public override DateTimeOffset GetUtcNow() => Utc;
    }

    private sealed class Store : ITiendaPublicacionStore
    {
        private readonly Dictionary<int, TiendaPublicacion> datos = [];
        public Task AutorizarMutacionAsync(int empresa,CancellationToken ct)=>Task.CompletedTask;
        public Task AuditarVinculacionAsync(int empresa,string estado,CancellationToken ct)=>Task.CompletedTask;
        public Task<bool> EmpresaActivaAsync(int empresa, CancellationToken ct) => Task.FromResult(empresa is 1 or 2);
        public Task<TiendaPublicacion?> LeerAsync(int empresa, CancellationToken ct) =>
            Task.FromResult(datos.TryGetValue(empresa, out var x) ? Copia(x) : null);
        public Task GuardarAsync(TiendaPublicacion x, string? version, CancellationToken ct)
        {
            if (datos.GetValueOrDefault(x.EmpresaId)?.Version != version) throw new ConflictException("conflicto");
            x.Version = Guid.NewGuid().ToString("N");
            datos[x.EmpresaId] = Copia(x);
            return Task.CompletedTask;
        }

        private static TiendaPublicacion Copia(TiendaPublicacion x) => new()
        {
            EmpresaId = x.EmpresaId, Slug = x.Slug, Publicada = x.Publicada, SubdominioHabilitado = x.SubdominioHabilitado,
            SlugAutorizado=x.SlugAutorizado, SubdominioAutorizado=x.SubdominioAutorizado, DominioPropioAutorizado=x.DominioPropioAutorizado, SlugHabilitado=x.SlugHabilitado, DominioPropioHabilitado=x.DominioPropioHabilitado,
            SlugPrivadoHabilitado=x.SlugPrivadoHabilitado, SubdominioPrivadoHabilitado=x.SubdominioPrivadoHabilitado, DominioPropioPrivadoHabilitado=x.DominioPropioPrivadoHabilitado,
            DominioPropio = x.DominioPropio, DominioProveedorVerificado=x.DominioProveedorVerificado, DominioProveedorPreparado=x.DominioProveedorPreparado, DominioDnsAcreditadoHastaUtc=x.DominioDnsAcreditadoHastaUtc, DesafioDns = x.DesafioDns, DominioVerificadoUtc = x.DominioVerificadoUtc,
            DominioValidoHastaUtc = x.DominioValidoHastaUtc, Principal = x.Principal, Version = x.Version
        };
    }
}
