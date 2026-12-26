import {FormatoRegionalService} from "../shared/localizacion/formato-regional.service";
import { Injectable, computed, signal } from '@angular/core';
import { catchError, map, of, tap } from 'rxjs';
import { EmpresaConfiguracion } from '../core/models/empresa-configuracion.model';
import { EmpresaConfiguracionService } from './empresa-configuracion.service';

const DEFAULT_CONFIG: EmpresaConfiguracion = {
  id: 0,
  nombreComercial: 'SOLQARYN',
  eslogan: 'Plataforma empresarial',
  nombreVisibleSistema: 'SOLQARYN',
  descripcionSistema: 'Plataforma empresarial',
  mensajeLogin: 'Inicia sesión en SOLQARYN',
  copyright: '© 2026 SOLQARYN. Todos los derechos reservados.',
  mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true,
  encabezadoActivo: true,
  piePaginaActivo: true,
  moneda: '',
  zonaHoraria: '',
  formatoFecha: ''
};

@Injectable({ providedIn: 'root' })
export class EmpresaIdentidadService {
  private readonly _config = signal<EmpresaConfiguracion>(DEFAULT_CONFIG);
  private cargada = false;
  private empresaId: number | null = null;
  private generacion = 0;
  private readonly ambitoConfirmado = signal<number | null | undefined>(undefined);
  private readonly estado = signal<'pendiente' | 'cargando' | 'listo' | 'error'>('pendiente');
  readonly estadoCargaIdentidad = this.estado.asReadonly();

  /** La marca del shell sólo puede publicarse para el ámbito ya verificado. */
  identidadVigente(empresaId: number | null): boolean {
    return this.ambitoConfirmado() === empresaId;
  }

  readonly config = this._config.asReadonly();
  readonly nombreSistema = computed(() => this._config().nombreVisibleSistema || this._config().nombreComercial || 'SOLQARYN');
  readonly descripcionSistema = computed(() => this.normalizarDescripcion(this._config().encabezadoTexto || this._config().descripcionSistema));
  readonly logoUrl = computed(() => this._config().logoUrl || '');
  readonly mensajeLogin = computed(() => this._config().mensajeLogin || `Inicia sesión para administrar ${this.nombreSistema()}`);
  readonly mostrarCopyright = computed(() => this._config().mostrarCopyright);
  readonly copyright = computed(() => {
    const actual = this._config();
    if (!actual.usarAnioAutomaticoCopyright) return actual.copyright;
    return actual.copyright.replace(/\b20\d{2}\b/, String(new Date().getFullYear()));
  });

  constructor(private empresaService: EmpresaConfiguracionService,private regional?:FormatoRegionalService) {}

  cargar(force = false, empresaId: number | null = this.empresaId) {
    if (this.empresaId !== empresaId) {
      this.empresaId = empresaId;
      this.cargada = false;
      this.ambitoConfirmado.set(undefined);
      this.estado.set('pendiente');
      this._config.set({ ...DEFAULT_CONFIG });this.regional?.limpiar();
      ++this.generacion;
    }
    if (this.cargada && !force) return of(this._config());
    const generacion = ++this.generacion;
    this.estado.set('cargando');
    const fuente = empresaId === null
      ? this.empresaService.getPublica().pipe(map(res => {
          if (!res.success || !res.data) throw new Error('Identidad de plataforma no disponible.');
          return { ...DEFAULT_CONFIG, ...res.data };
        }))
      : this.empresaService.getIdentidadTenant(empresaId).pipe(map(res => {
          const identidad = res.data;
          if (!res.success || !identidad || identidad.empresaId !== empresaId || !identidad.nombre?.trim())
            throw new Error('Identidad de empresa no verificada.');
          // No se heredan ni logo ni contactos de otra identidad.
          return {
            ...DEFAULT_CONFIG,
            id: identidad.empresaId,
            nombreComercial: identidad.nombre,
            nombreVisibleSistema: identidad.nombre,
            eslogan: '',
            descripcionSistema: '',
            logoUrl: identidad.logoUrl ?? undefined,
            moneda: identidad.moneda ?? '',monedaBase:identidad.monedaBase??null,
            zonaHoraria: identidad.zonaHoraria ?? '',localizacion:identidad.localizacion??null,
            facebook: identidad.facebook ?? undefined,
            instagram: identidad.instagram ?? undefined,
            whatsApp: identidad.whatsApp ?? undefined,
            copyright: `© ${new Date().getFullYear()} ${identidad.nombre}. Todos los derechos reservados.`,
            mensajeLogin: `Inicia sesión para administrar ${identidad.nombre}`
          };
        }));
    return fuente.pipe(
      tap(config => {
        if (generacion !== this.generacion || empresaId !== this.empresaId) return;
        this._config.set(config);this.regional?.activar(empresaId===null?"plataforma":"empresa:"+empresaId,config.localizacion?.locale,config.localizacion?.zonaHoraria??config.zonaHoraria,config.moneda,config.monedaBase?.decimales);
        this.cargada = true;
        this.ambitoConfirmado.set(empresaId);
        this.estado.set('listo');
      }),
      map(() => this._config()),
      catchError(() => {
        if (generacion === this.generacion && empresaId === this.empresaId)
          this.estado.set('error');
        return of(this._config());
      })
    );
  }

  cargarPreferencia(generacion:number):void{this.regional?.cargarPreferencia(generacion);}
  limpiarPreferencia():void{this.regional?.limpiarPreferencia();}
  limpiarFormato():void{this.regional?.limpiar();}
  usarPlataforma(): void {
    if (this.empresaId === null) return;
    ++this.generacion;
    this.empresaId = null;
    this.ambitoConfirmado.set(undefined);
    this.estado.set('pendiente');
    this._config.set({ ...DEFAULT_CONFIG });this.regional?.limpiar();
    this.cargada = false;
  }

  refrescarDespuesDeGuardar(config: EmpresaConfiguracion): void {
    if (this.empresaId !== null) return;
    ++this.generacion;
    this._config.set({ ...DEFAULT_CONFIG, ...config });this.regional?.activar("plataforma",config.localizacion?.locale,config.localizacion?.zonaHoraria??config.zonaHoraria,config.moneda,config.monedaBase?.decimales);
    this.cargada = true;
    this.ambitoConfirmado.set(null);
    this.estado.set('listo');
  }

  refrescarRegionEmpresa(empresaId:number,moneda:string,zonaHoraria:string,monedaBase:EmpresaConfiguracion['monedaBase'],localizacion:EmpresaConfiguracion['localizacion']):void {
    if(this.empresaId!==empresaId||!this.identidadVigente(empresaId))return;
    ++this.generacion;
    this._config.update(config=>({...config,moneda,zonaHoraria,monedaBase,localizacion}));
    this.regional?.activar("empresa:"+empresaId,localizacion?.locale,localizacion?.zonaHoraria??zonaHoraria,moneda,monedaBase?.decimales);
    this.cargada=true;this.estado.set('listo');
  }

  refrescarLogoEmpresa(empresaId: number, logoUrl: string | null | undefined): void {
    if (this.empresaId !== empresaId || !this.identidadVigente(empresaId)) return;
    ++this.generacion;
    this._config.update(config => ({ ...config, logoUrl: logoUrl ?? undefined }));
    this.cargada = true;
    this.estado.set('listo');
  }

  private normalizarDescripcion(value?: string | null): string {
    const texto = value?.trim();
    if (!texto || texto === 'Gestión de Inventario' || texto === 'Gestion de Inventario') {
      return 'Administrativo';
    }

    return texto;
  }
}
