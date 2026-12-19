import { Component, ChangeDetectionStrategy, computed, inject, signal, DestroyRef, output } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { coincideEnlace, GRUPOS_NAVEGACION, rutaSinParametros } from './app-navigation-menu.config';
import { MODULO_DESDE_MENU } from '../../core/navigation/list-navigation-state.service';
import type { EnlaceNavegacion } from './app-navigation-menu.config';

@Component({
  selector: 'app-navigation-menu',
  standalone: true,
  imports: [RouterLink],
  template: `
    @for (grupo of gruposVisibles(); track grupo.id) {
      <section class="nav-group" [attr.aria-labelledby]="'nav-' + grupo.id">
        <h2 class="nav-group__title">
          <button type="button" class="nav-group__toggle"
            [id]="'nav-' + grupo.id"
            [class.nav-group__toggle--active]="grupoActivo() === grupo.id"
            [attr.aria-expanded]="grupoAbierto() === grupo.id"
            [attr.aria-controls]="'nav-items-' + grupo.id"
            (click)="alternarGrupo(grupo.id)">
            <span>{{ grupo.nombre }}</span>
            <span class="material-icons nav-group__chevron" aria-hidden="true">{{ grupoAbierto() === grupo.id ? 'expand_less' : 'expand_more' }}</span>
          </button>
        </h2>
        <div class="nav-group__items" [id]="'nav-items-' + grupo.id" [hidden]="grupoAbierto() !== grupo.id">
          @for (enlace of grupo.enlaces; track enlace.ruta) {
            <a [routerLink]="enlace.ruta" [state]="estadoEnlace(enlace.ruta)"
              [queryParamsHandling]="enlace.ruta === rutaActual() ? 'preserve' : null" [class.active]="enlaceActivo(enlace)"
              (click)="notificarEnlaceActual($event, enlace)"
              [attr.aria-current]="enlaceActivo(enlace) ? 'page' : null">
              <span class="material-icons" aria-hidden="true">{{ enlace.icono }}</span>
              <span>{{ enlace.nombre }}</span>
            </a>
          }
        </div>
      </section>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .nav-group { display: grid; gap: 2px; min-width: 0; }
    .nav-group__title { margin: 0; font: inherit; }
    .nav-group__toggle {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      width: 100%; min-width: 0; min-height: 46px; padding: 10px 12px;
      border: 0; border-radius: 9px; background: transparent; color: var(--color-on-sidebar);
      font: inherit; font-size: 14px; font-weight: 700; line-height: 1.3;
      text-align: left; cursor: pointer;
    }
    .nav-group__toggle > span:first-child { min-width: 0; overflow-wrap: anywhere; }
    .nav-group__chevron { flex: 0 0 22px; width: 22px; font-size: 22px; line-height: 1; }
    .nav-group__toggle:hover, .nav-group__toggle--active {
      background: color-mix(in srgb, var(--color-on-sidebar) 12%, transparent);
    }
    .nav-group__toggle:focus-visible, a:focus-visible {
      outline: 2px solid var(--color-on-sidebar); outline-offset: -2px;
    }
    .nav-group__items { display: grid; gap: 4px; min-width: 0; padding: 2px 0 4px 8px; }
    .nav-group__items[hidden] { display: none !important; }
    a {
      min-width: 0;
      min-height: 46px;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 11px 12px;
      border-radius: 9px;
      color: var(--color-on-sidebar);
      font-size: 14px;
      line-height: 1.3;
      text-decoration: none;
      overflow-wrap: anywhere;
      transition: background var(--motion-fast) var(--ease-standard), color var(--motion-fast) var(--ease-standard);
    }
    a .material-icons { flex: 0 0 24px; width: 24px; font-size: 24px; line-height: 1; }
    a > span:last-child { min-width: 0; }
    a:hover { background: color-mix(in srgb, var(--color-on-sidebar) 10%, transparent); color: var(--color-on-sidebar); }
    a.active { background: var(--color-button); color: var(--color-on-primary); box-shadow: 0 8px 18px rgba(0, 0, 0, .16); }
  `]
})
export class AppNavigationMenuComponent {
  private readonly router = inject(Router);
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  // Una única fuente reactiva: el Router conserva la última navegación
  // exitosa, incluso si el menú se crea después de su evento NavigationEnd.
  // No marcar como activa una URL provisional de una navegación cancelada.
  readonly rutaActual = computed(() => {
    const finalUrl = this.router.lastSuccessfulNavigation()?.finalUrl;
    return rutaSinParametros(finalUrl ? this.router.serializeUrl(finalUrl) : this.router.url);
  });
  readonly enlaceActualSeleccionado = output<void>();
  private readonly seleccionManual = signal<{ ruta: string; grupo: string | null } | null>(null);

  readonly gruposVisibles = computed(() => GRUPOS_NAVEGACION.map(grupo => ({
    ...grupo,
    enlaces: grupo.enlaces.filter(enlace => enlace.permisos.some(permiso =>
      (!permiso.soloAdministrador || this.permisosRuntime.esAdministrador()) &&
      this.permisosRuntime.puede(permiso.modulo, permiso.accion)
    ))
  })).filter(grupo => grupo.enlaces.length > 0));

  readonly grupoActivo = computed(() =>
    this.gruposVisibles().find(grupo => grupo.enlaces.some(enlace =>
      coincideEnlace(enlace, this.rutaActual())))?.id ?? null
  );

  readonly grupoAbierto = computed(() => {
    const manual = this.seleccionManual();
    if (manual?.ruta === this.rutaActual() &&
        (manual.grupo === null || this.gruposVisibles().some(grupo => grupo.id === manual.grupo))) {
      return manual.grupo;
    }
    return this.grupoActivo();
  });

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(event => {
      const ruta = rutaSinParametros(event.urlAfterRedirects);
      const manual = this.seleccionManual();
      if (manual && manual.ruta !== ruta) this.seleccionManual.set(null);
    });
  }

  alternarGrupo(id: string): void {
    if (!this.gruposVisibles().some(grupo => grupo.id === id)) return;
    this.seleccionManual.set({ ruta: this.rutaActual(), grupo: this.grupoAbierto() === id ? null : id });
  }

  notificarEnlaceActual(event: MouseEvent, enlace: EnlaceNavegacion): void {
    // Sólo una selección explícita de la pantalla actual puede cerrar el
    // panel sin cambiar de ruta. Un filtro o navegación omitida no lo hace.
    if (event.button === 0 && !event.ctrlKey && !event.metaKey &&
        !event.shiftKey && !event.altKey && enlace.ruta === this.rutaActual()) {
      this.seleccionManual.set(null);
      this.enlaceActualSeleccionado.emit();
    }
  }

  estadoEnlace(ruta: string): Record<string, string> {
    return { [MODULO_DESDE_MENU]: ruta };
  }

  enlaceActivo(enlace: EnlaceNavegacion): boolean {
    return coincideEnlace(enlace, this.rutaActual());
  }
}
