using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using CatalogoBanco = Solqaryn.Domain.Entities.Catalogos.Banco;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Application.Services;

public class FacturaService : IFacturaService
{
    private readonly IFacturaRepository _repository;
    private readonly IEmpresaConfiguracionService _empresaConfiguracionService;
    private readonly IMovimientoFinancieroRepository? _movimientoFinancieroRepository;
    private readonly IEmpresaDocumentoIdentity? _empresaDocumentoIdentity;
    private readonly IReservaInventarioRepository? _reservasPedido;
    private readonly IAuditoriaService? _auditoria;
    private readonly IMonedaOperacionService? _monedaOperacion;
    private readonly ILocalizacionRegionalService? _regional;

    public FacturaService(IFacturaRepository repository, IEmpresaConfiguracionService empresaConfiguracionService)
        : this(repository, empresaConfiguracionService, null)
    {
    }

    public FacturaService(
        IFacturaRepository repository,
        IEmpresaConfiguracionService empresaConfiguracionService,
        IMovimientoFinancieroRepository? movimientoFinancieroRepository,
        IEmpresaDocumentoIdentity? empresaDocumentoIdentity = null,
        IReservaInventarioRepository? reservasPedido = null,
        IAuditoriaService? auditoria = null, IMonedaOperacionService? monedaOperacion = null,ILocalizacionRegionalService? regional=null)
    {
        _repository = repository;
        _empresaConfiguracionService = empresaConfiguracionService;
        _movimientoFinancieroRepository = movimientoFinancieroRepository;
        _empresaDocumentoIdentity = empresaDocumentoIdentity;
        _reservasPedido = reservasPedido;
        _auditoria = auditoria;
        _monedaOperacion = monedaOperacion;_regional=regional;
    }

    public async Task<FacturaDto?> GetByIdAsync(int id)
    {
        var factura = await _repository.GetByIdAsync(id);
        return factura is null ? null : await ToDtoAsync(factura);
    }

    public async Task<FacturaDto?> GetByVentaIdAsync(int ventaId)
    {
        var factura = await _repository.GetByVentaIdAsync(ventaId);
        return factura is null ? null : await ToDtoAsync(factura);
    }

    public async Task<List<FacturaDto>> GetAllAsync()
    {
        var facturas = await _repository.GetAllAsync();
        var resultado = new List<FacturaDto>();
        foreach (var f in facturas)
            resultado.Add(await ToDtoAsync(f));
        return resultado;
    }

    public async Task<FacturaDto> RegistrarPagoAsync(
        int facturaId,
        RegistrarFacturaPagoDto dto,
        int? usuarioId,
        string? nombreUsuario)
    {
        var clave = HashClave(dto.ClaveIdempotencia);
        if(dto.Conversion is not null&&(dto.CuentaBancariaDestinoId is not >0||dto.CajaSesionDestinoId.HasValue||
            dto.FechaPago.HasValue||usuarioId is not >0||_movimientoFinancieroRepository is null||_auditoria is null||!dto.SaldoEsperado.HasValue))
            throw new BusinessRuleException("El cobro multimoneda requiere cuenta, saldo confirmado, operador, fecha de servidor y auditoría.");
        var unidad = _monedaOperacion is null ? null : await _monedaOperacion.ResolverOperacionAsync();
        var montoRecibido = unidad is {Legado:false} ?
            PrecisionMonetaria.ExigirImporte(dto.Monto,unidad.Decimales) :
            Math.Round(dto.Monto, 2, MidpointRounding.AwayFromZero);
        if (montoRecibido <= 0)
            throw new BusinessRuleException("El monto del pago debe ser mayor que cero.");

        var datosHuella = JsonSerializer.Serialize(new
        {
            Version = 1,
            Monto = montoRecibido.ToString("F2", CultureInfo.InvariantCulture),
            Metodo = dto.MetodoPago?.Trim().ToUpperInvariant(),
            Banco = dto.BancoId is > 0 ? dto.BancoId : null,
            Referencia = Normalizar(dto.Referencia, 120),
            Observaciones = Normalizar(dto.Observaciones, 500),
            Fecha = dto.FechaPago?.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture)
        });
        if (dto.CuentaBancariaDestinoId is <= 0)
            throw new BusinessRuleException("La cuenta de destino no es válida.");
        var huella = dto.CuentaBancariaDestinoId.HasValue
            ? Hash(JsonSerializer.Serialize(new { Version = 2, Cobro = datosHuella, CuentaDestino = dto.CuentaBancariaDestinoId }))
            : dto.CajaSesionDestinoId.HasValue
                ? Hash(JsonSerializer.Serialize(new { Version=3, Cobro=datosHuella, Sesion= dto.CajaSesionDestinoId }))
                : Hash(datosHuella);
        if(dto.Conversion is not null)
            huella=Hash(JsonSerializer.Serialize(new{Version=4,Cobro=datosHuella,CuentaDestino=dto.CuentaBancariaDestinoId,
                dto.Conversion.TasaId,dto.Conversion.Revision,dto.Conversion.ImporteDestinoEsperado,dto.SaldoEsperado}));
        if (dto.CajaSesionDestinoId is <=0 || dto.CajaSesionDestinoId.HasValue && dto.CuentaBancariaDestinoId.HasValue)
            throw new BusinessRuleException("Seleccione un solo destino de tesorería válido.");

        return await _repository.EjecutarOperacionAsync(facturaId, async factura =>
        {
            var existente = factura.Pagos.SingleOrDefault(p => p.ClaveIdempotenciaHash == clave);
            if (existente is not null)
            {
                if (!string.Equals(existente.HuellaSolicitud, huella, StringComparison.Ordinal))
                    throw new ConflictException("La clave ya corresponde a una solicitud de cobro diferente.");
                if(dto.Conversion is not null)
                    await _movimientoFinancieroRepository!.VerificarReplayDocumentoFxAsync(existente.Id,true,usuarioId!.Value,dto.Conversion);
                var recuperado=await ToDtoAsync(factura);recuperado.PagoConfirmadoId=existente.Id;return recuperado;
            }

            VerificarOperable(factura);
            var anterior = new { factura.Estado, factura.TotalPagado, factura.SaldoPendiente };
            var metodoPagoCatalogo = await ResolverMetodoPagoAsync(dto.MetodoPago);
            var referencia = Normalizar(dto.Referencia, 120);
            if (metodoPagoCatalogo.RequiereReferencia && string.IsNullOrWhiteSpace(referencia))
                throw new BusinessRuleException("Debe indicar la referencia para el método de pago seleccionado.");

            var banco = await ResolverBancoAsync(dto.BancoId, metodoPagoCatalogo.RequiereBanco);
            if (dto.CuentaBancariaDestinoId.HasValue &&
                (banco is null || !metodoPagoCatalogo.RequiereBanco || _movimientoFinancieroRepository is null || usuarioId is not > 0))
                throw new BusinessRuleException("El destino bancario exige banco, medio bancario y un operador autorizado.");

            if(dto.CajaSesionDestinoId.HasValue && (_movimientoFinancieroRepository is null || usuarioId is not > 0
                || !string.Equals(metodoPagoCatalogo.Tipo,"Efectivo",StringComparison.OrdinalIgnoreCase)))
                throw new BusinessRuleException("La sesión de caja solo admite cobros en efectivo con un operador válido.");

            RecalcularPago(factura);
            if (factura.SaldoPendiente <= 0)
                throw new BusinessRuleException("La factura ya se encuentra pagada.");

            if (dto.SaldoEsperado.HasValue && dto.SaldoEsperado.Value != factura.SaldoPendiente)
                throw new ConflictException("El saldo cambió. Consulta la factura antes de confirmar otro cobro.");

            var montoAplicado = montoRecibido;
            var cambio = 0m;
            if (montoRecibido > factura.SaldoPendiente)
            {
                if (dto.Conversion is not null||!metodoPagoCatalogo.PermiteCambio)
                    throw new BusinessRuleException("El pago no puede superar el saldo pendiente de la factura para el método de pago seleccionado.");

                montoAplicado = factura.SaldoPendiente;
                cambio = Math.Round(montoRecibido - montoAplicado, 2, MidpointRounding.AwayFromZero);
            }

            var fechaConfirmada=dto.Conversion is not null
                ? await _movimientoFinancieroRepository!.FechaOperacionDocumentoFxAsync(usuarioId!.Value)
                : dto.FechaPago is DateTime fecha ? (fecha.Kind==DateTimeKind.Unspecified?DateTime.SpecifyKind(fecha,DateTimeKind.Utc):fecha.ToUniversalTime()) : DateTime.UtcNow;
            var pago = new FacturaPago
            {
                ClaveIdempotenciaHash = clave,
                HuellaSolicitud = huella,
                FechaPago = fechaConfirmada,
                Monto = montoAplicado,
                MontoRecibido = montoRecibido,
                Cambio = cambio,
                MetodoPagoId = metodoPagoCatalogo.Id,
                MetodoPagoCatalogo = metodoPagoCatalogo,
                MetodoPago = DerivarMetodoPagoLegacy(metodoPagoCatalogo),
                MetodoPagoCodigoSnapshot = metodoPagoCatalogo.Codigo,
                MetodoPagoNombreSnapshot = metodoPagoCatalogo.Nombre,
                BancoId = banco?.Id,
                Banco = banco,
                BancoCodigoSnapshot = banco?.Codigo,
                BancoNombreSnapshot = banco?.Nombre,
                Referencia = referencia,
                Observaciones = Normalizar(dto.Observaciones, 500),
                CreadoPorUsuarioId = usuarioId,
                CreadoPorNombreUsuario = Normalizar(nombreUsuario, 150)
            };
            factura.Pagos.Add(pago);

            RecalcularPago(factura);
            await SincronizarMovimientoVentaAsync(factura);
            await _repository.SaveChangesAsync();
            if (dto.CuentaBancariaDestinoId is int cuenta)
            {
                if(dto.Conversion is not null)
                    await _movimientoFinancieroRepository!.VincularCobroBancoFxAsync(pago,cuenta,factura.Moneda,usuarioId!.Value,dto.Conversion);
                else await _movimientoFinancieroRepository!.VincularCobroBancoAsync(pago,cuenta,factura.Moneda,usuarioId!.Value);
            }
            if (dto.CajaSesionDestinoId is int sesion)
                await _movimientoFinancieroRepository!.VincularPagoCajaAsync(sesion,pago.Id,null,
                    pago.Monto,factura.Moneda,pago.FechaPago,usuarioId!.Value);
            if (_auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Facturacion, AccionPermiso.Aplicar,
                    $"Pago registrado en factura {factura.NumeroFactura}.", factura.Id, entidad: "FacturaPago",
                    valoresAnteriores: anterior, valoresNuevos: new { PagoId = pago.Id, dto.Monto, dto.MetodoPago, dto.Referencia,
                        factura.Estado, factura.TotalPagado, factura.SaldoPendiente });
            var confirmado=await ToDtoAsync(factura);confirmado.PagoConfirmadoId=pago.Id;return confirmado;
        });
    }

    public Task<FacturaDto?> RecuperarPagoAsync(int facturaId, string? claveIdempotencia)
    {
        var clave = HashClave(claveIdempotencia);
        return _repository.EjecutarOperacionAsync<FacturaDto?>(facturaId, async factura =>
        {
            var pago=factura.Pagos.SingleOrDefault(p=>p.ClaveIdempotenciaHash==clave);
            if(pago is null)return null;
            var resultado=await ToDtoAsync(factura);resultado.PagoConfirmadoId=pago.Id;return resultado;
        });
    }

    private static string HashClave(string? clave)
    {
        if (!Guid.TryParseExact(clave, "D", out var uuid) || uuid == Guid.Empty)
            throw new BusinessRuleException("Se requiere una clave de idempotencia UUID válida.");
        return Hash(uuid.ToString("D"));
    }

    private static string Hash(string valor) =>
        Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(valor)));

    public async Task<FacturaDto> AnularPagoAsync(
        int facturaId,
        int pagoId,
        AnularFacturaPagoDto dto,
        int? usuarioId,
        string? nombreUsuario)
    {
        return await _repository.EjecutarOperacionAsync(facturaId, async factura =>
        {
            VerificarOperable(factura);
            var motivo = Normalizar(dto.Motivo, 500);
            if (string.IsNullOrWhiteSpace(motivo))
                throw new BusinessRuleException("Debe indicar el motivo de anulación del pago.");

            var pago = factura.Pagos.FirstOrDefault(p => p.Id == pagoId);
            if (pago is null)
                throw new BusinessRuleException("El pago indicado no pertenece a la factura.");
            if (pago.Anulado)
                throw new BusinessRuleException("El pago ya se encuentra anulado.");

            var anterior = new { factura.Estado, factura.TotalPagado, factura.SaldoPendiente };
            if (_movimientoFinancieroRepository is not null && usuarioId is int actor)
            {
                await _movimientoFinancieroRepository.RevertirCobroBancoAsync(pago.Id,motivo,actor);
                await _movimientoFinancieroRepository.RevertirPagoCajaAsync(pago.Id,null,motivo,actor);
            }
            if (_movimientoFinancieroRepository is not null && factura.VentaId > 0)
                await _movimientoFinancieroRepository.VerificarReversionCobroSinConciliacionAsync(factura.VentaId);

            pago.Anulado = true;
            pago.FechaAnulacion = DateTime.UtcNow;
            pago.AnuladoPorUsuarioId = usuarioId;
            pago.AnuladoPorNombreUsuario = Normalizar(nombreUsuario, 150);
            pago.MotivoAnulacion = motivo;
            pago.FechaActualizacion = DateTime.UtcNow;

            RecalcularPago(factura);
            await SincronizarMovimientoVentaAsync(factura);
            await _repository.SaveChangesAsync();
            if (_auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Facturacion, AccionPermiso.Anular,
                    $"Pago {pagoId} anulado en factura {factura.NumeroFactura}.", pagoId, entidad: "FacturaPago",
                    valoresAnteriores: anterior,
                    valoresNuevos: new { dto.Motivo, factura.Estado, factura.TotalPagado, factura.SaldoPendiente });
            return await ToDtoAsync(factura);
        });
    }

    public async Task<FacturaDto> CambiarEstadoAsync(
        int facturaId,
        CambiarEstadoFacturaDto dto,
        int? usuarioId,
        string? nombreUsuario)
    {
        return await _repository.EjecutarOperacionAsync(facturaId, async factura =>
        {
            if (!Enum.TryParse<EstadoFactura>(dto.Estado?.Trim(), true, out var nuevoEstado))
                throw new BusinessRuleException("El estado de factura no es válido.");
            if (nuevoEstado is EstadoFactura.Pagada or EstadoFactura.ParcialmentePagada)
                throw new BusinessRuleException("Los estados de pago se calculan automáticamente al registrar pagos.");
            if (nuevoEstado == EstadoFactura.Anulada)
                throw new BusinessRuleException("La anulación debe ejecutarse desde el flujo transaccional de la venta para revertir inventario.");
            if (nuevoEstado == EstadoFactura.Cancelada && await _repository.TieneCreditoVigenteEnFacturaAsync(factura.Id))
                throw new BusinessRuleException("Revierta las aplicaciones y anule la nota de crédito antes de cancelar la factura.");
            if (nuevoEstado == EstadoFactura.Cancelada && _reservasPedido is not null &&
                await _reservasPedido.TienePedidoParaVentaAsync(factura.VentaId))
                throw new BusinessRuleException("La factura de un pedido requiere un flujo de reversión comercial y física integrado.");
            if (!TransicionPermitida(factura.Estado, nuevoEstado))
                throw new BusinessRuleException($"No se permite cambiar una factura de {factura.Estado} a {nuevoEstado}.");

            var estadoAnterior = factura.Estado;
            factura.Estado = nuevoEstado;
            if (nuevoEstado == EstadoFactura.Cancelada)
            {
                var motivo = Normalizar(dto.Motivo, 500);
                if (string.IsNullOrWhiteSpace(motivo))
                    throw new BusinessRuleException("Debe indicar el motivo de cancelación.");
                factura.FechaAnulacion = DateTime.UtcNow;
                factura.AnuladaPorUsuarioId = usuarioId;
                factura.AnuladaPorNombreUsuario = Normalizar(nombreUsuario, 150);
                factura.MotivoAnulacion = motivo;
            }

            await _repository.SaveChangesAsync();
            if (_auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Facturacion, AccionPermiso.CambiarEstado,
                    $"Estado de factura {factura.NumeroFactura} actualizado de {estadoAnterior} a {factura.Estado}.",
                    factura.Id, entidad: "Factura", valoresAnteriores: new { Estado = estadoAnterior },
                    valoresNuevos: new { factura.Estado, dto.Motivo });
            return await ToDtoAsync(factura);
        });
    }

    public async Task<FacturaDto?> GetByIdParaEnlacePublicoValidadoAsync(int id)
    {
        var factura = await _repository.GetByIdParaEnlacePublicoValidadoAsync(id);
        return factura is null ? null : await ToDtoAsync(factura,privado:false);
    }

    private static void VerificarOperable(Factura factura)
    {
        if (factura.Estado is EstadoFactura.Anulada or EstadoFactura.Cancelada)
            throw new BusinessRuleException("No se pueden registrar operaciones sobre una factura anulada o cancelada.");
    }

    private async Task<CatalogoMetodoPago> ResolverMetodoPagoAsync(string? valor)
    {
        if (string.IsNullOrWhiteSpace(valor))
            throw new BusinessRuleException("El método de pago es obligatorio.");

        return await _repository.GetMetodoPagoPorCodigoONombreAsync(valor.Trim())
            ?? throw new BusinessRuleException($"El método de pago '{valor.Trim()}' no existe en el catálogo.");
    }

    private async Task<CatalogoBanco?> ResolverBancoAsync(int? bancoId, bool requerido)
    {
        if (!bancoId.HasValue || bancoId.Value <= 0)
        {
            if (requerido)
                throw new BusinessRuleException("Debe indicar un banco válido para el método de pago seleccionado.");
            return null;
        }

        return await _repository.GetBancoActivoPorIdAsync(bancoId.Value)
            ?? throw new BusinessRuleException("El banco indicado no existe o no se encuentra activo.");
    }

    private static MetodoPago DerivarMetodoPagoLegacy(CatalogoMetodoPago metodoPago)
    {
        if (Enum.TryParse<MetodoPago>(metodoPago.Codigo, true, out var porCodigo))
            return porCodigo;
        if (Enum.TryParse<MetodoPago>(metodoPago.Nombre, true, out var porNombre))
            return porNombre;
        return MetodoPago.Otro;
    }

    private static void RecalcularPago(Factura factura)
    {
        factura.TotalPagado = Math.Round(
            factura.Pagos.Where(p => !p.Anulado).Sum(p => p.Monto),
            2,
            MidpointRounding.AwayFromZero);
        factura.SaldoPendiente = Math.Max(0, Math.Round(factura.Total - factura.TotalPagado - factura.TotalCreditoAplicado, 2, MidpointRounding.AwayFromZero));

        if (factura.TotalPagado <= 0)
            factura.Estado = factura.FechaVencimiento.HasValue && factura.FechaVencimiento.Value < DateTime.UtcNow
                ? EstadoFactura.Vencida
                : EstadoFactura.Emitida;
        else if (factura.TotalPagado >= factura.Total)
            factura.Estado = EstadoFactura.Pagada;
        else
            factura.Estado = EstadoFactura.ParcialmentePagada;

        if (factura.Venta is not null)
            factura.Venta.EstadoPago = factura.TotalPagado <= 0
                ? EstadoPago.Pendiente
                : factura.TotalPagado >= factura.Total
                    ? EstadoPago.Pagado
                    : EstadoPago.Parcial;
    }

    private async Task SincronizarMovimientoVentaAsync(Factura factura)
    {
        if (_movimientoFinancieroRepository is null || factura.VentaId <= 0)
            return;

        var movimiento = await _movimientoFinancieroRepository.GetByVentaIdAsync(factura.VentaId);
        if (movimiento is null
            || !movimiento.EsAutomatico
            || movimiento.Tipo != TipoMovimientoFinanciero.Ingreso
            || movimiento.Categoria != CategoriaMovimientoFinanciero.Venta)
            return;

        movimiento.Estado = factura.Estado == EstadoFactura.Pagada
            ? EstadoMovimientoFinanciero.Pagado
            : EstadoMovimientoFinanciero.Pendiente;
        _movimientoFinancieroRepository.Update(movimiento);
    }

    private static bool TransicionPermitida(EstadoFactura actual, EstadoFactura siguiente) =>
        actual == siguiente ||
        (actual == EstadoFactura.Borrador && siguiente is EstadoFactura.Emitida or EstadoFactura.Cancelada) ||
        (actual == EstadoFactura.Emitida && siguiente is EstadoFactura.Vencida or EstadoFactura.Cancelada) ||
        (actual == EstadoFactura.Vencida && siguiente is EstadoFactura.Emitida or EstadoFactura.Cancelada);

    private static string? Normalizar(string? valor, int maximo)
    {
        var limpio = string.IsNullOrWhiteSpace(valor) ? null : valor.Trim();
        return limpio is not null && limpio.Length > maximo ? limpio[..maximo] : limpio;
    }

    private async Task<FacturaDto> ToDtoAsync(Factura f,bool privado=true)
    {
        var dto = ToDto(f);
        if(privado&&_movimientoFinancieroRepository is not null&&dto.Pagos.Count>0)
        {
            var snapshots=await _movimientoFinancieroRepository.ConsultarLiquidacionesDocumentoAsync(dto.Pagos.Select(p=>p.Id).ToArray(),true);
            if(snapshots is not null)
            {
                var porPago=snapshots.ToDictionary(x=>x.PagoId);
                foreach(var pago in dto.Pagos)if(porPago.TryGetValue(pago.Id,out var snapshot))pago.LiquidacionFx=snapshot;
            }
        }
        if (_empresaDocumentoIdentity is not null)
        {
            var identidad = await _empresaDocumentoIdentity.ObtenerAsync(escritura: false);
            dto.EmpresaLogoUrl = identidad.LogoUrl;
            if(_regional is not null)
            {
                var loc=await _regional.ResumenAsync(identidad,identidad.ZonaHoraria);
                dto.LocalePresentacion=loc.Locale;dto.ZonaPresentacion=loc.ZonaHoraria;
            }
            if(_monedaOperacion is not null)
            {
                var unidad=await _monedaOperacion.ResolverOperacionAsync();
                if(!unidad.Legado&&unidad.Codigo==dto.Moneda)dto.DecimalesPresentacion=unidad.Decimales;
            }
            return dto;
        }
        var empresa = await _empresaConfiguracionService.GetActivaAsync();
        dto.EmpresaLogoUrl = empresa?.LogoUrl;
        dto.EmpresaEslogan = empresa?.Eslogan;
        dto.EmpresaTextoFactura = empresa?.TextoFactura;
        dto.EmpresaTextoLegal = empresa?.TextoLegal;
        dto.EmpresaCopyright = empresa?.MostrarCopyright == true ? empresa.Copyright : null;
        return dto;
    }

    private static FacturaDto ToDto(Factura f)
    {
        var detalles = f.Detalles.Select(d => new FacturaDetalleDto
        {
            ProductoId = d.ProductoId,
            ProductoVarianteId = d.ProductoVarianteId,
            ProductoCodigo = string.IsNullOrWhiteSpace(d.ProductoCodigo) ? d.VarianteSku : d.ProductoCodigo,
            ProductoNombre = d.ProductoNombre,
            ProductoMarca = d.ProductoMarca,
            ProductoModelo = d.ProductoModelo,
            VarianteColor = d.VarianteColor,
            VarianteTalla = d.VarianteTalla,
            VarianteSku = d.VarianteSku,
            Cantidad = d.Cantidad,
            PrecioUnitario = d.PrecioUnitario,
            Descuento = d.Descuento,
            Impuesto = d.Impuesto,
            Subtotal = d.Subtotal,
            TotalLinea = d.TotalLinea == 0 ? d.Subtotal : d.TotalLinea,
            Observaciones = d.Observaciones
        }).ToList();

        var importeBruto = f.ImporteBruto > 0 ? f.ImporteBruto : detalles.Sum(d => d.Cantidad * d.PrecioUnitario);
        var impuestos = f.Venta?.ImpuestosAplicados.Select(i => new ImpuestoAplicadoDto
        {
            ImpuestoId = i.ImpuestoId,ReglaImpuestoPerfilFiscalId=i.ReglaImpuestoPerfilFiscalId,
            Nombre = i.ImpuestoNombreSnapshot,
            Codigo = i.ImpuestoCodigoSnapshot,
            Tasa = i.TasaSnapshot,
            BaseImponible = i.BaseImponible,
            Monto = i.MontoAplicado,
            IncluidoEnPrecio = i.IncluidoEnPrecioSnapshot
        }).ToList() ?? new List<ImpuestoAplicadoDto>();

        var totalDespuesDescuento = Math.Max(0, importeBruto - f.Descuento);
        if (impuestos.Count > 0 && impuestos.All(i => !i.IncluidoEnPrecio) && Math.Abs(f.Total - totalDespuesDescuento) <= 0.01m)
            foreach (var impuesto in impuestos) impuesto.IncluidoEnPrecio = true;

        var impuestoIncluido = impuestos.Where(i => i.IncluidoEnPrecio).Sum(i => i.Monto);
        var impuestoAdicional = impuestos.Where(i => !i.IncluidoEnPrecio).Sum(i => i.Monto);
        var pagos = f.Pagos.OrderByDescending(p => p.FechaPago).Select(p => new FacturaPagoDto
        {
            Id = p.Id,
            FechaPago = p.FechaPago,
            Monto = p.Monto,
            MontoRecibido = p.MontoRecibido > 0 ? p.MontoRecibido : p.Monto,
            Cambio = p.Cambio,
            MetodoPago = p.MetodoPagoNombreSnapshot ?? p.MetodoPagoCatalogo?.Nombre ?? p.MetodoPago.ToString(),
            BancoId = p.BancoId,
            BancoCodigo = p.BancoCodigoSnapshot ?? p.Banco?.Codigo,
            BancoNombre = p.BancoNombreSnapshot ?? p.Banco?.Nombre,
            Referencia = p.Referencia,
            Observaciones = p.Observaciones,
            Anulado = p.Anulado,
            FechaAnulacion = p.FechaAnulacion,
            MotivoAnulacion = p.MotivoAnulacion
        }).ToList();
        var totalPagado = pagos.Where(p => !p.Anulado).Sum(p => p.Monto);
        var cerrado = f.Estado is EstadoFactura.Anulada or EstadoFactura.Cancelada;
        var saldoPendiente = cerrado ? 0m :
            Math.Max(0, Math.Round(f.Total - totalPagado - f.TotalCreditoAplicado, 2, MidpointRounding.AwayFromZero));

        return new FacturaDto
        {
            CobroIdempotente = true,
            Id = f.Id,
            VentaId = f.VentaId,
            NumeroVentaOrigen = f.Venta?.NumeroVenta ?? string.Empty,
            NumeroFactura = f.NumeroFactura,PerfilFiscalRegionalId=f.PerfilFiscalRegionalId,NumeroSerieInterna=f.NumeroSerieInterna,SucursalFiscalId=f.SucursalFiscalId,
            CodigoInterno = f.CodigoInterno,
            FechaEmision = f.FechaEmision,
            FechaVencimiento = f.FechaVencimiento,
            Estado = f.Estado.ToString(),
            Moneda = f.Moneda,
            CondicionPago = f.CondicionPago,
            Referencia = f.Referencia,
            EmpresaNombre = f.EmpresaNombre,
            EmpresaRTN = f.EmpresaRTN,
            EmpresaTelefono = f.EmpresaTelefono,
            EmpresaCorreo = f.EmpresaCorreo,
            EmpresaDireccion = f.EmpresaDireccion,
            ClienteNombre = f.ClienteNombre,
            ClienteTelefono = f.ClienteTelefono,
            ClienteIdentidadORTN = f.ClienteIdentidadORTN,
            ClienteCorreo = f.ClienteCorreo,
            ClienteDireccion = f.ClienteDireccion,
            VendedorNombreUsuario = f.VendedorNombreUsuario,
            GeneradaPorNombreUsuario = f.GeneradaPorNombreUsuario,
            ImporteBruto = importeBruto,
            Subtotal = f.Subtotal,
            Descuento = f.Descuento,
            Impuesto = f.Impuesto,
            ImpuestoIncluido = impuestoIncluido,
            ImpuestoAdicional = impuestoAdicional,
            CostoEnvio = f.CostoEnvio,
            CostoEnvioId = f.CostoEnvioId,
            CostoEnvioNombre = f.CostoEnvioNombreSnapshot,
            CostoEnvioDepartamento = f.CostoEnvioDepartamentoSnapshot,
            CostoEnvioCiudad = f.CostoEnvioCiudadSnapshot,
            CostoEnvioZona = f.CostoEnvioZonaSnapshot,
            CostoEnvioModalidad = f.CostoEnvioModalidadSnapshot,
            EnvioExonerado = f.EnvioExonerado,
            MotivoExoneracionEnvio = f.MotivoExoneracionEnvio,
            Total = f.Total,
            TotalPagado = totalPagado,
            TotalCreditoAplicado = f.TotalCreditoAplicado,
            EstadoLiquidacion = !cerrado && saldoPendiente == 0m && f.TotalCreditoAplicado > 0m ? "LiquidadaConCredito" : f.Estado.ToString(),
            SaldoPendiente = saldoPendiente,
            MetodoPago = f.MetodoPagoNombreSnapshot ?? f.Venta?.MetodoPagoCatalogo?.Nombre ?? f.Venta?.MetodoPago.ToString() ?? string.Empty,
            EstadoPago = f.Venta?.EstadoPago.ToString() ?? string.Empty,
            Observaciones = f.Observaciones,
            Detalles = detalles,
            Pagos = pagos,
            DescuentosAplicados = f.Venta?.DescuentosAplicados.Select(d => new DescuentoAplicadoDto
            {
                DescuentoId = d.DescuentoId,
                Nombre = d.DescuentoNombreSnapshot,
                Codigo = d.DescuentoCodigoSnapshot,
                Tipo = d.TipoSnapshot.ToString(),
                Valor = d.ValorSnapshot,
                Monto = d.MontoAplicado
            }).ToList() ?? new List<DescuentoAplicadoDto>(),
            ImpuestosAplicados = impuestos,
            FechaAnulacion = f.FechaAnulacion,
            AnuladaPorNombreUsuario = f.AnuladaPorNombreUsuario,
            MotivoAnulacion = f.MotivoAnulacion
        };
    }
}
