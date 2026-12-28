import { DOCUMENT } from '@angular/common';
import { Component, HostListener, Inject, OnDestroy, ChangeDetectionStrategy, Injector, Optional, effect, signal } from '@angular/core';
import { RouterOutlet, RouterLink, Router, NavigationStart, NavigationEnd, NavigationCancel, NavigationError, NavigationSkipped } from '@angular/router';
import { AuthService } from './core/auth/auth.service';
import { PermisosRuntimeService } from './core/auth/permisos-runtime.service';
import { ThemeApplierService } from './services/theme-applier.service';
import { EmpresaIdentidadService } from './services/empresa-identidad.service';
import { SessionActivityService } from './core/auth/session-activity.service';
import { TenantContextService } from './core/auth/tenant-context.service';
import { AppNavigationMenuComponent } from './shared/navigation/app-navigation-menu.component';
import { rutaSinParametros } from './shared/navigation/app-navigation-menu.config';
import { esPortadaPublicada } from './features/storefront/storefront-publicacion-route';
import { StorefrontSeoService } from './features/storefront/storefront-seo.service';
import { firstValueFrom } from 'rxjs';
import { actualizarFaviconIdentidad } from './core/ui/identity-favicon';
import { PerformanceBaselineService } from './core/performance/performance-baseline.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, RouterLink, AppNavigationMenuComponent],
  template: `
    @if (mostrarShellAdministrativo()) {
      <a class="skip-link" href="#main-content">Saltar al contenido principal</a>
      <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ routeAnnouncement }}</div>
      <div class="layout">
        @if (sidebarAbierto) {
          <button class="overlay" type="button" (click)="cerrarSidebar(true)" aria-label="Cerrar menú lateral"></button>
        }
        <aside id="main-sidebar" class="sidebar" [class.abierto]="sidebarAbierto" aria-label="Menú principal">
          <div class="brand">
            @if (identidadShellVigente()) {
              @if (identidad.logoUrl(); as logo) {
                @if (logo !== logoNoDisponible) {
                  <img class="brand-logo" [src]="logo" [alt]="identidad.nombreSistema()" (error)="logoNoDisponible = logo">
                } @else {
                  <span class="brand-logo brand-placeholder" aria-hidden="true">{{ identidad.nombreSistema().slice(0, 2).toUpperCase() }}</span>
                }
              } @else {
                <span class="brand-logo brand-placeholder" aria-hidden="true">{{ identidad.nombreSistema().slice(0, 2).toUpperCase() }}</span>
              }
              <span>{{ identidad.nombreSistema() }}</span>
            } @else {
              <span class="brand-logo brand-placeholder" aria-hidden="true">
                <svg class="shell-icon" viewBox="0 0 24 24" focusable="false"><path d="M4 21V3h12v18M16 9h4v12M2 21h20M8 7h4M8 11h4M8 15h4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>
              </span>
              @if (identidad.estadoCargaIdentidad() === 'error') { <span class="brand-status" role="status">Identidad no disponible</span> } @else { <div class="solqaryn-loading solqaryn-loading--inline" role="status" aria-live="polite" aria-busy="true"><span class="solqaryn-loading__copy">Cargando identidad…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span></div> }
              @if (identidad.estadoCargaIdentidad() === 'error') {
                <button type="button" class="brand-retry shell-icon-button" (click)="reintentarIdentidadShell()" aria-label="Reintentar identidad" title="Reintentar identidad">
                  <svg class="shell-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>
                </button>
              }
            }
            <button type="button" class="cerrar-sidebar shell-icon-button" (click)="cerrarSidebar(true)" aria-label="Cerrar menú">
              <svg class="shell-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
            </button>
          </div>
          <nav aria-label="Navegación principal">
            @if (auth.sesionPlataforma?.()) {
              <a routerLink="/plataforma" (click)="cerrarSidebar(true)">Administración de plataforma</a>
              @if(auth.puedePlataforma("ConfiguracionPlataforma","Ver")) { <a routerLink="/plataforma/configuracion" (click)="cerrarSidebar(true)">Configuración global</a> }
            } @else {
              @defer (on immediate) {
                <app-navigation-menu (enlaceActualSeleccionado)="cerrarSidebar(true)" />
              } @placeholder {
                <div class="solqaryn-loading solqaryn-loading--inline" role="status" aria-live="polite" aria-busy="true"><span class="solqaryn-loading__copy">Cargando menú…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span></div>
              }
            }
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
              <svg class="shell-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path [attr.d]="sidebarAbierto ? 'M6 6l12 12M18 6 6 18' : 'M3 6h18M3 12h18M3 18h18'" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
              </svg>
            </button>
            <span class="header-text">
              @if (identidadShellVigente() && identidad.config().encabezadoActivo) {
                {{ identidad.descripcionSistema() }}
              }
            </span>
            <div class="user">
              <div class="user-copy">
                @if (identidadShellVigente() && !auth.sesionPlataforma?.()) {
                  <span class="user-company">{{ identidad.nombreSistema() }}</span>
                }
                <span class="user-name">{{ auth.nombreCompleto() }}</span>
                <span class="user-role">{{ auth.rol() }}</span>
              </div>
              <button type="button" class="profile-button shell-icon-button" routerLink="/perfil" aria-label="Abrir mi perfil" title="Mi perfil">
                @if (auth.fotoPerfilUrl(); as foto) {
                  <img class="user-avatar" [src]="foto" [alt]="'Perfil de ' + (auth.nombreCompleto() || auth.nombreUsuario() || 'usuario')">
                } @else {
                  <span class="user-initials" aria-hidden="true">{{ inicialesUsuario() }}</span>
                }
              </button>
              <button type="button" class="topbar-icon-button shell-icon-button" (click)="logout()" aria-label="Cerrar sesión" title="Cerrar sesión">
                <svg class="shell-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d="M10 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h5v-2H5V5h5zM17 7l-1.4 1.4 2.6 2.6H9v2h9.2l-2.6 2.6L17 17l5-5z" fill="currentColor"/>
                </svg>
              </button>
            </div>
          </header>
          @if (navegacionEnCurso()) { <div class="solqaryn-loading solqaryn-loading--inline" role="status" aria-live="polite"><span class="solqaryn-loading__copy">Cargando pantalla…</span><span class="solqaryn-loading__bar" aria-hidden="true"></span></div> }
          <main id="main-content" class="content" tabindex="-1">
            @if(auth.esRevisionPlataforma?.()) {
              <section class="review-banner" aria-label="Revisión temporal de plataforma">
                <span class="review-banner-label" role="status">Revisión temporal de plataforma @if (identidadShellVigente()) { <span>· {{ identidad.nombreSistema() }}</span> }</span>
                <button type="button" class="review-return-button shell-icon-button topbar-icon-button" aria-label="Volver a plataforma" title="Volver a plataforma" (click)="volverPlataforma()" [disabled]="auth.cambioAmbitoEnCurso?.()">
                  <svg class="shell-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                    <path d="M20 12H4m7-7-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                  </svg>
                </button>
              </section>
            }
            <router-outlet></router-outlet>
          </main>
          @if (identidadShellVigente() && (identidad.config().piePaginaActivo || identidad.mostrarCopyright())) {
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
  readonly navegacionEnCurso = signal(false);
  logoNoDisponible = '';
  private readonly rutaFavicon = signal<string | null>(null);

  constructor(
    public auth: AuthService,
    public permisosRuntime: PermisosRuntimeService,
    public identidad: EmpresaIdentidadService,
    private sessionActivity: SessionActivityService,
    private tenantContext: TenantContextService,
    private router: Router,
    private themeApplier: ThemeApplierService,
    private seo: StorefrontSeoService,
    private performanceBaseline: PerformanceBaselineService,
    @Inject(DOCUMENT) private document: Document,
    @Optional() private injector?: Injector
  ) {
    this.performanceBaseline.start();
    if (this.injector) effect(() => {
      const ruta = this.rutaFavicon();
      if (ruta === null || this.esPortadaTiendaPublicada() || this.esRutaTienda(ruta)) return;
      actualizarFaviconIdentidad(this.document, this.logoFaviconAdministrativo(ruta));
      this.seo.aplicarNoIndex(this.marcaAdministrativa(ruta));
    }, { injector: this.injector });
    // Before the initial route resolves, the neutral URL may still be '/'.
    // Do not fetch platform identity for a public storefront in this transient state.
    if (this.router.navigated !== false) this.aplicarContextoRuta(this.router.url);
    else { this.themeApplier.aplicarTemaPlataforma(); actualizarFaviconIdentidad(this.document); }
    if (this.auth.isAuthenticated()) {
      this.permisosRuntime.cargar().subscribe();
      this.sessionActivity.iniciar();
    }
    let rutaAnterior = rutaSinParametros(this.router.url);
    this.router.events.subscribe((event) => {
      if (event instanceof NavigationStart) this.navegacionEnCurso.set(true);
      if (event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError || event instanceof NavigationSkipped) this.navegacionEnCurso.set(false);
      if (event instanceof NavigationEnd) {
        const ruta = rutaSinParametros(event.urlAfterRedirects);
        const cambiaPantalla = rutaAnterior !== ruta;
        rutaAnterior = ruta;
        this.aplicarContextoRuta(event.urlAfterRedirects);
        if (cambiaPantalla) {
          this.cerrarSidebar();
          this.gestionarFocoTrasNavegacion();
        }
      }
    });
  }

  ngOnDestroy(): void {
    ++this.revisionTemaRuta;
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

  logout(): void {
    this.cerrarSidebar();
    if(this.auth.esRevisionPlataforma?.()&&!this.auth.cambioAmbitoEnCurso?.()){
      void firstValueFrom(this.auth.cerrarRevision()).catch(()=>null).finally(()=>this.sessionActivity.cerrarManual());
    }else this.sessionActivity.cerrarManual();
  }

  async volverPlataforma():Promise<void>{
    if(!this.auth.esRevisionPlataforma?.()||this.auth.cambioAmbitoEnCurso?.())return;
    const gen=this.auth.generacionSesion();
    if(!this.injector)return;
    const [{AppAlertService},{datosConfirmacionInstitucional}]=await Promise.all([
      import('./shared/alerts/app-alert.service'),
      import('./shared/modal-institucional/confirmacion-institucional')
    ]);
    if(gen!==this.auth.generacionSesion()||!this.auth.esRevisionPlataforma?.())return;
    const alerts=this.injector.get(AppAlertService,null);
    if(!alerts || !await alerts.confirmar(datosConfirmacionInstitucional('cancelar','Revisión de plataforma','Se revocará la sesión temporal de la empresa y se volverá a la plataforma.'))||
      gen!==this.auth.generacionSesion()||!this.auth.esRevisionPlataforma?.())return;
    try{await firstValueFrom(this.auth.cerrarRevision());this.tenantContext.limpiar();this.permisosRuntime.limpiar();await this.router.navigate(['/plataforma']);}
    catch{this.sessionActivity.cerrarManual();}
    finally{this.auth.finalizarCambioAmbito();}
  }

  private revisionTemaRuta = 0;

  esPortadaTiendaPublicada(): boolean { return esPortadaPublicada(this.router); }

  /** Keep the login outlet mounted through authentication and tenant verification.
   * Switching outlets earlier destroys the login and can consume a second entry.
   */
  mostrarShellAdministrativo(): boolean {
    return this.auth.isAuthenticated() && (this.auth.sesionPlataforma?.() || this.tenantContext.tieneContextoVerificado() || this.auth.cambioAmbitoEnCurso?.()) &&
      rutaSinParametros(this.router.url) !== '/login' && !this.esPortadaTiendaPublicada();
  }

  private ambitoIdentidadShell(): number | null | undefined {
    if (!this.auth.isAuthenticated() || this.auth.cambioAmbitoEnCurso?.()) return undefined;
    if (this.auth.sesionPlataforma?.()) return null;
    return this.tenantContext.empresaIdVerificada() ?? undefined;
  }

  identidadShellVigente(): boolean {
    const ambito = this.ambitoIdentidadShell();
    return ambito !== undefined && this.identidad.identidadVigente(ambito);
  }

  reintentarIdentidadShell(): void {
    const ambito = this.ambitoIdentidadShell();
    if (ambito === undefined) return;
    this.logoNoDisponible = '';
    this.identidad.cargar(true, ambito).subscribe();
  }

  private esAccesoEmpresa(ruta:string):boolean{return new URLSearchParams(ruta.split('?')[1]||'').get('acceso')==='empresa';}

  private marcaAdministrativa(ruta: string): string {
    const ambito = this.ambitoIdentidadShell();
    if (ambito !== undefined && this.identidad.identidadVigente(ambito))
      return this.identidad.nombreSistema();
    const ingresoEmpresa = this.esAccesoEmpresa(ruta);
    return !this.auth.isAuthenticated() && !ingresoEmpresa && this.identidad.identidadVigente(null)
      ? this.identidad.nombreSistema() : 'Acceso';
  }

  private logoFaviconAdministrativo(ruta: string): string | null {
    if (this.auth.cambioAmbitoEnCurso?.()) return null;
    const ambito = this.ambitoIdentidadShell();
    if (ambito !== undefined)
      return this.identidad.identidadVigente(ambito) ? this.identidad.logoUrl() : null;
    // Neutral login can show platform branding. A company handoff cannot.
    const loginEmpresa = this.esAccesoEmpresa(ruta);
    return !this.auth.isAuthenticated() && !loginEmpresa && this.identidad.identidadVigente(null)
      ? this.identidad.logoUrl() : null;
  }

  private aplicarContextoRuta(url: string): void {
    const {auth,themeApplier,identidad}=this;
    this.rutaFavicon.set(url);
    const revision = ++this.revisionTemaRuta;
    if (!auth.isAuthenticated()) identidad.limpiarPreferencia?.();
    if (this.esPortadaTiendaPublicada()) {
      identidad.limpiarFormato?.();
      this.seo.aplicarNoIndex('Tienda');
      return;
    }
    if (this.esRutaTienda(url)) {
      identidad.limpiarFormato?.();
      actualizarFaviconIdentidad(this.document);
      themeApplier.aplicarTemaPlataforma();
      void this.aplicarIdentidadTienda(url,revision);
      return;
    }

    if (auth.isAuthenticated() && this.tenantContext.tieneContextoVerificado()) {
      themeApplier.aplicarTemaGuardado(this.tenantContext.empresaIdVerificada() ?? undefined);
      identidad.cargar(false, this.tenantContext.empresaIdVerificada()).subscribe(()=>{if(!auth.esRevisionPlataforma?.()&&auth.isAuthenticated())identidad.cargarPreferencia?.(auth.generacionSesion());});
    } else {
      themeApplier.aplicarTemaPlataforma();
      // Una sesión empresarial en verificación no debe solicitar ni presentar
      // la marca pública de plataforma mientras se resuelve su propio ámbito.
      if (!auth.isAuthenticated() || auth.sesionPlataforma?.()) {
        if(!auth.cambioAmbitoEnCurso?.()&&!this.esAccesoEmpresa(url))themeApplier.aplicarTemaGuardado();
        identidad.usarPlataforma();
        identidad.cargar().subscribe(()=>{if(auth.isAuthenticated()&&auth.sesionPlataforma?.())identidad.cargarPreferencia?.(auth.generacionSesion());});
      }
    }

    this.seo.aplicarNoIndex(this.marcaAdministrativa(url));
  }

  /** La identidad de comercio no forma parte de la carga inicial administrativa.
   * La revisión impide que una carga diferida vuelva a aplicar una marca tras navegar. */
  private async aplicarIdentidadTienda(url:string, revision:number):Promise<void>{
    try{
      const {StorefrontIdentidadService}=await import('./features/storefront/storefront-identidad.service');
      if(revision!==this.revisionTemaRuta)return;
      const identidad=this.injector?.get(StorefrontIdentidadService,null);
      if(!identidad){this.themeApplier.aplicarTemaGuardado();this.seo.aplicarNoIndex('Tienda');return;}
      identidad.cargar().subscribe(bootstrap=>{
        if(revision!==this.revisionTemaRuta)return;
        if (bootstrap) this.themeApplier.aplicar(bootstrap.tema);
        else this.themeApplier.aplicarTemaGuardado();
        this.seo.aplicarRuta(url,identidad.config().nombreComercial||'Tienda');
      });
    }catch{
      if(revision===this.revisionTemaRuta){
        this.themeApplier.aplicarTemaGuardado();
        this.seo.aplicarNoIndex('Tienda');
      }
    }
  }

  private esRutaTienda(url: string): boolean {
    const path = (url || '/').split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
    return path === '/tienda' || path.startsWith('/tienda/');
  }

  private gestionarFocoTrasNavegacion(): void {
    if (!this.auth.isAuthenticated()) return;

    window.setTimeout(() => {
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
