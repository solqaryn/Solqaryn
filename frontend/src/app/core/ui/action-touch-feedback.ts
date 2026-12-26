// Presentation only: native click, keyboard, authorization and routing stay untouched.
export function instalarRespuestaTactil(doc: Document): () => void {
  let active: Element | null = null;
  let pointer = -1;
  const clear = () => {
    active?.removeAttribute('data-action-pressed');
    active = null;
    pointer = -1;
  };
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    clear();
    const target = event.target instanceof Element ? event.target.closest('button, a, [role="button"]') : null;
    if (!target || target.matches(':disabled,[disabled],[aria-disabled="true"],[aria-busy="true"],[hidden],[tabindex="-1"]') ||
        target.closest('[inert],[hidden]')) return;
    active = target;
    pointer = event.pointerId;
    target.setAttribute('data-action-pressed', 'true');
  };
  const end = (event: PointerEvent) => { if (event.pointerId === pointer) clear(); };
  const options = {capture: true, passive: true};
  doc.addEventListener('pointerdown', down, options);
  doc.addEventListener('pointerup', end, options);
  doc.addEventListener('pointercancel', end, options);
  doc.addEventListener('lostpointercapture', end, options);
  doc.addEventListener('visibilitychange', clear, options);
  doc.defaultView?.addEventListener('blur', clear, options);
  doc.defaultView?.addEventListener('pagehide', clear, options);
  return () => {
    clear();
    doc.removeEventListener('pointerdown', down, true);
    doc.removeEventListener('pointerup', end, true);
    doc.removeEventListener('pointercancel', end, true);
    doc.removeEventListener('lostpointercapture', end, true);
    doc.removeEventListener('visibilitychange', clear, true);
    doc.defaultView?.removeEventListener('blur', clear, true);
    doc.defaultView?.removeEventListener('pagehide', clear, true);
  };
}
