import { DOCUMENT } from '@angular/common';
import { Component, HostListener, Inject, OnDestroy, ChangeDetectionStrategy, signal } from '@angular/core';
import { RouterOutlet, RouterLink, Router, NavigationEnd } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { PermisosRuntimeService } from './core/auth/permisos-runtime.service';
import { ThemeApplierService } from './services/theme-applier.service';
import { EmpresaIdentidadService } from './services/empresa-identidad.service';
import { SessionActivityService } from './core/auth/session-activity.service';
import { TenantContextService } from './core/auth/tenant-context.service';
import { AppNavigationMenuComponent } from './shared/navigation/app-navigation-menu.component';
import { StorefrontSeoService } from './features/storefront/storefront-seo.service';
import { StorefrontIdentidadService } from './features/storefront/storefront-identidad.service';
import { PerformanceBaselineService } from './core/performance/performance-baseline.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, AppNavigationMenuComponent],
  template: `
    @if (mostrarShellPrivado()) {
      <a class="skip-link" href="#main-content" (click)="saltarAlContenidoPrincipal($event)">Saltar al contenido principal</a>
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ routeAnnouncement }}</div>
      <div class="layout">
        @if (sidebarAbierto) {
          <button class="overlay" type="button" (click)="cerrarSidebar(true)" aria-label="Cerrar menú lateral"></button>
        }
        <aside id="main-sidebar" class="sidebar" [class.abierto]="sidebarAbierto" aria-label="Menú principal">
          <div class="brand">
            <img class="brand-logo" [src]="identidad.logoUrl()" [alt]="identidad.nombreSistema()">
            <span>{{ identidad.nombreSistema() }}</span>
            <button type="button" class="cerrar-sidebar shell-icon-button" (click)="cerrarSidebar(true)" aria-label="Cerrar menú">
              <span class="material-icons" aria-hidden="true">close</span>
            </button>
          </div>
          <nav aria-label="Navegación principal" (click)="cerrarSidebarEnMovil()">
            <app-navigation-menu />
          </nav>
        </aside>
        <div class="main">
          <header class="topbar">
            <button
              id="menu-toggle"
              type="button"
              class="menu-toggle shell-icon-button"
              (click)="toggleSidebar()"
              aria-controls="main-sidebar"
              [attr.aria-expanded]="sidebarAbierto"
              [attr.aria-label]="sidebarAbierto ? 'Cerrar menú principal' : 'Abrir menú principal'">
              <span class="material-icons" aria-hidden="true">{{ sidebarAbierto ? 'close' : 'menu' }}</span>
            </button>
            <span class="header-text">
              @if (identidad.config().encabezadoActivo) {
                {{ identidad.descripcionSistema() }}
              }
            </span>
            <div class="user">
              <a class="context-shortcut" routerLink="/plataforma" aria-label="Abrir consola global de SOLQARYN"
                title="La consola global exige autoridad de plataforma verificada">
                <span class="material-icons" aria-hidden="true">admin_panel_settings</span>
                <span class="context-shortcut-text">Consola global</span>
              </a>
              @if (tenantContext.puedeCambiarEmpresa()) {
                <button class="context-shortcut" type="button" (click)="cambiarEmpresa()"
                  aria-label="Cambiar de empresa sin cerrar sesión" title="Cambiar empresa">
                  <span class="material-icons" aria-hidden="true">domain</span>
                  <span class="context-shortcut-text">Cambiar empresa</span>
                </button>
              }
              <div class="user-copy">
                <span class="user-name">{{ auth.nombreCompleto() }}</span>
                <span class="user-role">{{ tenantContext.rolVerificado() || 'Contexto empresarial no verificado' }}</span>
              </div>
              <button type="button" class="profile-button shell-icon-button" routerLink="/perfil" aria-label="Abrir mi perfil" title="Mi perfil">
                @if (auth.fotoPerfilUrl(); as foto) {
                  <img class="user-avatar" [src]="foto" [alt]="'Perfil de ' + (auth.nombreCompleto() || auth.nombreUsuario() || 'usuario')">
                } @else {
                  <span class="user-initials" aria-hidden="true">{{ inicialesUsuario() }}</span>
                }
              </button>
              <button type="button" class="topbar-icon-button shell-icon-button" (click)="logout()" aria-label="Cerrar sesión" title="Cerrar sesión">
                <span class="material-icons" aria-hidden="true">logout</span>
              </button>
            </div>
          </header>
          <main id="main-content" class="content" tabindex="-1">
            <router-outlet></router-outlet>
          </main>
          @if (identidad.config().piePaginaActivo || identidad.mostrarCopyright()) {
            <footer class="app-footer">
              @if (identidad.config().piePaginaActivo && identidad.config().piePaginaTexto) {
                <span>{{ identidad.config().piePaginaTexto }}</span>
              }
              @if (identidad.mostrarCopyright()) {
                <span>{{ identidad.copyright() }}</span>
              }
            </footer>
          }
        </div>
      </div>
    } @else {
      <router-outlet></router-outlet>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './app.component.scss'
})
export class AppComponent implements OnDestroy {
  sidebarAbierto = false;
  routeAnnouncement = '';
  // La respuesta HTTP del storefront sólo puede alterar el tema/SEO de la ruta que la solicitó.
  private versionContextoRuta = 0;
  private rutaFoco: string | null = null;
  private versionFocoRuta = 0;
  private ultimaConsultaMenu: string | null = null;
  private readonly presentacionInstitucional = signal(false);

  constructor(
    public auth: AuthService,
    public permisosRuntime: PermisosRuntimeService,
    public identidad: EmpresaIdentidadService,
    private sessionActivity: SessionActivityService,
    public tenantContext: TenantContextService,
    private router: Router,
    private themeApplier: ThemeApplierService,
    private seo: StorefrontSeoService,
    private tiendaIdentidad: StorefrontIdentidadService,
    private performanceBaseline: PerformanceBaselineService,
    @Inject(DOCUMENT) private document: Document
  ) {
    this.performanceBaseline.start();
    const pathname = this.document.location?.pathname || '/';
    const rutaInicial = this.router.url === '/' &&
      (pathname === '/' || this.esRutaPresentacionInstitucional(pathname))
      ? '/conoce-solqaryn' : this.router.url;
    this.rutaFoco = this.router.url.split(/[?#]/, 1)[0];
    this.aplicarContextoRuta(rutaInicial);
    this.revisarMembresiasDelMenu();
    if (this.auth.isAuthenticated()) {
      this.permisosRuntime.cargar().subscribe();
      this.sessionActivity.iniciar();
    }
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationEnd) {
        this.aplicarContextoRuta(event.urlAfterRedirects);
        this.revisarMembresiasDelMenu();
        this.cerrarSidebar();
        // La sincronización de filtros en la misma ruta no debe retirar el foco del control activo.
        const rutaFoco = event.urlAfterRedirects.split(/[?#]/, 1)[0];
        if (rutaFoco !== this.rutaFoco) {
          this.rutaFoco = rutaFoco;
          this.gestionarFocoTrasNavegacion(++this.versionFocoRuta);
        }
      }
    });
  }

  ngOnDestroy(): void {
    ++this.versionContextoRuta;
    ++this.versionFocoRuta;
    this.sessionActivity.detener();
    this.document.body.style.removeProperty('overflow');
  }

  toggleSidebar(): void {
    if (this.sidebarAbierto) {
      this.cerrarSidebar(true);
      return;
    }

    this.sidebarAbierto = true;
    this.sincronizarScrollMovil();
    if (window.innerWidth <= 900) {
      window.setTimeout(() => {
        this.document.querySelector<HTMLElement>('#main-sidebar .cerrar-sidebar')?.focus();
      });
    }
  }

  cerrarSidebar(devolverFoco = false): void {
    const estabaAbierto = this.sidebarAbierto;
    this.sidebarAbierto = false;
    this.sincronizarScrollMovil();
    if (devolverFoco && estabaAbierto && window.innerWidth <= 900) {
      window.setTimeout(() => this.document.getElementById('menu-toggle')?.focus());
    }
  }

  cerrarSidebarEnMovil(): void {
    if (window.innerWidth <= 900) this.cerrarSidebar();
  }

  inicialesUsuario(): string {
    const nombre = this.auth.nombreCompleto()?.trim() || this.auth.nombreUsuario()?.trim() || 'Usuario';
    return nombre.split(/\s+/).slice(0, 2).map(parte => parte.charAt(0).toUpperCase()).join('');
  }

  @HostListener('window:keydown.escape')
  onEscape(): void {
    if (this.sidebarAbierto) this.cerrarSidebar(true);
  }

  @HostListener('window:resize')
  onResize(): void {
    if (window.innerWidth > 900 && this.sidebarAbierto) this.cerrarSidebar();
  }

  cambiarEmpresa(): void {
    if (!this.auth.isAuthenticated() || !this.tenantContext.puedeCambiarEmpresa()) return;
    // La solicitud local no concede autoridad. Para cambiar de contexto debe
    // volver a validarse la nueva membresía en el servidor, sin cerrar JWT.
    this.cerrarSidebar();
    this.tenantContext.limpiar();
    this.permisosRuntime.limpiar();
    this.identidad.usarPlataforma();
    void this.router.navigateByUrl('/login?seleccion=manual');
  }

  logout(): void {
    this.cerrarSidebar();
    // Evitar que una empresa solicitada por la cuenta anterior provoque
    // revalidaciones automáticas al entrar con otra identidad.
    this.tenantContext.limpiar();
    this.permisosRuntime.limpiar();
    this.sessionActivity.cerrarManual();
  }

  mostrarShellPrivado(): boolean {
    return this.auth.isAuthenticated() && !this.presentacionInstitucional();
  }

  private revisarMembresiasDelMenu(): void {
    // Una sola consulta por identidad y empresa verificadas, nunca por hint local.
    const contexto = this.tenantContext.contextoVerificado();
    if (!this.mostrarShellPrivado() || !contexto) {
      this.ultimaConsultaMenu = null;
      return;
    }
    const key = `${contexto.usuarioId}:${contexto.empresaId}`;
    if (this.ultimaConsultaMenu === key) return;
    this.ultimaConsultaMenu = key;
    this.tenantContext.listarEmpresasSeleccionables().subscribe({
      error: () => { /* El servicio falla cerrado y oculta la acción. */ }
    });
  }

  private aplicarContextoRuta(url: string): void {
    const version = ++this.versionContextoRuta;
    const esPresentacion = this.esRutaPresentacionInstitucional(url);
    this.presentacionInstitucional.set(esPresentacion);
    if (this.esRutaTienda(url)) {
      this.tiendaIdentidad.cargar().subscribe((bootstrap) => {
        // Cargas antiguas siguen vivas por shareReplay; nunca restaurar tema/SEO ajenos.
        if (version !== this.versionContextoRuta) return;
        if (bootstrap) this.themeApplier.aplicar(bootstrap.tema);
        else this.themeApplier.aplicarTemaGuardado();
        this.seo.aplicarRuta(url, this.tiendaIdentidad.config().nombreComercial || 'Tienda');
      });
      return;
    }

    if (esPresentacion) {
      // La presentación pública conserva la marca de plataforma incluso con sesión.
      this.themeApplier.aplicarTemaPlataforma();
      this.identidad.usarPlataforma();
      this.seo.aplicarPresentacionInstitucionalNoIndex();
      return;
    }

    // La consola global nunca hereda branding del tenant empresarial activo.
    // Limpiar tokens y cargas pendientes antes de pintar superficies V5 protegidas.
    if (this.esRutaPlataforma(url)) {
      this.themeApplier.aplicarTemaPlataforma();
      this.identidad.usarPlataforma();
    } else if (this.auth.isAuthenticated() && this.tenantContext.tieneContextoVerificado()) {
      this.themeApplier.aplicarTemaGuardado();
      const contextoVerificado = this.tenantContext.contextoVerificado();
      // La marca no se resuelve mediante el endpoint publico ambiguo (503 P0).
      // La fuente tenant-first exige membresia verificada y JWT en el backend.
      if (contextoVerificado) this.identidad.cargarTenant(contextoVerificado.empresaId).subscribe();
    } else {
      this.themeApplier.aplicarTemaPlataforma();
      this.identidad.usarPlataforma();
    }

    this.seo.aplicarNoIndex('SOLQARYN');
  }

  private esRutaPresentacionInstitucional(url: string): boolean {
    const path = (url || '/').split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return path === '/conoce-solqaryn';
  }

  private esRutaPlataforma(url: string): boolean {
    const path = (url || '/').split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return path === '/plataforma' || path.startsWith('/plataforma/');
  }

  private esRutaTienda(url: string): boolean {
    const path = (url || '/').split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return path === '/tienda' || path.startsWith('/tienda/');
  }

  saltarAlContenidoPrincipal(event: MouseEvent): void {
    // El href mantiene la semántica de enlace; no resolver el fragmento contra <base href="/">.
    event.preventDefault();
    if (!this.mostrarShellPrivado()) return;
    const main = this.document.getElementById('main-content');
    if (!main) return;
    main.focus({ preventScroll: true });
    main.scrollIntoView({ block: 'start', behavior: 'auto' });
  }

  private gestionarFocoTrasNavegacion(version: number): void {
    if (!this.mostrarShellPrivado()) return;

    window.setTimeout(() => {
      if (version !== this.versionFocoRuta || !this.mostrarShellPrivado()) return;
      const main = this.document.getElementById('main-content');
      if (!main) return;

      const titulo = main.querySelector('h1')?.textContent?.trim();
      this.routeAnnouncement = titulo ? `Página cargada: ${titulo}` : 'Página cargada';
      main.focus({ preventScroll: true });
      main.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
  }

  private sincronizarScrollMovil(): void {
    if (this.sidebarAbierto && window.innerWidth <= 900) {
      this.document.body.style.overflow = 'hidden';
    } else {
      this.document.body.style.removeProperty('overflow');
    }
  }
}
