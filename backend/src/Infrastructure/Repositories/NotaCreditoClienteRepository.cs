using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class NotaCreditoClienteRepository : INotaCreditoClienteRepository
{
    private readonly AppDbContext _context;

    private readonly IUsuarioScopeService _usuarioScope;

    public NotaCreditoClienteRepository(AppDbContext context, IUsuarioScopeService usuarioScope)
    {
        _context = context ?? throw new ArgumentNullException(nameof(context));
        _usuarioScope = usuarioScope ?? throw new ArgumentNullException(nameof(usuarioScope));
    }

    public async Task<NotaCreditoCliente?> GetByIdAsync(int id, bool tracking = false)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        if (alcance is null) return null;

        var facturas = _context.Facturas.AsQueryable();
        if (_context.CommercialRequestRequiresTenant)
        {
            var empresa = _context.AuthorizedEmpresaId;
            if (empresa is not > 0) return null;
            facturas = facturas.Where(f => EF.Property<int?>(f, "EmpresaId") == empresa);
        }

        if (!alcance.EsAdministrador)
            facturas = facturas.Where(f => f.VendedorUsuarioId == alcance.UsuarioId ||
                f.GeneradaPorUsuarioId == alcance.UsuarioId ||
                (f.Venta != null && f.Venta.CreadoPorUsuarioId == alcance.UsuarioId));

        var query = _context.Set<NotaCreditoCliente>().Where(n => n.Id == id &&
            facturas.Any(f => f.Id == n.FacturaId && f.VentaId == n.VentaId));
        return await (tracking ? query.AsTracking() : query.AsNoTracking()).SingleOrDefaultAsync();
    }

    public Task AddAsync(NotaCreditoCliente notaCredito) =>
        _context.Set<NotaCreditoCliente>().AddAsync(notaCredito).AsTask();

    public async Task SaveChangesAsync() => await _context.SaveChangesAsync();

    public int EmpresaAutorizada() => _context.AuthorizedEmpresaId is > 0
        ? _context.AuthorizedEmpresaId.Value
        : throw new ForbiddenAccessException("No se resolvió una empresa de escritura.");

    public Task<EmisionNotaCreditoCliente?> BuscarEmisionAsync(int notaId, bool tracking = false)
    {
        var empresa = EmpresaAutorizada();
        var q = _context.Set<EmisionNotaCreditoCliente>().Where(x => x.EmpresaId == empresa && x.NotaCreditoClienteId == notaId);
        return (tracking ? q.AsTracking() : q.AsNoTracking()).SingleOrDefaultAsync();
    }

    public Task<decimal> TotalEmitidoFacturaAsync(int facturaId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<EmisionNotaCreditoCliente>().Where(x =>
            x.EmpresaId == empresa && x.FacturaOrigenId == facturaId && !x.AnuladaUtc.HasValue)
        .SumAsync(x => x.Importe);
    }

    public Task<decimal> TotalEmitidoDevolucionAsync(int devolucionId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<EmisionNotaCreditoCliente>().Where(x =>
            x.EmpresaId == empresa && x.DevolucionClienteId == devolucionId && !x.AnuladaUtc.HasValue)
        .SumAsync(x => x.Importe);
    }

    public Task<DevolucionCliente?> BuscarDevolucionAsync(int id, int facturaId, int ventaId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<DevolucionCliente>().AsNoTracking().Include(x => x.Detalles)
            .SingleOrDefaultAsync(x => x.Id == id && x.FacturaId == facturaId && x.VentaId == ventaId &&
                EF.Property<int?>(x.Venta, "EmpresaId") == empresa);
    }

    public Task<decimal> TotalAplicadoEmisionAsync(int emisionId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<AplicacionNotaCreditoCliente>().Where(x =>
            x.EmpresaId == empresa && x.EmisionId == emisionId && !x.RevertidaUtc.HasValue).SumAsync(x => x.Importe);
    }

    public Task<decimal> TotalAplicadoFacturaAsync(int facturaId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<AplicacionNotaCreditoCliente>().Where(x =>
            x.EmpresaId == empresa && x.FacturaId == facturaId && !x.RevertidaUtc.HasValue).SumAsync(x => x.Importe);
    }

    public Task<AplicacionNotaCreditoCliente?> BuscarAplicacionAsync(int emisionId,int id,bool tracking = false)
    {
        var empresa = EmpresaAutorizada();
        var q = _context.Set<AplicacionNotaCreditoCliente>().Where(x =>
            x.EmpresaId == empresa && x.EmisionId == emisionId && x.Id == id);
        return (tracking ? q.AsTracking() : q.AsNoTracking()).SingleOrDefaultAsync();
    }

    public Task<AplicacionNotaCreditoCliente?> BuscarAplicacionPorClaveAsync(int emisionId,string clave)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<AplicacionNotaCreditoCliente>().AsNoTracking().SingleOrDefaultAsync(x =>
            x.EmpresaId == empresa && x.EmisionId == emisionId && x.ClaveOperacion == clave);
    }

    public Task<List<AplicacionNotaCreditoCliente>> ListarAplicacionesAsync(int emisionId)
    {
        var empresa = EmpresaAutorizada();
        return _context.Set<AplicacionNotaCreditoCliente>().AsNoTracking().Where(x =>
            x.EmpresaId == empresa && x.EmisionId == emisionId).OrderBy(x => x.Id).ToListAsync();
    }

    public Task AgregarEmisionAsync(EmisionNotaCreditoCliente emision)
    {
        RequiereTransaccion(emision.EmpresaId);
        return _context.Set<EmisionNotaCreditoCliente>().AddAsync(emision).AsTask();
    }

    public Task AgregarAplicacionAsync(AplicacionNotaCreditoCliente aplicacion)
    {
        RequiereTransaccion(aplicacion.EmpresaId);
        return _context.Set<AplicacionNotaCreditoCliente>().AddAsync(aplicacion).AsTask();
    }

    private void RequiereTransaccion(int empresa)
    {
        if (empresa != EmpresaAutorizada() || _context.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La nota debe guardarse bajo la transacción de factura autorizada.");
    }
}
