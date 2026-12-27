import { Router, UrlMatcher } from '@angular/router';

const HOST_QA = 'solqarynqa.cloud';
const HOST_ADMIN_QA = 'admin.solqarynqa.cloud';
const HOST_QA_ANTERIOR = 'solqarynqa-nu.vercel.app';
export function hostTiendaDedicado(host = globalThis.location?.hostname): boolean {
  if (!host || host === HOST_QA || host === HOST_ADMIN_QA || host === HOST_QA_ANTERIOR || host === 'localhost' || host === '127.0.0.1' ||
      host.endsWith('.vercel.app') || host.endsWith('.onrender.com') ||
      host === 'solqaryn.com' || host === 'solqaryn.hn') return false;
  return true;
}

// On a dedicated host no platform/legacy route may take over an unknown path.
export const rutaHostTiendaPublicada: UrlMatcher = (segments) =>
  hostTiendaDedicado() ? { consumed: segments } : null;
export function hostSlugTienda(host: string | undefined): boolean {
  return host === HOST_QA || host === HOST_QA_ANTERIOR;
}
export const rutaSlugTiendaPublicada: UrlMatcher = (segments) =>
  hostSlugTienda(globalThis.location?.hostname) && segments.length > 0 &&
  /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(segments[0].path)
    ? { consumed: segments }
    : null;

export function esPortadaPublicada(router: Router): boolean {
  return router.routerState.snapshot.root.firstChild?.data['tiendaPublicada'] === true;
}
