using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public class ProductoRepository : IProductoRepository
{
    private readonly AppDbContext _context;

    public ProductoRepository(AppDbContext context) => _context = context;

    private IQueryable<Producto> ConIncludes() =>
        _context.Productos
            .Include(p => p.Imagenes)
            .Include(p => p.Categoria)
            .Include(p => p.Variantes.Where(v => !v.Eliminado)).ThenInclude(v => v.Marca)
            .Include(p => p.Variantes.Where(v => !v.Eliminado)).ThenInclude(v => v.Modelo)
            .Include(p => p.Variantes.Where(v => !v.Eliminado)).ThenInclude(v => v.Color)
            .Include(p => p.Variantes.Where(v => !v.Eliminado)).ThenInclude(v => v.Talla)
            .Include(p => p.Variantes.Where(v => !v.Eliminado)).ThenInclude(v => v.Imagenes)
            .AsSplitQuery();

    public Task<Producto?> GetByIdAsync(int id) => ConIncludes().FirstOrDefaultAsync(p => p.Id == id);

    public Task<Producto?> GetForMediaOwnershipAsync(int empresaId, int productoId,
        CancellationToken cancellationToken = default) =>
        _context.Productos.AsNoTracking()
            .Include(p => p.Imagenes.Where(i => i.EmpresaId == empresaId && i.ProductoVarianteId == null))
            .AsSingleQuery()
            .SingleOrDefaultAsync(p => p.Id == productoId && p.EmpresaId == empresaId && !p.Eliminado,
                cancellationToken);

    public async Task<Producto?> GetByIdForUpdateAsync(int id)
    {
        var tenant = await CommercialTenantSqlLockScope.RequireAsync(_context);
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("GetByIdForUpdateAsync requiere una transacción activa.");
        return await _context.Productos
            .FromSqlInterpolated($"SELECT p.* FROM Productos p WHERE p.Id = {id} AND p.Eliminado = 0 AND ({tenant} IS NULL OR p.EmpresaId = {tenant}) FOR UPDATE")
            .AsTracking().FirstOrDefaultAsync();
    }

    public async Task<List<Producto>> GetByIdsForReadLockAsync(IEnumerable<int> ids)
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("GetByIdsForReadLockAsync requiere una transacción activa.");
        var tenant = await CommercialTenantSqlLockScope.RequireAsync(_context);
        var result = new List<Producto>();
        foreach (var id in ids.Distinct().OrderBy(x => x))
        {
            // El fallback de 0-1 empresas mantiene mercancías legacy, no autoriza
            // el nuevo catálogo de servicios: requiere el owner RBAC dentro del lock.
            var row = await _context.Productos
                .FromSqlInterpolated($"SELECT p.* FROM Productos p WHERE p.Id = {id} AND p.Eliminado = 0 AND ({tenant} IS NULL OR p.EmpresaId = {tenant}) AND ({tenant} IS NOT NULL OR p.TipoInventario <> {(int)TipoInventario.ServicioNoInventariable}) FOR UPDATE")
                .AsNoTracking().FirstOrDefaultAsync();
            if (row is not null) result.Add(row);
        }
        return result;
    }

    public async Task<List<Producto>> GetByIdsForUpdateAsync(IEnumerable<int> ids)
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("GetByIdsForUpdateAsync requiere una transacción activa.");
        var result = new List<Producto>();
        foreach (var id in ids.Distinct().OrderBy(x => x))
        {
            var p = await GetByIdForUpdateAsync(id);
            if (p is not null) result.Add(p);
        }
        return result;
    }

    public async Task<(List<Producto> Items, int TotalCount)> GetPagedAsync(PagedRequest request)
    {
        var query = ConIncludes().AsNoTracking().AsQueryable();
        if (request is ProductoPagedRequest filters)
        {
            if (filters.CategoriaId.HasValue) query = query.Where(p => p.CategoriaId == filters.CategoriaId.Value);
            if (filters.ColorId.HasValue) query = query.Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable && p.Variantes.Any(v => !v.Eliminado && v.ColorId == filters.ColorId.Value));
            if (filters.TallaId.HasValue) query = query.Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable && p.Variantes.Any(v => !v.Eliminado && v.TallaId == filters.TallaId.Value));
            if (filters.MarcaId.HasValue) query = query.Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable && p.Variantes.Any(v => !v.Eliminado && v.MarcaId == filters.MarcaId.Value));
            if (filters.ModeloId.HasValue) query = query.Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable && p.Variantes.Any(v => !v.Eliminado && v.ModeloId == filters.ModeloId.Value));
            if (filters.Activo.HasValue) query = query.Where(p => p.Activo == filters.Activo.Value);
            if (filters.TipoInventario.HasValue) query = query.Where(p => p.TipoInventario == filters.TipoInventario.Value);
            if (filters.EsDestacado.HasValue) query = query.Where(p => p.EsDestacado == filters.EsDestacado.Value);
            if (filters.Agotado.HasValue)
            {
                query = query.Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable);
                query = filters.Agotado.Value
                    ? query.Where(p => !p.Variantes.Any(v => !v.Eliminado && v.Activo && v.Cantidad > 0))
                    : query.Where(p => p.Variantes.Any(v => !v.Eliminado && v.Activo && v.Cantidad > 0));
            }
        }

        if (!string.IsNullOrWhiteSpace(request.Search))
        {
            var search = request.Search.Trim().ToLower();
            query = query.Where(p =>
                p.Nombre.ToLower().Contains(search) ||
                (p.Descripcion != null && p.Descripcion.ToLower().Contains(search)) ||
                (p.Categoria != null && p.Categoria.Nombre.ToLower().Contains(search)) ||
                p.Variantes.Any(v => !v.Eliminado &&
                    ((v.Sku != null && v.Sku.ToLower().Contains(search)) ||
                     (v.CodigoBarras != null && v.CodigoBarras.ToLower().Contains(search)) ||
                     (v.Marca != null && v.Marca.Nombre.ToLower().Contains(search)) ||
                     (v.Modelo != null && v.Modelo.Nombre.ToLower().Contains(search)) ||
                     (v.Color != null && v.Color.Nombre.ToLower().Contains(search)) ||
                     (v.Talla != null && v.Talla.Nombre.ToLower().Contains(search)))));
        }

        var totalCount = await query.CountAsync();
        var desc = string.Equals(request.SortDirection, "desc", StringComparison.OrdinalIgnoreCase);
        query = request.SortBy?.ToLower() switch
        {
            "marca" => desc
                ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Marca != null ? v.Marca.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id)
                : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Marca != null ? v.Marca.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id),
            "modelo" => desc
                ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Modelo != null ? v.Modelo.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id)
                : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Modelo != null ? v.Modelo.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id),
            "color" => desc
                ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Color != null ? v.Color.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id)
                : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Color != null ? v.Color.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id),
            "talla" => desc
                ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Talla != null ? v.Talla.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id)
                : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? string.Empty : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Talla != null ? v.Talla.Nombre : string.Empty).FirstOrDefault()).ThenBy(p => p.Id),
            "cantidad" => desc
                ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? 0 : p.Variantes.Where(v => !v.Eliminado).Sum(v => v.Cantidad)).ThenBy(p => p.Id)
                : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? 0 : p.Variantes.Where(v => !v.Eliminado).Sum(v => v.Cantidad)).ThenBy(p => p.Id),
            "costo" => desc ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? p.Costo : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Costo ?? 0m).FirstOrDefault()).ThenBy(p => p.Id) : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? p.Costo : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Costo ?? 0m).FirstOrDefault()).ThenBy(p => p.Id),
            "precio" => desc ? query.OrderByDescending(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? p.Precio : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Precio ?? 0m).FirstOrDefault()).ThenBy(p => p.Id) : query.OrderBy(p => p.TipoInventario == TipoInventario.ServicioNoInventariable ? p.Precio : p.Variantes.Where(v => !v.Eliminado).Select(v => v.Precio ?? 0m).FirstOrDefault()).ThenBy(p => p.Id),
            "fechacreacion" => desc ? query.OrderByDescending(p => p.FechaCreacion).ThenBy(p => p.Id) : query.OrderBy(p => p.FechaCreacion).ThenBy(p => p.Id),
            _ => desc ? query.OrderByDescending(p => p.Nombre).ThenBy(p => p.Id) : query.OrderBy(p => p.Nombre).ThenBy(p => p.Id)
        };

        var items = await query.Skip((request.Page - 1) * request.PageSize).Take(request.PageSize).ToListAsync();
        return (items, totalCount);
    }

    public Task<List<Producto>> GetStockBajoAsync() => ConIncludes().AsNoTracking()
        .Where(p => p.TipoInventario != TipoInventario.ServicioNoInventariable &&
            !p.Variantes.Any(v => !v.Eliminado && v.Activo && v.Cantidad > v.UmbralStockBajo))
        .OrderBy(p => p.Nombre).ToListAsync();

    public Task<List<Producto>> GetUltimosAgregadosAsync(int cantidad = 5) => ConIncludes().AsNoTracking()
        .OrderByDescending(p => p.FechaCreacion).Take(cantidad).ToListAsync();

    public Task<int> GetTotalProductosAsync() => _context.Productos.CountAsync();
    public async Task<int> GetTotalUnidadesAsync() => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable).SumAsync(v => (int?)v.Cantidad) ?? 0;
    public async Task<decimal> GetValorTotalCostoAsync() => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable).SumAsync(v => (decimal?)((v.Costo ?? 0m) * v.Cantidad)) ?? 0m;
    public async Task<decimal> GetValorTotalPrecioAsync() => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable).SumAsync(v => (decimal?)((v.Precio ?? 0m) * v.Cantidad)) ?? 0m;
    public Task<int> GetTotalProductosPorTipoAsync(TipoInventario tipoInventario) => _context.Productos.CountAsync(p => p.TipoInventario == tipoInventario);
    public async Task<int> GetTotalUnidadesPorTipoAsync(TipoInventario tipoInventario) => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable && v.Producto.TipoInventario == tipoInventario).SumAsync(v => (int?)v.Cantidad) ?? 0;
    public async Task<decimal> GetValorTotalCostoPorTipoAsync(TipoInventario tipoInventario) => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable && v.Producto.TipoInventario == tipoInventario).SumAsync(v => (decimal?)((v.Costo ?? 0m) * v.Cantidad)) ?? 0m;
    public async Task<decimal> GetValorTotalPrecioPorTipoAsync(TipoInventario tipoInventario) => await _context.ProductoVariantes.Where(v => !v.Eliminado && v.Producto.TipoInventario != TipoInventario.ServicioNoInventariable && v.Producto.TipoInventario == tipoInventario).SumAsync(v => (decimal?)((v.Precio ?? 0m) * v.Cantidad)) ?? 0m;

    public Task AddAsync(Producto producto) => _context.Productos.AddAsync(producto).AsTask();
    public void Update(Producto producto) => _context.Productos.Update(producto);
    public void Remove(Producto producto) => _context.Productos.Remove(producto);
    public async Task<bool> SaveChangesAsync() => await _context.SaveChangesAsync() > 0;
}
