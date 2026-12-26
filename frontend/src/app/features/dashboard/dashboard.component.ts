import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Component, OnInit, DestroyRef, inject, signal, computed, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DashboardService } from '../../services/dashboard.service';
import { AutomatizacionService } from '../../services/automatizacion.service';
import { DashboardKpiConfiguracion, DashboardKpiResuelto, DashboardResumen } from '../../core/models/dashboard.model';
import { AutomatizacionResumen } from '../../core/models/automatizacion.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin, take, defaultIfEmpty, switchMap, map, of } from 'rxjs';

const KPI_KEYS = new Set([
  'INGRESOS_MES', 'VENTAS_MES', 'COMPRAS_MES', 'TOTAL_PRODUCTOS', 'TOTAL_UNIDADES',
  'VALOR_INVENTARIO', 'UTILIDAD_BRUTA', 'BALANCE_OPERATIVO', 'CUENTAS_POR_COBRAR',
  'CUENTAS_POR_PAGAR', 'PRODUCTOS_STOCK_BAJO'
]);

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, NumeroRegionalPipe, MatButtonModule, MatTooltipModule, CommonModule, RouterLink, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './dashboard.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './dashboard.component.scss'
})
export class DashboardComponent implements OnInit {
  private readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly tenant = inject(TenantContextService);
  private readonly alerts = inject(AppAlertService);
  private readonly destroyRef = inject(DestroyRef);
  private inicializado = false;
  private contextoCarga: TenantContextoVerificado | null = null;
  private adminCarga = false;
  private verCarga = false;
  private carga = 0;
  private consultaKpis = 0;
  private consultaSugerencias = 0;
  private readonly contextoDatos = signal<TenantContextoVerificado | null>(null);
  private readonly adminDatos = signal(false);

  private readonly resumenDatos = signal<DashboardResumen | null>(null);
  private readonly sugerenciasDatos = signal<AutomatizacionResumen | null>(null);
  private readonly configuracionDatos = signal<DashboardKpiConfiguracion[]>([]);
  private readonly indicadoresDatos = signal<DashboardKpiResuelto[]>([]);
  readonly datosVigentes = computed(() => this.contextoDatos() !== null &&
    this.contextoDatos() === this.tenant.contextoVerificado() &&
    this.permisosRuntime.puede('Dashboard', 'Ver') && this.adminDatos() === this.esAdministrador());
  readonly resumen = computed(() => this.datosVigentes() ? this.resumenDatos() : null);
  readonly automatizacion = computed(() => this.datosVigentes() ? this.sugerenciasDatos() : null);
  readonly kpiConfiguracion = computed(() => this.datosVigentes() ? this.configuracionDatos() : []);
  readonly kpisResueltos = computed(() => this.datosVigentes() ? this.indicadoresDatos() : []);
  readonly loading = signal(true);
  readonly loadingAutomatizacion = signal(true);
  readonly loadingKpis = signal(true);
  readonly errorResumen = signal(false);
  readonly errorSugerencias = signal(false);
  readonly errorKpis = signal(false);
  readonly savingKpis = signal(false);
  readonly exitoKpis = signal(false);
  readonly esAdministrador = this.permisosRuntime.esAdministrador;
  readonly puedeVerVentas = computed(() => this.permisosRuntime.puede('Ventas', 'Ver'));
  readonly puedeVerProductos = computed(() => this.permisosRuntime.puede('Productos', 'Ver'));

  constructor(
    private dashboardService: DashboardService,
    private automatizacionService: AutomatizacionService
  ) {
    effect(() => {
      const contexto = this.tenant.contextoVerificado();
      const admin = this.esAdministrador();
      const ver = this.permisosRuntime.puede('Dashboard', 'Ver');
      untracked(() => {
        if (!this.inicializado || (contexto === this.contextoCarga && admin === this.adminCarga && ver === this.verCarga)) return;
        this.savingKpis.set(false);
        this.cargarTodo();
      });
    });
  }

  ngOnInit(): void {
    this.inicializado = true;
    this.cargarTodo();
  }

  private vigente(carga: number): boolean {
    return carga === this.carga && this.datosVigentes();
  }

  cargarTodo(): void {
    if (this.savingKpis()) return;
    const carga = ++this.carga;
    ++this.consultaKpis;
    ++this.consultaSugerencias;
    const contexto = this.tenant.contextoVerificado();
    this.contextoCarga = contexto;
    this.adminCarga = this.esAdministrador();
    this.verCarga = this.permisosRuntime.puede('Dashboard', 'Ver');
    this.contextoDatos.set(null);
    this.resumenDatos.set(null);
    this.sugerenciasDatos.set(null);
    this.configuracionDatos.set([]);
    this.indicadoresDatos.set([]);
    this.errorResumen.set(false);
    this.errorKpis.set(false);
    this.errorSugerencias.set(false);
    this.exitoKpis.set(false);
    this.loading.set(true);
    this.loadingKpis.set(true);
    this.loadingAutomatizacion.set(true);
    if (!contexto || !this.verCarga) {
      this.errorResumen.set(true);
      this.loading.set(false);
      this.loadingKpis.set(false);
      this.loadingAutomatizacion.set(false);
      return;
    }
    this.adminDatos.set(this.adminCarga);
    this.contextoDatos.set(contexto);
    this.dashboardService.getResumen().pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(carga)) return;
        if (res?.success === true && this.resumenValido(res.data)) this.resumenDatos.set(res.data);
        else this.errorResumen.set(true);
        this.loading.set(false);
      },
      error: () => {
        if (!this.vigente(carga)) return;
        this.errorResumen.set(true);
        this.loading.set(false);
      }
    });
    this.cargarKpis();
    this.cargarSugerencias();
  }

  cargarSugerencias(): void {
    if (!this.datosVigentes()) return;
    const carga = this.carga, consulta = ++this.consultaSugerencias;
    const actual = () => this.vigente(carga) && consulta === this.consultaSugerencias;
    this.sugerenciasDatos.set(null);
    this.errorSugerencias.set(false);
    this.loadingAutomatizacion.set(true);
    this.automatizacionService.getSugerencias().pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!actual()) return;
        if (res?.success === true && Array.isArray(res.data?.sugerencias) &&
            res.data.sugerencias.every(item => !!item && typeof item.codigo === 'string'))
          this.sugerenciasDatos.set(res.data);
        else this.errorSugerencias.set(true);
        this.loadingAutomatizacion.set(false);
      },
      error: () => {
        if (!actual()) return;
        this.errorSugerencias.set(true);
        this.loadingAutomatizacion.set(false);
      }
    });
  }

  cargarKpis(): void {
    if (!this.datosVigentes() || this.savingKpis()) return;
    const carga = this.carga, consulta = ++this.consultaKpis;
    const actual = () => this.vigente(carga) && consulta === this.consultaKpis;
    this.configuracionDatos.set([]);
    this.indicadoresDatos.set([]);
    this.loadingKpis.set(true);
    this.errorKpis.set(false);
    this.exitoKpis.set(false);
    this.leerKpis().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: datos => {
        if (!actual()) return;
        if (datos) this.aplicarKpis(datos.configuracion, datos.kpis);
        else this.errorKpis.set(true);
        this.loadingKpis.set(false);
      },
      error: () => {
        if (!actual()) return;
        this.errorKpis.set(true);
        this.loadingKpis.set(false);
      }
    });
  }

  private leerKpis() {
    return forkJoin({
      configuracion: this.dashboardService.getKpiConfiguracion().pipe(take(1)),
      kpis: this.dashboardService.getKpisResueltos().pipe(take(1))
    }).pipe(map(datos => this.configuracionValida(datos.configuracion) &&
      this.indicadoresValidos(datos.kpis, datos.configuracion) ? datos : null), defaultIfEmpty(null));
  }

  private aplicarKpis(configuracion: DashboardKpiConfiguracion[], kpis: DashboardKpiResuelto[]): void {
    this.configuracionDatos.set(this.ordenados(configuracion));
    this.indicadoresDatos.set(this.ordenados(kpis));
  }

  private ordenados<T extends {orden: number; metricKey: string}>(items: T[]): T[] {
    return [...items].sort((a, b) => a.orden - b.orden || a.metricKey.localeCompare(b.metricKey));
  }

  private configuracionValida(items: DashboardKpiConfiguracion[]): boolean {
    return Array.isArray(items) && items.length === KPI_KEYS.size &&
      new Set(items.map(x => x?.metricKey)).size === KPI_KEYS.size &&
      items.every(x => !!x && KPI_KEYS.has(x.metricKey) && typeof x.habilitado === 'boolean' &&
        Number.isSafeInteger(x.orden) && x.orden >= 0 &&
        (x.etiquetaVisible == null || (typeof x.etiquetaVisible === 'string' && x.etiquetaVisible.length <= 150)));
  }

  private mismaConfiguracion(a: DashboardKpiConfiguracion[], b: DashboardKpiConfiguracion[]): boolean {
    return this.configuracionValida(a) && this.configuracionValida(b) &&
      a.every(x => b.some(y => x.metricKey === y.metricKey && x.habilitado === y.habilitado &&
        x.orden === y.orden && (x.etiquetaVisible?.trim() || null) === (y.etiquetaVisible?.trim() || null)));
  }

  private indicadoresValidos(kpis: DashboardKpiResuelto[], config: DashboardKpiConfiguracion[]): boolean {
    const activos = config.filter(x => x.habilitado);
    return Array.isArray(kpis) && kpis.length === activos.length &&
      new Set(kpis.map(x => x?.metricKey)).size === kpis.length &&
      kpis.every(k => !!k && Number.isFinite(k.valor) &&
        activos.some(c => c.metricKey === k.metricKey && c.orden === k.orden &&
          (c.etiquetaVisible || null) === (k.etiquetaVisible || null)));
  }

  private resumenValido(r: DashboardResumen): boolean {
    if (!r || ![r.ventasDelMes, r.comprasDelMes, r.totalProductos, r.totalUnidades].every(n =>
        Number.isSafeInteger(n) && n >= 0)) return false;
    const ventas = r.ultimasVentas, compras = r.ultimasCompras, productos = r.productosStockBajo;
    return Array.isArray(ventas) && Array.isArray(compras) && Array.isArray(productos) &&
      ventas.every(x => !!x && typeof x.numeroVenta === 'string' && typeof x.clienteNombre === 'string' &&
        Number.isFinite(x.total) && typeof x.estado === 'string' && Number.isFinite(Date.parse(x.fecha))) &&
      compras.every(x => !!x && typeof x.numeroCompra === 'string' && Number.isFinite(x.total) &&
        Number.isFinite(Date.parse(x.fecha))) &&
      new Set(ventas.map(x => x.numeroVenta)).size === ventas.length &&
      new Set(compras.map(x => x.numeroCompra)).size === compras.length &&
      productos.every(x => !!x && Number.isSafeInteger(x.id) && typeof x.nombre === 'string') &&
      new Set(productos.map(x => x.id)).size === productos.length;
  }

  cambiarVisibilidadDesdeControl(metricKey: string, event: Event): Promise<void> {
    const control = event.target;
    const actual = this.kpiConfiguracion().find(item => item.metricKey === metricKey);
    if (!(control instanceof HTMLInputElement) || !actual) return Promise.resolve();
    const solicitado = control.checked;
    // La casilla muestra el último valor persistido, incluso si se rechaza el diálogo.
    control.checked = actual.habilitado;
    return this.actualizarVisibilidad(metricKey, solicitado);
  }

  async actualizarVisibilidad(metricKey: string, habilitado: boolean): Promise<void> {
    if (!this.kpiConfiguracion().some(item => item.metricKey === metricKey)) return;
    await this.persistirConfiguracion(this.kpiConfiguracion().map((item) =>
      item.metricKey === metricKey ? { ...item, habilitado } : item
    ));
  }

  async actualizarEtiqueta(metricKey: string, etiquetaVisible: string): Promise<void> {
    if (etiquetaVisible.trim().length > 150 || !this.kpiConfiguracion().some(item => item.metricKey === metricKey)) return;
    await this.persistirConfiguracion(this.kpiConfiguracion().map((item) =>
      item.metricKey === metricKey ? { ...item, etiquetaVisible: etiquetaVisible.trim() || null } : item
    ));
  }

  async moverKpi(metricKey: string, delta: -1 | 1): Promise<void> {
    const items = [...this.kpiConfiguracion()].sort((a, b) => a.orden - b.orden || a.metricKey.localeCompare(b.metricKey));
    const index = items.findIndex((item) => item.metricKey === metricKey);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    await this.persistirConfiguracion(items.map((item, orden) => ({ ...item, orden })));
  }

  etiquetaKpi(item: DashboardKpiResuelto): string {
    if (item.etiquetaVisible?.trim()) return item.etiquetaVisible.trim();
    return this.etiquetaKpiConfiguracion(item.metricKey);
  }

  etiquetaKpiConfiguracion(metricKey: string): string {
    return ({
      INGRESOS_MES: 'Ingresos del mes', VENTAS_MES: 'Ventas del mes', COMPRAS_MES: 'Compras del mes',
      TOTAL_PRODUCTOS: 'Productos registrados', TOTAL_UNIDADES: 'Unidades en inventario',
      VALOR_INVENTARIO: 'Valor de inventario', UTILIDAD_BRUTA: 'Utilidad bruta',
      BALANCE_OPERATIVO: 'Balance operativo', CUENTAS_POR_COBRAR: 'Cuentas por cobrar',
      CUENTAS_POR_PAGAR: 'Cuentas por pagar', PRODUCTOS_STOCK_BAJO: 'Productos con stock bajo'
    } as Record<string, string>)[metricKey] ?? metricKey;
  }

  iconoKpi(metricKey: string): string {
    return ({
      INGRESOS_MES: 'payments', VENTAS_MES: 'point_of_sale', COMPRAS_MES: 'shopping_cart',
      TOTAL_PRODUCTOS: 'warehouse', TOTAL_UNIDADES: 'warehouse', VALOR_INVENTARIO: 'account_balance_wallet',
      UTILIDAD_BRUTA: 'trending_up', BALANCE_OPERATIVO: 'monitoring', CUENTAS_POR_COBRAR: 'request_quote',
      CUENTAS_POR_PAGAR: 'receipt_long', PRODUCTOS_STOCK_BAJO: 'warning_amber'
    } as Record<string, string>)[metricKey] ?? 'analytics';
  }

  private async persistirConfiguracion(configuracion: DashboardKpiConfiguracion[]): Promise<void> {
    if (!this.datosVigentes() || !this.esAdministrador() || this.savingKpis() ||
        this.loadingKpis() || this.errorKpis() || !this.configuracionValida(configuracion) ||
        this.mismaConfiguracion(configuracion, this.kpiConfiguracion())) return;
    const anterior = this.kpiConfiguracion();
    const carga = this.carga, consulta = ++this.consultaKpis;
    const actual = () => this.vigente(carga) && consulta === this.consultaKpis && this.esAdministrador();
    this.savingKpis.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: 'Confirmar cambios', mensaje: '¿Guardar la configuración de los indicadores?',
      detalle: 'Solo se actualizarán las preferencias de visualización de tu cuenta en la empresa activa.',
      confirmarTexto: 'Guardar cambios'
    }).catch(() => false);
    if (!actual()) return;
    if (aceptado !== true || !this.mismaConfiguracion(anterior, this.kpiConfiguracion()) ||
        this.loadingKpis() || this.errorKpis()) {
      this.savingKpis.set(false);
      return;
    }
    this.errorKpis.set(false);
    this.exitoKpis.set(false);
    const fallo = () => {
      if (!actual()) return;
      this.configuracionDatos.set([]);
      this.indicadoresDatos.set([]);
      this.errorKpis.set(true);
      this.savingKpis.set(false);
    };
    this.dashboardService.guardarKpiConfiguracion(configuracion).pipe(take(1),
      switchMap(ack => actual() && this.mismaConfiguracion(ack, configuracion)
        ? this.leerKpis() : of(null)),
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
      next: datos => {
        if (!actual()) return;
        if (!datos || !this.mismaConfiguracion(datos.configuracion, configuracion)) {
          fallo();
          return;
        }
        this.aplicarKpis(datos.configuracion, datos.kpis);
        this.exitoKpis.set(true);
        this.savingKpis.set(false);
      },
      error: fallo
    });
  }

  iconoSugerencia(modulo: string): string {
    return ({
      Inventario: 'warehouse', Productos: 'sell', Compras: 'shopping_cart', Ventas: 'point_of_sale',
      Clientes: 'groups', Facturación: 'receipt_long', Finanzas: 'account_balance_wallet',
      Cargas: 'upload_file', Configuración: 'settings'
    } as Record<string, string>)[modulo] ?? 'tips_and_updates';
  }

  maximoActividad(r: DashboardResumen): number {
    const valores = [
      ...r.ultimasVentas.map((v) => v.total),
      ...(this.esAdministrador() ? r.ultimasCompras.map((c) => c.total) : [])
    ];
    return Math.max(1, ...valores);
  }

  barraPorcentaje(valor: number, r: DashboardResumen): number {
    return Math.max(8, Math.round((valor / this.maximoActividad(r)) * 100));
  }

  ventasRecientes(r: DashboardResumen) { return r.ultimasVentas.slice(0, 7); }
  comprasRecientes(r: DashboardResumen) { return this.esAdministrador() ? r.ultimasCompras.slice(0, 7) : []; }

  totalOperativo(r: DashboardResumen): number {
    const compras = this.esAdministrador() ? r.comprasDelMes : 0;
    return Math.max(1, r.ventasDelMes + compras + r.productosStockBajo.length);
  }

  porcentaje(valor: number, total: number): number { return Math.round((valor / Math.max(1, total)) * 100); }

  donutBackground(r: DashboardResumen): string {
    const total = this.totalOperativo(r);
    const ventas = this.porcentaje(r.ventasDelMes, total);
    const compras = this.esAdministrador() ? this.porcentaje(r.comprasDelMes, total) : 0;
    return `conic-gradient(var(--color-primary) 0 ${ventas}%, var(--color-success) ${ventas}% ${ventas + compras}%, var(--color-danger) ${ventas + compras}% 100%)`;
  }
}
