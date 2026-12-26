import {FormatoRegionalService} from "../../shared/localizacion/formato-regional.service";
import { Injectable, computed, signal } from '@angular/core';
import { Observable, catchError, finalize, map, of, shareReplay, tap } from 'rxjs';
import { EmpresaConfiguracion } from '../../core/models/empresa-configuracion.model';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { TiendaBootstrapPublico } from './storefront.models';
import { StorefrontService } from './storefront.service';

const STORE_DEFAULT_CONFIG: EmpresaConfiguracion = {
  id: 0,
  nombreComercial: 'Empresa',
  eslogan: '',
  nombreVisibleSistema: 'Empresa',
  descripcionSistema: '',
  mensajeLogin: '',
  copyright: '',
  mostrarCopyright: false,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: false,
  piePaginaActivo: false,
  moneda: '',
  zonaHoraria: '',
  formatoFecha: ''
};

/**
 * Identidad comercial exclusiva del storefront.
 *
 * La ruta pública nunca hereda el fallback SOLQARYN del shell de plataforma.
 * La autoridad de nombre, logo, eslogan, contacto y moneda sigue siendo la
 * configuración pública persistida; si el backend no está disponible, la UI
 * degrada a una identidad neutra en lugar de presentar otra empresa.
 */
@Injectable({ providedIn: 'root' })
export class StorefrontIdentidadService {
  private readonly _config = signal<EmpresaConfiguracion>(STORE_DEFAULT_CONFIG);
  private readonly _bootstrap = signal<TiendaBootstrapPublico | null>(null);
  private cargada = false;
  private revision = 0;
  private cargaEnVuelo$?: Observable<TiendaBootstrapPublico | null>;

  readonly config = this._config.asReadonly();
  readonly bootstrap = this._bootstrap.asReadonly();
  readonly nombreSistema = computed(() => this._config().nombreComercial || 'Empresa');
  readonly descripcionSistema = computed(() =>
    (this._config().encabezadoTexto || this._config().descripcionSistema || '').trim()
  );
  readonly logoUrl = computed(() => this._config().logoUrl || '');
  readonly mensajeLogin = computed(() => this._config().mensajeLogin || '');
  readonly mostrarCopyright = computed(() => this._config().mostrarCopyright);
  readonly copyright = computed(() => {
    const actual = this._config();
    if (!actual.usarAnioAutomaticoCopyright) return actual.copyright;
    return actual.copyright.replace(/\b20\d{2}\b/, String(new Date().getFullYear()));
  });

  constructor(
    private tiendaService: StorefrontService,
    private empresaService: EmpresaConfiguracionService,private regional?:FormatoRegionalService
  ) {}

  cargar(force = false): Observable<TiendaBootstrapPublico | null> {
    if (!force && this.cargada) return of(this._bootstrap());
    if (!force && this.cargaEnVuelo$) return this.cargaEnVuelo$;

    const revision = ++this.revision;
    let request$: Observable<TiendaBootstrapPublico | null>;
    request$ = this.tiendaService.obtenerBootstrap(force).pipe(
      tap((bootstrap) => { if (this.revision === revision) this.aplicarBootstrap(bootstrap); }),
      catchError(() => this.cargarLegacy(revision)),
      finalize(() => {
        if (this.cargaEnVuelo$ === request$) this.cargaEnVuelo$ = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: false })
    );

    this.cargaEnVuelo$ = request$;
    return request$;
  }

  usarPublicacion(bootstrap: TiendaBootstrapPublico): void {
    this.revision++;
    this.aplicarBootstrap(bootstrap);
  }

  private aplicarBootstrap(bootstrap: TiendaBootstrapPublico): void {
    this._bootstrap.set(bootstrap);
    this._config.set({
      ...STORE_DEFAULT_CONFIG,
      ...bootstrap.identidad,zonaHoraria:bootstrap.identidad.zonaHoraria??"",
      whatsApp: bootstrap.identidad.whatsApp || undefined,
      facebook: bootstrap.identidad.facebook || undefined,
      instagram: bootstrap.identidad.instagram || undefined,
      tikTok: bootstrap.identidad.tikTok || undefined,
      sitioWeb: bootstrap.identidad.sitioWeb || undefined,
      logoUrl: bootstrap.identidad.logoUrl || undefined,
      telefono: bootstrap.identidad.telefono || undefined,
      correo: bootstrap.identidad.correo || undefined,
      encabezadoTexto: bootstrap.identidad.encabezadoTexto || undefined,
      piePaginaTexto: bootstrap.identidad.piePaginaTexto || undefined
    });
    this.regional?.activar("publico:"+bootstrap.identidad.nombreComercial,bootstrap.identidad.locale,bootstrap.identidad.zonaHoraria,bootstrap.identidad.moneda,bootstrap.identidad.decimalesMoneda);
    this.cargada = true;
  }

  private cargarLegacy(revision: number): Observable<null> {
    // Solo el bootstrap acredita de qué tienda proviene el destino de contacto.
    if (revision === this.revision) {
      this._bootstrap.set(null);this.regional?.activar("publico:sin-identidad");
      this._config.set({ ...this._config(), whatsApp: undefined, facebook: undefined, instagram: undefined, tikTok: undefined, sitioWeb: undefined });
      this.cargada = false;
    }
    return this.empresaService.getPublica().pipe(
      map((res) => ({
        ...STORE_DEFAULT_CONFIG, ...(res.success ? {mensajeLogin:res.data?.mensajeLogin??''} : {}),
        whatsApp: undefined, facebook: undefined, instagram: undefined, tikTok: undefined, sitioWeb: undefined
      })),
      catchError(() => of(STORE_DEFAULT_CONFIG)),
      tap((config) => { if (revision === this.revision) this._config.set(config); }),
      map(() => null)
    );
  }
}
