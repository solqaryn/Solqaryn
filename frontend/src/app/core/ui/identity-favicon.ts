// Neutral, static fallback: never inherit the platform or another tenant's icon.
const NEUTRO = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 32 32%22%3E%3Ccircle cx=%2216%22 cy=%2216%22 r=%2211%22 fill=%22none%22 stroke=%22%23838e99%22 stroke-width=%223%22/%3E%3Cpath d=%22M5 16h22M16 5c-6 6-6 16 0 22M16 5c6 6 6 16 0 22%22 fill=%22none%22 stroke=%22%23838e99%22 stroke-width=%222%22/%3E%3C/svg%3E';

function urlLogoSeguro(logo?: string | null): string | null {
  const valor = typeof logo === 'string' ? logo.trim() : '';
  if (!valor || /[\x00-\x20\x7f\\]/.test(valor)) return null;
  if (/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(valor)) return valor;
  if (/^\/(?!\/)[^\\]*$/.test(valor)) return valor;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && !url.username && !url.password ? valor : null;
  } catch { return null; }
}

/** Use only the server-confirmed identity of the active scope. No API or cache lookup. */
export function actualizarFaviconIdentidad(doc: Document, logo?: string | null): void {
  const url = urlLogoSeguro(logo) || NEUTRO;
  const anterior = doc.head.querySelector<HTMLLinkElement>('link[data-solqaryn-favicon]');
  if (anterior?.getAttribute('href') === url &&
      doc.head.querySelectorAll('link[rel~="icon"]').length === 1) return;

  // Replacing the icon node prompts browsers to load the new logo; clearing an
  // unresolved scope uses an explicit neutral icon to avoid prior-tab branding.
  doc.head.querySelectorAll('link[rel~="icon"]').forEach(link => link.remove());
  const link = doc.createElement('link');
  link.rel = 'icon';
  link.setAttribute('href', url);
  link.setAttribute('referrerpolicy', 'no-referrer');
  link.setAttribute('data-solqaryn-favicon', '');
  doc.head.appendChild(link);
}
