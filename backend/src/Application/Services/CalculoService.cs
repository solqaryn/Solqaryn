using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public class CalculoService : ICalculoService
{
    private readonly IDescuentoRepository _descuentoRepository;
    private readonly IImpuestoRepository _impuestoRepository;
    private readonly ICostoEnvioRepository _costoEnvioRepository;
    private readonly IMonedaOperacionService? _monedaOperacion;
    private readonly IFiscalInternoService? _fiscalInterno;
    private async Task<int> PrecisionAsync()=>_monedaOperacion is null?2:(await _monedaOperacion.ResolverOperacionAsync()).Decimales;

    public CalculoService(
        IDescuentoRepository descuentoRepository,
        IImpuestoRepository impuestoRepository,
        ICostoEnvioRepository costoEnvioRepository, IMonedaOperacionService? monedaOperacion=null,IFiscalInternoService? fiscalInterno=null)
    {
        _descuentoRepository = descuentoRepository;
        _impuestoRepository = impuestoRepository;
        _costoEnvioRepository = costoEnvioRepository;
        _monedaOperacion=monedaOperacion;_fiscalInterno=fiscalInterno;
    }

    public Task<ResultadoCalculoDto> CalcularVentaAsync(
        List<DetalleCalculoInput> detalles,
        int? clienteId,
        int? rolIdUsuario,
        string? codigoPromocional,
        int? costoEnvioId = null,
        bool envioExonerado = false,
        string? motivoExoneracionEnvio = null) =>
        CalcularVentaCoreAsync(detalles, clienteId, rolIdUsuario, codigoPromocional, costoEnvioId,
            envioExonerado, motivoExoneracionEnvio, esTienda: false);

    public Task<ResultadoCalculoDto> CalcularVentaTiendaAsync(
        List<DetalleCalculoInput> detalles, int clienteId, int costoEnvioId) =>
        CalcularVentaCoreAsync(detalles, clienteId, null, null, costoEnvioId,
            false, null, esTienda: true);

    private async Task<ResultadoCalculoDto> CalcularVentaCoreAsync(
        List<DetalleCalculoInput> detalles, int? clienteId, int? rolIdUsuario,
        string? codigoPromocional, int? costoEnvioId, bool envioExonerado,
        string? motivoExoneracionEnvio, bool esTienda)
    {
        var precision=await PrecisionAsync();
        if (esTienda && (clienteId is not > 0 || costoEnvioId is not > 0))
            throw new BusinessRuleException("El checkout requiere cliente y tarifa vigentes.");
        var brutoLineas = RedondearMoneda(precision, detalles.Sum(d=>CalcularSubtotalLinea(precision,d)));
        var envio = await ResolverEnvioAsync(precision, costoEnvioId, envioExonerado, motivoExoneracionEnvio, brutoLineas, esTienda);
        // El ERP legacy descompone envío incluido. La tienda presenta envío
        // adicional: no descontarlo del precio de los productos ni prorratear
        // impuestos/descuentos sobre el envío.
        var importeBruto = esTienda ? RedondearMoneda(precision, brutoLineas + envio.Monto) : brutoLineas;
        var importeProductos = esTienda ? brutoLineas : RedondearMoneda(precision, Math.Max(0, importeBruto - envio.Monto));
        var brutoReglas = esTienda ? importeProductos : importeBruto;
        var cantidadTotal = detalles.Sum(d => d.Cantidad);
        var ahora = DateTime.UtcNow;
        var descuentos = await _descuentoRepository.GetVigentesConRelacionesAsync(ahora);
        var codigoNormalizado = string.IsNullOrWhiteSpace(codigoPromocional)
            ? null
            : codigoPromocional.Trim().ToUpperInvariant();

        if (codigoNormalizado is not null && descuentos.All(d => d.CodigoPromocionalNormalizado != codigoNormalizado))
            throw new BusinessRuleException("El código promocional no existe o no está vigente.");

        var descuentosAplicados = new List<DescuentoAplicadoDto>();
        decimal totalDescuento = 0;

        foreach (var descuento in descuentos.OrderBy(d => d.Prioridad).ThenBy(d => d.Id))
        {
            if (esTienda && descuento.RequiereAprobacion) continue;
            if (codigoNormalizado is not null)
            {
                if (descuento.CodigoPromocionalNormalizado != codigoNormalizado) continue;
            }
            else if (!string.IsNullOrWhiteSpace(descuento.CodigoPromocionalNormalizado))
            {
                continue;
            }

            if (importeProductos <= 0) continue;
            if (descuento.MontoMinimo.HasValue && importeProductos < descuento.MontoMinimo.Value) continue;
            if (descuento.CantidadMinima.HasValue && cantidadTotal < descuento.CantidadMinima.Value) continue;
            if (descuento.Clientes.Any() && (!clienteId.HasValue || descuento.Clientes.All(c => c.ClienteId != clienteId.Value))) continue;
            if (descuento.Roles.Any() && (!rolIdUsuario.HasValue || descuento.Roles.All(r => r.RolId != rolIdUsuario.Value))) continue;

            var baseElegibleBruta = CalcularBaseElegible(precision,
                detalles,
                descuento.Productos.Select(p => p.ProductoId),
                descuento.Categorias.Select(c => c.CategoriaId));
            var baseElegible = AjustarBaseSinEnvio(precision, baseElegibleBruta, brutoReglas, importeProductos);
            if (baseElegible <= 0) continue;

            if (descuento.LimiteTotalUsos.HasValue &&
                await _descuentoRepository.ContarUsosAsync(descuento.Id) >= descuento.LimiteTotalUsos.Value)
                continue;

            if (descuento.LimiteUsosPorCliente.HasValue && clienteId.HasValue &&
                await _descuentoRepository.ContarUsosPorClienteAsync(descuento.Id, clienteId.Value) >= descuento.LimiteUsosPorCliente.Value)
                continue;

            var monto = descuento.Tipo == TipoDescuento.Porcentaje
                ? RedondearMoneda(precision, baseElegible * descuento.Valor / 100m)
                : RedondearMoneda(precision, descuento.Valor);

            if (descuento.MontoMaximoDescuento.HasValue && monto > descuento.MontoMaximoDescuento.Value)
                monto = RedondearMoneda(precision, descuento.MontoMaximoDescuento.Value);

            var disponible = RedondearMoneda(precision, Math.Max(0, importeProductos - totalDescuento));
            if (monto > disponible) monto = disponible;
            if (monto <= 0) continue;

            descuentosAplicados.Add(new DescuentoAplicadoDto
            {
                DescuentoId = descuento.Id,
                Nombre = descuento.Nombre,
                Codigo = descuento.CodigoPromocional,
                Tipo = descuento.Tipo.ToString(),
                Valor = descuento.Valor,
                Monto = monto
            });
            totalDescuento = RedondearMoneda(precision, totalDescuento + monto);

            if (!descuento.Acumulable) break;
        }

        var impuestosAplicados = await CalcularImpuestosAsync(precision,
            detalles,
            OperacionImpuesto.Venta,
            brutoReglas,
            importeProductos,
            totalDescuento,
            clienteId,
            proveedorId: null);

        return ConstruirResultado(precision,
            importeBruto,
            importeProductos,
            totalDescuento,
            descuentosAplicados,
            impuestosAplicados,
            envio);
    }

    public async Task<ResultadoCalculoDto> CalcularCompraAsync(List<DetalleCalculoInput> detalles, int? proveedorId)
    {
        var precision=await PrecisionAsync();
        var importeBruto = RedondearMoneda(precision, detalles.Sum(d=>CalcularSubtotalLinea(precision,d)));
        var impuestosAplicados = await CalcularImpuestosAsync(precision,
            detalles,
            OperacionImpuesto.Compra,
            importeBruto,
            importeBruto,
            totalDescuento: 0,
            clienteId: null,
            proveedorId);

        return ConstruirResultado(precision,
            importeBruto,
            importeBruto,
            totalDescuento: 0,
            descuentosAplicados: new List<DescuentoAplicadoDto>(),
            impuestosAplicados,
            new EnvioResuelto());
    }

    private async Task<EnvioResuelto> ResolverEnvioAsync(int precision,
        int? costoEnvioId,
        bool exonerado,
        string? motivoExoneracion,
        decimal importeBruto,
        bool adicional = false)
    {
        if (exonerado)
        {
            if (string.IsNullOrWhiteSpace(motivoExoneracion))
                throw new BusinessRuleException("Debe indicar el motivo de exoneración del envío.");

            return new EnvioResuelto
            {
                Exonerado = true,
                MotivoExoneracion = motivoExoneracion.Trim()
            };
        }

        CostoEnvio? costo = costoEnvioId.HasValue
            ? await _costoEnvioRepository.GetByIdAsync(costoEnvioId.Value)
            : await _costoEnvioRepository.GetPredeterminadoVigenteAsync(DateTime.UtcNow);

        if (costo is null)
            throw new BusinessRuleException("No existe un costo de envío vigente para aplicar a la venta.");
        if (!costo.EstaVigente(DateTime.UtcNow))
            throw new BusinessRuleException("El costo de envío seleccionado no está vigente.");
        if (costo.Monto < 0)
            throw new BusinessRuleException("La tarifa de envío no puede ser negativa.");
        if (!adicional && costo.Monto > importeBruto)
            throw new BusinessRuleException("El costo de envío no puede superar el total comercial de la venta.");

        return new EnvioResuelto
        {
            Id = costo.Id,
            Nombre = costo.Nombre,
            Departamento = costo.Departamento,
            Ciudad = costo.Ciudad,
            Zona = costo.Zona,
            Modalidad = costo.Modalidad,
            Monto = RedondearMoneda(precision, costo.Monto)
        };
    }

    private static ResultadoCalculoDto ConstruirResultado(int precision,
        decimal importeBruto,
        decimal importeProductos,
        decimal totalDescuento,
        List<DescuentoAplicadoDto> descuentosAplicados,
        List<ImpuestoAplicadoDto> impuestosAplicados,
        EnvioResuelto envio)
    {
        importeBruto = RedondearMoneda(precision, importeBruto);
        importeProductos = RedondearMoneda(precision, importeProductos);
        totalDescuento = RedondearMoneda(precision, totalDescuento);
        var impuestoIncluido = RedondearMoneda(precision, impuestosAplicados.Where(i => i.IncluidoEnPrecio).Sum(i => i.Monto));
        var impuestoAdicional = RedondearMoneda(precision, impuestosAplicados.Where(i => !i.IncluidoEnPrecio).Sum(i => i.Monto));

        // El subtotal y el impuesto incluido describen el precio comercial antes
        // del descuento. El descuento se presenta y descuenta como componente separado.
        var subtotalNeto = RedondearMoneda(precision, Math.Max(0, importeProductos - impuestoIncluido));
        var total = RedondearMoneda(precision, Math.Max(0,
            subtotalNeto + impuestoIncluido + impuestoAdicional + envio.Monto - totalDescuento));

        // Invariante monetaria de documento: después de redondear todos los componentes
        // a la precisión de la moneda, el total persistible siempre se deriva de esos mismos componentes.
        var totalConciliado = RedondearMoneda(precision,
            subtotalNeto + impuestoIncluido + impuestoAdicional + envio.Monto - totalDescuento);
        if (total != Math.Max(0, totalConciliado))
            throw new BusinessRuleException("No fue posible conciliar los componentes monetarios del documento a la unidad menor de la moneda.");

        return new ResultadoCalculoDto
        {
            ImporteBruto = importeBruto,
            ImporteProductos = importeProductos,
            Subtotal = subtotalNeto,
            DescuentosAplicados = descuentosAplicados,
            TotalDescuento = totalDescuento,
            ImpuestosAplicados = impuestosAplicados,
            TotalImpuesto = RedondearMoneda(precision, impuestoIncluido + impuestoAdicional),
            ImpuestoIncluido = impuestoIncluido,
            ImpuestoAdicional = impuestoAdicional,
            CostoEnvioId = envio.Id,
            CostoEnvioNombre = envio.Nombre,
            CostoEnvioDepartamento = envio.Departamento,
            CostoEnvioCiudad = envio.Ciudad,
            CostoEnvioZona = envio.Zona,
            CostoEnvioModalidad = envio.Modalidad,
            CostoEnvio = RedondearMoneda(precision, envio.Monto),
            EnvioExonerado = envio.Exonerado,
            MotivoExoneracionEnvio = envio.MotivoExoneracion,
            Total = total
        };
    }

    public async Task RegistrarUsoVentaAsync(int ventaId, int? clienteId, List<VentaDescuento> descuentos, List<VentaImpuesto> impuestos)
    {
        foreach (var d in descuentos)
        {
            await _descuentoRepository.AddHistorialAsync(new HistorialUsoDescuento
            {
                DescuentoId = d.DescuentoId,
                VentaId = ventaId,
                ClienteId = clienteId,
                MontoAplicado = d.MontoAplicado
            });

            var entidad = await _descuentoRepository.GetByIdAsync(d.DescuentoId);
            if (entidad is not null)
            {
                entidad.UsosRealizados += 1;
                _descuentoRepository.Update(entidad);
            }
        }

        foreach (var i in impuestos)
        {
            await _impuestoRepository.AddHistorialAsync(new HistorialAplicacionImpuesto
            {
                ImpuestoId = i.ImpuestoId,
                DocumentoTipo = "Venta",
                DocumentoId = ventaId,
                BaseImponible = i.BaseImponible,
                TasaAplicada = i.TasaSnapshot,
                MontoAplicado = i.MontoAplicado
            });
        }

        await _descuentoRepository.SaveChangesAsync();
        await _impuestoRepository.SaveChangesAsync();
    }

    public async Task RegistrarUsoCompraAsync(int compraId, List<CompraImpuesto> impuestos)
    {
        foreach (var i in impuestos)
        {
            await _impuestoRepository.AddHistorialAsync(new HistorialAplicacionImpuesto
            {
                ImpuestoId = i.ImpuestoId,
                DocumentoTipo = "Compra",
                DocumentoId = compraId,
                BaseImponible = i.BaseImponible,
                TasaAplicada = i.TasaSnapshot,
                MontoAplicado = i.MontoAplicado
            });
        }

        await _impuestoRepository.SaveChangesAsync();
    }

    // Reuse the fiscal engine without applying storefront discounts a second time.
    public async Task<List<ImpuestoAplicadoDto>> CalcularImpuestosCheckoutPublicoAsync(
        List<DetalleCalculoInput> preciosBase, List<DetalleCalculoInput> preciosVigentes, DateTime fechaUtc)
    {
        var precision=await PrecisionAsync();
        if (preciosBase.Count == 0 || preciosBase.Count != preciosVigentes.Count ||
            !preciosBase.Zip(preciosVigentes).All(p => p.First.ProductoId == p.Second.ProductoId &&
                p.First.CategoriaId == p.Second.CategoriaId && p.First.Cantidad == p.Second.Cantidad &&
                p.Second.PrecioUnitario > 0 && p.First.PrecioUnitario >= p.Second.PrecioUnitario))
            throw new BusinessRuleException("Las bases fiscales del checkout no coinciden.");
        var bruto = RedondearMoneda(precision, preciosBase.Sum(d=>CalcularSubtotalLinea(precision,d)));
        return await CalcularImpuestosAsync(precision, preciosBase, OperacionImpuesto.Venta, bruto, bruto, 0,
            clienteId: null, proveedorId: null, detallesNetos: preciosVigentes, fechaUtc: fechaUtc);
    }

    public async Task<List<ImpuestoAplicadoDto>> CalcularImpuestosPedidoAsync(List<DetalleCalculoInput> preciosAcordados, int clienteId)
        => await CalcularImpuestosPedidoConPrecisionAsync(preciosAcordados,clienteId,await PrecisionAsync());

    public Task<List<ImpuestoAplicadoDto>> CalcularImpuestosPedidoConPrecisionAsync(List<DetalleCalculoInput> preciosAcordados,int clienteId,int precision)
    {
        PrecisionMonetaria.ExigirRepresentable(precision);
        if (clienteId <= 0 || preciosAcordados.Count == 0)
            throw new BusinessRuleException("El pedido requiere cliente y líneas válidos.");
        var bruto = RedondearMoneda(precision, preciosAcordados.Sum(d=>CalcularSubtotalLinea(precision,d)));
        return CalcularImpuestosAsync(precision, preciosAcordados, OperacionImpuesto.Venta, bruto, bruto, 0, clienteId, proveedorId: null);
    }

    private async Task<List<ImpuestoAplicadoDto>> CalcularImpuestosAsync(int precision,
        List<DetalleCalculoInput> detalles,
        OperacionImpuesto operacion,
        decimal importeBruto,
        decimal importeProductos,
        decimal totalDescuento,
        int? clienteId,
        int? proveedorId,
        List<DetalleCalculoInput>? detallesNetos = null, DateTime? fechaUtc = null)
    {
        var candidatos = await _impuestoRepository.GetVigentesConRelacionesAsync(fechaUtc ?? DateTime.UtcNow, operacion);
        if(_fiscalInterno is not null)await _fiscalInterno.ValidarImpuestosAsync(candidatos.ToArray());
        var impuestosAplicados = new List<ImpuestoAplicadoDto>();
        var ordenados = candidatos.OrderBy(i => i.Prioridad);

        foreach (var impuesto in detallesNetos is null ? ordenados : ordenados.ThenBy(i => i.Id))
        {
            if (operacion == OperacionImpuesto.Venta &&
                clienteId.HasValue &&
                impuesto.ClientesExentos.Any(c => c.ClienteId == clienteId.Value))
                continue;

            if (operacion == OperacionImpuesto.Compra &&
                proveedorId.HasValue &&
                impuesto.ProveedoresExentos.Any(p => p.ProveedorId == proveedorId.Value))
                continue;

            var baseElegibleBruta = CalcularBaseElegible(precision,
                detalles,
                impuesto.Productos.Select(p => p.ProductoId),
                impuesto.Categorias.Select(c => c.CategoriaId));
            var baseElegibleProductos = AjustarBaseSinEnvio(precision, baseElegibleBruta, importeBruto, importeProductos);
            if (baseElegibleProductos <= 0) continue;

            var descuentoProrrateado = importeProductos <= 0
                ? 0
                : RedondearMoneda(precision, totalDescuento * (baseElegibleProductos / importeProductos));

            // El descuento reduce el total final, pero no reescribe la composición
            // histórica de un impuesto que ya estaba incluido en el precio comercial.
            var importeSujeto = RedondearMoneda(precision, impuesto.IncluidoEnPrecio || impuesto.SeCalculaAntesDescuento
                ? baseElegibleProductos
                : detallesNetos is not null
                    ? CalcularBaseElegible(precision, detallesNetos, impuesto.Productos.Select(p => p.ProductoId),
                        impuesto.Categorias.Select(c => c.CategoriaId))
                    : Math.Max(0, baseElegibleProductos - descuentoProrrateado));

            decimal baseImponible;
            decimal monto;

            if (impuesto.IncluidoEnPrecio)
            {
                if (impuesto.Tipo == TipoImpuesto.Porcentaje)
                {
                    if (impuesto.Tasa <= 0) continue;
                    baseImponible = RedondearMoneda(precision,
                        importeSujeto / (1m + impuesto.Tasa / 100m));
                    monto = RedondearMoneda(precision, importeSujeto - baseImponible);
                }
                else
                {
                    monto = RedondearMoneda(precision, Math.Min(impuesto.MontoFijo ?? 0, importeSujeto));
                    baseImponible = RedondearMoneda(precision, Math.Max(0, importeSujeto - monto));
                }
            }
            else
            {
                baseImponible = RedondearMoneda(precision, importeSujeto);
                monto = impuesto.Tipo == TipoImpuesto.Porcentaje
                    ? RedondearMoneda(precision, baseImponible * impuesto.Tasa / 100m)
                    : RedondearMoneda(precision, impuesto.MontoFijo ?? 0);
            }

            if (monto <= 0) continue;

            impuestosAplicados.Add(new ImpuestoAplicadoDto
            {
                ImpuestoId = impuesto.Id,ReglaImpuestoPerfilFiscalId=impuesto.ReglaImpuestoPerfilFiscalId,
                Nombre = impuesto.Nombre,
                Codigo = impuesto.Codigo,
                Tasa = impuesto.Tasa,
                BaseImponible = baseImponible,
                Monto = monto,
                IncluidoEnPrecio = impuesto.IncluidoEnPrecio
            });

            if (!impuesto.Acumulativo) break;
        }

        return impuestosAplicados;
    }

    private static decimal AjustarBaseSinEnvio(int precision, decimal baseElegibleBruta, decimal importeBruto, decimal importeProductos)
    {
        if (importeBruto <= 0 || importeProductos >= importeBruto)
            return RedondearMoneda(precision, baseElegibleBruta);
        return RedondearMoneda(precision, baseElegibleBruta * (importeProductos / importeBruto));
    }

    private static decimal CalcularBaseElegible(int precision,
        List<DetalleCalculoInput> detalles,
        IEnumerable<int> productoIds,
        IEnumerable<int> categoriaIds)
    {
        var productos = productoIds.ToHashSet();
        var categorias = categoriaIds.ToHashSet();

        if (productos.Count == 0 && categorias.Count == 0)
            return RedondearMoneda(precision, detalles.Sum(d=>CalcularSubtotalLinea(precision,d)));

        return RedondearMoneda(precision, detalles
            .Where(d => productos.Contains(d.ProductoId) ||
                (d.CategoriaId.HasValue && categorias.Contains(d.CategoriaId.Value)))
            .Sum(d=>CalcularSubtotalLinea(precision,d)));
    }

    private static decimal CalcularSubtotalLinea(int precision, DetalleCalculoInput detalle) =>
        RedondearMoneda(precision, detalle.Cantidad * detalle.PrecioUnitario);

    private static decimal RedondearMoneda(int precision, decimal valor) =>
        PrecisionMonetaria.Redondear(valor,precision);

    private sealed class EnvioResuelto
    {
        public int? Id { get; init; }
        public string? Nombre { get; init; }
        public string? Departamento { get; init; }
        public string? Ciudad { get; init; }
        public string? Zona { get; init; }
        public string? Modalidad { get; init; }
        public decimal Monto { get; init; }
        public bool Exonerado { get; init; }
        public string? MotivoExoneracion { get; init; }
    }
}
