using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Lecturas de pantalla ligadas al documento y detalle autorizados; no
/// concede acceso al catálogo ni sustituye las validaciones del POST de confirmación.</summary>
public sealed class RecepcionTrazaPantalla(AppDbContext db, IRecepcionCompraRepository repo,
    Func<IRecepcionTrazabilidadComercial?>? resolver = null, IRecepcionTrazabilidadComercial? directa = null)
    : IRecepcionTrazaPantalla
{
    private bool Habilitada => (resolver is null ? directa : resolver()) is not null;

    public async Task ComplementarAsync(RecepcionCompraDto recepcion, CancellationToken cancellationToken = default)
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0) return;
        recepcion.TrazabilidadHabilitada = Habilitada;
        var ids = recepcion.Detalles.Where(d => d.ProductoVarianteId.HasValue)
            .Select(d => d.ProductoVarianteId!.Value).Distinct().ToList();
        if (ids.Count == 0) return;
        var variantes = await db.Set<ProductoVariante>().AsNoTracking().Where(v =>
            ids.Contains(v.Id) && EF.Property<int?>(v,"EmpresaId") == empresa)
            .ToDictionaryAsync(v => v.Id, cancellationToken);
        foreach (var d in recepcion.Detalles)
        {
            if (d.ProductoVarianteId is not int id) continue;
            if (!variantes.TryGetValue(id, out var variante))
            {
                // La falta de una proyección para una variante de borrador no equivale a sin trazabilidad.
                if (recepcion.Estado == EstadoRecepcionCompra.Borrador && d.CantidadAceptada > 0)
                    throw new BusinessRuleException("No se pudo verificar la variante de esta recepción.");
                continue;
            }
            d.ControlaLote = variante.ControlaLote;
            d.ControlaNumeroSerie = variante.ControlaNumeroSerie;
            d.ControlaFechaVencimiento = variante.ControlaFechaVencimiento;
        }

        if (recepcion.Estado == EstadoRecepcionCompra.Borrador || !recepcion.TrazabilidadHabilitada) return;
        var detalleIds = recepcion.Detalles.Select(d => d.Id).ToList();
        var filas = await (
            from p in db.PartidasTrazabilidadComercial.AsNoTracking()
            join d in db.Set<RecepcionCompraDetalle>().AsNoTracking() on p.RecepcionCompraDetalleId equals d.Id
            join l in db.Set<LoteInventario>().AsNoTracking() on p.LoteInventarioId equals (int?)l.Id into lotes
            from l in lotes.DefaultIfEmpty()
            join s in db.Set<SerieInventario>().AsNoTracking() on p.SerieInventarioId equals (int?)s.Id into series
            from s in series.DefaultIfEmpty()
            where p.EmpresaId == empresa && d.RecepcionCompraId == recepcion.Id && detalleIds.Contains(d.Id)
            orderby p.Id
            select new { d.Id, Partida = new RecepcionIdentificadorDto(p.LoteInventarioId, l != null ? l.Codigo : null,
                p.SerieInventarioId, s != null ? s.NumeroSerie : null, p.CantidadInicial) }
        ).ToListAsync(cancellationToken);
        var porDetalle = filas.ToLookup(x => x.Id);
        foreach (var d in recepcion.Detalles)
            d.Identificadores = porDetalle[d.Id].Select(x => x.Partida).ToArray();
    }

    public async Task<RecepcionIdentificadorDto?> BuscarAsync(int recepcionId, int detalleId, string tipo, string codigo,
        CancellationToken cancellationToken = default)
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0 || !Habilitada) return null;
        var q = codigo?.Trim().ToUpperInvariant();
        if (q is null || q.Length is < 1 or > 120 || tipo is not ("lote" or "serie"))
            throw new BusinessRuleException("Indica un código de lote o un número de serie válido.");
        var recepcion = await repo.GetByIdAsync(recepcionId);
        var detalle = recepcion?.Detalles.SingleOrDefault(d => d.Id == detalleId);
        if (recepcion?.Estado != EstadoRecepcionCompra.Borrador || detalle is not { CantidadAceptada: > 0, ProductoVarianteId: int varianteId })
            return null;
        var variante = await db.Set<ProductoVariante>().AsNoTracking().SingleOrDefaultAsync(v =>
            v.Id == varianteId && EF.Property<int?>(v,"EmpresaId") == empresa, cancellationToken);
        if (variante is null) return null;

        if (tipo == "lote")
        {
            if (!variante.ControlaLote || variante.ControlaNumeroSerie) return null;
            var lote = await db.Set<LoteInventario>().AsNoTracking().SingleOrDefaultAsync(l =>
                l.ProductoVarianteId == varianteId && l.Activo && l.Codigo == q, cancellationToken);
            return lote is null || lote.EstaVencido(DateTime.UtcNow) ? null :
                new(lote.Id, lote.Codigo, null, null, 1);
        }

        if (!variante.ControlaNumeroSerie) return null;
        var serie = await db.Set<SerieInventario>().AsNoTracking().SingleOrDefaultAsync(s =>
            s.ProductoVarianteId == varianteId && s.NumeroSerie == q && s.Estado == EstadoSerieInventario.Disponible,
            cancellationToken);
        if (serie is null || variante.ControlaLote != serie.LoteInventarioId.HasValue) return null;
        if (await db.PartidasTrazabilidadComercial.AnyAsync(p => p.EmpresaId == empresa && p.SerieInventarioId == serie.Id &&
            !db.TransicionesTrazabilidadComercial.Any(e => e.EmpresaId == empresa &&
                e.PartidaTrazabilidadComercialId == p.Id && e.Etapa == EtapaCustodiaComercial.AnulacionEntrada), cancellationToken))
            return null;
        if (serie.LoteInventarioId is not int loteId)
            return new(null, null, serie.Id, serie.NumeroSerie, 1);
        var vinculado = await db.Set<LoteInventario>().AsNoTracking().SingleOrDefaultAsync(l =>
            l.Id == loteId && l.ProductoVarianteId == varianteId && l.Activo, cancellationToken);
        return vinculado is null || vinculado.EstaVencido(DateTime.UtcNow) ? null :
            new(vinculado.Id, vinculado.Codigo, serie.Id, serie.NumeroSerie, 1);
    }
}
