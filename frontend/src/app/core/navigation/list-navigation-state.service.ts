import { Injectable } from '@angular/core';
import { ActivatedRoute, Params, Router } from '@angular/router';
import { AuthService } from '../auth/auth.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { rutaSinParametros } from '../../shared/navigation/app-navigation-menu.config';

export const MODULO_DESDE_MENU = 'solqarynModuloDesdeMenu';

@Injectable({ providedIn: 'root' })
export class ListNavigationStateService {
  private readonly prefix = 'solqaryn.navigation.v2';

  constructor(private router: Router, private auth: AuthService, private tenant: TenantContextService) {}

  restore<T extends object>(scope: string, route: ActivatedRoute, defaults: T): T {
    const defaultRecord = defaults as Record<string, unknown>;
    const result: Record<string, unknown> = { ...defaultRecord };
    // Un clic intencional al módulo no hereda filtros de una visita anterior.
    // Atrás/adelante, enlaces con parámetros y vuelta desde un detalle conservan contexto.
    const navigation = this.router.currentNavigation() ?? this.router.lastSuccessfulNavigation();
    const target = navigation?.finalUrl ?? navigation?.extractedUrl;
    const routePath = route.snapshot.pathFromRoot.flatMap(part => part.url.map(segment => segment.path)).join('/');
    const abreDesdeMenu = navigation?.trigger === 'imperative' && !!target &&
      rutaSinParametros(this.router.serializeUrl(target)) === '/' + routePath &&
      navigation.extras.state?.[MODULO_DESDE_MENU] === '/' + routePath;
    const stored = abreDesdeMenu ? null : this.read(scope);

    for (const key of Object.keys(defaultRecord)) {
      if (stored && Object.prototype.hasOwnProperty.call(stored, key)) {
        result[key] = this.coerce(stored[key], defaultRecord[key]);
      }

      const queryValue = route.snapshot.queryParamMap.get(key);
      if (queryValue !== null) {
        result[key] = this.coerce(queryValue, defaultRecord[key]);
      }
    }

    return result as T;
  }

  persist<T extends object>(scope: string, route: ActivatedRoute, state: T, defaults: T): void {
    const storage = this.storage();
    const key = this.key(scope);
    if (storage && key) {
      try {
        storage.setItem(key, JSON.stringify(state));
      } catch {
        // El almacenamiento puede estar bloqueado por el navegador; la URL sigue siendo fuente navegable.
      }
    }

    const stateRecord = state as Record<string, unknown>;
    const defaultRecord = defaults as Record<string, unknown>;
    const queryParams: Params = {};

    for (const key of Object.keys(defaultRecord)) {
      const value = stateRecord[key];
      if (!Object.is(value, defaultRecord[key])) {
        queryParams[key] = value;
      }
    }

    const destino = this.router.createUrlTree([], { relativeTo: route, queryParams });
    const urlDestino = this.router.serializeUrl(destino);
    const rutaDestino = rutaSinParametros(urlDestino);
    // Persistir filtros es una operación de parámetros, nunca de pantalla.
    // Una respuesta tardía de un listado ya abandonado no debe restaurar
    // su ruta después de que el usuario haya navegado, incluido Atrás.
    if (rutaDestino !== rutaSinParametros(this.router.url)) return;
    // Una escritura idéntica no requiere otra navegación. Y un filtro
    // diferido del listado anterior no puede cancelar el clic a otro módulo
    // mientras sus guards validan la ruta. El estado local ya se conservó.
    const navegacion = this.router.currentNavigation();
    const urlEnCurso = navegacion?.finalUrl ?? navegacion?.extractedUrl;
    if (urlEnCurso &&
        rutaSinParametros(this.router.serializeUrl(urlEnCurso)) !== rutaDestino) {
      return;
    }
    if (urlDestino === this.router.url) return;
    void this.router.navigateByUrl(destino, { replaceUrl: true });
  }

  clear(scope: string): void {
    const storage = this.storage();
    const key = this.key(scope);
    if (!storage || !key) return;
    try {
      storage.removeItem(key);
    } catch {
      // Sin almacenamiento disponible no hay estado que limpiar.
    }
  }

  private read(scope: string): Record<string, unknown> | null {
    const storage = this.storage();
    const key = this.key(scope);
    if (!storage || !key) return null;

    try {
      const raw = storage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? parsed as Record<string, unknown>
        : null;
    } catch {
      return null;
    }
  }

  private key(scope: string): string | null {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.auth.isAuthenticated()) return null;
    return `${this.prefix}.${contexto.empresaId}.${contexto.usuarioId}.${scope}`;
  }

  private storage(): Storage | null {
    try {
      return typeof sessionStorage === 'undefined' ? null : sessionStorage;
    } catch {
      return null;
    }
  }

  private coerce(value: unknown, fallback: unknown): unknown {
    if (typeof fallback === 'number') {
      const numberValue = Number(value);
      return Number.isFinite(numberValue) ? numberValue : fallback;
    }

    if (typeof fallback === 'boolean') {
      if (value === true || value === 'true') return true;
      if (value === false || value === 'false') return false;
      return fallback;
    }

    if (typeof fallback === 'string') {
      return typeof value === 'string' ? value : String(value ?? '');
    }

    return value ?? fallback;
  }
}
