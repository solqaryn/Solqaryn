using System.Text.Json;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Application.Services;

public partial class VentaService
{
    /// <summary>
    /// Confirmed order -> existing physical reservation -> sale -> invoice.
    /// The unique reservation/order relation is the durable conversion identity;
    /// all mutations, including stock, audit and the receivable, are atomic.
    /// </summary>
    public async Task<VentaDto> FacturarPedidoAsync(int pedidoId, FacturarPedidoVentaDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var metodo = dto.MetodoPago?.Trim();
        if (pedidoId <= 0 || string.IsNullOrWhiteSpace(metodo) || metodo.Length > 100 ||
            dto.TotalEsperado is null || dto.TotalEsperado < 0m)
            throw new BusinessRuleException("Indica el pedido, el método de pago y el total acordado.");
        if (_currentUser.UsuarioId is not > 0)
            throw new ForbiddenAccessException("Facturar un pedido exige un usuario autenticado.");
        var usuario = _currentUser.UsuarioId.Value;
        var pedidos = _pedidos ?? throw new InvalidOperationException("Repositorio de pedidos no configurado.");
        var reservas = _reservasPedido ?? throw new InvalidOperationException("Repositorio de reservas no configurado.");
        var existencias = _existenciasPedido ?? throw new InvalidOperationException("Inventario físico no configurado.");
        var preparaciones = _preparacionesPedido ?? throw new InvalidOperationException("Preparación no configurada.");
        var identidad = _empresaDocumentoIdentity ?? throw new InvalidOperationException("Identidad fiscal tenant no configurada.");
        VentaDto? resultado = null;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            resultado = null;
            var pedido = await pedidos.GetByIdForUpdateAsync(pedidoId)
                ?? throw new ResourceNotFoundException("Pedido no encontrado.");
            if (pedido.Estado != EstadoPedidoVenta.Confirmado)
                throw new BusinessRuleException("Solo un pedido confirmado puede facturarse.");
            pedido.ValidarDocumento();
            if (pedido.Total != dto.TotalEsperado)
                throw new BusinessRuleException("El total del pedido cambió; actualiza antes de facturar.");
            var reserva = await reservas.GetByPedidoVentaIdAsync(pedidoId, tracking: true)
                ?? throw new BusinessRuleException("El pedido no tiene una reserva física.");
            if (reserva.VentaId is int ventaId)
            {
                var previa = await _ventaRepository.GetByIdAsync(ventaId)
                    ?? throw new ResourceNotFoundException("Venta del pedido no disponible para el usuario.");
                if (reserva.Estado != EstadoReservaInventario.Consumida || previa.Factura is null ||
                    previa.Estado != EstadoDocumento.Confirmada || previa.Total != pedido.Total)
                    throw new BusinessRuleException("El pedido facturado tiene un vínculo inconsistente.");
                if (!string.Equals(previa.Factura.MetodoPagoCodigoSnapshot, metodo, StringComparison.OrdinalIgnoreCase))
                    throw new BusinessRuleException("El pedido ya fue facturado con otro método de pago.");
                resultado = ToDto(previa);
                return;
            }
            if (reserva.Estado != EstadoReservaInventario.Activa ||
                reserva.FechaExpiracion is DateTime vence && vence <= DateTime.UtcNow)
                throw new BusinessRuleException("La reserva del pedido no está activa y vigente.");
            reserva.ValidarDocumento();
            var preparacion = await preparaciones.GetByPedidoVentaIdForUpdateAsync(pedidoId);
            if (preparacion is not null &&
                (preparacion.ReservaInventarioId != reserva.Id ||
                preparacion.Estado is not (EstadoPreparacionPedidoVenta.PackingCompletado or
                    EstadoPreparacionPedidoVenta.Despachado or EstadoPreparacionPedidoVenta.Entregado)))
                throw new BusinessRuleException("Completa la preparación logística existente antes de facturar.");

            var fiscal = pedido.FiscalCheckout;
            var monedaOperacion = _monedaOperacion is null ? null : await _monedaOperacion.ResolverOperacionAsync();
            var precision = fiscal?.Precision ?? monedaOperacion?.Decimales ?? 2;
            if (fiscal?.Version == 2 && (monedaOperacion is null || fiscal.CodigoMoneda != monedaOperacion.Codigo ||
                fiscal.Precision != monedaOperacion.Decimales))
                throw new BusinessRuleException("La unidad monetaria histórica del pedido no coincide con su empresa.");
            var detalles = pedido.Detalles.OrderBy(d => d.Id).ToArray();
            if (detalles.Any(d => d.ProductoVarianteId is not > 0 || d.Cantidad <= 0 ||
                d.Cantidad > int.MaxValue || decimal.Truncate(d.Cantidad) != d.Cantidad ||
                FiscalCheckoutSnapshot.Moneda(d.PrecioUnitario, precision) != d.PrecioUnitario))
                throw new BusinessRuleException("El pedido requiere variantes físicas y cantidades/precios representables en factura.");
            var demanda = detalles.Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, (int)d.Cantidad)).ToArray();
            var pedidoPorVariante = demanda.GroupBy(d => d.ProductoVarianteId!.Value)
                .ToDictionary(g => g.Key, g => g.Sum(d => d.Cantidad));
            var reservaPorVariante = reserva.Detalles.GroupBy(d => d.ProductoVarianteId)
                .ToDictionary(g => g.Key, g => g.Sum(d => d.CantidadReservada));
            if (reserva.Detalles.Any(d => d.CantidadConsumida != 0) ||
                pedidoPorVariante.Count != reservaPorVariante.Count ||
                pedidoPorVariante.Any(p => !reservaPorVariante.TryGetValue(p.Key, out var n) || n != p.Value))
                throw new BusinessRuleException("La reserva no cubre exactamente las líneas del pedido.");

            var empresa = await identidad.ObtenerAsync(escritura: true);
            if (pedido.MonedaCheckout is not null &&
                !string.Equals(pedido.MonedaCheckout, empresa.Moneda, StringComparison.Ordinal))
                throw new BusinessRuleException("La moneda del pedido no coincide con la moneda de facturación.");
            var cliente = await _clienteRepository.GetByIdAsync(pedido.ClienteId)
                ?? throw new ResourceNotFoundException("Cliente del pedido no disponible.");
            if (!cliente.Activo)
                throw new BusinessRuleException("El cliente del pedido está inactivo.");
            var catalogo = await ResolverMetodoPagoAsync(metodo);
            if (!string.Equals(catalogo.Codigo, metodo, StringComparison.OrdinalIgnoreCase))
                throw new BusinessRuleException("Indica el código del método de pago activo.");
            if (pedido.CostoEnvio.HasValue && fiscal is null)
                throw new BusinessRuleException("El checkout histórico no contiene desglose fiscal. Requiere revisión comercial antes de facturar.");
            if (fiscal?.Lineas.Any(l => FiscalCheckoutSnapshot.Moneda(l.PrecioBase, precision) != l.PrecioBase) == true)
                throw new BusinessRuleException("El precio histórico no es representable en la precisión monetaria de factura.");

            if (_costeoPedido is not null) await _costeoPedido.PrepararAsync();
            // Lock both the legacy projection and authoritative physical stock.
            var stock = await _inventarioConcurrency.BloquearYValidarInventarioAsync(demanda);
            foreach (var d in demanda)
            {
                if (!stock.Productos.TryGetValue(d.ProductoId, out var p) || !p.Activo || p.Eliminado ||
                    p.TipoInventario != TipoInventario.MercaderiaVenta ||
                    !stock.Variantes.TryGetValue(d.ProductoVarianteId!.Value, out var v) ||
                    !v.Activo || v.Eliminado || v.ProductoId != d.ProductoId || (v.RequiereTrazabilidad && _trazabilidadPedido is null))
                    throw new BusinessRuleException("El pedido contiene productos no vendibles o variantes que requieren trazabilidad logística específica.");
            }
            foreach (var grupo in demanda.GroupBy(d => d.ProductoId))
                if (stock.Productos[grupo.Key].Cantidad < grupo.Sum(d => d.Cantidad))
                    throw new BusinessRuleException("La proyección del inventario del producto es insuficiente.");

            var asignaciones = reserva.Detalles.OrderBy(d => d.ProductoVarianteId)
                .ThenBy(d => d.AlmacenId).ThenBy(d => d.UbicacionAlmacenId).ToArray();
            var demandasFisicas = asignaciones.Select(d => new InventarioDemandaExistencia(
                stock.Variantes[d.ProductoVarianteId].ProductoId, d.ProductoVarianteId,
                d.AlmacenId, d.UbicacionAlmacenId, d.CantidadReservada)).ToArray();
            // Our own reservation is unavailable to other sales; validate reserved,
            // not available, and do not release it until the same transaction consumes it.
            var fisico = await existencias.BloquearYValidarExistenciasAsync(demandasFisicas, esDeduccion: false);
            fisico.ExigirStockFueraDeCuarentena();
            foreach (var d in demandasFisicas)
            {
                var e = fisico.Existencias[d.Clave];
                if (e.StockReservado < d.Cantidad || e.StockFisico < d.Cantidad)
                    throw new BusinessRuleException("La reserva física ya no dispone de las cantidades acordadas.");
            }

            if (_trazabilidadPedido is not null)
                await _trazabilidadPedido!.ValidarSalidaAsync(reserva, stock.Variantes.Values
                    .Where(v => v.RequiereTrazabilidad).Select(v => v.Id).Distinct().ToArray());

            // For accepted quotes, prices are already agreed: tax may be broken
            // out, never silently increase the commercial total. No promotion
            // engine is applied a second time.
            if(_fiscalInterno is not null)
            {
                var perfilActual=await _fiscalInterno.PerfilOperacionAsync();
                if(perfilActual!=fiscal?.PerfilFiscalRegionalId)
                    throw new BusinessRuleException("El perfil fiscal cambió desde la cotización. Actualiza el pedido antes de facturar.");
            }
            var impuestos = fiscal?.Impuestos.ToArray() ?? (await _calculoService.CalcularImpuestosPedidoAsync(
                detalles.Select(d => new DetalleCalculoInput
                {
                    ProductoId = d.ProductoId, CategoriaId = stock.Productos[d.ProductoId].CategoriaId,
                    Cantidad = (int)d.Cantidad, PrecioUnitario = d.PrecioUnitario
                }).ToList(), pedido.ClienteId)).Select(i => new FiscalCheckoutImpuesto(
                    i.ImpuestoId, i.Nombre, i.Codigo, i.Tasa, i.BaseImponible, i.Monto, i.IncluidoEnPrecio,i.ReglaImpuestoPerfilFiscalId)).ToArray();

            var brutoProductos = fiscal?.ImporteProductos ?? FiscalCheckoutSnapshot.Moneda(detalles.Sum(d => d.Total), precision);
            var descuento = fiscal?.TotalDescuento ?? 0m;
            var incluido = impuestos.Where(i => i.IncluidoEnPrecio).Sum(i => i.Monto);
            var adicional = impuestos.Where(i => !i.IncluidoEnPrecio).Sum(i => i.Monto);
            var envio = pedido.CostoEnvio ?? 0m;
            if (incluido > brutoProductos || brutoProductos + envio - descuento + adicional != pedido.Total ||
                pedido.Total >= 10000000000000000m)
                throw new BusinessRuleException("Las reglas fiscales no concilian con el total acordado. Revisa el pedido antes de facturar.");

            var venta = new Venta
            {
                PerfilFiscalRegionalId=_fiscalInterno is null?null:await _fiscalInterno.PerfilOperacionAsync(),
                NumeroVenta = CrearNumeroTemporal("VEN"),
                ClienteId = pedido.ClienteId,
                ClienteNombre = pedido.ClienteNombreSnapshot,
                ClienteIdentidadORTN = pedido.ClienteDocumentoSnapshot ??
                    (cliente.DocumentoTipoId.HasValue
                        ? await (_documentos??throw new InvalidOperationException("Protección de documento no disponible.")).FiscalClienteParaEmisionAsync(cliente)
                        : null),
                ClienteTelefono = cliente.Telefono, ClienteCorreo = cliente.Correo, ClienteDireccion = cliente.Direccion,
                Estado = EstadoDocumento.Borrador, EstadoPago = EstadoPago.Pendiente,
                MetodoPagoId = catalogo.Id, MetodoPagoCatalogo = catalogo, MetodoPago = DerivarMetodoPagoLegacy(catalogo),
                ImporteBruto = brutoProductos + envio, ImporteProductos = brutoProductos,
                Subtotal = brutoProductos - incluido, Descuento = descuento, Impuesto = incluido + adicional,
                CostoEnvio = envio, CostoEnvioMontoSnapshot = pedido.CostoEnvio,
                CostoEnvioNombreSnapshot = pedido.TarifaEnvioCheckout,
                Total = pedido.Total, Notas = pedido.Observaciones,
                CreadoPorUsuarioId = usuario, CreadoPorNombreUsuario = _currentUser.NombreUsuario
            };
            if (pedido.EntregaCheckoutJson is not null)
            {
                using var json = JsonDocument.Parse(pedido.EntregaCheckoutJson);
                if (json.RootElement.TryGetProperty("Cobertura", out var cobertura) &&
                    cobertura.ValueKind == JsonValueKind.Object)
                {
                    venta.CostoEnvioDepartamentoSnapshot = Texto(cobertura, "Departamento");
                    venta.CostoEnvioCiudadSnapshot = Texto(cobertura, "Ciudad");
                    venta.CostoEnvioZonaSnapshot = Texto(cobertura, "Zona");
                    venta.CostoEnvioModalidadSnapshot = Texto(cobertura, "Modalidad");
                }
                venta.ClienteTelefono = Texto(json.RootElement, "Telefono") ?? cliente.Telefono;
                venta.ClienteCorreo = Texto(json.RootElement, "Correo") ?? cliente.Correo;
            }

            // One physical allocation can cover several commercial lines and vice
            // versa. Split deterministically without changing any agreed unit price.
            var restantes = asignaciones.ToDictionary(a => a.Id, a => a.CantidadReservada);
            var descuentosExactos = new List<decimal>();
            foreach (var d in detalles)
            {
                var variante = stock.Variantes[d.ProductoVarianteId!.Value];
                var original = fiscal?.Lineas.Single(l => l.ProductoId == d.ProductoId &&
                    l.ProductoVarianteId == d.ProductoVarianteId);
                var precioBase = original?.PrecioBase ?? d.PrecioUnitario;
                var cantidad = (int)d.Cantidad;
                foreach (var a in asignaciones.Where(a => a.ProductoVarianteId == variante.Id))
                {
                    if (cantidad == 0) break;
                    var tomar = Math.Min(cantidad, restantes[a.Id]);
                    if (tomar == 0) continue;
                    restantes[a.Id] -= tomar;
                    cantidad -= tomar;
                    var bruto = FiscalCheckoutSnapshot.Moneda(tomar * precioBase, precision);
                    var neto = FiscalCheckoutSnapshot.Moneda(tomar * d.PrecioUnitario, precision);
                    var costo = FiscalCheckoutSnapshot.Moneda(variante.Costo ?? stock.Productos[d.ProductoId].Costo);
                    venta.Detalles.Add(new VentaDetalle
                    {
                        ProductoId = d.ProductoId, ProductoVarianteId = variante.Id,
                        AlmacenId = a.AlmacenId, UbicacionAlmacenId = a.UbicacionAlmacenId,
                        Cantidad = tomar, PrecioUnitario = precioBase, CostoUnitarioSnapshot = costo,
                        Subtotal = bruto, UtilidadBruta = bruto - costo * tomar,
                        ProductoNombreSnapshot = d.ProductoNombreSnapshot ?? stock.Productos[d.ProductoId].Nombre,
                        ProductoMarcaSnapshot = d.ProductoMarcaSnapshot ?? string.Empty,
                        ProductoModeloSnapshot = d.ProductoModeloSnapshot ?? string.Empty,
                        ProductoColorSnapshot = d.ProductoColorSnapshot, ProductoTallaSnapshot = d.ProductoTallaSnapshot,
                        ProductoSkuSnapshot = d.ProductoSkuSnapshot ?? variante.Sku
                    });
                    descuentosExactos.Add(bruto - neto);
                }
                if (cantidad != 0) throw new BusinessRuleException("No se pudo asignar físicamente una línea del pedido.");
            }
            if (restantes.Values.Any(n => n != 0) || venta.Detalles.Sum(d => d.Subtotal) != brutoProductos ||
                descuentosExactos.Sum() != descuento)
                throw new BusinessRuleException("Las líneas de factura no concilian con el pedido.");
            venta.CostoTotal = venta.Detalles.Sum(d => d.Cantidad * d.CostoUnitarioSnapshot);
            venta.UtilidadBruta = venta.Detalles.Sum(d => d.UtilidadBruta) - descuento;
            // The public snapshot has monetary discount provenance but no rule
            // IDs. Never fabricate a discount use; preserve the exact amount.
            venta.ImpuestosAplicados = impuestos.Select(i => new VentaImpuesto
            {
                ImpuestoId = i.ImpuestoId,ReglaImpuestoPerfilFiscalId=i.ReglaImpuestoPerfilFiscalId, ImpuestoNombreSnapshot = i.Nombre, ImpuestoCodigoSnapshot = i.Codigo,
                TasaSnapshot = i.Tasa, BaseImponible = i.BaseImponible, MontoAplicado = i.Monto,
                IncluidoEnPrecioSnapshot = i.IncluidoEnPrecio
            }).ToList();

            await _ventaRepository.AddAsync(venta);
            await _ventaRepository.SaveChangesAsync();
            venta.NumeroVenta = $"VEN-{venta.Id:D6}";
            _ventaRepository.Update(venta);
            await _ventaRepository.SaveChangesAsync();

            foreach (var g in demanda.GroupBy(d => d.ProductoId))
            {
                var p = stock.Productos[g.Key];
                p.Cantidad -= g.Sum(d => d.Cantidad);
                _productoRepository.Update(p);
            }
            foreach (var g in demanda.GroupBy(d => d.ProductoVarianteId!.Value))
            {
                var v = stock.Variantes[g.Key];
                v.Cantidad -= g.Sum(d => d.Cantidad);
                _productoVarianteRepository.Update(v);
            }
            decimal costoAplicado = 0m;
            foreach (var d in demandasFisicas)
            {
                var e = fisico.Existencias[d.Clave];
                var anterior = e.StockFisico;
                await existencias.AjustarStockReservadoPesimistaAsync(d.Clave, e.StockReservado, e.StockReservado - d.Cantidad);
                await existencias.AjustarStockFisicoPesimistaAsync(d.Clave, anterior, anterior - d.Cantidad);
                var relacionadas = venta.Detalles.Where(l => l.ProductoVarianteId == d.ProductoVarianteId &&
                    l.AlmacenId == d.AlmacenId && l.UbicacionAlmacenId == d.UbicacionAlmacenId).ToArray();
                var primera = relacionadas[0];
                var movimiento = new MovimientoInventario
                {
                    ProductoId = d.ProductoId, Tipo = TipoMovimientoInventario.Salida, Causa = CausaMovimientoInventario.Venta,
                    Cantidad = d.Cantidad, StockAnterior = anterior, StockNuevo = anterior - d.Cantidad,
                    PrecioUnitario = FiscalCheckoutSnapshot.Moneda(relacionadas.Sum(l => l.Subtotal) / d.Cantidad, precision),
                    CostoUnitario = primera.CostoUnitarioSnapshot, ProductoSkuSnapshot = primera.ProductoSkuSnapshot,
                    ProductoMarcaSnapshot = primera.ProductoMarcaSnapshot, ProductoModeloSnapshot = primera.ProductoModeloSnapshot,
                    ProductoColorSnapshot = primera.ProductoColorSnapshot, ProductoTallaSnapshot = primera.ProductoTallaSnapshot,
                    Descripcion = $"Salida por factura de pedido PED-{pedido.Id}",
                    CreadoPorUsuarioId = usuario, CreadoPorNombreUsuario = _currentUser.NombreUsuario
                };
                await _kardex.RegistrarFisicoAsync(movimiento, OrigenMovimientoInventario.DesdeVenta(venta.Id),
                    ContextoFisicoMovimientoInventario.Crear(d.ProductoVarianteId, d.AlmacenId,
                        d.UbicacionAlmacenId, KardexCorrelationId.VentaConfirmar(venta.Id)));
                if (_costeoPedido is not null)
                {
                    var valorado = await _costeoPedido.ValorarAsync(movimiento);
                    costoAplicado += DistribucionCosteoVenta.Aplicar(valorado, relacionadas);
                }
                if (_trazabilidadPedido is not null && stock.Variantes[d.ProductoVarianteId].RequiereTrazabilidad)
                {
                    var reservado = asignaciones.Single(x => x.ProductoVarianteId == d.ProductoVarianteId &&
                        x.AlmacenId == d.AlmacenId && x.UbicacionAlmacenId == d.UbicacionAlmacenId);
                    await _ventaRepository.SaveChangesAsync();
                    await _trazabilidadPedido!.RegistrarSalidaAsync(reservado, movimiento);
                }
            }
            if (_costeoPedido is not null)
            {
                venta.CostoTotal = costoAplicado;
                venta.UtilidadBruta = venta.Detalles.Sum(d => d.UtilidadBruta) - descuento;
            }
            foreach (var d in reserva.Detalles) d.RegistrarConsumo(d.CantidadReservada);
            reserva.VentaId = venta.Id;
            reserva.Consumir(usuario, DateTime.UtcNow);
            reserva.FechaActualizacion = DateTime.UtcNow;
            reserva.ActualizadoPorUsuarioId = usuario;
            reserva.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
            await reservas.SaveChangesAsync();

            var factura = await EmitirConfirmacionAsync(venta, empresa, pedido, descuentosExactos);
            await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Confirmar,
                "Pedido convertido a venta y factura, con consumo de reserva.", pedido.Id, nameof(PedidoVenta),
                valoresNuevos: new { VentaId = venta.Id, FacturaId = factura.Id, ReservaId = reserva.Id, pedido.Total });
            await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Facturacion, AccionPermiso.Crear,
                "Factura generada desde pedido de venta.", factura.Id, nameof(Factura),
                valoresNuevos: new { PedidoVentaId = pedido.Id, VentaId = venta.Id, factura.Total, factura.SaldoPendiente });
            venta.Factura = factura;
            resultado = ToDto(venta);
        });
        return resultado ?? throw new InvalidOperationException("La conversión no devolvió un documento.");
    }

    private async Task AnularPedidoInternoFacturadoAsync(Venta venta, string motivo)
    {
        if (_currentUser.UsuarioId is not int usuario || usuario <= 0)
            throw new ForbiddenAccessException("Se requiere usuario autorizado para anular la venta.");
        var nombre = _currentUser.NombreCompleto?.Trim() ?? _currentUser.NombreUsuario?.Trim();
        if (string.IsNullOrWhiteSpace(nombre))
            throw new ForbiddenAccessException("No se identificó el usuario de la anulación.");
        var costeo = _costeoPedido ?? throw new InvalidOperationException("Costeo no configurado.");
        var factura = await _facturaRepository.GetByVentaIdAsync(venta.Id)
            ?? throw new BusinessRuleException("La venta de pedido no tiene factura interna.");
        var pid = await costeo.ObtenerPedidoReversibleAsync(venta.Id, factura.Id);
        var pedidos = _pedidos ?? throw new InvalidOperationException("Pedidos no configurados.");
        var reservas = _reservasPedido ?? throw new InvalidOperationException("Reservas no configuradas.");
        var fisico = _existenciasPedido ?? throw new InvalidOperationException("Existencias no configuradas.");
        var preparaciones = _preparacionesPedido ?? throw new InvalidOperationException("Preparaciones no configuradas.");
        var pedido = await pedidos.GetByIdForUpdateAsync(pid) ?? throw new ResourceNotFoundException("Pedido no encontrado.");
        if (venta.Estado == EstadoDocumento.Anulada && factura.Estado == EstadoFactura.Anulada &&
            pedido.Estado == EstadoPedidoVenta.Anulado && venta.MotivoAnulacion == motivo)
            return;
        if (venta.Estado != EstadoDocumento.Confirmada || pedido.Estado != EstadoPedidoVenta.Confirmado ||
            factura.Estado is not (EstadoFactura.Emitida or EstadoFactura.Vencida) ||
            factura.TotalPagado != 0m || factura.Pagos.Count != 0 || factura.SaldoPendiente != factura.Total ||
            venta.EstadoPago != EstadoPago.Pendiente || pedido.CostoEnvio is > 0m ||
            await preparaciones.GetByPedidoVentaIdForUpdateAsync(pid) is not null)
            throw new BusinessRuleException("Solo se anula aquí una factura interna íntegramente pendiente y sin preparación o envío.");
        var reserva = await reservas.GetByPedidoVentaIdAsync(pid, tracking: true)
            ?? throw new BusinessRuleException("La venta no conserva la reserva original.");
        if (reserva.Estado != EstadoReservaInventario.Consumida || reserva.VentaId != venta.Id ||
            reserva.Detalles.Count == 0 || reserva.Detalles.Any(x => x.CantidadConsumida <= 0 ||
                x.CantidadConsumida != x.CantidadReservada))
            throw new BusinessRuleException("La reserva consumida no concilia con la venta.");
        var ingreso = await _movimientoFinancieroRepository.GetByVentaIdAsync(venta.Id);
        if (ingreso is null || !ingreso.EsAutomatico || ingreso.Tipo != TipoMovimientoFinanciero.Ingreso ||
            ingreso.Categoria != CategoriaMovimientoFinanciero.Venta || ingreso.Estado != EstadoMovimientoFinanciero.Pendiente ||
            ingreso.Monto != venta.Total)
            throw new BusinessRuleException("No se acreditó un ingreso comercial pendiente para anular sin reembolso.");
        await _movimientoFinancieroRepository.VerificarIngresoVentaSinConciliacionAsync(ingreso.Id);
        var demanda = venta.Detalles.Select(d => new InventarioDemanda(d.ProductoId, d.ProductoVarianteId, d.Cantidad)).ToArray();
        var stock = await _inventarioConcurrency.BloquearInventarioParaReversionAsync(demanda);
        var huellas = reserva.Detalles.OrderBy(d => d.ProductoVarianteId).ThenBy(d => d.AlmacenId)
            .ThenBy(d => d.UbicacionAlmacenId).Select(d => new InventarioDemandaExistencia(
                stock.Variantes[d.ProductoVarianteId].ProductoId, d.ProductoVarianteId, d.AlmacenId,
                d.UbicacionAlmacenId, d.CantidadConsumida)).ToArray();
        var saldos = await fisico.BloquearExistenciasParaReversionAsync(huellas);
        var total = 0m;
        foreach (var g in demanda.GroupBy(d => d.ProductoId))
        {
            var producto = stock.Productos[g.Key];
            producto.Cantidad = checked(producto.Cantidad + g.Sum(d => d.Cantidad));
            _productoRepository.Update(producto);
        }
        foreach (var g in demanda.GroupBy(d => d.ProductoVarianteId!.Value))
        {
            var variante = stock.Variantes[g.Key];
            variante.Cantidad = checked(variante.Cantidad + g.Sum(d => d.Cantidad));
            _productoVarianteRepository.Update(variante);
        }
        foreach (var h in huellas)
        {
            var anterior = saldos.Existencias[h.Clave].StockFisico;
            var posterior = checked(anterior + h.Cantidad);
            await fisico.AjustarStockFisicoPesimistaAsync(h.Clave, anterior, posterior);
            var entrada = new MovimientoInventario
            {
                ProductoId = h.ProductoId, Tipo = TipoMovimientoInventario.Entrada,
                Causa = CausaMovimientoInventario.AnulacionVenta, Cantidad = h.Cantidad,
                StockAnterior = anterior, StockNuevo = posterior, Descripcion = $"Reversión interna de venta {venta.NumeroVenta}",
                CreadoPorUsuarioId = usuario, CreadoPorNombreUsuario = nombre
            };
            await _kardex.RegistrarFisicoAsync(entrada, OrigenMovimientoInventario.DesdeVenta(venta.Id),
                ContextoFisicoMovimientoInventario.Crear(h.ProductoVarianteId, h.AlmacenId,
                    h.UbicacionAlmacenId, KardexCorrelationId.VentaAnular(venta.Id)));
            total += (await costeo.RevertirAsync(entrada)).CostoTotal;
            if (_trazabilidadPedido is not null && stock.Variantes[h.ProductoVarianteId].RequiereTrazabilidad)
            {
                var reservado = reserva.Detalles.Single(x => x.ProductoVarianteId == h.ProductoVarianteId &&
                    x.AlmacenId == h.AlmacenId && x.UbicacionAlmacenId == h.UbicacionAlmacenId);
                await _ventaRepository.SaveChangesAsync();
                await _trazabilidadPedido!.RegistrarReversionAsync(reservado, entrada);
            }
        }
        if (total != venta.CostoTotal)
            throw new BusinessRuleException("El costo revertido no concilia con la venta original.");
        var fecha = DateTime.UtcNow;
        pedido.Anular(usuario, nombre, motivo, fecha);
        pedidos.Update(pedido);
        ingreso.Estado = EstadoMovimientoFinanciero.Anulado;
        _movimientoFinancieroRepository.Update(ingreso);
        venta.Estado = EstadoDocumento.Anulada;
        venta.FechaAnulacion = fecha;
        venta.AnuladoPorUsuarioId = usuario;
        venta.AnuladoPorNombreUsuario = nombre;
        venta.MotivoAnulacion = motivo;
        _ventaRepository.Update(venta);
        factura.Estado = EstadoFactura.Anulada;
        factura.SaldoPendiente = 0m;
        factura.FechaAnulacion = fecha;
        factura.AnuladaPorUsuarioId = usuario;
        factura.AnuladaPorNombreUsuario = nombre;
        factura.MotivoAnulacion = motivo;
        _facturaRepository.Update(factura);
        await _ventaRepository.SaveChangesAsync();
        await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Ventas, AccionPermiso.Anular,
            "Venta interna de pedido anulada con reversión física y de costo original.", venta.Id,
            nameof(Venta), valoresNuevos: new { PedidoId = pedido.Id, FacturaId = factura.Id, CostoRevertido = total }, motivo: motivo);
    }

    private static string? Texto(JsonElement json, string clave) =>
        json.TryGetProperty(clave, out var valor) && valor.ValueKind == JsonValueKind.String ? valor.GetString() : null;
}
