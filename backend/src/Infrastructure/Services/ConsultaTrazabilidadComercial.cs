using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class ConsultaTrazabilidadComercial(AppDbContext db) : IConsultaTrazabilidadComercial
{
    public async Task<IReadOnlyList<PartidaComercialDto>?> ListarAsync(int varianteId, int almacenId,
        int? ubicacionId, int despuesDe, CancellationToken cancellationToken)
    {
        if (db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("La consulta trazable requiere una empresa autorizada.");
        if (!await db.Set<ProductoVariante>().AsNoTracking().AnyAsync(v => v.Id == varianteId &&
            EF.Property<int?>(v, "EmpresaId") == empresa && v.Activo && !v.Eliminado, cancellationToken))
            return null;

        // Todos los saldos del lote de lectura se calculan en una consulta. La selección
        // se vuelve a validar dentro de la transacción de reserva; esto no otorga stock.
        // La proyección explícita evita que el proveedor Oracle EF intente traducir
        // una colección correlacionada y mantiene stock e historial en una sola lectura.
        // Los reingresos aptos (9) y su anulación (10) cambian el físico vendible.
        // La cuarentena (11/12) se conserva fuera de este saldo.
        var partidas = await db.Database.SqlQuery<SaldoPartidaFila>($"""
            SELECT p.Id, p.RecepcionCompraDetalleId, p.LoteInventarioId, p.SerieInventarioId,
                   CAST(p.CantidadInicial + COALESCE(SUM(CASE
                       WHEN e.Etapa IN (5, 8, 9) THEN e.Cantidad
                       WHEN e.Etapa IN (4, 6, 7, 10) THEN -e.Cantidad ELSE 0 END), 0) AS SIGNED) AS Fisico,
                   CAST(COALESCE(SUM(CASE
                       WHEN e.Etapa = 2 THEN e.Cantidad
                       WHEN e.Etapa IN (3, 4) THEN -e.Cantidad ELSE 0 END), 0) AS SIGNED) AS Reservado
            FROM (
                SELECT Id, EmpresaId, RecepcionCompraDetalleId, LoteInventarioId, SerieInventarioId, CantidadInicial
                FROM PartidasTrazabilidadComercial
                WHERE EmpresaId = {empresa} AND ProductoVarianteId = {varianteId}
                    AND AlmacenId = {almacenId} AND UbicacionAlmacenId <=> {ubicacionId} AND Id > {despuesDe}
                ORDER BY Id LIMIT 100
            ) p
            LEFT JOIN TransicionesTrazabilidadComercial e
              ON e.EmpresaId = p.EmpresaId AND e.PartidaTrazabilidadComercialId = p.Id
            GROUP BY p.Id, p.RecepcionCompraDetalleId, p.LoteInventarioId, p.SerieInventarioId, p.CantidadInicial
            ORDER BY p.Id
            """).ToListAsync(cancellationToken);
        if (partidas.Any(p => p.Fisico < 0 || p.Reservado < 0 || p.Reservado > p.Fisico))
            throw new BusinessRuleException("Un saldo trazable no coincide con su historial.");
        return partidas.Select(p => new PartidaComercialDto(p.Id, p.RecepcionCompraDetalleId,
            p.LoteInventarioId, p.SerieInventarioId, checked((int)p.Fisico), checked((int)p.Reservado),
            checked((int)(p.Fisico - p.Reservado)))).ToArray();
    }

    public sealed class SaldoPartidaFila
    {
        public int Id { get; set; }
        public int RecepcionCompraDetalleId { get; set; }
        public int? LoteInventarioId { get; set; }
        public int? SerieInventarioId { get; set; }
        public long Fisico { get; set; }
        public long Reservado { get; set; }
    }
}
