import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

export type ModoCarrito = 'whatsapp' | 'tarjeta' | 'ambos';

export interface StorefrontConfiguracion {
  utilizarDatosBaseDatos: boolean;
  modoCarrito: ModoCarrito;
  mostrarControlesVistaPrevia: boolean;
  /** Relative to environment.apiUrl. Leave null until a server checkout exists. */
  endpointCheckoutTarjeta: string | null;
  /** Exact HTTPS origins permitted for the server-generated checkout URL. */
  origenesCheckoutPermitidos: readonly string[];
}

/** Feature-only switches. No changes to company identity, theme or shared settings. */
export const STOREFRONT_CONFIGURACION: Readonly<StorefrontConfiguracion> = {
  utilizarDatosBaseDatos: environment.production,
  modoCarrito: 'ambos',
  mostrarControlesVistaPrevia: !environment.production,
  endpointCheckoutTarjeta: null,
  origenesCheckoutPermitidos: []
};

export const STOREFRONT_CONFIG = new InjectionToken<Readonly<StorefrontConfiguracion>>(
  'STOREFRONT_CONFIG', { providedIn: 'root', factory: () => STOREFRONT_CONFIGURACION }
);

/** Fixed deployment authority: only the dedicated QA public bootstrap provides it. */
export const STOREFRONT_ADMIN_ENTRY = new InjectionToken<string | null>('STOREFRONT_ADMIN_ENTRY', { providedIn:'root', factory:()=>null });
export function entradaAdministrativaQaSegura(value: string | null): string | null {
  if (!value) return null;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' && u.hostname === 'admin.solqarynqa.cloud' && !u.port && !u.username && !u.password && u.pathname === '/entrada-empresa' && !u.search && !u.hash ? u.href : null;
  } catch { return null; }
}
