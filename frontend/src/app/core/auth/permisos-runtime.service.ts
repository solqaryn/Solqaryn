import { Injectable, computed, signal } from '@angular/core';
import { catchError, defer, map, of } from 'rxjs';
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
  { ruta: '/impuestos', modulo: 'Impuestos', accion: 'Ver' },
  { ruta: '/permisos', modulo: 'Permisos', accion: 'Administrar' },
  { ruta: '/auditoria', modulo: 'Auditoria', accion: 'Ver', soloAdministrador: true },
  { ruta: '/configuracion', modulo: 'Configuracion', accion: 'Ver' }
] as const;

@Injectable({ providedIn: 'root' })
export class PermisosRuntimeService {
  private generacion = 0;
  private readonly _permisos = signal<Set<string>>(new Set());
  private readonly _esAdministrador = signal(false);
  private readonly _cargado = signal(false);
  private readonly _contexto = signal<TenantContextoVerificado | null>(null);
  readonly esAdministrador = computed(() => this.contextoVigente() && this._esAdministrador());
  readonly cargado = computed(() => this.contextoVigente() && this._cargado());

  constructor(private permisoService: PermisoService, private tenantContext: TenantContextService) {}

  cargar() {
    return defer(() => {
      this.limpiar();
      const generacion = this.generacion;
      const contexto = this.tenantContext.contextoVerificado();
      if (!contexto) return of(false);
      this._contexto.set(contexto);
      const vigente = () => generacion === this.generacion &&
        this.tenantContext.contextoVerificado() === contexto;
      return this.permisoService.getMisPermisos(contexto.empresaId).pipe(
        map(res => {
          if (!vigente()) return false;
          this.revocarPermisos();
          this._cargado.set(true);
          if (res?.success !== true || !Array.isArray(res.data?.permisos) ||
              typeof res.data.esAdministrador !== 'boolean' ||
              !res.data.permisos.every(p => typeof p === 'string' && /^[^:\s]+:[^:\s]+$/.test(p))) return false;
          this._permisos.set(new Set(res.data.permisos));
          this._esAdministrador.set(res.data.esAdministrador);
          return true;
        }),
        catchError(() => {
          if (vigente()) { this.revocarPermisos(); this._cargado.set(true); }
          return of(false);
        })
      );
    });
  }

  limpiar(): void {
    ++this.generacion;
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
    if (this.esAdministrador()) return true;
    return this._permisos().has(`${modulo}:${accion}`);
  }

  rutaInicialPermitida(): string | null {
    if (!this.cargado()) return null;
    if (this.esAdministrador()) return '/dashboard';
    return RUTAS_PROTEGIDAS.find(item =>
      !('soloAdministrador' in item) && this.puede(item.modulo, item.accion)
    )?.ruta ?? null;
  }
}
