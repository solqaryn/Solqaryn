import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

interface ImagenLectura { readonly url: string; }

/** Presentación pura; el consumidor conserva la autorización, origen y ciclo de vida de las imágenes. */
@Component({
  selector: 'app-galeria-lectura',
  standalone: true,
  imports: [MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (actual(); as foto) {
      <div class="hero">
        @if (fallida() === foto.url) {
          <div class="sin-foto" role="img" aria-label="No se pudo mostrar la fotografía"><mat-icon aria-hidden="true">image_not_supported</mat-icon><span>No se pudo mostrar la fotografía</span></div>
        } @else {
          <img class="hero-img" [src]="foto.url" [alt]="'Fotografía ' + (indice() + 1) + (indice() === 0 ? ', portada' : '')" decoding="async" (error)="fallida.set(foto.url)">
        }
        @if (indice() === 0) { <span class="principal">Portada</span> }
        <span class="posicion" aria-live="polite">Foto {{ indice() + 1 }} de {{ imagenes().length }}</span>
      </div>
      @if (imagenes().length > 1) {
        <div class="miniaturas" role="group" aria-label="Seleccionar fotografía">
          @for (imagen of imagenes(); track $index; let i = $index) {
            <button type="button" [class.activa]="i === indice()" [attr.aria-pressed]="i === indice()" [attr.aria-label]="'Ver fotografía ' + (i + 1) + (i === 0 ? ', portada' : '')" (click)="seleccionar(imagen.url)">
              <img [src]="imagen.url" alt="" decoding="async">
            </button>
          }
        </div>
      }
    } @else {
      <div class="hero sin-foto" role="img" aria-label="Registro sin fotografías"><mat-icon aria-hidden="true">image_not_supported</mat-icon><span>Sin fotografías</span></div>
    }
  `,
  styles: [`
    :host { display:block; min-width:0; max-width:360px; width:100%; }
    .hero { position:relative; width:100%; aspect-ratio:1; overflow:hidden; border:1px solid var(--color-border); border-radius:12px; background:color-mix(in srgb,var(--color-bg) 76%,var(--color-surface)); }
    .hero-img { display:block; width:100%; height:100%; object-fit:contain; }
    .sin-foto { display:flex; height:100%; min-height:120px; flex-direction:column; justify-content:center; align-items:center; gap:8px; padding:12px; box-sizing:border-box; color:var(--color-text-muted); text-align:center; font-size:13px; overflow-wrap:anywhere; }
    .principal,.posicion { position:absolute; padding:4px 9px; border-radius:999px; font-size:11px; font-weight:700; }
    .principal { top:8px; left:8px; background:var(--color-primary); color:var(--color-on-primary); }
    .posicion { bottom:8px; right:8px; background:rgb(2 6 23 / 78%); color:white; }
    .miniaturas { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(60px,100%),1fr)); gap:8px; margin-top:10px; }
    .miniaturas button { display:block; min-width:0; min-height:44px; aspect-ratio:1; padding:2px; border:2px solid var(--color-border); border-radius:10px; background:var(--color-surface); cursor:pointer; }
    .miniaturas button.activa { border-color:var(--color-primary); }
    .miniaturas button:focus-visible { outline:2px solid var(--color-primary); outline-offset:2px; }
    .miniaturas img { display:block; width:100%; height:100%; object-fit:contain; border-radius:6px; }
  `]
})
export class GaleriaLecturaComponent {
  readonly imagenes = input.required<readonly ImagenLectura[]>();
  private readonly seleccion = signal<string | null>(null);
  readonly fallida = signal<string | null>(null);
  readonly indice = computed(() => Math.max(0, this.imagenes().findIndex(f => f.url === this.seleccion())));
  readonly actual = computed(() => this.imagenes()[this.indice()]);
  seleccionar(url: string): void {
    if (!this.imagenes().some(f => f.url === url)) return;
    this.fallida.set(null);
    this.seleccion.set(url);
  }
}
