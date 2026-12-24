import { Directive, signal } from '@angular/core';

/** Feedback táctil local. No captura punteros, no cancela eventos y no modifica la navegación. */
@Directive({
  selector: '[data-commercial-card]',
  standalone: true,
  host: {
    '[attr.data-commercial-pressed]': 'pressed() ? "true" : null',
    '(pointerdown)': 'begin($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'end($event)',
    '(pointercancel)': 'end($event)',
    '(lostpointercapture)': 'end($event)',
    '(pointerleave)': 'end($event)'
  }
})
export class StorefrontCommercialPressDirective {
  readonly pressed = signal(false);
  private pointerId: number | null = null;
  private x = 0;
  private y = 0;

  begin(event: PointerEvent): void {
    if (!event.isPrimary || (event.pointerType !== 'touch' && event.pointerType !== 'pen')) return;
    this.pointerId = event.pointerId;
    this.x = event.clientX;
    this.y = event.clientY;
    this.pressed.set(true);
  }

  move(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    if (Math.hypot(event.clientX - this.x, event.clientY - this.y) > 10) this.end(event);
  }

  end(event: PointerEvent): void {
    if (event.pointerId !== this.pointerId) return;
    this.pointerId = null;
    this.pressed.set(false);
  }
}
