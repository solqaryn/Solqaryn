using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>Únicamente identidad pública: no expone desafío DNS ni metadatos privados.</summary>
public sealed class TiendaDireccionLectura(AppDbContext db) : ITiendaDireccionLectura
{
    public Task<DireccionTiendaResuelta?> BuscarPublicadaAsync(
        ModalidadDireccionTienda modalidad, string clave, DateTime ahoraUtc, CancellationToken ct)
    {
        var publicadas = from tienda in db.Set<TiendaPublicacion>().AsNoTracking()
                         join empresa in db.Set<Empresa>().AsNoTracking() on tienda.EmpresaId equals empresa.Id
                         where tienda.Publicada && empresa.Activa
                         select tienda;
        var coincidencias = modalidad switch
        {
            ModalidadDireccionTienda.Slug => publicadas.Where(t => t.Slug == clave),
            ModalidadDireccionTienda.Subdominio => publicadas.Where(t => t.Slug == clave && t.SubdominioHabilitado),
            ModalidadDireccionTienda.Dominio => publicadas.Where(t => t.DominioPropio == clave &&
                t.DominioVerificadoUtc.HasValue && t.DominioVerificadoUtc.Value <= ahoraUtc &&
                t.DominioValidoHastaUtc.HasValue && t.DominioValidoHastaUtc.Value > ahoraUtc),
            _ => publicadas.Where(_ => false)
        };
        return coincidencias.Select(t => new DireccionTiendaResuelta(t.EmpresaId, t.Slug, modalidad))
            .SingleOrDefaultAsync(ct);
    }
}
