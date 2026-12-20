using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Solqaryn.Domain.Entities.Contabilidad;
using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Services;

public sealed class AsientoContableWriter : IAsientoContableWriter
{
    private readonly AppDbContext _db;
    private readonly IAuditoriaService _auditoria;
    private readonly IContabilidadTransaccional? _transaccional;

    public AsientoContableWriter(AppDbContext db, IAuditoriaService auditoria)
        : this(db, auditoria, null) { }

    public AsientoContableWriter(AppDbContext db, IAuditoriaService auditoria,
        IContabilidadTransaccional? transaccional)
    {
        _db = db;
        _auditoria = auditoria;
        _transaccional = transaccional;
    }

    public Task<AsientoContableWriteResult> CreateAsync(
        CrearAsientoContableDto dto, CancellationToken cancellationToken = default)
    {
        if (!_db.CommercialRequestRequiresTenant) return CrearCoreAsync(dto, cancellationToken);
        if (_transaccional is null)
            throw new ForbiddenAccessException("La creación contable requiere la operación empresarial transaccional.");
        return _transaccional.EjecutarAsync(ModuloSistema.Finanzas, AccionPermiso.Crear,
            () => CrearCoreAsync(dto, cancellationToken));
    }

    private async Task<AsientoContableWriteResult> CrearCoreAsync(
        CrearAsientoContableDto dto, CancellationToken cancellationToken)
    {
        var entity = AsientoContableApplicationService.CrearAggregate(dto);

        if (!string.IsNullOrWhiteSpace(entity.Numero))
        {
            var replay = await _db.AsientosContables
                .AsNoTracking()
                .Include(a => a.Detalles)
                    .ThenInclude(d => d.CuentaContable)
                .SingleOrDefaultAsync(a => a.Numero == entity.Numero, cancellationToken);

            if (replay is not null)
            {
                if (!AsientoContableApplicationService.EsReintentoIdentico(replay, entity, dto.Fecha.HasValue))
                    throw new ConflictException("El número del asiento ya corresponde a datos diferentes.");
                return new AsientoContableWriteResult(
                    AsientoContableApplicationService.Mapear(replay),
                    Created: false,
                    replay.Id);
            }
        }

        // El reintento idéntico de un asiento ya confirmado es una lectura, no una
        // operación retroactiva. Para altas nuevas el cierre del período y la
        // escritura comparten el candado transaccional de la misma empresa.
        if (_db.CommercialRequestRequiresTenant)
        {
            var periodo = await new PeriodoContableRepository(_db)
                .GetByDateAsync(entity.Fecha, cancellationToken: cancellationToken);
            if (periodo is not null)
            {
                if (!Enum.IsDefined(periodo.Estado) ||
                    (periodo.Estado == EstadoPeriodoContable.Cerrado) != periodo.CerradoEnUtc.HasValue)
                    throw new ConflictException("El estado del período contable es inconsistente.");
                if (periodo.Estado == EstadoPeriodoContable.Cerrado)
                    throw new ConflictException("El período contable está cerrado; no se puede registrar un asiento nuevo.");
            }
        }

        if (_db.CommercialRequestRequiresTenant && entity.DocumentoOrigenId is int origen)
            await ValidarOrigenAsync(entity.TipoDocumentoOrigen!, origen, cancellationToken);
        var cuentaIds = entity.Detalles.Select(d => d.CuentaContableId).Distinct().ToList();
        var cuentas = await _db.Set<CuentaContable>()
            .Where(c => cuentaIds.Contains(c.Id))
            .ToDictionaryAsync(c => c.Id, cancellationToken);

        foreach (var cuentaId in cuentaIds)
        {
            if (!cuentas.TryGetValue(cuentaId, out var cuenta))
                throw new ResourceNotFoundException($"La cuenta contable {cuentaId} no existe.");
            if (!cuenta.Activa)
                throw new BusinessRuleException($"La cuenta contable {cuenta.Codigo} está inactiva.");
            if (!cuenta.AceptaMovimientos)
                throw new BusinessRuleException($"La cuenta contable {cuenta.Codigo} no acepta movimientos directos.");
        }

        await using var transaction = _db.Database.CurrentTransaction is null
            ? await _db.Database.BeginTransactionAsync(cancellationToken) : null;
        _db.AsientosContables.Add(entity);
        await _db.SaveChangesAsync(cancellationToken);
        await _auditoria.RegistrarEstrictoAsync(
            ModuloSistema.Finanzas,
            AccionPermiso.Crear,
            $"Registró el asiento contable '{entity.Numero ?? entity.Id.ToString()}'.",
            entity.Id,
            entidad: "AsientoContable",
            valoresNuevos: new
            {
                entity.Fecha,
                entity.Concepto,
                entity.Numero,
                entity.DocumentoOrigenId,
                entity.TipoDocumentoOrigen,
                TotalDebe = entity.Detalles.Sum(d => d.Debe),
                TotalHaber = entity.Detalles.Sum(d => d.Haber),
                Detalles = entity.Detalles.Count
            }, motivo: _db.CommercialRequestRequiresTenant ? ContabilidadEvidencia.MotivoTitularidad : null);
        if (transaction is not null) await transaction.CommitAsync(cancellationToken);

        return new AsientoContableWriteResult(
            AsientoContableApplicationService.Mapear(entity),
            Created: true,
            entity.Id);
    }

    private async Task ValidarOrigenAsync(string tipo, int id, CancellationToken ct)
    {
        var existe = tipo switch
        {
            "Venta" or "CostoVenta" => await _db.Ventas.AnyAsync(v => v.Id == id, ct),
            "Compra" => await _db.Compras.AnyAsync(c => c.Id == id, ct),
            "MovimientoInventario" => await _db.MovimientosInventario.AnyAsync(m => m.Id == id, ct),
            "AjusteInventario" => await _db.AjustesInventario.AnyAsync(a => a.Id == id, ct),
            "DevolucionCliente" => await _db.Set<DevolucionCliente>().AnyAsync(d => d.Id == id &&
                _db.Ventas.Any(v => v.Id == d.VentaId), ct),
            "DevolucionProveedor" => await _db.Set<DevolucionProveedor>().AnyAsync(d => d.Id == id &&
                _db.Set<OrdenCompra>().Any(o => o.Id == d.OrdenCompraId), ct),
            _ => throw new BusinessRuleException("El tipo de documento de origen no tiene una autoridad empresarial acreditada.")
        };
        if (!existe) throw new ResourceNotFoundException("El documento de origen no está disponible.");
    }
}
