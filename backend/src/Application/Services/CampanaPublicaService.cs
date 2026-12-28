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
    public async Task<List<SeccionCampanaPublicaDto>> ObtenerAsync(int empresaId, CancellationToken ct = default)
    {
        var criterios = await campanas.ListarPublicasAsync(empresaId, DateTime.UtcNow, ct);
        var secciones = criterios.Where(c => c.Limite is >= 1 and <= 50)
            .Select(c => (Criterio:c, Productos:new List<TiendaProductoResumenDto>(),
                Ids:c.Productos.ToHashSet(), Categorias:c.Categorias.ToHashSet())).ToList();
        if (secciones.Count == 0) return new();
        var ids = await productos.GetOrderedIdsAsync(new ProductoPagedRequest { Activo = true }, ct);
        foreach (var lote in ids.Chunk(50))
        {
            ct.ThrowIfCancellationRequested();
            var resumen = await catalogo.ObtenerResumenPorIdsAsync(lote, ct);
            foreach (var producto in resumen)
            {
                var tieneOferta = producto.OfertaActiva || producto.Modelos.Any(m => m.OfertaActiva);
                foreach (var seccion in secciones)
                {
                    var c = seccion.Criterio;
                    if (seccion.Productos.Count >= c.Limite) continue;
                    var manual = c.Modo == ModoCampanaVitrina.Manual;
                    if (manual && !seccion.Ids.Contains(producto.Id) &&
                        !(producto.CategoriaId.HasValue && seccion.Categorias.Contains(producto.CategoriaId.Value)))
                        continue;
                    // La promoción visual manual puede presentar precio normal.
                    // Ofertas/descuentos y selección automática requieren una rebaja ERP real.
                    if ((!manual || c.Tipo != TipoSeccionVitrina.Promocion) && !tieneOferta) continue;
                    seccion.Productos.Add(producto);
                }
            }
            if (secciones.All(x => x.Productos.Count >= x.Criterio.Limite)) break;
        }
        return secciones.Where(x => x.Productos.Count > 0).Select(x => new SeccionCampanaPublicaDto(
            x.Criterio.Id, x.Criterio.Titulo, x.Criterio.Tipo.ToString(), x.Productos)).ToList();
    }
}
