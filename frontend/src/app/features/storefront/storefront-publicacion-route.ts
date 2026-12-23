import { Router, UrlMatcher } from '@angular/router';

const HOST_QA = 'solqarynqa-nu.vercel.app';
function hostTiendaDedicado(): boolean {
  const host = globalThis.location?.hostname;
  if (!host || host === HOST_QA || host === 'localhost' || host === '127.0.0.1' ||
      host.endsWith('.vercel.app') || host.endsWith('.onrender.com') ||
      host === 'solqaryn.com' || host === 'solqaryn.hn') return false;
  return true;
}

// On a dedicated host no platform/legacy route may take over an unknown path.
export const rutaHostTiendaPublicada: UrlMatcher = (segments) =>
  hostTiendaDedicado() ? { consumed: segments } : null;
export const rutaSlugTiendaPublicada: UrlMatcher = (segments) =>
  globalThis.location?.hostname === HOST_QA && segments.length > 0 &&
  /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(segments[0].path)
    ? { consumed: segments }
    : null;

export function esPortadaPublicada(router: Router): boolean {
  return router.routerState.snapshot.root.firstChild?.data['tiendaPublicada'] === true;
}
