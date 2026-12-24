import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'app-storefront-gallery-controls',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (count() > 1) {
      <div class="controls" role="group" [attr.aria-label]="'Galería de ' + label()">
        <button type="button" [attr.aria-label]="'Imagen anterior de ' + label()" (click)="move.emit(-1)">‹</button>
        <button type="button" [attr.aria-label]="(paused() ? 'Reanudar' : 'Pausar') + ' imágenes de ' + label()" [attr.aria-pressed]="paused()" (click)="toggle.emit()">{{ paused() ? '▶' : 'Ⅱ' }}</button>
        <button type="button" [attr.aria-label]="'Imagen siguiente de ' + label()" (click)="move.emit(1)">›</button>
        <span aria-live="off">{{ index() + 1 }}/{{ count() }}</span>
      </div>
    }`,
  styles: [`
    :host { display: block; min-width: 0; }
    .controls { display: flex; justify-content: center; align-items: center; gap: 3px; flex-wrap: wrap; padding: 4px; }
    button { min-width: 26px; min-height: 26px; padding: 2px 4px; border: 1px solid var(--color-border); border-radius: 6px; background: var(--color-surface); color: var(--color-text); font: inherit; cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: 2px; }
    span { font-size: .68rem; font-variant-numeric: tabular-nums; color: var(--color-text-muted); }
    @media (pointer: coarse) { button { min-width: 44px; min-height: 44px; } }
  `]
})
export class StorefrontGalleryControlsComponent {
  readonly label = input.required<string>();
  readonly count = input(0);
  readonly index = input(0);
  readonly paused = input(false);
  readonly move = output<number>();
  readonly toggle = output<void>();
}
