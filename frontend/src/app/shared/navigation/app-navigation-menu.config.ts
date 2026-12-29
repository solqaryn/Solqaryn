/** Contratos de navegación: enlaces existentes, sin conceder permisos.
 * El test de registro de rutas contrasta estas entradas con el Router real. */
export interface PermisoNavegacion {
  readonly modulo: string;
  readonly accion: string;
  readonly soloAdministrador?: boolean;
}

export interface EnlaceNavegacion {
  readonly ruta: string;
  readonly nombre: string;
  readonly icono: string;
  readonly permisos: readonly PermisoNavegacion[];
  readonly rutasActivas?: readonly string[];
}

export interface GrupoNavegacion {
  readonly id: string;
  readonly nombre: string;
  readonly enlaces: readonly EnlaceNavegacion[];
}

function enlace(ruta: string, nombre: string, icono: string, modulo: string,
  accion = 'Ver', soloAdministrador = false, rutasActivas: readonly string[] = []): EnlaceNavegacion {
  return { ruta, nombre, icono, permisos: [{ modulo, accion, soloAdministrador }], rutasActivas };
}

export const GRUPOS_NAVEGACION: readonly GrupoNavegacion[] = [
  { id: "inicio", nombre: "Inicio", enlaces: [
    enlace("/dashboard", "Dashboard", "dashboard", "Dashboard")
  ] },
  { id: "catalogo", nombre: "Catálogo", enlaces: [
    enlace("/productos", "Productos", "widgets", "Productos"),
    enlace("/categorias", "Categorías", "category", "Categorias"),
    enlace("/colores", "Colores", "palette", "Colores"),
    enlace("/tallas", "Tallas", "straighten", "Tallas"),
    enlace("/marcas", "Marcas", "branding_watermark", "Marcas"),
    enlace("/modelos", "Modelos", "devices", "Modelos"),
    enlace("/metodos-pago", "Métodos de pago", "payments", "MetodosPago"),
    enlace("/descuentos", "Descuentos", "sell", "Descuentos"),
    enlace("/admin/vitrina-comercial", "Vitrina comercial", "storefront", "VitrinaComercial"),
    enlace("/impuestos", "Impuestos", "request_quote", "Impuestos")
  ] },
  { id: "operacion", nombre: "Operación", enlaces: [
    enlace("/sucursales", "Sucursales", "storefront", "Sucursales"),
    enlace("/almacenes", "Almacenes", "warehouse", "Almacenes"),
    enlace("/ubicaciones-almacen", "Ubicaciones", "account_tree", "UbicacionesAlmacen"),
    enlace("/proveedores", "Proveedores", "local_shipping", "Proveedores"),
    enlace("/clientes", "Clientes", "groups", "Clientes"),
    enlace("/tipo-clientes", "Clasificaciones de clientes", "label", "TiposClientes"),
    enlace("/cargas-masivas", "Cargas masivas", "upload_file", "CargasMasivas")
  ] },
  { id: "compras", nombre: "Compras", enlaces: [
    enlace("/solicitudes-compra", "Solicitudes", "request_quote", "Compras"),
    enlace("/ordenes-compra", "Órdenes", "receipt_long", "Compras"),
    enlace("/recepciones-compra", "Recepciones", "warehouse", "Compras"),
    enlace("/compras", "Compras", "shopping_cart", "Compras"),
    enlace("/facturas-proveedor", "Facturas de proveedor", "receipt", "Compras"),
    enlace("/devoluciones-proveedor", "Devoluciones", "assignment_return", "Compras"),
    enlace("/notas-credito-proveedor", "Notas de crédito", "credit_score", "Compras"),
    enlace("/evaluaciones-proveedor", "Evaluaciones de proveedor", "fact_check", "Compras")
  ] },
  { id: "ventas", nombre: "Ventas", enlaces: [
    enlace("/cotizaciones", "Cotizaciones", "request_quote", "Ventas"),
    enlace("/pedidos-venta", "Pedidos", "shopping_bag", "Ventas"),
    enlace("/preparaciones-pedido-venta", "Preparaciones", "fact_check", "Ventas"),
    enlace("/ventas", "Ventas", "point_of_sale", "Ventas"),
    enlace("/devoluciones-clientes", "Devoluciones", "assignment_return", "Ventas"),
    enlace("/notas-credito-cliente", "Notas de crédito", "credit_score", "Ventas")
  ] },
  { id: "facturacion", nombre: "Facturación", enlaces: [
    enlace("/cuentas-por-cobrar", "Cuentas por cobrar", "receipt_long", "Facturacion", "Ver", false, ["/facturas"]),
    enlace("/costos-envio", "Costos de envío", "local_shipping", "Facturacion", "Administrar")
  ] },
  { id: "inventario", nombre: "Inventario", enlaces: [
    enlace("/inventario/existencias", "Existencias", "widgets", "Inventario", "Ver", false, ["/inventario/trazabilidad"]),
    enlace("/inventario/movimientos", "Movimientos", "sync_alt", "MovimientosInventario"),
    enlace("/inventario/transferencias", "Transferencias", "swap_horiz", "MovimientosInventario"),
    enlace("/inventario/conteos", "Conteos físicos", "fact_check", "MovimientosInventario"),
    enlace("/inventario/reservas", "Reservas", "event_available", "MovimientosInventario"),
    enlace("/inventario/costeo", "Costeo", "calculate", "MovimientosInventario"),
    enlace("/inventario/ajustes", "Ajustes", "tune", "Inventario")
  ] },
  { id: "patrimonio", nombre: "Patrimonio", enlaces: [
    enlace("/activos-fijos", "Activos fijos", "business_center", "ActivosFijos")
  ] },
  { id: "finanzas", nombre: "Finanzas", enlaces: [
    enlace("/finanzas", "Finanzas", "account_balance_wallet", "Finanzas"),
    enlace("/plan-cuentas", "Plan de cuentas", "account_tree", "Finanzas"),
    enlace("/cuentas-bancarias", "Cuentas bancarias", "account_balance", "Finanzas"),
    enlace("/asientos-contables", "Asientos contables", "menu_book", "Finanzas"),
    enlace("/cuentas-por-pagar", "Cuentas por pagar", "payments", "Finanzas"),
    enlace("/centros-costo", "Centros de costo", "account_tree", "Finanzas"),
    enlace("/estados-financieros", "Estados financieros", "assessment", "Finanzas"),
    { ruta: '/centro-reportes', nombre: 'Centro de reportes', icono: 'analytics', permisos: [
      { modulo: 'ReportesAdministrativos', accion: 'Ver', soloAdministrador: true },
      { modulo: 'Finanzas', accion: 'Ver' },
      { modulo: 'Inventario', accion: 'Ver' },
      { modulo: 'MovimientosInventario', accion: 'ConsultarHistorial' }
    ] }
  ] },
  { id: "administracion", nombre: "Administración", enlaces: [
    enlace("/usuarios", "Usuarios", "manage_accounts", "Usuarios"),
    enlace("/roles", "Roles", "admin_panel_settings", "Roles"),
    enlace("/permisos", "Permisos", "lock_outline", "Permisos", "Administrar"),
    enlace("/auditoria", "Auditoría", "manage_search", "Auditoria", "Ver", true),
    enlace("/configuracion", "Configuración", "settings", "Configuracion"),
    enlace("/periodos-contables", "Periodos contables", "calendar_month", "Configuracion")
  ] }
];

export function rutaSinParametros(url: string): string {
  return (url.split(/[?#]/, 1)[0].replace(/;[^/]+/g, '').replace(/\/+$/, '') || '/');
}

export function coincideEnlace(enlace: EnlaceNavegacion, ruta: string): boolean {
  return [enlace.ruta, ...(enlace.rutasActivas ?? [])].some(
    base => ruta === base || ruta.startsWith(base + '/')
  );
}
