import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { NoopAnimationsModule } from '@angular/platform-browser/animations';
import { of, Subject } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { AsientoContableDto } from '../../core/models/asiento-contable.model';
import { AsientosContablesComponent } from './asientos-contables.component';
import { AsientoContableService } from '../../services/asiento-contable.service';
import { CuentaContableService } from '../../services/cuenta-contable.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';

class AsientoServiceStub {
  getAll() { return of({ success: true, message: '', errors: [], data: { items: [], total: 0, pagina: 1, tamano: 50 } }); }
  create() { return of({ success: true, message: '', errors: [], data: {} }); }
}

class CuentaServiceStub {
  getAll() { return of({ success: true, message: '', errors: [], data: [] }); }
}

class PermisosRuntimeStub {
  puede() { return true; }
}

describe('AsientosContablesComponent', () => {
  let component: AsientosContablesComponent;
  let fixture: ComponentFixture<AsientosContablesComponent>;
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const confirmar = vi.fn(async () => true);

  beforeEach(async () => {
    contexto.set(inicial);
    confirmar.mockReset();confirmar.mockResolvedValue(true);
    await TestBed.configureTestingModule({
      imports: [AsientosContablesComponent, NoopAnimationsModule],
      providers: [
        provideHttpClient(withXhr()),
        { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
        { provide: AsientoContableService, useClass: AsientoServiceStub },
        { provide: AppAlertService, useValue: { confirmar } },
        { provide: CuentaContableService, useClass: CuentaServiceStub },
        { provide: PermisosRuntimeService, useClass: PermisosRuntimeStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AsientosContablesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates', () => {
    expect(component).toBeTruthy();
  });

  it('conserva solo el resultado de la última consulta contable y cancela al salir', () => {
    type Respuesta = ApiResponse<{ items: AsientoContableDto[]; total: number; pagina: number; tamano: number }>;
    const anterior = new Subject<Respuesta>();
    const actual = new Subject<Respuesta>();
    const getAll = vi.spyOn(TestBed.inject(AsientoContableService), 'getAll');
    getAll.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.search = 'ANTERIOR';
    component.cargarAsientos();
    component.search = 'VIGENTE';
    component.cargarAsientos();
    expect(anterior.observed).toBe(false);
    expect(getAll).toHaveBeenLastCalledWith({ numero: 'VIGENTE', pagina: 1, tamano: 50 });
    const asiento = (id: number): AsientoContableDto => ({ id, fecha: '2026-11-30', concepto: 'QA', totalDebe: 0, totalHaber: 0, detalles: [] });
    actual.next({ success: true, message: '', errors: [], data: { items: [asiento(2)], total: 1, pagina: 1, tamano: 50 } });
    anterior.next({ success: true, message: '', errors: [], data: { items: [asiento(1)], total: 1, pagina: 1, tamano: 50 } });
    expect(component.asientos().map(item => item.id)).toEqual([2]);
    fixture.destroy();
    expect(actual.observed).toBe(false);
  });

  it('distingue fallo de consulta de resultado vacío y reintenta sin cambiar el filtro', () => {
    type Respuesta = ApiResponse<{ items: AsientoContableDto[]; total: number; pagina: number; tamano: number }>;
    const rechazo = new Subject<Respuesta>();
    const transporte = new Subject<Respuesta>();
    const recuperada = new Subject<Respuesta>();
    const getAll = vi.spyOn(TestBed.inject(AsientoContableService), 'getAll');
    getAll.mockReturnValueOnce(rechazo).mockReturnValueOnce(transporte).mockReturnValueOnce(recuperada);
    component.search = 'VIGENTE';
    component.cargarAsientos();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-busy="true"]')).not.toBeNull();
    rechazo.next({ success: false, message: 'Consulta rechazada.', errors: [], data: null! });
    rechazo.complete();
    fixture.detectChanges();
    const alerta = fixture.nativeElement.querySelector('app-feedback-state [role="alert"]') as HTMLElement;
    expect(alerta.textContent).toContain('Consulta rechazada.');
    expect(fixture.nativeElement.querySelector('[aria-label="Tabla de asientos contables"]')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('No hay asientos contables que coincidan');
    alerta.querySelector('button')!.click();
    transporte.error(new Error('Transporte'));
    fixture.detectChanges();
    expect(component.errorConsulta()).toBe('No se pudieron cargar los asientos.');
    (fixture.nativeElement.querySelector('app-feedback-state [role="alert"] button') as HTMLButtonElement).click();
    recuperada.next({ success: true, message: '', errors: [], data: { items: [], total: 0, pagina: 1, tamano: 50 } });
    recuperada.complete();
    fixture.detectChanges();
    expect(component.errorConsulta()).toBeNull();
    expect(fixture.nativeElement.querySelector('app-feedback-state [role="alert"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No hay asientos contables que coincidan');
    expect(getAll).toHaveBeenCalledTimes(3);
    expect(getAll).toHaveBeenLastCalledWith({ numero: 'VIGENTE', pagina: 1, tamano: 50 });
  });

  it('renderiza las cuatro celdas del pie de un asiento poblado y vuelve sin escribir', () => {
    const service = TestBed.inject(AsientoContableService);
    const create = vi.spyOn(service, 'create');
    const asiento: AsientoContableDto = {
      id: 42, numero: 'QA-42', fecha: '2026-12-11', concepto: 'Consulta contable QA',
      totalDebe: 15.25, totalHaber: 15.25,
      detalles: [
        { id: 1, cuentaContableId: 11, cuentaCodigo: 'QA-A', cuentaNombre: 'Cuenta A', debe: 15.25, haber: 0, referencia: 'Partida debe' },
        { id: 2, cuentaContableId: 12, cuentaCodigo: 'QA-B', cuentaNombre: 'Cuenta B', debe: 0, haber: 15.25, referencia: 'Partida haber' }
      ]
    };
    vi.spyOn(service, 'getAll').mockReturnValueOnce(of({
      success: true, message: '', errors: [],
      data: { items: [asiento], total: 1, pagina: 1, tamano: 50 }
    }));
    component.cargarAsientos();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('button[title="Ver Detalles"]')!.click();
    fixture.detectChanges();
    const detalle = host.querySelector<HTMLElement>('[aria-label="Detalle de asiento contable"]')!;
    expect(detalle).not.toBeNull();
    expect(detalle.querySelectorAll('tbody tr').length).toBe(2);
    expect(detalle.textContent).toContain('Partida debe');
    expect(detalle.textContent).toContain('Partida haber');
    const celdas = detalle.querySelectorAll('tfoot tr td');
    expect(celdas.length).toBe(4);
    expect(celdas[0].textContent).toContain('Totales');
    expect(celdas[2].textContent).toMatch(/15[.,]25/);
    expect(celdas[3].textContent).toMatch(/15[.,]25/);
    const volver = Array.from(host.querySelectorAll('button')).find(b => b.getAttribute('aria-label') === 'Volver');
    expect(volver).toBeDefined();
    volver!.click();
    fixture.detectChanges();
    expect(host.querySelector('[aria-label="Detalle de asiento contable"]')).toBeNull();
    expect(host.querySelector('[aria-label="Tabla de asientos contables"]')).not.toBeNull();
    expect(create).not.toHaveBeenCalled();
  });

  it('starts a new balanced-entry form with two details', async () => {
    await component.nuevoAsiento();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.detallesFormArray.length).toBe(2);
  });

  it('rejects an unbalanced asiento', async () => {
    await component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Prueba' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 90 });
    component.asientoForm.updateValueAndValidity();
    expect(component.asientoForm.hasError('descuadrado')).toBe(true);
  });

  it('conserva un asiento balanceado cuando el servidor rechaza su creación', async () => {
    const service = TestBed.inject(AsientoContableService);
    const create = vi.spyOn(service, 'create').mockReturnValue(of({ success: false, message: 'Período cerrado.', errors: [], data: null! }));
    await component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Asiento QA' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 100 });
    await component.guardarAsiento();
    expect(create).toHaveBeenCalledTimes(1);
    expect(component.guardando()).toBe(false);
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.asientoForm.enabled).toBe(true);
    expect(component.asientoForm.controls.concepto.value).toBe('Asiento QA');
  });

  it('accepts a balanced asiento', async () => {
    await component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Prueba' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 100 });
    component.asientoForm.updateValueAndValidity();
    expect(component.asientoForm.hasError('descuadrado')).toBe(false);
  });
  it('rechaza duplicados y un intervalo invertido sin consultar la API', () => {
    const getAll = vi.spyOn(TestBed.inject(AsientoContableService), 'getAll');
    const asiento: AsientoContableDto = { id: 1, fecha: '2026-11-30', concepto: 'QA', totalDebe: 100, totalHaber: 100, detalles: [] };
    getAll.mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { items: [asiento, asiento], total: 2, pagina: 1, tamano: 50 } }));
    component.cargarAsientos();
    expect(component.asientos()).toEqual([]);
    expect(component.errorConsulta()).toBeTruthy();
    getAll.mockClear();
    component.fechaDesde = '2026-12-02';
    component.fechaHasta = '2026-12-01';
    component.cargarAsientos();
    expect(getAll).not.toHaveBeenCalled();
    expect(component.errorConsulta()).toContain('fecha inicial');
  });
  it('no altera las líneas mientras se está guardando', async () => {
    await component.nuevoAsiento();
    component.agregarDetalle();
    component.guardando.set(true);
    component.agregarDetalle();
    component.removerDetalle(0);
    await component.nuevoAsiento();
    expect(component.detallesFormArray.length).toBe(3);
  });
  it('recupera la última página y descarta la respuesta de otra empresa', () => {
    const getAll = vi.spyOn(TestBed.inject(AsientoContableService), 'getAll');
    const asiento: AsientoContableDto = { id: 2, fecha: '2026-11-30', concepto: 'QA', totalDebe: 100, totalHaber: 100, detalles: [] };
    getAll.mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { items: [], total: 1, pagina: 2, tamano: 50 } }))
      .mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { items: [asiento], total: 1, pagina: 1, tamano: 50 } }));
    component.cambiarPagina({ pageIndex: 1, pageSize: 50, length: 51 });
    expect(component.pagina()).toBe(1);
    expect(component.asientos()).toEqual([asiento]);
    contexto.set({ ...inicial, empresaId: 2 });
    fixture.detectChanges();
    expect(component.asientos()).toEqual([]);
    expect(component.puedeCrearAsiento()).toBe(false);
    expect(fixture.nativeElement.querySelector('[aria-label="Tabla de asientos contables"]')).toBeNull();
  });

  it('rechaza la creación de asiento equilibrado y el descarte sin emitir POST', async () => {
    const create=vi.spyOn(TestBed.inject(AsientoContableService),'create');
    await component.nuevoAsiento();expect(component.mostrarFormulario()).toBe(true);
    expect(confirmar).not.toHaveBeenCalled();
    await component.cancelar();expect(component.mostrarFormulario()).toBe(false);
    expect(confirmar).not.toHaveBeenCalled();
    await component.nuevoAsiento();component.asientoForm.patchValue({concepto:'QA'});
    component.detallesFormArray.at(0).patchValue({cuentaContableId:1,debe:10,haber:0});
    component.detallesFormArray.at(1).patchValue({cuentaContableId:2,debe:0,haber:10});
    confirmar.mockResolvedValueOnce(false);await component.guardarAsiento();expect(create).not.toHaveBeenCalled();
    confirmar.mockResolvedValueOnce(false);await component.cancelar();expect(component.mostrarFormulario()).toBe(true);
    await component.cancelar();expect(component.mostrarFormulario()).toBe(false);expect(create).not.toHaveBeenCalled();
  });
});
