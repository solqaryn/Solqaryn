using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.DTOs;

public sealed record FuenteHistorialComercial(string Codigo, string Nombre, ModuloSistema Modulo, string RutaDetalle, ModuloSistema? ModuloAdicional = null, AccionPermiso AccionAdicional = AccionPermiso.Ver);
public sealed record HistorialComercialCatalogoDto(IReadOnlyList<FuenteHistorialComercial> Fuentes, bool PuedeDescendientes = false);
public sealed class HistorialComercialFila
{
    public int Id { get; init; }
    // Identidad sin pérdida para los documentos char(32) y ledgers bigint patrimoniales.
    public string? ClaveFila { get; init; }
    public string? ClaveDocumento { get; init; }
    public bool FechaSoloDia { get; init; }
    public string? IdentidadOrigen { get; init; }
    public int? SucursalId { get; init; }
    public int? DocumentoId { get; init; }
    public DateTime Fecha { get; init; }
    public string? Referencia { get; init; }
    public string? Estado { get; init; }
    public int? ProductoId { get; init; }
    public int? VarianteId { get; init; }
    public int? AlmacenId { get; init; }
    public int? UbicacionId { get; init; }
    public decimal? Cantidad { get; init; }
    public decimal? Reservada { get; init; }
    public decimal? Disponible { get; init; }
    public decimal? Transito { get; init; }
    public decimal? Importe { get; init; }
    public string? Moneda { get; init; }
}
public sealed record HistorialComercialPagina(int Pagina, int TamanoPagina, bool HayMas, IReadOnlyList<HistorialComercialFila> Items, string ModoCategoria = "actual",
    string AlcanceUbicacion = "exacto", DateTime? JerarquiaConsultadaUtc = null);

public static class HistorialComercialCatalogo
{
    public static bool ModoCategoriaValido(string tipo, string fuente, string modo) =>
        modo == "actual" || (tipo == "categorias" && fuente != "existencias" && modo is "origen" or "no-determinable");

    public static bool AlcanceUbicacionValido(string tipo, string alcance) =>
        alcance == "exacto" || (tipo == "ubicaciones-almacen" && alcance == "descendientes");

    public static ModuloSistema? ModuloRegistro(string tipo) => tipo switch
    {
        "sucursales" => ModuloSistema.Sucursales,
        "almacenes" => ModuloSistema.Almacenes,
        "ubicaciones-almacen" => ModuloSistema.UbicacionesAlmacen,
        "proveedores" => ModuloSistema.Proveedores,
        "clientes" => ModuloSistema.Clientes,
        "productos" => ModuloSistema.Productos,
        "variantes" => ModuloSistema.Productos,
        "categorias" => ModuloSistema.Categorias,
        "cajas" => ModuloSistema.Caja,
        "activos-fijos" => ModuloSistema.ActivosFijos,
        _ => null
    };

    public static IReadOnlyList<FuenteHistorialComercial> Fuentes(string tipo) => tipo switch
    {
        "cajas" => new FuenteHistorialComercial[]
        {
            new("sesiones-caja", "Sesiones y turnos de caja", ModuloSistema.Caja, ""),
            new("movimientos-caja", "Movimientos de caja", ModuloSistema.Caja, ""),
        },
        "activos-fijos" => new FuenteHistorialComercial[]
        {
            new("eventos-activo", "Eventos patrimoniales", ModuloSistema.ActivosFijos, "", ModuloSistema.ActivosFijos, AccionPermiso.ConsultarHistorial),
            new("mantenimiento-activo", "Reparaciones y mantenimiento", ModuloSistema.ActivosFijos, "", ModuloSistema.ActivosFijos, AccionPermiso.ConsultarHistorial),
            new("compra-activo", "Compra de origen", ModuloSistema.Compras, "compras"),
            new("eventos-contables-activo", "Eventos contables patrimoniales", ModuloSistema.Finanzas, "", ModuloSistema.ActivosFijos, AccionPermiso.ConsultarHistorial),
            new("asientos-activo", "Asientos vinculados", ModuloSistema.Finanzas, "", ModuloSistema.ActivosFijos, AccionPermiso.ConsultarHistorial),
            new("evidencias-activo", "Evidencias documentales privadas", ModuloSistema.ActivosFijos, ""),
        },
        "sucursales" or "almacenes" or "ubicaciones-almacen" => new FuenteHistorialComercial[]
        {
            new("existencias", "Existencias actuales", ModuloSistema.Inventario, ""),
            new("movimientos", "Movimientos de inventario", ModuloSistema.MovimientosInventario, ""),
            new("transferencias", "Transferencias", ModuloSistema.MovimientosInventario, "inventario/transferencias"),
            new("reservas", "Reservas", ModuloSistema.MovimientosInventario, "inventario/reservas"),
            new("conteos", "Conteos de inventario", ModuloSistema.MovimientosInventario, "inventario/conteos"),
            new("ajustes", "Ajustes de inventario", ModuloSistema.MovimientosInventario, "inventario/ajustes"),
            new("consumos", "Consumos de insumos", ModuloSistema.InsumosAdministrativos, ""),
            new("compras", "Compras", ModuloSistema.Compras, "compras"),
            new("recepciones", "Recepciones de compra", ModuloSistema.Compras, "recepciones-compra"),
            new("devoluciones-proveedor", "Devoluciones a proveedor", ModuloSistema.Compras, "devoluciones-proveedor"),
            new("preparaciones", "Preparación de pedidos", ModuloSistema.Ventas, "pedidos-venta"),
            new("ventas", "Ventas", ModuloSistema.Ventas, "ventas"),
            new("facturas", "Facturas de venta", ModuloSistema.Facturacion, "facturas"),
            new("devoluciones-cliente", "Devoluciones de clientes", ModuloSistema.Ventas, "devoluciones-clientes"),
        },
        "productos" or "variantes" or "categorias" => new FuenteHistorialComercial[]
        {
            new("existencias", "Existencias actuales", ModuloSistema.Inventario, ""),
            new("movimientos", "Movimientos de inventario", ModuloSistema.MovimientosInventario, ""),
            new("transferencias", "Transferencias", ModuloSistema.MovimientosInventario, "inventario/transferencias"),
            new("reservas", "Reservas", ModuloSistema.MovimientosInventario, "inventario/reservas"),
            new("conteos", "Conteos de inventario", ModuloSistema.MovimientosInventario, "inventario/conteos"),
            new("ajustes", "Ajustes de inventario", ModuloSistema.MovimientosInventario, "inventario/ajustes"),
            new("consumos", "Consumos de insumos", ModuloSistema.InsumosAdministrativos, ""),
            new("compras", "Compras", ModuloSistema.Compras, "compras"),
            new("solicitudes", "Solicitudes de compra", ModuloSistema.Compras, ""),
            new("ordenes", "Órdenes de compra", ModuloSistema.Compras, ""),
            new("recepciones", "Recepciones de compra", ModuloSistema.Compras, "recepciones-compra"),
            new("facturas-proveedor", "Facturas de proveedor", ModuloSistema.Compras, "facturas-proveedor"),
            new("devoluciones-proveedor", "Devoluciones a proveedor", ModuloSistema.Compras, "devoluciones-proveedor"),
            new("cotizaciones", "Cotizaciones", ModuloSistema.Ventas, "cotizaciones"),
            new("pedidos", "Pedidos de venta", ModuloSistema.Ventas, "pedidos-venta"),
            new("preparaciones", "Preparación de pedidos", ModuloSistema.Ventas, "pedidos-venta"),
            new("ventas", "Ventas", ModuloSistema.Ventas, "ventas"),
            new("facturas", "Facturas de venta", ModuloSistema.Facturacion, "facturas"),
            new("devoluciones-cliente", "Devoluciones de clientes", ModuloSistema.Ventas, "devoluciones-clientes"),
        },
        "proveedores" => new FuenteHistorialComercial[]
        {
            new("compras", "Compras", ModuloSistema.Compras, "compras"),
            new("solicitudes", "Solicitudes de compra", ModuloSistema.Compras, ""),
            new("ordenes", "Órdenes de compra", ModuloSistema.Compras, ""),
            new("recepciones", "Recepciones de compra", ModuloSistema.Compras, "recepciones-compra"),
            new("facturas-proveedor", "Facturas de proveedor", ModuloSistema.Compras, "facturas-proveedor"),
            new("devoluciones-proveedor", "Devoluciones a proveedor", ModuloSistema.Compras, "devoluciones-proveedor"),
            new("notas-credito-proveedor", "Notas de crédito de proveedor", ModuloSistema.Compras, "notas-credito-proveedor"),
            new("cuentas-por-pagar", "Cuentas por pagar", ModuloSistema.Finanzas, ""),
            new("aplicaciones-proveedor", "Aplicaciones de cuentas por pagar", ModuloSistema.Finanzas, ""),
            new("evaluaciones-proveedor", "Evaluaciones de proveedor", ModuloSistema.Compras, ""),
        },
        "clientes" => new FuenteHistorialComercial[]
        {
            new("reservas", "Reservas", ModuloSistema.MovimientosInventario, "inventario/reservas"),
            new("cotizaciones", "Cotizaciones", ModuloSistema.Ventas, "cotizaciones"),
            new("pedidos", "Pedidos de venta", ModuloSistema.Ventas, "pedidos-venta"),
            new("preparaciones", "Preparación de pedidos", ModuloSistema.Ventas, "pedidos-venta"),
            new("ventas", "Ventas", ModuloSistema.Ventas, "ventas"),
            new("facturas", "Facturas de venta", ModuloSistema.Facturacion, "facturas"),
            new("pagos-factura", "Pagos de facturas", ModuloSistema.Facturacion, "facturas"),
            new("devoluciones-cliente", "Devoluciones de clientes", ModuloSistema.Ventas, "devoluciones-clientes"),
            new("notas-credito-cliente", "Notas de crédito de clientes", ModuloSistema.Ventas, "notas-credito-cliente"),
            new("credito-cliente", "Política de crédito vigente", ModuloSistema.Clientes, ""),
        },
        _ => Array.Empty<FuenteHistorialComercial>()
    };

}
