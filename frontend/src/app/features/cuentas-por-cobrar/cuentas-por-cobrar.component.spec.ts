import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Factura } from '../../core/models/factura.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { signal } from '@angular/core';
import { CuentasPorCobrarComponent } from './cuentas-por-cobrar.component';
import { FacturaService } from '../../services/factura.service';
import { EMPTY, of, Subject } from 'rxjs';
import type { ApiResponse } from '../../core/models/api-response.model';
import { vi } from 'vitest';

describe('CuentasPorCobrarComponent', () => {
  let http: HttpTestingController;
  const permisos = signal(new Set<string>());
  const puede = (modulo: string, accion: string) => permisos().has(modulo + ':' + accion);

  beforeEach(async () => {
    permisos.set(new Set(['Facturacion:Ver', 'Facturacion:Aplicar', 'Ventas:Ver']));
    await TestBed.configureTestingModule({
      imports: [CuentasPorCobrarComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([]), { provide: PermisosRuntimeService, useValue: { puede } }]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());


  it('acepta CxC conciliada con cobro y crédito por separado', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const factura = { id: 5, ventaId: 9, numeroFactura: 'QA-CREDITO', clienteNombre: 'Cliente QA',
      estado: 'ParcialmentePagada', total: 100, totalPagado: 30, totalCreditoAplicado: 20,
      saldoPendiente: 50, moneda: 'HNL' };
    http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`).flush({success:true,data:[factura]});
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    expect(componente.errorMessage()).toBeNull();
    expect(componente.saldosPorMoneda()).toEqual([{moneda:'HNL',total:50}]);
    expect(fixture.nativeElement.textContent).toContain('Crédito: HNL 20.00');
    componente.cargar();
    http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`).flush({success:true,data:[{...factura,saldoPendiente:70}]});
    expect(componente.errorMessage()).not.toBeNull();
  });

  it('cancela una consulta anterior sin quitar el estado de carga de la vigente', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const url = `${environment.apiUrl}/cuentas-por-cobrar`;
    const anterior = http.expectOne(url);

    componente.cargar();
    expect(anterior.cancelled).toBe(true);
    expect(componente.loading()).toBe(true);
    expect(componente.errorMessage()).toBeNull();

    http.expectOne(url).flush({ success: true, data: [], message: '', errors: [] });
    fixture.detectChanges();
    expect(componente.loading()).toBe(false);
    expect(componente.cuentas()).toEqual([]);
    expect(componente.errorMessage()).toBeNull();
  });

  it('distingue un formato inválido del vacío y permite recuperar una consulta válida', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const url = `${environment.apiUrl}/cuentas-por-cobrar`;
    http.expectOne(url).flush({ success: true, data: null, message: '', errors: [] });
    fixture.detectChanges();

    const retry: HTMLButtonElement | null = fixture.nativeElement.querySelector('.state.error button');
    expect(retry?.getAttribute('aria-label')).toBe('Reintentar');
    expect(retry?.getAttribute('title')).toBe('Reintentar');
    expect(retry?.querySelector('mat-icon')?.textContent?.trim()).toBe('refresh');
    expect(fixture.nativeElement.textContent).not.toContain('No hay saldos pendientes.');
    expect(fixture.nativeElement.querySelector('.summary')).toBeNull();
    retry?.click();
    expect(componente.loading()).toBe(true);
    expect(componente.errorMessage()).toBeNull();

    const factura = { id: 1, ventaId: 20, numeroFactura: 'FAC-RECUPERADA', clienteNombre: 'Cliente QA', estado: 'Emitida', estadoPago: 'Pendiente', total: 25, totalPagado: 0, saldoPendiente: 25, moneda: 'HNL' };
    http.expectOne(url).flush({ success: true, data: [factura], message: '', errors: [] });
    fixture.detectChanges();
    expect(componente.cuentas()).toEqual([factura]);
    expect(componente.errorMessage()).toBeNull();
    expect(componente.loading()).toBe(false);

    componente.cargar();
    expect(componente.cuentas()).toEqual([]);
    expect(componente.saldosPorMoneda()).toEqual([]);
    const pendiente = http.expectOne(url);
    fixture.destroy();
    expect(pendiente.cancelled).toBe(true);
  });


  it('renderiza saldo y enlaces a factura, venta y pagos desde el endpoint CxC', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();

    const request = http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`);
    expect(request.request.method).toBe('GET');
    const factura = {
      id: 10,
      ventaId: 20,
      numeroFactura: 'FAC-001',
      numeroVentaOrigen: 'VEN-020',
      clienteNombre: 'Cliente QA',
      fechaVencimiento: '2026-09-01T00:00:00Z',
      estado: 'Emitida',
      estadoPago: 'Pendiente',
      total: 1000,
      totalPagado: 250,
      saldoPendiente: 750,
      moneda: 'HNL'
    } as unknown as Factura;
    request.flush({ success: true, data: [factura], message: '', errors: [] });
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('FAC-001');
    expect(text).toContain('VEN-020');
    expect(text).toContain('Cliente QA');
    expect(text).toContain('750.00');

    const anchors = fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>;
    const hrefs = Array.from(anchors, (anchor) => anchor.getAttribute('href'));
    expect(hrefs).toContain('/facturas/10');
    expect(hrefs).toContain('/ventas/20');
    expect(hrefs).toContain('/facturas/10/pagos');
  });

  it('falla de forma explicita ante 403 sin exponer datos', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`);
    request.flush({ message: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(fixture.componentInstance.cuentas()).toEqual([]);
    expect(fixture.componentInstance.errorMessage()).toBe('Tu perfil no tiene permiso para consultar cuentas por cobrar.');
    expect(fixture.nativeElement.textContent).toContain('Tu perfil no tiene permiso');
    expect(fixture.nativeElement.textContent).not.toContain('Forbidden');
  });

  it('mantiene saldos separados por moneda y oculta acciones no autorizadas', () => {
    permisos.set(new Set(['Facturacion:Ver']));
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`);
    const base = { id: 1, ventaId: 10, numeroFactura: 'FAC-HNL', numeroVentaOrigen: 'VEN-10',
      clienteNombre: 'Cliente QA', estado: 'Emitida', estadoPago: 'Pendiente',
      total: 100, totalPagado: 0, saldoPendiente: 100, moneda: 'HNL' } as unknown as Factura;
    request.flush({ success: true, data: [
      base,
      { ...base, id: 2, numeroFactura: 'FAC-USD', moneda: 'USD', total: 50, saldoPendiente: 50 },
      { ...base, id: 3, numeroFactura: 'FAC-HNL-2', total: 25, saldoPendiente: 25 }
    ], message: '', errors: [] });
    fixture.detectChanges();
    expect(fixture.componentInstance.saldosPorMoneda()).toEqual([{ moneda: 'HNL', total: 125 }, { moneda: 'USD', total: 50 }]);
    const host: HTMLElement = fixture.nativeElement;
    const resumen = host.querySelector('[aria-label="Saldo pendiente por moneda"]');
    expect(resumen?.textContent).toContain('HNL 125.00');
    expect(resumen?.textContent).toContain('USD 50.00');
    expect(resumen?.textContent).not.toContain('HNL 175.00');
    const links = Array.from(host.querySelectorAll('a'), anchor => anchor.getAttribute('href'));
    expect(links).toContain('/facturas/1');
    expect(links).not.toContain('/ventas/10');
    expect(links.some(link => link?.endsWith('/pagos'))).toBe(false);
    expect(host.textContent).toContain('VEN-10');
    permisos.set(new Set(['Facturacion:Ver', 'Facturacion:Aplicar', 'Ventas:Ver']));
    fixture.detectChanges();
    expect(host.querySelector('a[href="/facturas/1/pagos"]')).not.toBeNull();
    expect(host.querySelector('a[href="/ventas/10"]')).not.toBeNull();
  });

  it('limpia información anterior ante sesión caducada 401', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`);
    const factura = { id: 1, ventaId: 10, numeroFactura: 'FAC-PRIVADA-QA', clienteNombre: 'Cliente de prueba', estado: 'Emitida', total: 100, totalPagado: 0, saldoPendiente: 100, moneda: 'HNL' } as unknown as Factura;
    request.flush({ success: true, data: [factura], message: '', errors: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('FAC-PRIVADA-QA');
    fixture.componentInstance.cargar();
    http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`).flush({ message: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges();
    expect(fixture.componentInstance.cuentas()).toEqual([]);
    expect(fixture.componentInstance.errorMessage()).toContain('Vuelve a iniciar sesión');
    expect(fixture.nativeElement.textContent).not.toContain('FAC-PRIVADA-QA');
    expect(fixture.nativeElement.textContent).not.toContain('Unauthorized');
  });

  it('marca una cuenta positiva vencida y rechaza íntegramente los saldos cero o negativos', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const url = `${environment.apiUrl}/cuentas-por-cobrar`;
    const base = { id: 1, ventaId: 10, numeroFactura: 'FAC-POSITIVA', estado: 'ParcialmentePagada', fechaVencimiento: '2020-01-01T00:00:00Z', clienteNombre: 'Cliente QA', total: 100, totalPagado: 90, saldoPendiente: 10, moneda: 'HNL' } as unknown as Factura;
    http.expectOne(url).flush({ success: true, data: [base], message: '', errors: [] });
    fixture.detectChanges();
    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('a[href="/facturas/1/pagos"]')).not.toBeNull();
    expect(componente.totalVencidos()).toBe(1);
    for (const saldo of [0, -5]) {
      componente.cargar();
      http.expectOne(url).flush({ success: true, data: [base, { ...base, id: 2, saldoPendiente: saldo }], message: '', errors: [] });
      fixture.detectChanges();
      expect(componente.cuentas()).toEqual([]);
      expect(componente.totalVencidos()).toBe(0);
      expect(componente.errorMessage()).toContain('no permiten confirmar los saldos');
      expect(host.querySelector('.summary')).toBeNull();
      expect(host.querySelector('a[href$="/pagos"]')).toBeNull();
    }
  });

  it('rechaza identidades duplicadas, inválidas y saldos incompatibles sin renderizar datos', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const url = `${environment.apiUrl}/cuentas-por-cobrar`;
    const valid = { id: 1, ventaId: 20, numeroFactura: 'FAC-QA', clienteNombre: 'Cliente QA', estado: 'Emitida', total: 100, totalPagado: 25, saldoPendiente: 75, moneda: 'HNL' };
    const invalid = [
      [valid, valid], [null], [{ ...valid, id: 0 }], [{ ...valid, ventaId: -1 }],
      [{ ...valid, saldoPendiente: 74 }], [{ ...valid, totalPagado: -1 }],
      [{ ...valid, saldoPendiente: '75' }], [{ ...valid, estado: 'Anulada' }],
      [{ ...valid, estado: 'Cancelada' }], [{ ...valid, moneda: 'HNL USD' }],
      [{ ...valid, fechaVencimiento: 'fecha inválida' }], [{ ...valid, numeroFactura: '' }]
    ];
    for (const [index, data] of invalid.entries()) {
      if (index > 0) componente.cargar();
      http.expectOne(url).flush({ success: true, data, message: '', errors: [] });
      fixture.detectChanges();
      expect(componente.cuentas()).toEqual([]);
      expect(componente.errorMessage()).toContain('no permiten confirmar los saldos');
      expect(fixture.nativeElement.querySelector('.summary, table')).toBeNull();
    }
    componente.cargar();
    http.expectOne(url).flush({ success: true, data: [valid], message: '', errors: [] });
    fixture.detectChanges();
    expect(componente.cuentas()).toEqual([valid]);
    expect(fixture.nativeElement.querySelector('table')).not.toBeNull();
  });

  it('revoca datos y cancela la lectura en vuelo cuando pierde Facturacion:Ver', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const componente = fixture.componentInstance;
    const url = `${environment.apiUrl}/cuentas-por-cobrar`;
    const valid = { id: 1, ventaId: 20, numeroFactura: 'FAC-PRIVADA', clienteNombre: 'Cliente QA', estado: 'Emitida', total: 100, totalPagado: 25, saldoPendiente: 75, moneda: 'HNL' };
    http.expectOne(url).flush({ success: true, data: [valid], message: '', errors: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('table')).not.toBeNull();
    permisos.set(new Set(['Facturacion:Aplicar', 'Ventas:Ver']));
    fixture.detectChanges();
    expect(componente.cuentas()).toEqual([]);
    expect(fixture.nativeElement.querySelector('.summary, table')).toBeNull();
    expect(componente.errorMessage()).toContain('no tiene permiso');
    componente.cargar();
    http.expectNone(url);
    permisos.set(new Set(['Facturacion:Ver']));
    fixture.detectChanges();
    expect(componente.cuentas()).toEqual([]);
    componente.cargar();
    const pending = http.expectOne(url);
    permisos.set(new Set());
    fixture.detectChanges();
    expect(pending.cancelled).toBe(true);
    expect(componente.loading()).toBe(false);
    expect(componente.cuentas()).toEqual([]);
  });

  it('no inicia la consulta sin permiso y conserva el rechazo al reintentar', () => {
    permisos.set(new Set(['Facturacion:Aplicar']));
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    http.expectNone(`${environment.apiUrl}/cuentas-por-cobrar`);
    expect(fixture.componentInstance.errorMessage()).toContain('no tiene permiso');
    expect(fixture.nativeElement.querySelector('table')).toBeNull();
    fixture.componentInstance.cargar();
    http.expectNone(`${environment.apiUrl}/cuentas-por-cobrar`);
  });

  it('no acepta success=false como carga valida', () => {
    const fixture = TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`);
    request.flush({ success: false, data: [], message: 'Contrato rechazado', errors: [] });
    fixture.detectChanges();

    expect(fixture.componentInstance.cuentas()).toEqual([]);
    expect(fixture.componentInstance.errorMessage()).toBe('Contrato rechazado');
  });
  it('distingue una finalización sin respuesta de una lista auténticamente vacía', () => {
    const service=TestBed.inject(FacturaService);
    const read=vi.spyOn(service,'getCuentasPorCobrar').mockReturnValueOnce(EMPTY);
    const fixture=TestBed.createComponent(CuentasPorCobrarComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.errorMessage()).toBeTruthy();
    expect(fixture.componentInstance.loading()).toBe(false);
    expect(fixture.nativeElement.querySelector('.summary, table')).toBeNull();
    read.mockReturnValueOnce(of({success:true,data:[],message:'',errors:[]}));
    fixture.componentInstance.cargar();fixture.detectChanges();
    expect(fixture.componentInstance.errorMessage()).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No hay saldos pendientes.');
    read.mockRestore();
  });

  it('acepta una sola respuesta por consulta y descarta emisiones posteriores', () => {
    const service=TestBed.inject(FacturaService);
    const responses=new Subject<ApiResponse<Factura[]>>();
    const read=vi.spyOn(service,'getCuentasPorCobrar').mockReturnValue(responses);
    const fixture=TestBed.createComponent(CuentasPorCobrarComponent);fixture.detectChanges();
    responses.next({success:true,data:[],message:'',errors:[]});
    expect(responses.observed).toBe(false);
    responses.next({success:false,data:[],message:'Respuesta tardía',errors:[]});
    fixture.detectChanges();
    expect(fixture.componentInstance.errorMessage()).toBeNull();
    expect(fixture.componentInstance.loading()).toBe(false);
    read.mockRestore();
  });

  it('no expone detalles técnicos del servidor ante un fallo 500', () => {
    const fixture=TestBed.createComponent(CuentasPorCobrarComponent);fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/cuentas-por-cobrar`).flush({message:'Detalle interno QA'}, {status:500,statusText:'Server Error'});
    fixture.detectChanges();
    expect(fixture.componentInstance.errorMessage()).toContain('No pudimos consultar');
    expect(fixture.nativeElement.textContent).not.toContain('Detalle interno QA');
  });

});
