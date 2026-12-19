using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Resuelve el destino explícito dentro de la empresa de la operación.
/// Sólo se permite abrir una clave de stock nueva para el primer depósito en
/// una Cuarentena ya existente y autorizada. No abre almacenes ni ubicaciones.</summary>
public sealed class DevolucionClientePosicionReingreso(AppDbContext db)
{
    public sealed record Destino(InventarioDemandaExistencia Demanda, bool Cuarentena);

    public async Task<Destino> ResolverAsync(MovimientoInventario salida,
        DisposicionLineaDevolucionClienteDto linea)
    {
        var empresa = Empresa();
        if (salida.ProductoVarianteId is not > 0 || salida.AlmacenId is not > 0 ||
            !Enum.IsDefined(linea.Disposicion) || linea.Cantidad <= 0)
            throw new BusinessRuleException("La salida o la disposición no identifican una posición física válida.");

        var cuarentena = linea.Disposicion == DisposicionFisicaDevolucionCliente.Cuarentena;
        int? almacenId = cuarentena ? linea.AlmacenCuarentenaId : salida.AlmacenId;
        int? ubicacionId = cuarentena ? linea.UbicacionCuarentenaId : salida.UbicacionAlmacenId;
        if (almacenId is not > 0 || ubicacionId is <= 0 ||
            (!cuarentena && (linea.AlmacenCuarentenaId.HasValue || linea.UbicacionCuarentenaId.HasValue)))
            throw new BusinessRuleException("La disposición debe indicar el destino correcto y explícito.");

        var almacen = await db.Set<Almacen>().AsNoTracking().Include(a => a.Sucursal)
            .SingleOrDefaultAsync(a => a.Id == almacenId && a.Sucursal.EmpresaId == empresa)
            ?? throw new BusinessRuleException("El almacén no pertenece a la empresa autorizada.");
        UbicacionAlmacen? ubicacion = null;
        if (ubicacionId is int id)
            ubicacion = await db.Set<UbicacionAlmacen>().AsNoTracking()
                .SingleOrDefaultAsync(u => u.Id == id && u.AlmacenId == almacen.Id)
                ?? throw new BusinessRuleException("La ubicación no pertenece al almacén autorizado.");

        var llave = DevolucionClienteDestinoFisico.Resolver(empresa,
            new(salida.ProductoVarianteId.Value, salida.AlmacenId.Value, salida.UbicacionAlmacenId),
            cuarentena, almacen, ubicacion);

        return new(new(salida.ProductoId, llave.VarianteId, llave.AlmacenId, llave.UbicacionId,
            linea.Cantidad), cuarentena);
    }

    public async Task PrepararClavesCuarentenaAsync(IEnumerable<Destino> destinos)
    {
        var empresa = Empresa();
        var claves = destinos.Where(d => d.Cuarentena)
            .GroupBy(d => d.Demanda.Clave).Select(g => g.First().Demanda)
            .OrderBy(d => d.ProductoVarianteId).ThenBy(d => d.AlmacenId)
            .ThenBy(d => d.UbicacionAlmacenId).ToArray();
        // El lock de variante serializa la apertura de una posición que aún
        // no tiene una fila bloqueable; la clave única física es el respaldo.
        foreach (var varianteId in claves.Select(x => x.ProductoVarianteId).Distinct())
        {
            var variantes = await db.Set<ProductoVariante>().FromSqlInterpolated($"""
                SELECT v.* FROM ProductoVariantes v
                WHERE v.Id = {varianteId} AND v.EmpresaId = {empresa} FOR UPDATE
                """).IgnoreQueryFilters().AsTracking().ToListAsync();
            var variante = variantes.SingleOrDefault();
            if (variante is null || variante.Eliminado || !variante.Activo ||
                claves.Any(x => x.ProductoVarianteId == varianteId && x.ProductoId != variante.ProductoId))
                throw new BusinessRuleException("La variante no pertenece a la empresa de la devolución.");
        }

        foreach (var d in claves)
        {
            // No usar el filtro de vigencia para decidir si se crea la fila:
            // una posición histórica no se suplanta ni reactiva aquí.
            var filas = await db.Set<ExistenciaVariante>().FromSqlInterpolated($"""
                SELECT e.* FROM ExistenciasVariante e
                WHERE e.ProductoVarianteId = {d.ProductoVarianteId} AND e.AlmacenId = {d.AlmacenId}
                AND e.UbicacionAlmacenId <=> {d.UbicacionAlmacenId} AND e.EmpresaId = {empresa} FOR UPDATE
                """).IgnoreQueryFilters().AsTracking().ToListAsync();
            if (filas.Count > 0)
                continue;

            var nueva = new ExistenciaVariante { ProductoVarianteId = d.ProductoVarianteId,
                AlmacenId = d.AlmacenId, UbicacionAlmacenId = d.UbicacionAlmacenId };
            nueva.EstablecerStocks(0, 0, 0, 0, null);
            db.Set<ExistenciaVariante>().Add(nueva);
            db.Entry(nueva).Property<int?>("EmpresaId").CurrentValue = empresa;
        }
        await db.SaveChangesAsync();
    }

    private int Empresa()
    {
        if (db.Database.CurrentTransaction is null || db.AuthorizedEmpresaId is not int empresa || empresa <= 0)
            throw new ForbiddenAccessException("El destino de devolución requiere una empresa y transacción autorizadas.");
        return empresa;
    }
}
