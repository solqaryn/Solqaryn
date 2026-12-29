import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';

export const TIPOS_HISTORIAL = ["sucursales","almacenes","ubicaciones-almacen","proveedores","clientes","productos","variantes","categorias","cajas","activos-fijos"] as const;
export type TipoHistorialComercial = typeof TIPOS_HISTORIAL[number];
export interface RegistroHistorialComercial { tipo: TipoHistorialComercial; id: number; }
export const RUTAS_DETALLE_HISTORIAL = {
  "sesiones-caja": "",
  "movimientos-caja": "",
  "eventos-activo": "",
  "mantenimiento-activo": "",
  "compra-activo": "compras",
  "eventos-contables-activo": "",
  "asientos-activo": "",
  "evidencias-activo": "",
  "existencias": "",
  "movimientos": "",
  "transferencias": "inventario/transferencias",
  "reservas": "inventario/reservas",
  "conteos": "inventario/conteos",
  "ajustes": "inventario/ajustes",
  "consumos": "",
  "compras": "compras",
  "solicitudes": "",
  "ordenes": "",
  "recepciones": "recepciones-compra",
  "facturas-proveedor": "facturas-proveedor",
  "devoluciones-proveedor": "devoluciones-proveedor",
  "notas-credito-proveedor": "notas-credito-proveedor",
  "cuentas-por-pagar": "",
  "aplicaciones-proveedor": "",
  "evaluaciones-proveedor": "",
  "cotizaciones": "cotizaciones",
  "pedidos": "pedidos-venta",
  "preparaciones": "pedidos-venta",
  "ventas": "ventas",
  "facturas": "facturas",
  "pagos-factura": "facturas",
  "devoluciones-cliente": "devoluciones-clientes",
  "notas-credito-cliente": "notas-credito-cliente",
  "credito-cliente": ""
} as const;
export type FuenteHistorialComercial = keyof typeof RUTAS_DETALLE_HISTORIAL;
export interface HistorialFuente { codigo: FuenteHistorialComercial; nombre: string; }
export interface HistorialCatalogo { fuentes: HistorialFuente[]; puedeDescendientes?: boolean; }
export interface HistorialFila {
  id: number;
  claveFila?: string | null;
  claveDocumento?: string | null;
  fechaSoloDia?: boolean;
  identidadOrigen?: string | null;
  sucursalId?: number | null;
  documentoId?: number | null;
  fecha: string;
  referencia?: string | null;
  estado?: string | null;
  productoId?: number | null;
  varianteId?: number | null;
  almacenId?: number | null;
  ubicacionId?: number | null;
  cantidad?: number | null;
  reservada?: number | null;
  disponible?: number | null;
  transito?: number | null;
  importe?: number | null;
  moneda?: string | null;
}
export type ModoCategoriaHistorial = "actual" | "origen" | "no-determinable";
export type AlcanceUbicacionHistorial = "exacto" | "descendientes";
export interface HistorialPagina { modoCategoria?: ModoCategoriaHistorial; alcanceUbicacion?: AlcanceUbicacionHistorial; jerarquiaConsultadaUtc?: string | null; pagina: number; tamanoPagina: number; hayMas: boolean; items: HistorialFila[]; }
export function fuenteHistorialValida(value: string): value is FuenteHistorialComercial {
  return Object.hasOwn(RUTAS_DETALLE_HISTORIAL, value);
}
export function registroHistorialValido(registro: RegistroHistorialComercial): boolean {
  return TIPOS_HISTORIAL.includes(registro.tipo) && Number.isSafeInteger(registro.id) && registro.id > 0;
}

@Injectable({ providedIn: 'root' })
export class HistorialComercialService {
  private readonly http = inject(HttpClient);

  private ruta(registro: RegistroHistorialComercial, empresa: number): string {
    if (!registroHistorialValido(registro) || !Number.isSafeInteger(empresa) || empresa <= 0)
      throw new Error('Contexto de historial no válido.');
    return `${environment.apiUrl}/historial-comercial/${registro.tipo}/${registro.id}/empresas/${empresa}`;
  }

  catalogo(registro: RegistroHistorialComercial, empresa: number) {
    return this.http.get<ApiResponse<HistorialCatalogo>>(this.ruta(registro, empresa));
  }

  consultar(registro: RegistroHistorialComercial, empresa: number, fuente: FuenteHistorialComercial,
    pagina: number, desde: string, hasta: string, tamanoPagina = 20, modoCategoria: ModoCategoriaHistorial = "actual", alcanceUbicacion: AlcanceUbicacionHistorial = "exacto") {
    if (!fuenteHistorialValida(fuente) || !Number.isInteger(pagina) || pagina < 1 || pagina > 10000 ||
        !Number.isInteger(tamanoPagina) || tamanoPagina < 1 || tamanoPagina > 100)
      throw new Error('Fuente o paginación no válida.');
    const fechaValida = (value: string) => !value || /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (!fechaValida(desde) || !fechaValida(hasta) || (desde && hasta && desde > hasta) || hasta === '9999-12-31')
      throw new Error('Intervalo de fechas no válido.');
    let params = new HttpParams().set('pagina', pagina).set('tamanoPagina', tamanoPagina);
    if (!["actual", "origen", "no-determinable"].includes(modoCategoria) ||
        (modoCategoria !== "actual" && (registro.tipo !== "categorias" || fuente === "existencias")))
      throw new Error("Modo de categoría no válido.");
    if (modoCategoria !== "actual") params = params.set("modoCategoria", modoCategoria);
    if (!["exacto","descendientes"].includes(alcanceUbicacion) ||
        (alcanceUbicacion !== "exacto" && registro.tipo !== "ubicaciones-almacen"))
      throw new Error("Alcance de ubicación no válido.");
    if (alcanceUbicacion !== "exacto") params = params.set("alcanceUbicacion", alcanceUbicacion);
    if (desde) params = params.set('desde', desde);
    if (hasta) params = params.set('hasta', hasta);
    return this.http.get<ApiResponse<HistorialPagina>>(`${this.ruta(registro, empresa)}/${fuente}`, { params });
  }
}
