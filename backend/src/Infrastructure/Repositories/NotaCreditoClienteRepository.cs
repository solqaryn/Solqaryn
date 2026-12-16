using Solqaryn.Application.Interfaces;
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
}
