using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Infrastructure.Repositories;

public class MovimientoFinancieroRepository : IMovimientoFinancieroRepository
{
    private readonly AppDbContext _context;
    private readonly IUsuarioScopeService _usuarioScope;

    public MovimientoFinancieroRepository(AppDbContext context, IUsuarioScopeService usuarioScope)
    {
        _context = context;
        _usuarioScope = usuarioScope;
    }

    private IQueryable<MovimientoFinanciero> ConMetodoPago() =>
        _context.MovimientosFinancieros.Include(m => m.MetodoPagoCatalogo);

    private static IQueryable<MovimientoFinanciero> AplicarAlcance(
        IQueryable<MovimientoFinanciero> query,
        UsuarioScopeActual? alcance)
    {
        if (alcance is null)
            return query.Where(_ => false);

        return alcance.EsAdministrador
            ? query
            : query.Where(m => m.CreadoPorUsuarioId == alcance.UsuarioId);
    }

    public async Task AddAsync(MovimientoFinanciero movimiento)
    {
        if (EsReversionAutomaticaDeCompra(movimiento))
        {
            var original = await ConMetodoPago()
                .Where(m =>
                    m.CompraId == movimiento.CompraId &&
                    m.EsAutomatico &&
                    m.Tipo == TipoMovimientoFinanciero.Egreso &&
                    m.Categoria == CategoriaMovimientoFinanciero.Compra)
                .OrderBy(m => m.Id)
                .FirstOrDefaultAsync()
                ?? throw new BusinessRuleException(
                    "No se encontró el movimiento financiero original de la compra; la anulación no puede conciliarse.");

            if (original.Estado == EstadoMovimientoFinanciero.Pendiente)
            {
                original.Estado = EstadoMovimientoFinanciero.Anulado;
                original.AnuladoPorUsuarioId = movimiento.CreadoPorUsuarioId;
                original.AnuladoPorNombreUsuario = movimiento.CreadoPorNombreUsuario;
                original.FechaAnulacion = DateTime.UtcNow;
                original.MotivoAnulacion = movimiento.Descripcion ?? movimiento.Concepto;
                _context.MovimientosFinancieros.Update(original);
                return;
            }

            if (original.Estado == EstadoMovimientoFinanciero.Pagado)
            {
                if (!original.MetodoPagoId.HasValue)
                    throw new BusinessRuleException(
                        "El movimiento financiero original de la compra no tiene un método de pago relacional y no puede revertirse de forma segura.");

                movimiento.Estado = EstadoMovimientoFinanciero.Pendiente;
                movimiento.MetodoPagoId = original.MetodoPagoId;
                movimiento.MetodoPagoCatalogo = original.MetodoPagoCatalogo;
                movimiento.MetodoPago = null;
                movimiento.ReferenciaId = original.Id;
                await _context.MovimientosFinancieros.AddAsync(movimiento);
                return;
            }

            throw new BusinessRuleException(
                "El movimiento financiero original de la compra ya está anulado y no admite otra reversión.");
        }

        await NormalizarMetodoPagoRelacionalAsync(movimiento);
        await _context.MovimientosFinancieros.AddAsync(movimiento);
    }

    public async Task<MovimientoFinanciero?> GetByIdAsync(int id)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .FirstOrDefaultAsync(m => m.Id == id);
    }

    public void Update(MovimientoFinanciero movimiento) =>
        _context.MovimientosFinancieros.Update(movimiento);

    public async Task<MovimientoFinanciero?> GetByCompraIdAsync(int compraId)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .Where(m =>
                m.CompraId == compraId &&
                m.EsAutomatico &&
                m.Tipo == TipoMovimientoFinanciero.Egreso &&
                m.Categoria == CategoriaMovimientoFinanciero.Compra)
            .OrderBy(m => m.Id)
            .FirstOrDefaultAsync();
    }

    public async Task<MovimientoFinanciero?> GetByVentaIdAsync(int ventaId)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .FirstOrDefaultAsync(m => m.VentaId == ventaId && m.EsAutomatico);
    }

    private async Task<MovimientoFinanciero?> BloquearMovimientoDeEmpresaAsync(int id)
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La conciliación y la anulación deben compartir una transacción.");
        var empresa = _context.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        var alcance = await _usuarioScope.ObtenerActualAsync();
        if (alcance is null) return null;

        return await _context.MovimientosFinancieros
            .FromSqlInterpolated($@"SELECT m.* FROM MovimientosFinancieros m
                WHERE m.Id = {id} AND m.EmpresaId = {empresa}
                AND ({alcance.EsAdministrador} = 1 OR m.CreadoPorUsuarioId = {alcance.UsuarioId}) FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
    }

    public async Task VerificarIngresoVentaSinConciliacionAsync(int ingresoId)
    {
        var movimiento = await BloquearMovimientoDeEmpresaAsync(ingresoId);
        if (movimiento is not { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,
            Categoria: CategoriaMovimientoFinanciero.Venta, Estado: EstadoMovimientoFinanciero.Pendiente })
            throw new BusinessRuleException("El ingreso original no está pendiente o no se puede conciliar con la venta.");
        var vinculos = await _context.Database.SqlQuery<int>(
            $@"SELECT m.Id AS `Value` FROM MatchesConciliacion m
                WHERE m.MovimientoFinancieroId = {ingresoId} LIMIT 1 FOR UPDATE").ToListAsync();
        if (vinculos.Count != 0)
            throw new BusinessRuleException("El ingreso de la venta está vinculado a conciliación bancaria; revierta esa dependencia antes de anular.");
    }

    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)
    {
        var movimiento = await BloquearMovimientoDeEmpresaAsync(ingresoId);
        return movimiento is { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,
            Categoria: CategoriaMovimientoFinanciero.Venta, Estado: EstadoMovimientoFinanciero.Pagado };
    }

    public async Task<List<MovimientoFinanciero>> GetByBancosIdempotencyKeyAsync(string key, int usuarioId)
    {
        var descripcionBase = $"IdempotencyKey: {key}";
        return await ConMetodoPago()
            .Where(m =>
                m.ModuloOrigen == "Bancos" &&
                m.CreadoPorUsuarioId == usuarioId &&
                (m.Descripcion == descripcionBase ||
                 m.Descripcion == descripcionBase + "-Egreso" ||
                 m.Descripcion == descripcionBase + "-Ingreso"))
            .OrderBy(m => m.Id)
            .ToListAsync();
    }

    public async Task<List<MovimientoFinanciero>> GetFilteredAsync(DateTime? desde, DateTime? hasta)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        var query = AplicarAlcance(ConMetodoPago(), alcance);
        if (desde.HasValue) query = query.Where(m => m.Fecha >= desde.Value);
        if (hasta.HasValue) query = query.Where(m => m.Fecha <= hasta.Value);
        return await query.OrderByDescending(m => m.Fecha).ThenByDescending(m => m.Id).ToListAsync();
    }

    public async Task<CatalogoMetodoPago?> GetMetodoPagoPorCodigoONombreAsync(string valor)
    {
        var normalizado = valor.Trim().ToUpperInvariant();
        var activos = _context.Set<CatalogoMetodoPago>().Where(m => m.Activo && !m.Eliminado);
        // Codigo is the stable authority emitted by the payment selector.
        // A display name must never shadow another payment method's code.
        var codigos = await activos.Where(m => m.Codigo.Trim().ToUpper() == normalizado).Take(2).ToListAsync();
        if (codigos.Count > 1)
            throw new BusinessRuleException("El código del método de pago no identifica un registro único.");
        if (codigos.Count == 1)
            return codigos[0];

        // Preserve existing API callers that send a display name, but reject
        // ambiguity instead of silently selecting an arbitrary row.
        var nombres = await activos.Where(m => m.Nombre.Trim().ToUpper() == normalizado).Take(2).ToListAsync();
        if (nombres.Count > 1)
            throw new BusinessRuleException("El nombre del método de pago es ambiguo; utiliza su código.");
        return nombres.SingleOrDefault();
    }

    public async Task<bool> SaveChangesAsync()
    {
        try
        {
            return await _context.SaveChangesAsync() > 0;
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is MovimientoFinanciero))
        {
            throw new ConflictException("El movimiento financiero cambió durante la operación. Consulta su estado antes de reintentar.");
        }
    }

    private async Task NormalizarMetodoPagoRelacionalAsync(MovimientoFinanciero movimiento)
    {
        if (movimiento.MetodoPagoCatalogo is not null)
        {
            if (!movimiento.MetodoPagoCatalogo.Activo || movimiento.MetodoPagoCatalogo.Eliminado)
                throw new BusinessRuleException("El método de pago seleccionado está inactivo o eliminado.");

            movimiento.MetodoPagoId = movimiento.MetodoPagoCatalogo.Id;
            movimiento.MetodoPago = null;
            return;
        }

        if (movimiento.MetodoPagoId.HasValue)
        {
            var catalogoPorId = await _context.Set<CatalogoMetodoPago>()
                .FirstOrDefaultAsync(m => m.Id == movimiento.MetodoPagoId.Value && m.Activo && !m.Eliminado)
                ?? throw new BusinessRuleException("El método de pago seleccionado está inactivo, eliminado o no existe.");

            movimiento.MetodoPagoCatalogo = catalogoPorId;
            movimiento.MetodoPago = null;
            return;
        }

        if (!movimiento.MetodoPago.HasValue)
            return;

        var catalogo = await GetMetodoPagoPorCodigoONombreAsync(movimiento.MetodoPago.Value.ToString())
            ?? throw new BusinessRuleException(
                $"El método de pago legacy '{movimiento.MetodoPago.Value}' no existe o no está activo en el catálogo relacional.");

        movimiento.MetodoPagoId = catalogo.Id;
        movimiento.MetodoPagoCatalogo = catalogo;
        movimiento.MetodoPago = null;
    }

    private static bool EsReversionAutomaticaDeCompra(MovimientoFinanciero movimiento) =>
        movimiento.EsAutomatico &&
        movimiento.CompraId.HasValue &&
        movimiento.Tipo == TipoMovimientoFinanciero.Ingreso &&
        movimiento.Categoria == CategoriaMovimientoFinanciero.Reversion;
}
