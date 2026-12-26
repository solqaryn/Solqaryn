using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Entities.Cajas;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>
/// Verifica existencia, no contenido. Sólo la empresa autorizada puede
/// evaluar sus dependencias; no se excluye un registro por estar anulado,
/// archivado o históricamente inactivo.
/// </summary>
internal static class DependenciasMonedaBase
{
    internal static async Task<bool> EmpresaAsync(AppDbContext db,int empresaId,CancellationToken ct)
    {
        if(empresaId<=0||db.AuthorizedEmpresaId!=empresaId)
            throw new ForbiddenAccessException("Se requiere empresa autorizada para validar dependencias monetarias.");
        // Todas estas entidades pertenecen al contrato de propiedad comercial/contable.
        // Se incluye cualquier operación histórica aunque no se muestre en listados.
        async Task<bool> Existe<T>() where T:class =>
            await db.Set<T>().IgnoreQueryFilters().AnyAsync(x=>EF.Property<int?>(x,"EmpresaId")==empresaId,ct);

        return await Existe<Producto>() || await Existe<ProductoVariante>() ||
            await Existe<Compra>() || await Existe<Venta>() || await Existe<Factura>() ||
            await Existe<MovimientoInventario>() || await Existe<ExistenciaVariante>() ||
            await Existe<ConsumoInsumo>() || await Existe<AjusteInventario>() ||
            await Existe<TransferenciaInventario>() || await Existe<OrdenCompra>() ||
            await Existe<SolicitudCompra>() || await Existe<RecepcionCompra>() ||
            await Existe<Cotizacion>() || await Existe<PedidoVenta>() ||
            await Existe<MovimientoFinanciero>() || await Existe<CuentaBancaria>() ||
            await Existe<AsientoContable>() || await Existe<AsientoDetalle>() ||
            await Existe<Caja>() ||
            // Caja y documentos de compras/ventas cubren sus descendientes
            // obligatorios; el crédito de cliente usa la FK hacia su propietario.
            await db.Set<CreditoCliente>().IgnoreQueryFilters().AnyAsync(c=>db.Set<Cliente>().IgnoreQueryFilters()
                .Any(cli=>cli.Id==c.ClienteId&&EF.Property<int?>(cli,"EmpresaId")==empresaId),ct) ||
            await db.Set<PagoOnline>().IgnoreQueryFilters().AnyAsync(p=>p.EmpresaId==empresaId,ct) ||
            await Existe<ConciliacionBancaria>() || await Existe<MovimientoEstadoCuenta>() ||
            await Existe<ConteoInventario>() ||
            await Existe<CostoEnvio>() || await Existe<Descuento>() ||
            await db.Impuestos.IgnoreQueryFilters().AnyAsync(x=>EF.Property<int?>(x,"EmpresaId")==empresaId&&x.MontoFijo.HasValue&&x.MontoFijo>0,ct);
    }

    internal static async Task<bool> PlataformaAsync(AppDbContext db,CancellationToken ct)
    {
        if(db.AuthorizedEmpresaId.HasValue)throw new ForbiddenAccessException("La empresa no administra moneda de plataforma.");
        // Los planes no contienen importes; su existencia tampoco acredita
        // ausencia de tarifas o contratos. Se conserva la moneda si existen
        // suscripciones o planes hasta normalizar su moneda explícita.
        return await db.Set<Plan>().IgnoreQueryFilters().AnyAsync(ct)||
            await db.Set<Suscripcion>().IgnoreQueryFilters().AnyAsync(ct);
    }
}
