using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Application.Services;

public class FinanzasService : IFinanzasService
{
    private readonly IMovimientoFinancieroRepository _movimientoRepository;
    private readonly IRevisionFinancieraRepository _revisionRepository;
    private readonly IVentaRepository _ventaRepository;
    private readonly ICompraRepository _compraRepository;
    private readonly IProductoRepository _productoRepository;
    private readonly ICurrentUserService _currentUser;
    private readonly IUsuarioScopeService _usuarioScope;
    private readonly IFinanzasRegistroAtomico? _registroAtomico;

    public FinanzasService(
        IMovimientoFinancieroRepository movimientoRepository,
        IRevisionFinancieraRepository revisionRepository,
        IVentaRepository ventaRepository,
        ICompraRepository compraRepository,
        IProductoRepository productoRepository,
        ICurrentUserService currentUser,
        IUsuarioScopeService usuarioScope,
        IFinanzasRegistroAtomico? registroAtomico = null)
    {
        _movimientoRepository = movimientoRepository;
        _revisionRepository = revisionRepository;
        _ventaRepository = ventaRepository;
        _compraRepository = compraRepository;
        _productoRepository = productoRepository;
        _currentUser = currentUser;
        _usuarioScope = usuarioScope;
        _registroAtomico = registroAtomico;
    }

    public async Task<FinanzasResumenDto> GetResumenAsync()
    {
        var alcance = await ObtenerAlcanceObligatorioAsync();
        var esAdministrador = alcance.EsAdministrador;
        var movimientos = await _movimientoRepository.GetFilteredAsync(null, null);
        // Los ingresos siguen proviniendo de la venta en esta vista; la cuenta no representa una segunda venta.
        var noAnulados = movimientos.Where(m => m.Estado != EstadoMovimientoFinanciero.Anulado
            && !m.CobroFacturaPagoId.HasValue && !m.TrasladoCajaMovimientoId.HasValue).ToList();

        var ingresosTotales = noAnulados.Where(m => m.Tipo == TipoMovimientoFinanciero.Ingreso).Sum(m => m.Monto);
        var egresosTotales = noAnulados.Where(m => m.Tipo == TipoMovimientoFinanciero.Egreso).Sum(m => m.Monto);

        var utilidadBruta = esAdministrador
            ? await _ventaRepository.GetUtilidadBrutaTotalAsync()
            : 0m;
        var margenUtilidadBruta = esAdministrador && ingresosTotales > 0
            ? decimal.Round(utilidadBruta / ingresosTotales * 100m, 2)
            : 0m;

        var gastosOperativos = esAdministrador
            ? noAnulados.Where(m =>
                    !m.EsAutomatico &&
                    m.Tipo == TipoMovimientoFinanciero.Egreso &&
                    m.Categoria == CategoriaMovimientoFinanciero.GastoOperativo)
                .Sum(m => m.Monto)
            : 0m;
        var utilidadNeta = esAdministrador ? utilidadBruta - gastosOperativos : 0m;

        var valorInventarioCostoMercaderia = esAdministrador
            ? await _productoRepository.GetValorTotalCostoPorTipoAsync(TipoInventario.MercaderiaVenta)
            : 0m;
        var valorInventarioCostoInsumos = esAdministrador
            ? await _productoRepository.GetValorTotalCostoPorTipoAsync(TipoInventario.InsumoAdministrativo)
            : 0m;
        var valorInventarioCosto = valorInventarioCostoMercaderia + valorInventarioCostoInsumos;
        var valorPotencialVentaMercaderia = esAdministrador
            ? await _productoRepository.GetValorTotalPrecioPorTipoAsync(TipoInventario.MercaderiaVenta)
            : 0m;
        var valorPotencialVenta = valorPotencialVentaMercaderia;
        var utilidadInventarioPotencial = esAdministrador
            ? valorPotencialVentaMercaderia - valorInventarioCostoMercaderia
            : 0m;
        var margenInventarioPotencial = esAdministrador && valorPotencialVentaMercaderia > 0
            ? decimal.Round(utilidadInventarioPotencial / valorPotencialVentaMercaderia * 100m, 2)
            : 0m;

        var cuentasPorCobrar = await _ventaRepository.GetCuentasPorCobrarAsync();
        var ventasDelMes = await _ventaRepository.GetTotalDelMesAsync();
        var ingresosDelMes = await _ventaRepository.GetIngresosDelMesAsync();

        var cuentasPorPagar = esAdministrador
            ? await _compraRepository.GetCuentasPorPagarAsync()
            : 0m;
        var comprasDelMes = esAdministrador
            ? await _compraRepository.GetTotalDelMesAsync()
            : 0;
        var ultimaRevision = esAdministrador
            ? await _revisionRepository.GetUltimaAsync()
            : null;

        return new FinanzasResumenDto
        {
            SolicitudesPersistentes = _registroAtomico is not null,
            IngresosTotales = ingresosTotales,
            EgresosTotales = egresosTotales,
            GastosOperativos = gastosOperativos,
            UtilidadBruta = utilidadBruta,
            MargenUtilidadBruta = margenUtilidadBruta,
            UtilidadNeta = utilidadNeta,
            ValorInventarioCosto = valorInventarioCosto,
            ValorInventarioCostoMercaderia = valorInventarioCostoMercaderia,
            ValorInventarioCostoInsumosAdministrativos = valorInventarioCostoInsumos,
            ValorPotencialVenta = valorPotencialVenta,
            ValorPotencialVentaMercaderia = valorPotencialVentaMercaderia,
            UtilidadInventarioPotencial = utilidadInventarioPotencial,
            MargenInventarioPotencial = margenInventarioPotencial,
            CuentasPorCobrar = cuentasPorCobrar,
            CuentasPorPagar = cuentasPorPagar,
            BalanceOperativo = ingresosTotales - egresosTotales,
            VentasDelMes = ventasDelMes,
            ComprasDelMes = comprasDelMes,
            IngresosDelMes = ingresosDelMes,
            UltimaRevision = ultimaRevision is null ? null : ToDto(ultimaRevision)
        };
    }

    public async Task<List<MovimientoFinancieroDto>> GetMovimientosAsync(DateTime? desde, DateTime? hasta)
    {
        await ObtenerAlcanceObligatorioAsync();
        if (desde.HasValue && hasta.HasValue && hasta.Value < desde.Value)
            throw new BusinessRuleException("La fecha 'hasta' no puede ser anterior a la fecha 'desde'.");
        var movimientos = await _movimientoRepository.GetFilteredAsync(desde, hasta);
        return movimientos.Select(ToDto).ToList();
    }

    public async Task<MovimientoFinancieroDto> RegistrarMovimientoManualAsync(CreateMovimientoManualDto dto)
    {
        var alcance = await ObtenerAlcanceObligatorioAsync();

        ArgumentNullException.ThrowIfNull(dto);
        if (dto.Monto <= 0)
            throw new BusinessRuleException("El monto debe ser mayor a 0.");
        if (dto.Monto > 9999999999999999.99m || decimal.Round(dto.Monto, 2) != dto.Monto)
            throw new BusinessRuleException("El monto debe ajustarse a la precisión monetaria de dos decimales.");
        if (string.IsNullOrWhiteSpace(dto.Concepto))
            throw new BusinessRuleException("El concepto es obligatorio.");
        if (dto.Concepto.Trim().Length > 300 || (dto.Descripcion?.Trim().Length ?? 0) > 500)
            throw new BusinessRuleException("El concepto o la descripción excede la longitud permitida.");

        if (!Enum.TryParse<TipoMovimientoFinanciero>(dto.Tipo, true, out var tipo) || !Enum.IsDefined(tipo))
            throw new BusinessRuleException("El tipo de movimiento financiero no es válido.");
        if (!Enum.TryParse<CategoriaMovimientoFinanciero>(dto.Categoria, true, out var categoria) || !Enum.IsDefined(categoria))
            throw new BusinessRuleException("La categoría financiera no es válida.");

        if (categoria == CategoriaMovimientoFinanciero.GastoOperativo && tipo != TipoMovimientoFinanciero.Egreso)
            throw new BusinessRuleException("Un gasto operativo debe registrarse como egreso.");

        if (categoria is CategoriaMovimientoFinanciero.Venta or CategoriaMovimientoFinanciero.Compra or CategoriaMovimientoFinanciero.Reversion)
            throw new BusinessRuleException("Las categorías Venta, Compra y Reversión son automáticas y no admiten registros manuales.");

        var clave = FinanzasSolicitud.ClaveHash(dto.ClaveIdempotencia);
        if (clave is null) return await CrearAsync();
        var registro = _registroAtomico ??
            throw new ConflictException("No está disponible la confirmación persistente de solicitudes.");
        return await registro.EjecutarAsync(nameof(MovimientoFinanciero), alcance.UsuarioId, clave,
            FinanzasSolicitud.Movimiento(dto, tipo, categoria), CrearAsync, async id =>
            {
                var anterior = await _movimientoRepository.GetByIdAsync(id);
                return anterior is not null && !anterior.EsAutomatico && anterior.ModuloOrigen == "Manual" &&
                    anterior.CreadoPorUsuarioId == alcance.UsuarioId ? ToDto(anterior) : null;
            }, m => m.Id);

        async Task<MovimientoFinancieroDto> CrearAsync()
        {
            CatalogoMetodoPago? metodoPagoCatalogo = null;
            if (!string.IsNullOrWhiteSpace(dto.MetodoPago))
            {
                metodoPagoCatalogo = await _movimientoRepository.GetMetodoPagoPorCodigoONombreAsync(dto.MetodoPago.Trim())
                    ?? throw new BusinessRuleException($"El método de pago '{dto.MetodoPago.Trim()}' no existe en el catálogo.");
            }

            var movimiento = new MovimientoFinanciero
            {
                Tipo = tipo,
                Categoria = categoria,
                Concepto = dto.Concepto.Trim(),
                Descripcion = string.IsNullOrWhiteSpace(dto.Descripcion) ? null : dto.Descripcion.Trim(),
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                MetodoPagoId = metodoPagoCatalogo?.Id,
                MetodoPagoCatalogo = metodoPagoCatalogo,
                EsAutomatico = false,
                ModuloOrigen = "Manual",
                CreadoPorUsuarioId = _currentUser.UsuarioId,
                CreadoPorNombreUsuario = _currentUser.NombreUsuario
            };

            await _movimientoRepository.AddAsync(movimiento);
            if (!await _movimientoRepository.SaveChangesAsync())
                throw new ConflictException("No se confirmó el registro del movimiento financiero. Consulta su estado antes de reintentar.");

            return ToDto(movimiento);
        }
    }

    public async Task<MovimientoFinancieroDto?> AnularMovimientoAsync(int id, string motivo)
    {
        await ObtenerAlcanceObligatorioAsync();
        var movimiento = await _movimientoRepository.GetByIdAsync(id);
        if (movimiento is null) return null;

        if (movimiento.ModuloOrigen == "Bancos")
            throw new BusinessRuleException("Anule la operación completa desde Bancos.");
        if (movimiento.EsAutomatico)
            throw new BusinessRuleException(
                "Los movimientos automáticos no se pueden anular directamente. Anula la compra o venta que los originó.");
        if (movimiento.Estado == EstadoMovimientoFinanciero.Anulado)
            throw new BusinessRuleException("Este movimiento ya está anulado.");
        if (string.IsNullOrWhiteSpace(motivo))
            throw new BusinessRuleException("El motivo de anulación es obligatorio.");
        motivo = motivo.Trim();
        if (motivo.Length > 500)
            throw new BusinessRuleException("El motivo de anulación excede la longitud permitida.");

        movimiento.Estado = EstadoMovimientoFinanciero.Anulado;
        movimiento.AnuladoPorUsuarioId = _currentUser.UsuarioId;
        movimiento.AnuladoPorNombreUsuario = _currentUser.NombreUsuario;
        movimiento.FechaAnulacion = DateTime.UtcNow;
        movimiento.MotivoAnulacion = motivo;

        _movimientoRepository.Update(movimiento);
        if (!await _movimientoRepository.SaveChangesAsync())
            throw new ConflictException("No se confirmó la anulación del movimiento financiero. Consulta su estado antes de reintentar.");

        return ToDto(movimiento);
    }

    public async Task<List<RevisionFinancieraDto>> GetRevisionesAsync()
    {
        var alcance = await ObtenerAlcanceObligatorioAsync();
        if (!alcance.EsAdministrador)
            return new List<RevisionFinancieraDto>();

        var revisiones = await _revisionRepository.GetAllAsync();
        return revisiones.Select(ToDto).ToList();
    }

    public async Task<RevisionFinancieraDto> RegistrarRevisionAsync(CreateRevisionFinancieraDto dto)
    {
        var alcance = await ObtenerAlcanceObligatorioAsync();
        if (!alcance.EsAdministrador)
            throw new BusinessRuleException("Solo un administrador puede registrar revisiones financieras.");

        ArgumentNullException.ThrowIfNull(dto);
        if (dto.FechaDesde == default || dto.FechaHasta == default)
            throw new BusinessRuleException("Las fechas de revisión son obligatorias.");
        if (dto.FechaHasta < dto.FechaDesde)
            throw new BusinessRuleException("La fecha 'hasta' no puede ser anterior a la fecha 'desde'.");

        if (!Enum.TryParse<EstadoRevisionFinanciera>(dto.EstadoRevision, true, out var estado) || !Enum.IsDefined(estado))
            throw new BusinessRuleException("El estado de revisión financiera no es válido.");
        if ((dto.Observaciones?.Trim().Length ?? 0) > 1000)
            throw new BusinessRuleException("Las observaciones exceden la longitud permitida.");

        var clave = FinanzasSolicitud.ClaveHash(dto.ClaveIdempotencia);
        if (clave is null) return await CrearAsync();
        var registro = _registroAtomico ??
            throw new ConflictException("No está disponible la confirmación persistente de solicitudes.");
        return await registro.EjecutarAsync(nameof(RevisionFinanciera), alcance.UsuarioId, clave,
            FinanzasSolicitud.Revision(dto, estado), CrearAsync, async id =>
            {
                var anterior = await _revisionRepository.GetByIdAsync(id);
                return anterior is not null && anterior.RevisadoPorUsuarioId == alcance.UsuarioId ? ToDto(anterior) : null;
            }, r => r.Id);

        async Task<RevisionFinancieraDto> CrearAsync()
        {
            var revision = new RevisionFinanciera
            {
                FechaDesde = dto.FechaDesde,
                FechaHasta = dto.FechaHasta,
                EstadoRevision = estado,
                Observaciones = string.IsNullOrWhiteSpace(dto.Observaciones) ? null : dto.Observaciones.Trim(),
                RevisadoPorUsuarioId = alcance.UsuarioId,
                RevisadoPorNombreUsuario = _currentUser.NombreCompleto ?? _currentUser.NombreUsuario ?? "—",
                FechaRevision = DateTime.UtcNow
            };

            await _revisionRepository.AddAsync(revision);
            if (!await _revisionRepository.SaveChangesAsync())
                throw new ConflictException("No se confirmó el registro de la revisión financiera. Consulta su estado antes de reintentar.");

            return ToDto(revision);
        }
    }

    private async Task<UsuarioScopeActual> ObtenerAlcanceObligatorioAsync() =>
        await _usuarioScope.ObtenerActualAsync()
        ?? throw new ForbiddenAccessException("No fue posible resolver el usuario autenticado y su rol vigente.");

    private static MovimientoFinancieroDto ToDto(MovimientoFinanciero m) => new()
    {
        Id = m.Id,
        Fecha = m.Fecha,
        Tipo = m.Tipo.ToString(),
        Categoria = m.Categoria.ToString(),
        Concepto = m.Concepto,
        Descripcion = m.Descripcion,
        Monto = m.Monto,
        Estado = m.Estado.ToString(),
        MetodoPago = m.MetodoPagoCatalogo?.Nombre,
        MetodoPagoCodigo = m.MetodoPagoCatalogo?.Codigo,
        EsAutomatico = m.EsAutomatico,
        ModuloOrigen = m.ModuloOrigen,
        CreadoPorNombreUsuario = m.CreadoPorNombreUsuario,
        AnuladoPorNombreUsuario = m.AnuladoPorNombreUsuario,
        FechaAnulacion = m.FechaAnulacion,
        MotivoAnulacion = m.MotivoAnulacion
    };

    private static RevisionFinancieraDto ToDto(RevisionFinanciera r) => new()
    {
        Id = r.Id,
        FechaDesde = r.FechaDesde,
        FechaHasta = r.FechaHasta,
        RevisadoPorNombreUsuario = r.RevisadoPorNombreUsuario,
        FechaRevision = r.FechaRevision,
        EstadoRevision = r.EstadoRevision.ToString(),
        Observaciones = r.Observaciones
    };
}
