using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Services;

/// <summary>Proyección de campañas publicadas; nunca asigna un precio, cupón o descuento.</summary>
public sealed class CampanaPublicaService(
    ICampanaPublicaRepository campanas,
    IProductoCatalogoPublicoRepository productos,
    ICatalogoPublicoService catalogo)
{
    public async Task<List<SeccionCampanaPublicaDto>> ObtenerAsync(int empresaId, CancellationToken ct = default, string? moneda = null)
    {
        ct.ThrowIfCancellationRequested();
        var utc=DateTime.UtcNow;
        var criterios = await campanas.ListarPublicasAsync(empresaId, utc, ct);
        ct.ThrowIfCancellationRequested();
        var secciones = criterios.Where(c => c.Limite is >= 1 and <= 50)
            .Select(c => (Criterio:c, Productos:new List<TiendaProductoResumenDto>(),
                Ids:c.Productos.ToHashSet(), Categorias:c.Categorias.ToHashSet(), Vistos:new HashSet<int>())).ToList();
        if (secciones.Count == 0) return new();
        foreach (var seccion in secciones.Where(x=>x.Criterio.Tipo==TipoSeccionVitrina.MasVendido))
        {
            var c=seccion.Criterio;
            if (!CampanaVitrinaPolicy.RankingValido(c.RankingDias,c.RankingCanal,c.RankingCriterio)) continue;
            var idsRanking=await campanas.ListarRankingAsync(empresaId,c,utc,moneda,ct);
            ct.ThrowIfCancellationRequested();
            foreach (var lote in idsRanking.Distinct().Chunk(50))
            {
                ct.ThrowIfCancellationRequested();
                var resumen=await catalogo.ObtenerResumenPorIdsAsync(lote,ct);
                ct.ThrowIfCancellationRequested();
                var porId=resumen.ToLookup(p=>p.Id);
                foreach(var id in lote)
                {
                    var producto=porId[id].FirstOrDefault();
                    if(producto is null || !producto.StockAutoritativoDisponible ||
                        producto.CantidadDisponible<=0 || producto.EstaAgotado) continue;
                    if(seccion.Vistos.Add(id))seccion.Productos.Add(producto);
                    if(seccion.Productos.Count>=c.Limite) break;
                }
                if(seccion.Productos.Count>=c.Limite)break;
            }
        }
        var normales=secciones.Where(x=>x.Criterio.Tipo!=TipoSeccionVitrina.MasVendido).ToList();
        if(normales.Count==0)return Proyectar();
        var ids = await productos.GetOrderedIdsAsync(new ProductoPagedRequest { Activo = true }, ct);
        ct.ThrowIfCancellationRequested();
        foreach (var lote in ids.Chunk(50))
        {
            ct.ThrowIfCancellationRequested();
            var resumen = await catalogo.ObtenerResumenPorIdsAsync(lote, ct);
            ct.ThrowIfCancellationRequested();
            foreach (var producto in resumen)
            {
                var tieneOferta = producto.OfertaActiva || producto.Modelos.Any(m => m.OfertaActiva);
                foreach (var seccion in normales)
                {
                    var c = seccion.Criterio;
                    if (seccion.Productos.Count >= c.Limite) continue;
                    var manual = c.Modo == ModoCampanaVitrina.Manual;
                    var coleccion = c.Tipo is TipoSeccionVitrina.Temporada or TipoSeccionVitrina.Liquidacion;
                    // Una selección automática de colección acota por las referencias configuradas
                    // si existen. Si quedaron inactivas, no debe ampliarse al catálogo completo.
                    var restringida = manual || (coleccion && (c.SeleccionConfigurada ||
                        seccion.Ids.Count > 0 || seccion.Categorias.Count > 0));
                    if (restringida && !seccion.Ids.Contains(producto.Id) &&
                        !(producto.CategoriaId.HasValue && seccion.Categorias.Contains(producto.CategoriaId.Value)))
                        continue;
                    if (coleccion)
                    {
                        // Temporada/liquidación son colecciones, no precios: sólo existencias operativas
                        // disponibles. Nunca inventar oferta por pertenecer a una colección.
                        if (!producto.StockAutoritativoDisponible || producto.CantidadDisponible <= 0 || producto.EstaAgotado)
                            continue;
                    }
                    else if ((!manual || c.Tipo != TipoSeccionVitrina.Promocion) && !tieneOferta) continue;
                    if (seccion.Vistos.Add(producto.Id)) seccion.Productos.Add(producto);
                }
            }
            if (normales.All(x => x.Productos.Count >= x.Criterio.Limite)) break;
        }
        return Proyectar();
        List<SeccionCampanaPublicaDto> Proyectar()
        {
            ct.ThrowIfCancellationRequested();
            return secciones.Where(x => x.Productos.Count > 0).Select(x => new SeccionCampanaPublicaDto(
                x.Criterio.Id, x.Criterio.Titulo, x.Criterio.Tipo.ToString(), x.Productos)).ToList();
        }
    }
}
