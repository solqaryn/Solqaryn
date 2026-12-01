// Cohorte congelada por la matriz oficial QA-UI-01. No usar rutas externas.
export type Caso = {
  r:string; api:string; mod:string; field?:string; fixture?:string; owned?:boolean;
  empty?:string; block?:string[]; mode?:'Crear'|'Editar'|'Detalle'; host?:string;
  form?:string; seed?:string; payment?:boolean; adminOnly?:boolean;
  button?:string; prefix?:string; heading?:string;
};
export const casos: Caso[] = [
  {
    "r": "/productos",
    "api": "/productos",
    "mod": "Productos",
    "field": "nombre",
    "fixture": "/productos/1",
    "owned": true,
    "empty": "No se encontraron productos con los filtros seleccionados.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/categorias",
    "api": "/categorias",
    "mod": "Categorias",
    "field": "nombre",
    "fixture": "/categorias/1/editar",
    "owned": true,
    "empty": "No hay categorías que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/categorias/nueva",
    "api": "/categorias",
    "mod": "Categorias",
    "mode": "Crear",
    "host": "app-categoria-form",
    "form": "categoria-form-institucional"
  },
  {
    "r": "/categorias/1/editar",
    "api": "/categorias",
    "mod": "Categorias",
    "mode": "Editar",
    "host": "app-categoria-form",
    "form": "categoria-form-institucional"
  },
  {
    "r": "/sucursales",
    "api": "/sucursales",
    "mod": "Sucursales",
    "field": "codigo",
    "fixture": "/sucursales/1/editar",
    "owned": true,
    "empty": "No hay sucursales que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/sucursales/nueva",
    "api": "/sucursales",
    "mod": "Sucursales",
    "mode": "Crear",
    "host": "app-sucursal-form",
    "form": "sucursal-form-institucional"
  },
  {
    "r": "/sucursales/1/editar",
    "api": "/sucursales",
    "mod": "Sucursales",
    "mode": "Editar",
    "host": "app-sucursal-form",
    "form": "sucursal-form-institucional"
  },
  {
    "r": "/almacenes",
    "api": "/almacenes",
    "mod": "Almacenes",
    "field": "codigo",
    "fixture": "/almacenes/1/editar",
    "owned": true,
    "empty": "No hay almacenes que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/ubicaciones-almacen",
    "api": "/ubicaciones-almacen",
    "mod": "UbicacionesAlmacen",
    "field": "codigo",
    "fixture": "/ubicaciones-almacen/1/editar",
    "owned": true,
    "empty": "No hay ubicaciones que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/colores",
    "api": "/colores",
    "mod": "Colores",
    "field": "nombre",
    "seed": "Color",
    "owned": true
  },
  {
    "r": "/tallas",
    "api": "/tallas",
    "mod": "Tallas",
    "field": "nombre",
    "seed": "Talla",
    "owned": true
  },
  {
    "r": "/marcas",
    "api": "/marcas",
    "mod": "Marcas",
    "field": "nombre",
    "seed": "Marca",
    "owned": true
  },
  {
    "r": "/modelos",
    "api": "/modelos",
    "mod": "Modelos",
    "field": "nombre",
    "seed": "Modelo",
    "owned": true
  },
  {
    "r": "/metodos-pago",
    "api": "/metodos-pago",
    "mod": "MetodosPago",
    "field": "nombre",
    "fixture": "/facturas/1/pagos",
    "payment": true,
    "empty": "No hay métodos de pago que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/proveedores",
    "api": "/proveedores",
    "mod": "Proveedores",
    "field": "nombre",
    "fixture": "/proveedores/1/editar",
    "owned": true,
    "empty": "No hay proveedores que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/proveedores/nuevo",
    "api": "/proveedores",
    "mod": "Proveedores",
    "mode": "Crear",
    "host": "app-proveedor-form",
    "form": "proveedor-form-institucional"
  },
  {
    "r": "/proveedores/1/editar",
    "api": "/proveedores",
    "mod": "Proveedores",
    "mode": "Editar",
    "host": "app-proveedor-form",
    "form": "proveedor-form-institucional"
  },
  {
    "r": "/clientes",
    "api": "/clientes",
    "mod": "Clientes",
    "field": "nombre",
    "fixture": "/clientes/1/editar",
    "owned": true,
    "empty": "No hay clientes que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/clientes/nuevo",
    "api": "/clientes",
    "mod": "Clientes",
    "mode": "Crear",
    "host": "app-cliente-form",
    "form": "cliente-form-institucional"
  },
  {
    "r": "/clientes/1/editar",
    "api": "/clientes",
    "mod": "Clientes",
    "mode": "Editar",
    "host": "app-cliente-form",
    "form": "cliente-form-institucional"
  },
  {
    "r": "/tipo-clientes",
    "api": "/tipo-clientes",
    "mod": "TiposClientes",
    "field": "nombre",
    "fixture": "/tipo-clientes/1/editar",
    "owned": true,
    "empty": "No hay clasificaciones que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/tipo-clientes/nuevo",
    "api": "/tipo-clientes",
    "mod": "TiposClientes",
    "mode": "Crear",
    "host": "app-tipo-cliente-form",
    "form": "tipo-cliente-form-institucional"
  },
  {
    "r": "/tipo-clientes/1/editar",
    "api": "/tipo-clientes",
    "mod": "TiposClientes",
    "mode": "Editar",
    "host": "app-tipo-cliente-form",
    "form": "tipo-cliente-form-institucional"
  },
  {
    "r": "/roles",
    "api": "/roles",
    "mod": "Roles",
    "field": "nombre",
    "empty": "No hay roles que coincidan con los filtros.",
    "fixture": "/roles/1/editar",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/descuentos",
    "api": "/descuentos",
    "mod": "Descuentos",
    "field": "nombre",
    "fixture": "/descuentos/1/editar",
    "empty": "No hay descuentos que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/impuestos",
    "api": "/impuestos",
    "mod": "Impuestos",
    "field": "nombre",
    "fixture": "/impuestos/1/editar",
    "empty": "No hay impuestos que coincidan con los filtros.",
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ]
  },
  {
    "r": "/auditoria",
    "api": "/auditoria",
    "mod": "Auditoria",
    "field": "descripcion",
    "adminOnly": true
  },
  {
    "r": "/periodos-contables",
    "api": "/api/periodos-contables",
    "mod": "Configuracion",
    "field": "id",
    "button": "Ver período ",
    "empty": "No se encontraron períodos"
  },
  {
    "r": "/solicitudes-compra",
    "api": "/solicitudes-compra",
    "mod": "Compras",
    "field": "numeroSolicitud",
    "seed": "Solicitud",
    "owned": true,
    "block": [
      "POST /enviar",
      "POST /aprobar"
    ]
  },
  {
    "r": "/ordenes-compra",
    "api": "/ordenes-compra",
    "mod": "Compras",
    "field": "numeroOrden",
    "fixture": "/ordenes-compra/1/editar",
    "owned": true,
    "block": [
      "POST /enviar-aprobacion",
      "POST /aprobar"
    ],
    "empty": "No se encontraron órdenes"
  },
  {
    "r": "/compras",
    "api": "/compras",
    "mod": "Compras",
    "field": "numeroCompra",
    "fixture": "/compras/1",
    "owned": true,
    "block": [
      "POST /confirmar",
      "DELETE "
    ],
    "empty": "No hay compras que coincidan con los filtros."
  },
  {
    "r": "/facturas-proveedor",
    "api": "/facturas-proveedor",
    "mod": "Compras",
    "field": "numeroFactura",
    "fixture": "/facturas-proveedor/1",
    "owned": true,
    "block": [
      "POST /registrar"
    ],
    "empty": "Sin resultados."
  },
  {
    "r": "/facturas-proveedor/1",
    "api": "/facturas-proveedor",
    "mod": "Compras",
    "field": "numeroFactura",
    "heading": "Factura ",
    "mode": "Detalle",
    "fixture": "/facturas-proveedor/1",
    "owned": true,
    "block": [
      "POST /registrar"
    ]
  },
  {
    "r": "/devoluciones-proveedor",
    "api": "/devoluciones-proveedor",
    "mod": "Compras",
    "field": "numeroDevolucion",
    "fixture": "/devoluciones-proveedor/1",
    "owned": true,
    "block": [
      "POST /confirmar"
    ],
    "empty": "No hay devoluciones para los filtros seleccionados."
  },
  {
    "r": "/devoluciones-proveedor/1",
    "api": "/devoluciones-proveedor",
    "mod": "Compras",
    "field": "numeroDevolucion",
    "heading": "",
    "mode": "Detalle",
    "fixture": "/devoluciones-proveedor/1",
    "owned": true,
    "block": [
      "POST /confirmar"
    ]
  },
  {
    "r": "/notas-credito-proveedor",
    "api": "/notas-credito-proveedor",
    "mod": "Compras",
    "field": "numeroNotaCredito",
    "fixture": "/notas-credito-proveedor/1",
    "owned": true,
    "block": [
      "POST /registrar"
    ],
    "empty": "Sin resultados."
  },
  {
    "r": "/notas-credito-proveedor/1",
    "api": "/notas-credito-proveedor",
    "mod": "Compras",
    "field": "numeroNotaCredito",
    "heading": "Nota de crédito ",
    "mode": "Detalle",
    "fixture": "/notas-credito-proveedor/1",
    "owned": true,
    "block": [
      "POST /registrar"
    ]
  },
  {
    "r": "/evaluaciones-proveedor",
    "api": "/evaluaciones-proveedor",
    "mod": "Compras",
    "field": "id",
    "seed": "Evaluacion",
    "owned": true,
    "empty": "No hay evaluaciones para los filtros seleccionados."
  },
  {
    "r": "/recepciones-compra",
    "api": "/recepciones-compra",
    "mod": "Compras",
    "field": "numeroRecepcion",
    "fixture": "/recepciones-compra/1",
    "owned": true,
    "block": [
      "POST /confirmar"
    ],
    "empty": "No se encontraron recepciones"
  },
  {
    "r": "/ventas",
    "api": "/ventas",
    "mod": "Ventas",
    "field": "numeroVenta",
    "fixture": "/ventas/1",
    "owned": true,
    "block": [
      "POST /confirmar",
      "DELETE "
    ],
    "empty": "No hay ventas que coincidan con los filtros."
  },
  {
    "r": "/cotizaciones",
    "api": "/cotizaciones",
    "mod": "Ventas",
    "field": "id",
    "prefix": "COT-",
    "fixture": "/cotizaciones/1",
    "owned": true,
    "block": [
      "POST /enviar",
      "POST /aceptar",
      "POST /convertir"
    ],
    "empty": "Sin resultados."
  },
  {
    "r": "/pedidos-venta",
    "api": "/pedidos-venta",
    "mod": "Ventas",
    "field": "id",
    "prefix": "PED-",
    "fixture": "/pedidos-venta/1",
    "owned": true,
    "empty": "Sin resultados."
  },
  {
    "r": "/devoluciones-clientes",
    "api": "/devoluciones-clientes",
    "mod": "Ventas",
    "field": "id",
    "prefix": "#",
    "fixture": "/devoluciones-clientes/1",
    "owned": true,
    "block": [
      "POST /confirmar"
    ],
    "empty": "No hay devoluciones para los filtros seleccionados."
  },
  {
    "r": "/cuentas-por-cobrar",
    "api": "/cuentas-por-cobrar",
    "mod": "Facturacion",
    "field": "numeroFactura",
    "empty": "No hay saldos pendientes."
  },
  {
    "r": "/cuentas-por-pagar",
    "api": "/cuentas-por-pagar",
    "mod": "Finanzas",
    "field": "id",
    "seed": "CxP",
    "owned": true,
    "empty": "No hay cuentas por pagar para los filtros seleccionados."
  },
  {
    "r": "/plan-cuentas",
    "api": "/cuentas-contables",
    "mod": "Finanzas",
    "field": "nombre",
    "empty": "No hay cuentas contables registradas."
  },
  {
    "r": "/asientos-contables",
    "api": "/asientos-contables",
    "mod": "Finanzas",
    "field": "numero",
    "empty": "No hay asientos contables que coincidan con los filtros."
  },
  {
    "r": "/centros-costo",
    "api": "/centros-costo",
    "mod": "Finanzas",
    "field": "codigo",
    "seed": "Centro",
    "owned": true,
    "block": [
      "PATCH /desactivar",
      "DELETE "
    ],
    "empty": "Sin centros de costo"
  },
  {
    "r": "/inventario/movimientos",
    "api": "/inventario/movimientos/paged",
    "mod": "MovimientosInventario",
    "field": "id",
    "button": "Ver movimiento ",
    "empty": "No hay movimientos registrados con los filtros seleccionados."
  },
  {
    "r": "/inventario/transferencias",
    "api": "/transferencias-inventario",
    "mod": "MovimientosInventario",
    "field": "numero",
    "fixture": "/inventario/transferencias/1",
    "owned": true,
    "block": [
      "POST /solicitar"
    ],
    "empty": "No se encontraron transferencias"
  },
  {
    "r": "/inventario/conteos",
    "api": "/conteos-inventario",
    "mod": "MovimientosInventario",
    "field": "numero",
    "fixture": "/inventario/conteos/1",
    "owned": true,
    "block": [
      "POST /iniciar",
      "POST /cerrar",
      "POST /aprobar",
      "POST /generar-ajuste"
    ],
    "empty": "No se encontraron conteos"
  },
  {
    "r": "/inventario/reservas",
    "api": "/reservas-inventario",
    "mod": "MovimientosInventario",
    "field": "numero",
    "fixture": "/inventario/reservas/1",
    "owned": true,
    "block": [
      "POST /activar",
      "POST /consumir",
      "POST /expirar"
    ],
    "empty": "No se encontraron reservas"
  },
  {
    "r": "/inventario/ajustes",
    "api": "/inventario/ajustes",
    "mod": "Inventario",
    "field": "numeroAjuste",
    "fixture": "/inventario/ajustes/1",
    "owned": true,
    "block": [
      "POST /confirmar"
    ],
    "empty": "No se encontraron ajustes"
  },
  {
    "r": "/inventario/existencias",
    "api": "/existencias-variante",
    "mod": "Inventario",
    "field": "varianteSku",
    "fixture": "/inventario/existencias/1/editar",
    "owned": true,
    "empty": "No se encontraron existencias"
  }
];
export const lector='e2e_qa_priority_read';
export const editor='e2e_qa_priority_edit';
export const modulosLectura=["Dashboard","Productos","Categorias","Sucursales","Almacenes","UbicacionesAlmacen","Colores","Tallas","Marcas","Modelos","MetodosPago","Proveedores","Clientes","TiposClientes","Roles","Descuentos","Impuestos","Auditoria","Configuracion","Compras","Ventas","Facturacion","Finanzas","MovimientosInventario","Inventario"];
export const modulosEdicion=["Categorias","Sucursales","Proveedores","Clientes","TiposClientes"];
export const permisosLectura=modulosLectura.map(m=>m+':Ver');
export const permisosEdicion=[...permisosLectura,...modulosEdicion.flatMap(m=>[m+':Crear',m+':Editar'])];
// El cliente HTTP usa 127.0.0.1, mientras environment.ts del Angular
// compilado en development usa localhost. Ambos apuntan al mismo runner.
// No aceptar orígenes externos, otros puertos ni credenciales en la URL.
export function localApi(url: URL): boolean {
  return url.protocol === 'http:' &&
    (url.hostname === 'localhost' || url.hostname === '127.0.0.1') &&
    url.port === '5005' && !url.username && !url.password;
}

export function exigirQA(): void {
  if(process.env.CI!=='true'||process.env.GITHUB_REF!=='refs/heads/qa'||
     process.env.PLAYWRIGHT_TEST_BASE_URL!=='http://127.0.0.1:4200'||
     process.env.PHASE7_API_URL!=='http://127.0.0.1:5005'||
     process.env.PHASE7_ADMIN_USERNAME!=='e2e_admin'||process.env.E2E_TENANT_ID!=='1'||
     !/^Server=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;$/.test(process.env.ConnectionStrings__DefaultConnection||'')) {
    throw Error('Cohorte 54 denegada fuera del runner QA descartable.');
  }
}
