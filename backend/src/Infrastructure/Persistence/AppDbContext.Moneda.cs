using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;

namespace Solqaryn.Infrastructure.Persistence;

public partial class AppDbContext
{
    // Authority is internal, object scoped, checked against the actual values
    // at SaveChanges. A client cannot supply or construct this authorization.
    private readonly Dictionary<object,MonedaBaseResumenDto> _seleccionesMoneda = new(ReferenceEqualityComparer.Instance);
    internal void AutorizarSeleccionMoneda(object entidad,MonedaBaseResumenDto resumen)
    {
        if(entidad is not (ConfigEmpresa or EmpresaConfiguracion)||resumen.Legado||resumen.PaisId is not >0||
           resumen.MonedaId is not >0||resumen.EspecificacionId is not >0)
            throw new ForbiddenAccessException("Selección monetaria no autorizada.");
        _seleccionesMoneda[entidad]=resumen;
    }

    // Una cuenta secundaria sólo se autoriza mediante el selector relacional de
    // Tesorería, sobre la instancia exacta; no cambia la unidad base de la petición.
    private readonly Dictionary<CuentaBancaria,(int EmpresaId,UnidadCuentaOperativaDto Unidad)> _monedasCuentaSecundaria = new(ReferenceEqualityComparer.Instance);
    internal void AutorizarMonedaCuentaSecundaria(CuentaBancaria cuenta,int empresaId,UnidadCuentaOperativaDto unidad)
    {
        if(AuthorizedEmpresaId!=empresaId||cuenta.Id!=0||cuenta.SaldoInicial!=0m||unidad.EsBase||
           unidad.EspecificacionId<=0||unidad.MonedaId<=0||unidad.Revision<=0||
           cuenta.MonedaCatalogoId!=unidad.MonedaId||cuenta.MonedaEspecificacionId!=unidad.EspecificacionId||cuenta.Moneda!=unidad.Codigo||cuenta.MonedaBaseAltaEspecificacionId is not >0)
            throw new ForbiddenAccessException("La unidad secundaria no corresponde a la cuenta autorizada.");
        _monedasCuentaSecundaria[cuenta]=(empresaId,unidad);
    }

    private async Task<int> VerificarCuentaSecundariaAsync(CuentaBancaria cuenta,int empresa,int baseEspecificacionId,CancellationToken ct)
    {
        if(!_monedasCuentaSecundaria.TryGetValue(cuenta,out var auth)||auth.EmpresaId!=empresa||
           auth.Unidad.EspecificacionId==baseEspecificacionId||cuenta.MonedaBaseAltaEspecificacionId!=baseEspecificacionId||cuenta.Id!=0||cuenta.SaldoInicial!=0m||
           cuenta.MonedaCatalogoId!=auth.Unidad.MonedaId||cuenta.MonedaEspecificacionId!=auth.Unidad.EspecificacionId||cuenta.Moneda!=auth.Unidad.Codigo)
            throw new BusinessRuleException("La cuenta bancaria requiere la unidad base o una selección secundaria acreditada.");
        MonedaEspecificacion? regla;
        Moneda? moneda;
        if(Database.IsRelational())
        {
            // Bloqueo compartido de catálogo de sólo lectura: excluye publicación/retiro sin exigir UPDATE.
            // El lock de ConfigEmpresas ya está adquirido por la misma escritura.
            regla=(await MonedaEspecificaciones.FromSqlInterpolated($"SELECT * FROM MonedaEspecificaciones WHERE Id={auth.Unidad.EspecificacionId} FOR SHARE").AsNoTracking().ToListAsync(ct)).SingleOrDefault();
            moneda=(await Monedas.FromSqlInterpolated($"SELECT * FROM Monedas WHERE Id={auth.Unidad.MonedaId} FOR SHARE").AsNoTracking().ToListAsync(ct)).SingleOrDefault();
        }
        else
        {
            regla=await MonedaEspecificaciones.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==auth.Unidad.EspecificacionId,ct);
            moneda=await Monedas.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==auth.Unidad.MonedaId,ct);
        }
        if(regla is null||moneda is null||!regla.Activa||!moneda.Activa||regla.MonedaId!=moneda.Id||moneda.Codigo!=cuenta.Moneda||
           regla.Revision!=auth.Unidad.Revision||regla.Decimales!=auth.Unidad.Decimales||regla.Decimales is <0 or >2)
            throw new ConflictException("La unidad secundaria cambió o dejó de estar vigente.");
        return regla.Decimales;
    }

    private (int EmpresaId,string Codigo,int? EspecificacionId)? _monedaOperacion;
    internal void CapturarMonedaOperacion(int empresaId,MonedaBaseResumenDto resumen)
    {
        if(CommercialReadEmpresaId!=empresaId)throw new ForbiddenAccessException("Unidad monetaria fuera del contexto.");
        var siguiente=(empresaId,resumen.Codigo,resumen.EspecificacionId);
        if(_monedaOperacion is { } anterior&&anterior!=siguiente)
            throw new ConflictException("La moneda de la operación cambió. Recarga antes de continuar.");
        _monedaOperacion=siguiente;
    }

    private void ValidarSeleccionMoneda()
    {
        if(!CommercialRequestRequiresTenant)return;
        foreach(var e in ChangeTracker.Entries().Where(e=>e.Entity is ConfigEmpresa or EmpresaConfiguracion &&
            e.State is EntityState.Added or EntityState.Modified))
        {
            var pais=e.Property("PaisMonedaBaseId");var moneda=e.Property("MonedaCatalogoId");
            var regla=e.Property("MonedaEspecificacionId");var codigo=e.Property("Moneda");
            bool cambio=e.State==EntityState.Added?pais.CurrentValue is not null||moneda.CurrentValue is not null||regla.CurrentValue is not null||!Equals(codigo.CurrentValue,"HNL")
                : !Equals(pais.CurrentValue,pais.OriginalValue)||!Equals(moneda.CurrentValue,moneda.OriginalValue)||
                  !Equals(regla.CurrentValue,regla.OriginalValue)||!Equals(codigo.CurrentValue,codigo.OriginalValue);
            if(!cambio)continue;
            if(!_seleccionesMoneda.TryGetValue(e.Entity,out var sel)||!Equals(pais.CurrentValue,sel.PaisId)||
               !Equals(moneda.CurrentValue,sel.MonedaId)||!Equals(regla.CurrentValue,sel.EspecificacionId)||!Equals(codigo.CurrentValue,sel.Codigo))
                throw new ForbiddenAccessException("La moneda base se modifica sólo mediante selección autorizada.");
        }
    }

    // Names are the canonical physical ownership contract, not inputs. Include
    // Filas dependientes y operaciones históricas que alteran importes o stock.
    private static readonly HashSet<string> TablasMonetarias = new(StringComparer.Ordinal){
        "Productos","ProductoVariantes","Compras","CompraDetalles","Ventas","VentaDetalles","Facturas","FacturaDetalles","FacturaPagos",
        "MovimientosInventario","ExistenciasVariante","ConsumosInsumos","ConsumoInsumoDetalles","AjustesInventario","AjusteInventarioDetalles",
        "TransferenciasInventario","TransferenciasInventarioDetalles","RecepcionesCompra","RecepcionesCompraDetalles",
        "OrdenesCompra","OrdenCompraDetalles","SolicitudesCompra","SolicitudCompraDetalles","Cotizaciones","CotizacionDetalles",
        "PedidosVenta","PedidoVentaDetalles","ReservasInventario","ReservaInventarioDetalles","PreparacionesPedidoVenta","PreparacionPedidoVentaDetalles",
        "LiquidacionesMonetarias","MovimientosFinancieros","CuentasBancarias","ConciliacionesBancarias","MatchesConciliacion","MovimientosEstadoCuenta",
        "AsientosContables","AsientoDetalles","CostosEnvio","Descuentos","Impuestos","FacturasProveedor","FacturaProveedorDetalles",
        "CuentasPorPagar","AplicacionesCuentaPorPagar","CreditosCliente","NotasCreditoCliente","NotasCreditoProveedor","DevolucionesCliente","DevolucionClienteDetalles","DevolucionesProveedor","DevolucionProveedorDetalles","ReingresosFisicosDevolucionCliente",
        "PagosOnline","Cajas","CajaSesiones","CajaMovimientos","CajasTesoreria","CajaSesionesTesoreria","CajaMovimientosTesoreria",
        "PoliticasCosteoInventario","CapasCostoInventario","AsignacionesCostoMovimientoInventario","ConteosInventario","ConteoInventarioDetalles","EmisionesNotasCreditoCliente","AplicacionesNotasCreditoCliente","VentaImpuestos","VentaDescuentos","CompraImpuestos","CompraDescuentos"
    };

    private bool RequiereBloqueoMonetario() => CommercialRequestRequiresTenant&&
        (AuthorizedEmpresaId.HasValue||PublicStoreCheckoutEmpresaId.HasValue)&&
        ChangeTracker.Entries().Any(e=>e.State is EntityState.Added or EntityState.Modified or EntityState.Deleted &&
            e.Metadata.GetTableName() is string tabla&&TablasMonetarias.Contains(tabla));

    private async Task VerificarMonedaOperacionAsync(CancellationToken ct)
    {
        if(!RequiereBloqueoMonetario())return;
        var empresa=AuthorizedEmpresaId??PublicStoreCheckoutEmpresaId;
        if(empresa is not int id||id<=0)throw new ForbiddenAccessException("Escritura monetaria fuera del ámbito.");
        ConfigEmpresa? config;
        if(Database.IsRelational())
        {
            if(Database.CurrentTransaction is null)throw new InvalidOperationException("La operación monetaria requiere transacción.");
            var filas=await Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={id} FOR UPDATE").AsNoTracking().ToListAsync(ct);
            config=filas.SingleOrDefault();
        }
        else config=await Set<ConfigEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==id,ct);
        var codigo=config?.Moneda??"HNL";var especificacion=config?.MonedaEspecificacionId;
        // Un consumidor histórico sin snapshot sólo puede continuar mientras
        // la configuración continúa en legado. Una adopción concurrente no
        // permite escribir con una unidad anterior o una regla nueva.
        if(_monedaOperacion is { } captura)
        {
            if(captura.EmpresaId!=id||captura.Codigo!=codigo||captura.EspecificacionId!=especificacion)
                throw new ConflictException("La moneda de la operación cambió. Recarga antes de guardar.");
        }
        else if(especificacion.HasValue)
            throw new ConflictException("La operación no tiene una unidad monetaria verificada.");
        var cuentasSecundariasAcreditadas=new HashSet<CuentaBancaria>(ReferenceEqualityComparer.Instance);
        foreach(var cuenta in ChangeTracker.Entries<CuentaBancaria>().Where(e=>e.State==EntityState.Modified))
            if(new[]{"Moneda","MonedaCatalogoId","MonedaEspecificacionId","MonedaBaseAltaEspecificacionId"}.Any(n=>!Equals(cuenta.Property(n).OriginalValue,cuenta.Property(n).CurrentValue)))
                throw new BusinessRuleException("La moneda de una cuenta bancaria existente es inmutable.");
        if(especificacion is int regla)
        {
            var precision=await MonedaEspecificaciones.AsNoTracking().Where(e=>e.Id==regla).Select(e=>e.Decimales).SingleAsync(ct);
            foreach(var entry in ChangeTracker.Entries().Where(e=>e.State is EntityState.Added or EntityState.Modified &&
                e.Metadata.GetTableName() is string tabla&&TablasMonetarias.Contains(tabla)))
            {
                int precisionFila=precision;
                bool cuentaSecundaria=false;
                if(entry.State==EntityState.Added&&entry.Entity is CuentaBancaria instrumento&&instrumento.Moneda!=codigo)
                {
                    precisionFila=await VerificarCuentaSecundariaAsync(instrumento,id,regla,ct);
                    cuentasSecundariasAcreditadas.Add(instrumento);
                    cuentaSecundaria=true;
                }
                // Sólo valores nuevos o modificados: preservar referencias y
                // totales históricos que el usuario no está editando.
                bool NuevoOModificado(string nombre)=>entry.Metadata.FindProperty(nombre) is not null&&
                    (entry.State==EntityState.Added||!Equals(entry.Property(nombre).OriginalValue,entry.Property(nombre).CurrentValue));
                if(entry.Entity is ConciliacionBancaria or MovimientoEstadoCuenta or MatchConciliacion &&
                    new[]{"Monto","MontoAplicado","SaldoInicialBanco","SaldoFinalBanco"}.Any(NuevoOModificado))
                    precisionFila=await PrecisionConciliacionNativaAsync(entry.Entity,id,regla,precision,ct);
                foreach(var nombre in new[]{"Moneda","MonedaCheckout"})
                    if(NuevoOModificado(nombre)&&entry.Property(nombre).CurrentValue is string code&&!string.IsNullOrWhiteSpace(code)&&code!=codigo)
                    {
                        // Sólo los documentos derivados de un origen persistido y
                        // autorizado pueden continuar en una moneda histórica.
                        // La adopción con dependencias conserva precisión 2.
                        if(!cuentaSecundaria&&(precision!=2||!await MonedaDerivadaHistoricaAsync(entry.Entity,code,ct)))
                            throw new BusinessRuleException("La moneda del documento no coincide con la unidad autorizada.");
                    }
                // Validate declared monetary amounts, not quantities, percentages or
                // technical stock costs. A write cannot introduce fractional minor units.
                var campos=entry.Metadata.GetTableName() switch
                {
                    "Productos" or "ProductoVariantes" => new[]{"Precio"},
                    "CostosEnvio" => new[]{"Monto"},
                    "Impuestos" => new[]{"MontoFijo"},
                    "Descuentos" => new[]{"MontoMinimo","MontoMaximoDescuento"},
                    "CuentasBancarias" => new[]{"SaldoInicial"},
                    "ConciliacionesBancarias" => new[]{"SaldoInicialBanco","SaldoFinalBanco"},
                    "MatchesConciliacion" => new[]{"MontoAplicado"},
                    "CajaSesiones" => new[]{"FondoInicial","TotalIngresos","TotalRetiros","TotalDepositos","SaldoEsperado","SaldoContado","Diferencia"},
                    "CajaMovimientos" or "MovimientosFinancieros" or "MovimientosEstadoCuenta" or
                    "PagosOnline" or "AplicacionesCuentaPorPagar" => new[]{"Monto"},
                    "FacturaPagos" => new[]{"Monto","MontoRecibido","Cambio"},
                    "CreditosCliente" => new[]{"LimiteCredito","MontoExcepcion"},
                    "CuentasPorPagar" => new[]{"MontoOriginal"},
                    "NotasCreditoCliente" => new[]{"MontoCredito"},
                    "NotasCreditoProveedor" => new[]{"SubtotalCredito","ImpuestoCredito"},
                    "Ventas" or "Facturas" or "Compras" or "OrdenesCompra" or "Cotizaciones" or "PedidosVenta" =>
                        new[]{"ImporteBruto","ImporteProductos","Subtotal","Descuento","Impuesto","CostoEnvio","CostoEnvioMontoSnapshot","Total","TotalPagado","TotalCreditoAplicado","SaldoPendiente"},
                    "VentaDetalles" or "FacturaDetalles" or "PedidoVentaDetalles" or "CotizacionDetalles" =>
                        new[]{"PrecioUnitario","Subtotal","Descuento","Impuesto","Total"},
                    "OrdenCompraDetalles" => new[]{"PrecioUnitario","Descuento","Impuesto"},
                    "FacturaProveedorDetalles" => new[]{"PrecioUnitarioSnapshot","DescuentoSnapshot","ImpuestoSnapshot"},
                    "EmisionesNotasCreditoCliente" or "AplicacionesNotasCreditoCliente" => new[]{"Importe"},
                    "VentaImpuestos" or "CompraImpuestos" => new[]{"BaseImponible","MontoAplicado"},
                    "VentaDescuentos" or "CompraDescuentos" => new[]{"MontoAplicado"},
                    _ => Array.Empty<string>()
                };
                foreach(var nombre in campos)
                    if(NuevoOModificado(nombre)&&entry.Property(nombre).CurrentValue is decimal importe)
                        Solqaryn.Application.Services.PrecisionMonetaria.ExigirImporte(importe,precisionFila);
            }
        }
        foreach(var cuenta in ChangeTracker.Entries<CuentaBancaria>().Where(e=>e.State==EntityState.Added))
            if(especificacion.HasValue&&!cuentasSecundariasAcreditadas.Contains(cuenta.Entity)&&(cuenta.Entity.Moneda!=codigo||
                cuenta.Entity.MonedaCatalogoId!=config!.MonedaCatalogoId||cuenta.Entity.MonedaEspecificacionId!=especificacion||cuenta.Entity.MonedaBaseAltaEspecificacionId.HasValue))
                throw new BusinessRuleException("La cuenta bancaria debe usar la moneda base verificada.");
    }
    private async Task<int> PrecisionConciliacionNativaAsync(object entidad,int empresa,int reglaBase,int precisionBase,CancellationToken ct)
    {
        int cuentaId;
        if(entidad is ConciliacionBancaria cabecera)cuentaId=cabecera.CuentaBancariaId;
        else
        {
            int conciliacionId;
            if(entidad is MovimientoEstadoCuenta movimiento)conciliacionId=movimiento.ConciliacionBancariaId;
            else if(entidad is MatchConciliacion match)
            {
                var extracto=await Set<MovimientoEstadoCuenta>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==match.MovimientoEstadoCuentaId,ct);
                if(extracto is null)throw new BusinessRuleException("No se acreditó el extracto bancario del match.");
                conciliacionId=extracto.ConciliacionBancariaId;
            }
            else throw new InvalidOperationException("Entidad de conciliación inválida.");
            var cab=await Set<ConciliacionBancaria>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==conciliacionId,ct);
            if(cab is null)throw new BusinessRuleException("No se acreditó el período de la cuenta bancaria.");
            cuentaId=cab.CuentaBancariaId;
        }

        var cuenta=await CuentasBancarias.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==cuentaId&&EF.Property<int?>(x,"EmpresaId")==empresa,ct)
            ??throw new BusinessRuleException("La cuenta bancaria no pertenece a la empresa autorizada.");
        if(cuenta.MonedaBaseAltaEspecificacionId is null)return precisionBase; // conserva instrumentos históricos de moneda base.
        if(cuenta.MonedaBaseAltaEspecificacionId!=reglaBase||cuenta.MonedaEspecificacionId is not int especificacion)
            throw new BusinessRuleException("La cuenta secundaria no tiene una unidad nativa acreditada.");
        var u=await MonedaEspecificaciones.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==especificacion,ct);
        if(u is null||u.MonedaId!=cuenta.MonedaCatalogoId||u.Decimales is <0 or >2)
            throw new BusinessRuleException("No se acredita la precisión bancaria nativa.");
        return u.Decimales;
    }

    private async Task<bool> MonedaDerivadaHistoricaAsync(object entidad,string codigo,CancellationToken ct)
    {
        if(AuthorizedEmpresaId is not >0)return false;
        // No IgnoreQueryFilters: los filtros comerciales de cada raíz
        // impiden resolver orígenes ajenos. Los dueños y vínculos también
        // siguen validados por la autoridad comercial existente.
        return entidad switch
        {
            FacturaProveedor f => await Set<OrdenCompra>().AsNoTracking().AnyAsync(o=>o.Id==f.OrdenCompraId&&o.ProveedorId==f.ProveedorId&&o.Moneda==codigo,ct),
            NotaCreditoProveedor n => await Set<FacturaProveedor>().AsNoTracking().AnyAsync(f=>f.Id==n.FacturaProveedorId&&f.ProveedorId==n.ProveedorId&&f.Moneda==codigo,ct),
            DevolucionProveedor d => await Set<FacturaProveedor>().AsNoTracking().AnyAsync(f=>f.Id==d.FacturaProveedorId&&f.OrdenCompraId==d.OrdenCompraId&&f.Moneda==codigo,ct),
            CuentaPorPagar c => await Set<FacturaProveedor>().AsNoTracking().AnyAsync(f=>f.Id==c.FacturaProveedorId&&f.Moneda==codigo,ct),
            NotaCreditoCliente n => await Set<Factura>().AsNoTracking().AnyAsync(f=>f.Id==n.FacturaId&&f.VentaId==n.VentaId&&f.Moneda==codigo,ct),
            EmisionNotaCreditoCliente n => await Set<Factura>().AsNoTracking().AnyAsync(f=>f.Id==n.FacturaOrigenId&&f.VentaId==n.VentaOrigenId&&f.Moneda==codigo,ct),
            PagoOnline p => await Set<Factura>().AsNoTracking().AnyAsync(f=>f.Id==p.FacturaId&&f.Moneda==codigo,ct),
            _ => false
        };
    }

}
