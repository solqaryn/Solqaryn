using System.Data;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using CatalogoBanco = Solqaryn.Domain.Entities.Catalogos.Banco;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;
namespace Solqaryn.Infrastructure.Repositories;
public class FacturaRepository : IFacturaRepository
{
    private readonly AppDbContext _context; private readonly IUsuarioScopeService _usuarioScope; private readonly IHttpContextAccessor? _httpContextAccessor;
    public FacturaRepository(AppDbContext context, IUsuarioScopeService usuarioScope, IHttpContextAccessor? httpContextAccessor = null) { _context=context; _usuarioScope=usuarioScope; _httpContextAccessor=httpContextAccessor; }
    private IQueryable<Factura> ConIncludes()=>_context.Facturas.Include(f=>f.Detalles).Include(f=>f.Pagos).ThenInclude(p=>p.MetodoPagoCatalogo).Include(f=>f.Pagos).ThenInclude(p=>p.Banco).Include(f=>f.Venta).ThenInclude(v=>v!.MetodoPagoCatalogo).Include(f=>f.Venta).ThenInclude(v=>v!.DescuentosAplicados).Include(f=>f.Venta).ThenInclude(v=>v!.ImpuestosAplicados);
    private static IQueryable<Factura> AplicarAlcance(IQueryable<Factura> query, UsuarioScopeActual? alcance){ if(alcance is null)return query.Where(_=>false); return alcance.EsAdministrador?query:query.Where(f=>f.VendedorUsuarioId==alcance.UsuarioId||f.GeneradaPorUsuarioId==alcance.UsuarioId||(f.Venta!=null&&f.Venta.CreadoPorUsuarioId==alcance.UsuarioId)); }
    // Other transactional document services reuse this tracked aggregate as a principal.
    // Never detach it: adding a return or credit note must not reinsert the invoice/sale graph.
    public async Task<Factura?> GetByIdAsync(int id){var a=await _usuarioScope.ObtenerActualAsync(); if(a is null&&TieneAccesoPublicoValidado(id)) return await GetByIdParaEnlacePublicoValidadoAsync(id); return await AplicarAlcance(ConIncludes().AsTracking(),a).FirstOrDefaultAsync(f=>f.Id==id);}
    // Payment, credit application and cancellation take sale locks before invoice locks.
    // When more than one invoice participates, sort within each group before any mutation.
    public Task<T> EjecutarOperacionAsync<T>(int facturaId, Func<Factura, Task<T>> operacion) =>
        EjecutarOperacionConjuntaAsync(new[] { facturaId }, facturas => operacion(facturas[facturaId]));

    public async Task<T> EjecutarOperacionConjuntaAsync<T>(
        IReadOnlyCollection<int> facturaIds,
        Func<IReadOnlyDictionary<int, Factura>, Task<T>> operacion)
    {
        ArgumentNullException.ThrowIfNull(facturaIds);
        ArgumentNullException.ThrowIfNull(operacion);
        if (facturaIds.Count is < 1 or > 2 || facturaIds.Any(id => id <= 0))
            throw new BusinessRuleException("Debe indicar una o dos facturas válidas.");
        var ids = facturaIds.Distinct().OrderBy(id => id).ToArray();
        var empresa = _context.AuthorizedEmpresaId;
        if (empresa is not > 0) throw new ForbiddenAccessException("Empresa no autorizada.");
        var alcance = await _usuarioScope.ObtenerActualAsync()
            ?? throw new ForbiddenAccessException("Usuario no autorizado.");
        if (_context.Database.CurrentTransaction is not null ||
            _context.ChangeTracker.Entries().Any(e =>
                e.Entity is Factura or FacturaPago or Venta or MovimientoFinanciero))
            throw new InvalidOperationException("La operación de factura requiere un agregado no rastreado y una transacción propia.");

        await using var tx = await _context.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        try
        {
            var referencias = await AplicarAlcance(_context.Facturas.AsNoTracking(), alcance)
                .Where(f => ids.Contains(f.Id) && EF.Property<int?>(f, "EmpresaId") == empresa)
                .Select(f => new { f.Id, f.VentaId }).ToListAsync();
            if (referencias.Count != ids.Length || referencias.Any(f => f.VentaId <= 0))
                throw new ResourceNotFoundException("Factura no encontrada.");

            foreach (var venta in referencias.Select(f => f.VentaId).Distinct().OrderBy(id => id))
                if (!await BloquearAsync("SELECT Id FROM Ventas WHERE Id=@id AND EmpresaId=@empresa AND Eliminado=0 FOR UPDATE",
                    venta, empresa.Value, tx))
                    throw new ResourceNotFoundException("Factura no encontrada.");
            foreach (var id in ids)
                if (!await BloquearAsync("SELECT Id FROM Facturas WHERE Id=@id AND EmpresaId=@empresa FOR UPDATE",
                    id, empresa.Value, tx))
                    throw new ResourceNotFoundException("Factura no encontrada.");

            var facturas = await AplicarAlcance(ConIncludes().Include(f => f.Venta).ThenInclude(v => v!.Detalles).AsTracking(), alcance)
                .Where(f => ids.Contains(f.Id) && EF.Property<int?>(f, "EmpresaId") == empresa)
                .ToDictionaryAsync(f => f.Id);
            if (facturas.Count != ids.Length || referencias.Any(f =>
                !facturas.TryGetValue(f.Id, out var actual) || actual.VentaId != f.VentaId))
                throw new ResourceNotFoundException("Factura no encontrada.");
            var resultado = await operacion(facturas);
            await tx.CommitAsync();
            return resultado;
        }
        catch
        {
            _context.ChangeTracker.Clear();
            throw;
        }
    }

    private async Task<bool> BloquearAsync(string sql, int id, int empresa, IDbContextTransaction tx)
    {
        await using var cmd = _context.Database.GetDbConnection().CreateCommand();
        cmd.Transaction = tx.GetDbTransaction();
        cmd.CommandText = sql;
        var pId = cmd.CreateParameter(); pId.ParameterName = "@id"; pId.Value = id; cmd.Parameters.Add(pId);
        var pEmpresa = cmd.CreateParameter(); pEmpresa.ParameterName = "@empresa"; pEmpresa.Value = empresa; cmd.Parameters.Add(pEmpresa);
        return await cmd.ExecuteScalarAsync() is not null;
    }

    public async Task<bool> TieneCreditoVigenteEnFacturaAsync(int facturaId) =>
        await _context.Set<EmisionNotaCreditoCliente>().AnyAsync(n => n.FacturaOrigenId == facturaId && !n.AnuladaUtc.HasValue)
        || await _context.Set<AplicacionNotaCreditoCliente>().AnyAsync(a => a.FacturaId == facturaId && !a.RevertidaUtc.HasValue);

    public async Task<bool> TieneCreditoVigenteEnVentaAsync(int ventaId) =>
        await _context.Set<EmisionNotaCreditoCliente>().AnyAsync(n => n.VentaOrigenId == ventaId && !n.AnuladaUtc.HasValue)
        || await _context.Set<AplicacionNotaCreditoCliente>().AnyAsync(a => !a.RevertidaUtc.HasValue &&
            _context.Facturas.Any(f => f.VentaId == ventaId && f.Id == a.FacturaId));

    public Task<bool> TieneNotaVigenteEnDevolucionAsync(int devolucionId) =>
        _context.Set<EmisionNotaCreditoCliente>().AnyAsync(n => n.DevolucionClienteId == devolucionId && !n.AnuladaUtc.HasValue);

    public async Task<Factura?> GetByVentaIdAsync(int ventaId){var a=await _usuarioScope.ObtenerActualAsync();return await AplicarAlcance(ConIncludes(),a).FirstOrDefaultAsync(f=>f.VentaId==ventaId);}
    public async Task<List<Factura>> GetAllAsync(){var a=await _usuarioScope.ObtenerActualAsync();return await AplicarAlcance(ConIncludes(),a).OrderByDescending(f=>f.FechaEmision).ToListAsync();}
    public async Task<CatalogoMetodoPago?> GetMetodoPagoPorCodigoONombreAsync(string valor){var n=valor.Trim().ToUpper();return await _context.Set<CatalogoMetodoPago>().AsTracking().FirstOrDefaultAsync(m=>m.Activo&&!m.Eliminado&&(m.Codigo.ToUpper()==n||m.Nombre.ToUpper()==n));}
    public Task<CatalogoBanco?> GetBancoActivoPorIdAsync(int id)=>_context.Set<CatalogoBanco>().AsTracking().FirstOrDefaultAsync(b=>b.Id==id&&b.Activo&&!b.Eliminado);
    public Task<List<CatalogoBanco>> GetBancosActivosAsync()=>_context.Set<CatalogoBanco>().AsNoTracking().Where(b=>b.Activo&&!b.Eliminado).OrderBy(b=>b.Nombre).ThenBy(b=>b.Codigo).ThenBy(b=>b.Id).ToListAsync();
    public async Task<Factura?> GetByIdParaEnlacePublicoValidadoAsync(int id)
    {
        if (!TieneAccesoPublicoValidado(id)) return null;
        if (_context.CommercialRequestRequiresTenant)
        {
            // Exact invoice ID already bound to validated token; no public list
            // or arbitrary caller-provided tenant can establish this context.
            var empresa = await _context.Facturas.IgnoreQueryFilters(new[] { QaCommercialOwnershipV1.TenantFilter })
                .AsNoTracking().Where(f => f.Id == id)
                .Select(f => EF.Property<int?>(f, "EmpresaId")).SingleOrDefaultAsync();
            if (empresa is not > 0) return null;
            _context.SetPublicInvoiceEmpresa(empresa.Value);
        }
        return await ConIncludes().FirstOrDefaultAsync(f => f.Id == id);
    }
    public async Task AddAsync(Factura factura){FacturaDetalleDistribuidor.Aplicar(factura);await _context.Facturas.AddAsync(factura);}
    public async Task AddDesdePedidoAsync(Factura factura, IReadOnlyList<decimal> descuentosPorLinea){FacturaDetalleDistribuidor.AplicarDesdePedido(factura, descuentosPorLinea);await _context.Facturas.AddAsync(factura);}
     public void Update(Factura factura)=>_context.Facturas.Update(factura); public async Task<bool> SaveChangesAsync()=>await _context.SaveChangesAsync()>0;
    private bool TieneAccesoPublicoValidado(int facturaId){var items=_httpContextAccessor?.HttpContext?.Items;return items is not null&&items.TryGetValue(PublicInvoiceAccessContext.FacturaIdKey,out var value)&&value is int autorizado&&autorizado==facturaId;}
}
