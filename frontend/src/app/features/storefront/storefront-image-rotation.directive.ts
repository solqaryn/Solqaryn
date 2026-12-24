import { DOCUMENT } from '@angular/common';
import { Directive, DestroyRef, ElementRef, effect, inject, input, output, signal } from '@angular/core';

export const STOREFRONT_IMAGE_DURATION_MS = 5000;

/** Controls rotation only. No tenant state, storage, requests or global media list. */
@Directive({
  selector: '[appStorefrontImageRotation]',
  standalone: true,
  host: {
    '[attr.data-gallery-multiple]': 'rotationCount() > 1 ? "true" : null',
    '(pointerenter)': 'pointerEnter($event)',
    '(pointerleave)': 'hover.set(false)',
    '(focusin)': 'focused.set(true)',
    '(focusout)': 'updateFocus($event)'
  }
})
export class StorefrontImageRotationDirective {
  readonly rotationCount = input(0);
  readonly rotationPaused = input(false);
  readonly rotationRestart = input(0);
  readonly rotationAdvance = output<void>();

  private readonly document = inject(DOCUMENT);
  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly destroyRef = inject(DestroyRef);
  private readonly visible = signal(false);
  private readonly documentVisible = signal(!this.document.hidden);
  private readonly reducedMotion = signal(true);
  readonly hover = signal(false);
  readonly focused = signal(false);

  constructor() {
    const view = this.document.defaultView;
    if (!view) return;
    const query = view.matchMedia('(prefers-reduced-motion: reduce)');
    const motion = () => this.reducedMotion.set(query.matches);
    const visibility = () => this.documentVisible.set(!this.document.hidden);
    motion();
    query.addEventListener('change', motion);
    this.document.addEventListener('visibilitychange', visibility);
    const observer = typeof view.IntersectionObserver === 'function'
      ? new view.IntersectionObserver(entries => this.visible.set(entries.some(e => e.isIntersecting && e.intersectionRatio > 0)), { threshold: [0, .01] })
      : null;
    if (!observer) this.visible.set(true);
    observer?.observe(this.element.nativeElement);
    this.destroyRef.onDestroy(() => {
      observer?.disconnect();
      query.removeEventListener('change', motion);
      this.document.removeEventListener('visibilitychange', visibility);
    });

    effect(onCleanup => {
      const count = this.rotationCount();
      const paused = this.rotationPaused();
      this.rotationRestart();
      const eligible = count > 1 && !paused && this.visible() && this.documentVisible() &&
        !this.reducedMotion() && !this.hover() && !this.focused();
      if (!eligible) return;
      let interval: number | undefined;
      const timeout = view.setTimeout(() => {
        if (this.canAdvanceNow()) this.rotationAdvance.emit();
        interval = view.setInterval(() => { if (this.canAdvanceNow()) this.rotationAdvance.emit(); }, STOREFRONT_IMAGE_DURATION_MS);
      }, STOREFRONT_IMAGE_DURATION_MS);
      onCleanup(() => {
        view.clearTimeout(timeout);
        if (interval !== undefined) view.clearInterval(interval);
      });
    });
  }

  private canAdvanceNow(): boolean {
    const view = this.document.defaultView;
    if (!view || this.rotationCount() < 2 || this.rotationPaused() || !this.visible() ||
        this.document.hidden || this.reducedMotion() || this.hover() || this.focused()) return false;
    // The observer can report one frame late after a resize or a scroll.
    // Recheck the actual viewport only at a scheduled advance, not on every frame.
    const rect = this.element.nativeElement.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > 0 &&
      rect.right > 0 && rect.top < view.innerHeight && rect.left < view.innerWidth;
  }

  pointerEnter(event: PointerEvent): void { this.hover.set(event.pointerType === 'mouse' || event.pointerType === 'pen'); }

  updateFocus(event: FocusEvent): void {
    this.focused.set(event.relatedTarget instanceof Node && this.element.nativeElement.contains(event.relatedTarget));
  }
}
