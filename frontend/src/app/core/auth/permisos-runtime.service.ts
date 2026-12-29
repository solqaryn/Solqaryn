import { Injectable, computed, signal } from '@angular/core';
import { Observable, catchError, defer, finalize, map, of, shareReplay } from 'rxjs';
import { PermisoService } from '../../services/permiso.service';
import { TenantContextService, TenantContextoVerificado } from './tenant-context.service';

const RUTAS_PROTEGIDAS = [
  { ruta: '/dashboard', modulo: 'Dashboard', accion: 'Ver' },
  { ruta: '/productos', modulo: 'Productos', accion: 'Ver' },
  { ruta: '/categorias', modulo: 'Categorias', accion: 'Ver' },
  { ruta: '/compras', modulo: 'Compras', accion: 'Ver' },
  { ruta: '/facturas-proveedor', modulo: 'Compras', accion: 'Ver' },
  { ruta: '/proveedores', modulo: 'Proveedores', accion: 'Ver' },
  { ruta: '/ventas', modulo: 'Ventas', accion: 'Ver' },
  { ruta: '/clientes', modulo: 'Clientes', accion: 'Ver' },
  { ruta: '/costos-envio', modulo: 'Facturacion', accion: 'Administrar' },
  { ruta: '/finanzas', modulo: 'Finanzas', accion: 'Ver' },
  { ruta: '/plan-cuentas', modulo: 'Finanzas', accion: 'Ver' },
  { ruta: '/inventario/movimientos', modulo: 'MovimientosInventario', accion: 'Ver' },
  { ruta: '/inventario/transferencias', modulo: 'MovimientosInventario', accion: 'Ver' },
  { ruta: '/inventario/ajustes', modulo: 'Inventario', accion: 'Ver' },
  { ruta: '/cargas-masivas', modulo: 'CargasMasivas', accion: 'Ver' },
  { ruta: '/usuarios', modulo: 'Usuarios', accion: 'Ver' },
  { ruta: '/roles', modulo: 'Roles', accion: 'Ver' },
  { ruta: '/descuentos', modulo: 'Descuentos', accion: 'Ver' },
  { ruta: '/activos-fijos', modulo: 'ActivosFijos', accion: 'Ver' },
  { ruta: '/admin/vitrina-comercial', modulo: 'VitrinaComercial', accion: 'Ver' },
  { ruta: '/impuestos', modulo: 'Impuestos', accion: 'Ver' },
  { ruta: '/permisos', modulo: 'Permisos', accion: 'Administrar' },
  { ruta: '/auditoria', modulo: 'Auditoria', accion: 'Ver', soloAdministrador: true },
  { ruta: '/configuracion', modulo: 'Configuracion', accion: 'Ver' }
] as const;

@Injectable({ providedIn: 'root' })
export class PermisosRuntimeService {
  private generacion = 0;
  private pendiente: { contexto: TenantContextoVerificado; respuesta: Observable<boolean> } | null = null;
  private readonly _permisos = signal<Set<string>>(new Set());
  private readonly _esAdministrador = signal(false);
  private readonly _cargado = signal(false);
  private readonly _contexto = signal<TenantContextoVerificado | null>(null);
  readonly esAdministrador = computed(() => this.contextoVigente() && this._esAdministrador());
  readonly esRevisionPlataforma = computed(()=>this.contextoVigente() && this._contexto()?.esRevisionPlataforma===true);
  readonly cargado = computed(() => this.contextoVigente() && this._cargado());

  constructor(private permisoService: PermisoService, private tenantContext: TenantContextService) {}

  cargar(conservarDuranteNavegacion = false): Observable<boolean> {
    return defer(() => {
      const contexto = this.tenantContext.contextoVerificado();
      if (!contexto) {
        this.limpiar();
        return of(false);
      }
      if (conservarDuranteNavegacion && this.pendiente?.contexto === contexto) return this.pendiente.respuesta;
      if (!conservarDuranteNavegacion || !this.contextoVigente()) {
        this.limpiar();
        this._contexto.set(contexto);
      }
      // Una revalidación del mismo contexto no vacía el menú ni invalida una
      // pantalla activa. El guard espera la nueva decisión del servidor.
      const generacion = this.generacion;
      const vigente = () => generacion === this.generacion &&
        this.tenantContext.contextoVerificado() === contexto;
      const rechazar = () => {
        if (vigente()) {
          this.revocarPermisos();
          this._cargado.set(true);
        }
        return false;
      };
      const respuesta = this.permisoService.getMisPermisos(contexto.empresaId).pipe(
        map(res => {
          if (!vigente()) return false;
          if (res?.success !== true || !Array.isArray(res.data?.permisos) ||
              typeof res.data.esAdministrador !== 'boolean' ||
              !res.data.permisos.every(p => typeof p === 'string' && /^[^:\s]+:[^:\s]+$/.test(p))) return rechazar();
          this._permisos.set(new Set(res.data.permisos));
          this._esAdministrador.set(res.data.esAdministrador);
          this._cargado.set(true);
          return true;
        }),
        catchError(() => of(rechazar())),
        finalize(() => {
          if (this.pendiente?.respuesta === respuesta) this.pendiente = null;
        }),
        shareReplay({ bufferSize: 1, refCount: true })
      );
      if (conservarDuranteNavegacion) this.pendiente = { contexto, respuesta };
      return respuesta;
    });
  }

  limpiar(): void {
    ++this.generacion;
    this.pendiente = null;
    this.revocarPermisos();
    this._cargado.set(false);
    this._contexto.set(null);
  }

  private revocarPermisos(): void {
    this._permisos.set(new Set());
    this._esAdministrador.set(false);
  }

  private contextoVigente(): boolean {
    const contexto = this._contexto();
    return contexto !== null && contexto === this.tenantContext.contextoVerificado();
  }

  puede(modulo: string, accion: string): boolean {
    if (!this.cargado()) return false;
    return this._permisos().has(`${modulo}:${accion}`);
  }

  rutaInicialPermitida(): string | null {
    if (!this.cargado()) return null;
    return RUTAS_PROTEGIDAS.find(item =>
      (!('soloAdministrador' in item) || this.esAdministrador() || this.esRevisionPlataforma()) && this.puede(item.modulo, item.accion)
    )?.ruta ?? null;
  }
}
