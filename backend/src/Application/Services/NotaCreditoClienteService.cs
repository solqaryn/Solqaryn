using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Services;

namespace Solqaryn.Application.Services;

public sealed class NotaCreditoClienteService : INotaCreditoClienteService
{
    private readonly INotaCreditoClienteRepository _repository;
    private readonly IFacturaRepository _facturas;
    private readonly ICurrentUserService _currentUser;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAuditoriaService _auditoria;

    public NotaCreditoClienteService(
        INotaCreditoClienteRepository repository,
        IFacturaRepository facturas,
        ICurrentUserService currentUser,
        IUnitOfWork unitOfWork,
        IAuditoriaService auditoria)
    {
        _repository = repository ?? throw new ArgumentNullException(nameof(repository));
        _facturas = facturas ?? throw new ArgumentNullException(nameof(facturas));
        _currentUser = currentUser ?? throw new ArgumentNullException(nameof(currentUser));
        _unitOfWork = unitOfWork ?? throw new ArgumentNullException(nameof(unitOfWork));
        _auditoria = auditoria ?? throw new ArgumentNullException(nameof(auditoria));
    }

    public async Task<NotaCreditoClienteDto?> GetByIdAsync(int id)
    {
        if (id <= 0)
            throw new BusinessRuleException("El identificador de la nota de crédito debe ser mayor que cero.");

        var entity = await _repository.GetByIdAsync(id);
        return entity is null ? null : await VistaAsync(entity, await _repository.BuscarEmisionAsync(id));
    }

    public async Task<NotaCreditoClienteDto> CreateAsync(CreateNotaCreditoClienteDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if (dto.FacturaId <= 0)
            throw new BusinessRuleException("FacturaId debe ser mayor que cero.");
        if (dto.MontoCredito <= 0m)
            throw new BusinessRuleException("MontoCredito debe ser mayor que cero.");
        if (string.IsNullOrWhiteSpace(dto.Motivo))
            throw new BusinessRuleException("El motivo es obligatorio.");

        var (usuarioId, nombreUsuario) = RequerirUsuario();
        NotaCreditoCliente? creada = null;

        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var factura = await _facturas.GetByIdAsync(dto.FacturaId)
                ?? throw new ResourceNotFoundException($"Factura con Id {dto.FacturaId} no encontrada.");

            try
            {
                creada = NotaCreditoCliente.CrearDesdeFactura(
                    factura,
                    dto.MontoCredito,
                    dto.Motivo,
                    dto.Observaciones);
                creada.CreadoPorUsuarioId = usuarioId;
                creada.CreadoPorNombreUsuario = nombreUsuario;
                creada.FechaCreacion = DateTime.UtcNow;
                creada.FechaActualizacion = creada.FechaCreacion;
            }
            catch (Exception ex) when (ex is ArgumentException or InvalidOperationException)
            {
                throw new BusinessRuleException(ex.Message);
            }

            await _repository.AddAsync(creada);
            await _repository.SaveChangesAsync();
            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.Ventas,
                AccionPermiso.Crear,
                "Creación de nota de crédito de cliente.",
                creada.Id,
                nameof(NotaCreditoCliente),
                valoresNuevos: new
                {
                    creada.FacturaId,
                    creada.VentaId,
                    creada.Moneda,
                    creada.MontoCredito,
                    creada.Motivo
                });
        });

        return Map(creada ?? throw new InvalidOperationException("La creación de la nota de crédito no produjo un resultado."));
    }


    public async Task<NotaCreditoClienteDto> EmitirAsync(int id, EmitirNotaCreditoClienteDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if (dto.DevolucionClienteId is <= 0)
            throw new BusinessRuleException("El identificador de devolución debe ser positivo.");
        var actor = RequerirUsuario();
        var nota = await RequerirNotaAsync(id);
        return await _facturas.EjecutarOperacionAsync(nota.FacturaId, async factura =>
        {
            var actual = await RequerirNotaAsync(id);
            if (actual.FacturaId != factura.Id)
                throw new ConflictException("Cambió la factura de origen.");
            var existente = await _repository.BuscarEmisionAsync(id);
            if (existente is not null)
            {
                if (existente.DevolucionClienteId != dto.DevolucionClienteId)
                    throw new ConflictException("La nota ya se emitió con un origen diferente.");
                return await VistaAsync(actual, existente);
            }

            var vigentes = await _repository.TotalEmitidoFacturaAsync(factura.Id);
            DevolucionCliente? devolucion = null;
            decimal? restante = null;
            if (dto.DevolucionClienteId is int devolucionId)
            {
                devolucion = await _repository.BuscarDevolucionAsync(devolucionId, factura.Id, factura.VentaId)
                    ?? throw new ResourceNotFoundException("No se encontró una devolución para esta factura.");
                restante = LimiteNotaCreditoDevolucion.DesdeSnapshot(factura, devolucion)
                    - await _repository.TotalEmitidoDevolucionAsync(devolucionId);
            }

            var emision = Dom(() => EmisionNotaCreditoCliente.Crear(_repository.EmpresaAutorizada(), actual,
                factura, vigentes, devolucion, restante, actor.UsuarioId, DateTime.UtcNow));
            await _repository.AgregarEmisionAsync(emision);
            await _repository.SaveChangesAsync();
            await AuditarSaldoAsync(AccionPermiso.Confirmar, id, "Emisión interna de nota de crédito", null,
                new { emision.Importe, emision.Moneda, emision.FacturaOrigenId, emision.DevolucionClienteId });
            return await VistaAsync(actual, emision);
        });
    }

    public async Task<NotaCreditoClienteDto> AplicarAsync(int id, AplicarNotaCreditoClienteDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if (dto.FacturaId <= 0 || !Guid.TryParseExact(dto.ClaveOperacion?.Trim(), "D", out var clave) || clave == Guid.Empty)
            throw new BusinessRuleException("La operación exige factura y una clave de solicitud UUID válida.");
        var claveCanonica = clave.ToString("D");
        var actor = RequerirUsuario();
        var nota = await RequerirNotaAsync(id);
        return await _facturas.EjecutarOperacionConjuntaAsync(new[] { nota.FacturaId, dto.FacturaId }, async facturas =>
        {
            var actual = await RequerirNotaAsync(id);
            var emision = await RequerirEmisionAsync(id, tracking: false);
            var previo = await _repository.BuscarAplicacionPorClaveAsync(emision.Id, claveCanonica);
            if (previo is not null)
            {
                if (previo.FacturaId != dto.FacturaId || previo.Importe != dto.Importe)
                    throw new ConflictException("La clave de aplicación ya corresponde a otra solicitud.");
                return await VistaAsync(actual, emision);
            }
            var factura = facturas[dto.FacturaId];
            var creditoFactura = await _repository.TotalAplicadoFacturaAsync(factura.Id);
            var creditoNota = await _repository.TotalAplicadoEmisionAsync(emision.Id);
            var activo = Cobrado(factura);
            var anterior = ConciliarProyeccion(factura, activo, creditoFactura);
            var movimiento = Dom(() => AplicacionNotaCreditoCliente.Crear(emision, facturas[nota.FacturaId],
                factura, creditoNota, activo, creditoFactura, dto.Importe, claveCanonica, actor.UsuarioId, DateTime.UtcNow));
            ProyectarSaldo(factura, activo, creditoFactura + movimiento.Importe);
            await _repository.AgregarAplicacionAsync(movimiento);
            await _repository.SaveChangesAsync();
            await AuditarSaldoAsync(AccionPermiso.Aplicar, id, "Aplicación de nota de crédito en CxC", anterior,
                new { AplicacionId = movimiento.Id, movimiento.FacturaId, movimiento.Importe, factura.TotalCreditoAplicado, factura.SaldoPendiente });
            return await VistaAsync(actual, emision);
        });
    }

    public async Task<NotaCreditoClienteDto> RevertirAplicacionAsync(int id, int aplicacionId, MotivoNotaCreditoClienteDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var motivo = RequerirMotivo(dto.Motivo);
        var actor = RequerirUsuario();
        var nota = await RequerirNotaAsync(id);
        var leida = await RequerirEmisionAsync(id, tracking: false);
        var referencia = await _repository.BuscarAplicacionAsync(leida.Id, aplicacionId)
            ?? throw new ResourceNotFoundException("No se encontró la aplicación.");
        return await _facturas.EjecutarOperacionConjuntaAsync(new[] { nota.FacturaId, referencia.FacturaId }, async facturas =>
        {
            var emision = await RequerirEmisionAsync(id, tracking: false);
            var aplicacion = await _repository.BuscarAplicacionAsync(emision.Id, aplicacionId, tracking: true)
                ?? throw new ResourceNotFoundException("No se encontró la aplicación.");
            if (aplicacion.RevertidaUtc.HasValue)
            {
                if (!string.Equals(aplicacion.MotivoReversion, motivo, StringComparison.Ordinal))
                    throw new ConflictException("La aplicación ya fue revertida con un motivo diferente.");
                return await VistaAsync(nota, emision);
            }
            var factura = facturas[aplicacion.FacturaId];
            if (factura.Estado is EstadoFactura.Cancelada or EstadoFactura.Anulada)
                throw new ConflictException("La factura destino ya no admite cambios.");
            var credito = await _repository.TotalAplicadoFacturaAsync(factura.Id);
            var efectivo = Cobrado(factura);
            var anterior = ConciliarProyeccion(factura, efectivo, credito);
            Dom(() => { aplicacion.Revertir(actor.UsuarioId, motivo, DateTime.UtcNow); return true; });
            ProyectarSaldo(factura, efectivo, credito - aplicacion.Importe);
            await _repository.SaveChangesAsync();
            await AuditarSaldoAsync(AccionPermiso.Anular, id, "Reversión de aplicación de nota de crédito", anterior,
                new { AplicacionId = aplicacion.Id, aplicacion.FacturaId, factura.TotalCreditoAplicado, factura.SaldoPendiente, Motivo = motivo });
            return await VistaAsync(nota, emision);
        });
    }

    public async Task<NotaCreditoClienteDto> AnularAsync(int id, MotivoNotaCreditoClienteDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var motivo = RequerirMotivo(dto.Motivo);
        var actor = RequerirUsuario();
        var nota = await RequerirNotaAsync(id);
        return await _facturas.EjecutarOperacionAsync(nota.FacturaId, async _ =>
        {
            var emision = await RequerirEmisionAsync(id, tracking: true);
            if (emision.AnuladaUtc.HasValue)
            {
                if (!string.Equals(emision.MotivoAnulacion, motivo, StringComparison.Ordinal))
                    throw new ConflictException("La nota ya fue anulada con un motivo diferente.");
                return await VistaAsync(nota, emision);
            }
            var aplicado = await _repository.TotalAplicadoEmisionAsync(emision.Id);
            Dom(() => { emision.Anular(aplicado, actor.UsuarioId, motivo, DateTime.UtcNow); return true; });
            await _repository.SaveChangesAsync();
            await AuditarSaldoAsync(AccionPermiso.Anular, id, "Anulación de emisión interna de nota de crédito", null,
                new { emision.Importe, emision.AnuladaUtc, Motivo = motivo });
            return await VistaAsync(nota, emision);
        });
    }

    private async Task<NotaCreditoCliente> RequerirNotaAsync(int id) =>
        await _repository.GetByIdAsync(id)
        ?? throw new ResourceNotFoundException("No se encontró la nota de crédito.");

    private async Task<EmisionNotaCreditoCliente> RequerirEmisionAsync(int id,bool tracking) =>
        await _repository.BuscarEmisionAsync(id, tracking)
        ?? throw new ConflictException("Emita la nota antes de operar su saldo.");

    private static decimal Cobrado(Factura factura) =>
        decimal.Round(factura.Pagos.Where(p => !p.Anulado).Sum(p => p.Monto), 2, MidpointRounding.AwayFromZero);

    private static LiquidacionNotaCreditoCliente.EstadoFactura ConciliarProyeccion(Factura factura,decimal efectivo,decimal aplicado)
    {
        if (factura.TotalCreditoAplicado != aplicado)
            throw new ConflictException("El saldo contabilizado no concilia con el libro. No se aplicará un ajuste por inferencia.");
        return Dom(() => LiquidacionNotaCreditoCliente.ConciliarFactura(factura.Total, efectivo, aplicado));
    }

    private static void ProyectarSaldo(Factura factura,decimal efectivo,decimal aplicado)
    {
        var saldo = Dom(() => LiquidacionNotaCreditoCliente.ConciliarFactura(factura.Total, efectivo, aplicado));
        factura.TotalCreditoAplicado = saldo.Aplicado;
        factura.SaldoPendiente = saldo.Pendiente;
    }

    private Task AuditarSaldoAsync(AccionPermiso accion,int id,string mensaje,object? antes,object despues) =>
        _auditoria.RegistrarEstrictoAsync(ModuloSistema.Ventas, accion, mensaje, id,
            nameof(NotaCreditoCliente), valoresAnteriores: antes, valoresNuevos: despues);

    private static string RequerirMotivo(string? motivo)
    {
        var limpio = motivo?.Trim();
        if (string.IsNullOrEmpty(limpio) || limpio.Length > 500)
            throw new BusinessRuleException("Indique un motivo de hasta 500 caracteres.");
        return limpio;
    }

    private static T Dom<T>(Func<T> accion)
    {
        try { return accion(); }
        catch (Exception e) when (e is InvalidOperationException or ArgumentException)
        { throw new BusinessRuleException(e.Message); }
    }

    private async Task<NotaCreditoClienteDto> VistaAsync(NotaCreditoCliente nota, EmisionNotaCreditoCliente? emision)
    {
        var dto = Map(nota);
        if (emision is null) return dto;
        var aplicaciones = await _repository.ListarAplicacionesAsync(emision.Id);
        var activas = aplicaciones.Where(x => !x.RevertidaUtc.HasValue).Sum(x => x.Importe);
        var saldo = Dom(() => LiquidacionNotaCreditoCliente.ConciliarNota(emision.Importe, activas));
        dto.Estado = emision.AnuladaUtc.HasValue ? "Anulada" : "Emitida";
        dto.DevolucionClienteId = emision.DevolucionClienteId;
        dto.ImporteEmitido = emision.Importe;
        dto.ImporteAplicado = saldo.Aplicado;
        dto.SaldoAFavor = emision.AnuladaUtc.HasValue ? 0m : saldo.Disponible;
        dto.EmitidaUtc = emision.EmitidaUtc;
        dto.AnuladaUtc = emision.AnuladaUtc;
        dto.Aplicaciones = aplicaciones.Select(x => new AplicacionNotaCreditoClienteDto(
            x.Id, x.FacturaId, x.Importe, x.AplicadaUtc, x.RevertidaUtc, x.MotivoReversion,
            x.AplicadaPorUsuarioId == _currentUser.UsuarioId ? x.ClaveOperacion : null)).ToArray();
        return dto;
    }

    private (int UsuarioId, string NombreUsuario) RequerirUsuario()
    {
        if (!_currentUser.EstaAutenticado || _currentUser.UsuarioId is not > 0)
            throw new ForbiddenAccessException("La operación requiere un usuario autenticado.");

        var nombre = _currentUser.NombreCompleto?.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            nombre = _currentUser.NombreUsuario?.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new ForbiddenAccessException("No se pudo resolver la identidad del usuario autenticado.");

        return (_currentUser.UsuarioId.Value, nombre);
    }

    private static NotaCreditoClienteDto Map(NotaCreditoCliente entity) => new()
    {
        Id = entity.Id,
        FacturaId = entity.FacturaId,
        VentaId = entity.VentaId,
        Moneda = entity.Moneda,
        MontoCredito = entity.MontoCredito,
        Motivo = entity.Motivo,
        Observaciones = entity.Observaciones,
        FechaCreacion = entity.FechaCreacion,
        FechaActualizacion = entity.FechaActualizacion,
        CreadoPorUsuarioId = entity.CreadoPorUsuarioId,
        CreadoPorNombreUsuario = entity.CreadoPorNombreUsuario
    };
}
