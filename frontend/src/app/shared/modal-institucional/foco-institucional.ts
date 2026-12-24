/** Restaura foco después de liberar bloqueos; nunca cruza otra superficie o sesión. */
export function restaurarFocoInstitucional(documento: Document, origen: HTMLElement, contenedor: Element | null, vigente: () => boolean = () => true): void {
  const vista = documento.defaultView;
  if (!vista || origen === documento.body || origen === documento.documentElement) return;
  let detenido = false;
  const terminar = () => {
    detenido = true;
    documento.removeEventListener('pointerdown', terminar, true);
    documento.removeEventListener('keydown', terminar, true);
  };
  documento.addEventListener('pointerdown', terminar, true);
  documento.addEventListener('keydown', terminar, true);
  const intentar = (intento: number) => {
    if (detenido) return;
    const modales = documento.querySelectorAll('mat-dialog-container');
    const actual = modales.length ? modales[modales.length - 1] : null;
    if (!vigente() || !origen.isConnected || actual !== contenedor || origen.closest('[inert]') || intento >= 10) {
      terminar(); return;
    }
    if (origen.matches(':disabled,[aria-disabled="true"]')) {
      vista.requestAnimationFrame(() => intentar(intento + 1));
      return;
    }
    if (documento.activeElement !== origen) origen.focus({ preventScroll: true });
    terminar();
  };
  // Two frames give the calling async continuation and Angular rendering a turn
  // to restore the button without introducing a long user-visible delay.
  vista.requestAnimationFrame(() => vista.requestAnimationFrame(() => intentar(0)));
}
