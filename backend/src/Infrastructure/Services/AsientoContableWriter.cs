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
    private const string TipoContraasiento = "Contraasiento";
    private const string PrefijoReversion = "REV-ASIENTO-";
    internal const string DepreciacionPatrimonial = "DepreciacionActivoFijo";
    internal const string BajaPatrimonial = "BajaActivoFijo";
    internal const string ReversionPatrimonial = "ReversionActivoFijo";
    private static bool EsOrigenPatrimonial(string? tipo) =>
        string.Equals(tipo, DepreciacionPatrimonial, StringComparison.OrdinalIgnoreCase) ||
        string.Equals(tipo, BajaPatrimonial, StringComparison.OrdinalIgnoreCase) ||
        string.Equals(tipo, ReversionPatrimonial, StringComparison.OrdinalIgnoreCase);

    /// <summary>Invocable únicamente desde el caso de uso patrimonial bajo el coordinador contable.</summary>
    internal Task<AsientoContableWriteResult> CrearPatrimonialAsync(CrearAsientoContableDto dto, CancellationToken ct)
    {
        if (!_db.CommercialRequestRequiresTenant || _db.AuthorizedEmpresaId is not int empresa ||
            _db.ContabilidadEmpresaEscritura != empresa || _db.Database.CurrentTransaction is null ||
            !EsOrigenPatrimonial(dto.TipoDocumentoOrigen) || dto.DocumentoOrigenId is null or <= 0 ||
            !dto.Fecha.HasValue || dto.Numero?.StartsWith("PAT-", StringComparison.Ordinal) != true)
            throw new ForbiddenAccessException("La escritura patrimonial requiere una operación contable autorizada.");
        return CrearCoreAsync(dto, ct, esPatrimonial: true);
    }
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

    public Task<AsientoContableWriteResult> RevertirAsync(int originalId,
        RevertirAsientoContableDto dto, CancellationToken cancellationToken = default)
    {
        if (!_db.CommercialRequestRequiresTenant || _transaccional is null)
            throw new ForbiddenAccessException("La reversión requiere una operación empresarial transaccional.");
        var motivo = dto.Motivo?.Trim();
        if (originalId <= 0 || !dto.Fecha.HasValue || string.IsNullOrWhiteSpace(motivo) || motivo.Length > 350)
            throw new BusinessRuleException("La reversión exige fecha contable y un motivo de hasta 350 caracteres.");

        return _transaccional.EjecutarAsync(ModuloSistema.Finanzas, AccionPermiso.Anular, async () =>
        {
            var original = await _db.AsientosContables.AsNoTracking().Include(a => a.Detalles)
                .SingleOrDefaultAsync(a => a.Id == originalId, cancellationToken)
                ?? throw new ResourceNotFoundException("El asiento original no está disponible.");
            if (EsOrigenPatrimonial(original.TipoDocumentoOrigen) ||
                (_db.Database.IsRelational() && await _db.Database.SqlQueryRaw<long>(
                    "SELECT COUNT(*) AS Value FROM ActivosFijosContabilidad WHERE EmpresaId={0} AND AsientoAdquisicionId={1}",
                    _db.AuthorizedEmpresaId!.Value, originalId).SingleAsync(cancellationToken) > 0))
                throw new ConflictException("El asiento tiene vínculo patrimonial; utilice la conciliación de activos.");
            if (string.Equals(original.TipoDocumentoOrigen, TipoContraasiento, StringComparison.OrdinalIgnoreCase) ||
                original.Numero?.StartsWith(PrefijoReversion, StringComparison.OrdinalIgnoreCase) == true)
                throw new ConflictException("Un contraasiento no puede revertirse mediante esta operación.");
            if (dto.Fecha.Value.Date < original.Fecha.Date)
                throw new ConflictException("La fecha de reversión no puede ser anterior al asiento original.");

            // Una referencia textual histórica no acredita una reversión. Si hay
            // una referencia conocida sin vínculo estructurado, no duplicarla ni
            // ocultar la ambigüedad: requiere conciliación antes de crear.
            if (!await _db.AsientosContables.AnyAsync(a => a.TipoDocumentoOrigen == TipoContraasiento &&
                    a.DocumentoOrigenId == originalId, cancellationToken) &&
                original.Numero is { Length: > 0 } numero &&
                await _db.AsientosContables.AnyAsync(a => a.Id != originalId &&
                    a.TipoDocumentoOrigen == null &&
                    a.Detalles.Any(detalle => detalle.Referencia == numero), cancellationToken))
                throw new ConflictException("Existe un asiento manual que referencia al original; concilie esa referencia antes de revertir.");

            var inverso = new CrearAsientoContableDto
            {
                Fecha = dto.Fecha,
                Numero = FormattableString.Invariant($"{PrefijoReversion}{originalId}"),
                Concepto = FormattableString.Invariant($"Reversión de asiento {originalId}: {motivo}"),
                DocumentoOrigenId = originalId,
                TipoDocumentoOrigen = TipoContraasiento,
                Detalles = original.Detalles.Select(x => new CrearAsientoDetalleDto
                {
                    CuentaContableId = x.CuentaContableId,
                    Debe = x.Haber,
                    Haber = x.Debe,
                    Referencia = x.Referencia
                }).ToList()
            };

            var resultado = await CrearCoreAsync(inverso, cancellationToken, esReversion: true);
            if (resultado.Created)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Anular,
                    "Registró el contraasiento explícito del asiento original.", originalId,
                    entidad: "AsientoContable", valoresNuevos: new { ContraasientoId = resultado.Id, dto.Fecha },
                    motivo: motivo);
            return resultado;
        });
    }

    private async Task<AsientoContableWriteResult> CrearCoreAsync(
        CrearAsientoContableDto dto, CancellationToken cancellationToken, bool esReversion = false, bool esPatrimonial = false)
    {
        var entity = AsientoContableApplicationService.CrearAggregate(dto);
        if (!esPatrimonial && (EsOrigenPatrimonial(entity.TipoDocumentoOrigen) ||
            entity.Numero?.StartsWith("PAT-", StringComparison.OrdinalIgnoreCase) == true))
            throw new BusinessRuleException("El origen patrimonial sólo se registra mediante su operación autorizada.");

        if (!esReversion && (string.Equals(entity.TipoDocumentoOrigen, TipoContraasiento, StringComparison.OrdinalIgnoreCase) ||
            entity.Numero?.StartsWith(PrefijoReversion, StringComparison.OrdinalIgnoreCase) == true))
            throw new BusinessRuleException("Use la operación explícita de reversión contable.");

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
            if (periodo is null)
                throw new ConflictException("No existe un período contable abierto para la fecha del asiento.");
            if (!Enum.IsDefined(periodo.Estado) ||
                (periodo.Estado == EstadoPeriodoContable.Cerrado) != periodo.CerradoEnUtc.HasValue)
                throw new ConflictException("El estado del período contable es inconsistente.");
            if (periodo.Estado == EstadoPeriodoContable.Cerrado)
                throw new ConflictException("El período contable está cerrado; no se puede registrar un asiento nuevo.");
        }

        if (!esReversion && !esPatrimonial && _db.CommercialRequestRequiresTenant && entity.DocumentoOrigenId is int origen)
        {
            var tipo = entity.TipoDocumentoOrigen!;
            await ValidarOrigenAsync(tipo, origen, entity.Detalles.Sum(d => d.Debe), cancellationToken);
            // La identidad del hecho no depende del número de asiento. Venta y
            // CostoVenta siguen siendo dos hechos distintos del mismo documento.
            // El candado empresarial del escritor serializa la consulta y el alta.
            if ((tipo is "Venta" or "CostoVenta" or "Compra") &&
                await _db.AsientosContables.AnyAsync(a =>
                    a.DocumentoOrigenId == origen && a.TipoDocumentoOrigen == tipo, cancellationToken))
                throw new ConflictException("El documento ya tiene un asiento para este tipo de origen.");
        }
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

    private async Task ValidarOrigenAsync(string tipo, int id, decimal importe, CancellationToken ct)
    {
        if (tipo is "Venta" or "CostoVenta")
        {
            var venta = await _db.Ventas.Where(v => v.Id == id && !v.Eliminado)
                .Select(v => new { v.Estado, v.CostoTotal }).SingleOrDefaultAsync(ct);
            if (venta is null)
                throw new ResourceNotFoundException("El documento de origen no está disponible.");
            if (venta.Estado != EstadoDocumento.Confirmada)
                throw new ConflictException("La venta de origen debe estar confirmada.");
            if (tipo == "CostoVenta")
            {
                ValidarImporte(importe, venta.CostoTotal);
                return;
            }

            var facturas = await _db.Facturas.Where(f => f.VentaId == id &&
                (f.Estado == EstadoFactura.Emitida || f.Estado == EstadoFactura.ParcialmentePagada ||
                 f.Estado == EstadoFactura.Pagada || f.Estado == EstadoFactura.Vencida))
                .Select(f => f.Total).Take(2).ToListAsync(ct);
            if (facturas.Count != 1)
                throw new ConflictException("La venta debe tener exactamente una factura vigente para contabilizar.");
            ValidarImporte(importe, facturas[0]);
            return;
        }
        if (tipo == "Compra")
        {
            var compra = await _db.Compras.Where(c => c.Id == id && !c.Eliminado)
                .Select(c => new { c.Estado, c.Total }).SingleOrDefaultAsync(ct);
            if (compra is null)
                throw new ResourceNotFoundException("El documento de origen no está disponible.");
            if (compra.Estado != EstadoDocumento.Confirmada)
                throw new ConflictException("La compra de origen debe estar confirmada.");
            ValidarImporte(importe, compra.Total);
            return;
        }

        // Conservar la validación de origen existente cuando la base contable
        // de devoluciones, movimientos o ajustes todavía no esté definida.
        var existe = tipo switch
        {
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

    private static void ValidarImporte(decimal importe, decimal esperado)
    {
        if (esperado <= 0m || importe != esperado)
            throw new ConflictException("El importe del asiento no coincide con el importe contabilizable del documento de origen.");
    }
}
