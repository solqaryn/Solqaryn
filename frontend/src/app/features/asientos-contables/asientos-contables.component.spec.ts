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
  getAll() { return of({ success: true, message: '', errors: [], data: { items: [], total: 0 } }); }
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AsientosContablesComponent, NoopAnimationsModule],
      providers: [
        provideHttpClient(withXhr()),
        { provide: AsientoContableService, useClass: AsientoServiceStub },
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
    type Respuesta = ApiResponse<{ items: AsientoContableDto[]; total: number }>;
    const anterior = new Subject<Respuesta>();
    const actual = new Subject<Respuesta>();
    const getAll = vi.spyOn(TestBed.inject(AsientoContableService), 'getAll');
    getAll.mockReturnValueOnce(anterior).mockReturnValueOnce(actual);
    component.search = 'ANTERIOR';
    component.cargarAsientos();
    component.search = 'VIGENTE';
    component.cargarAsientos();
    expect(anterior.observed).toBe(false);
    expect(getAll).toHaveBeenLastCalledWith({ numero: 'VIGENTE' });
    const asiento = (id: number): AsientoContableDto => ({ id, fecha: '2026-11-30', concepto: 'QA', totalDebe: 0, totalHaber: 0, detalles: [] });
    actual.next({ success: true, message: '', errors: [], data: { items: [asiento(2)], total: 1 } });
    anterior.next({ success: true, message: '', errors: [], data: { items: [asiento(1)], total: 1 } });
    expect(component.asientos().map(item => item.id)).toEqual([2]);
    fixture.destroy();
    expect(actual.observed).toBe(false);
  });

  it('distingue fallo de consulta de resultado vacío y reintenta sin cambiar el filtro', () => {
    type Respuesta = ApiResponse<{ items: AsientoContableDto[]; total: number }>;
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
    recuperada.next({ success: true, message: '', errors: [], data: { items: [], total: 0 } });
    recuperada.complete();
    fixture.detectChanges();
    expect(component.errorConsulta()).toBeNull();
    expect(fixture.nativeElement.querySelector('app-feedback-state [role="alert"]')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('No hay asientos contables que coincidan');
    expect(getAll).toHaveBeenCalledTimes(3);
    expect(getAll).toHaveBeenLastCalledWith({ numero: 'VIGENTE' });
  });

  it('starts a new balanced-entry form with two details', () => {
    component.nuevoAsiento();
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.detallesFormArray.length).toBe(2);
  });

  it('rejects an unbalanced asiento', () => {
    component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Prueba' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 90 });
    component.asientoForm.updateValueAndValidity();
    expect(component.asientoForm.hasError('descuadrado')).toBe(true);
  });

  it('conserva un asiento balanceado cuando el servidor rechaza su creación', () => {
    const service = TestBed.inject(AsientoContableService);
    const create = vi.spyOn(service, 'create').mockReturnValue(of({ success: false, message: 'Período cerrado.', errors: [], data: null! }));
    component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Asiento QA' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 100 });
    component.guardarAsiento();
    expect(create).toHaveBeenCalledTimes(1);
    expect(component.guardando()).toBe(false);
    expect(component.mostrarFormulario()).toBe(true);
    expect(component.asientoForm.enabled).toBe(true);
    expect(component.asientoForm.controls.concepto.value).toBe('Asiento QA');
  });

  it('accepts a balanced asiento', () => {
    component.nuevoAsiento();
    component.asientoForm.patchValue({ concepto: 'Prueba' });
    component.detallesFormArray.at(0).patchValue({ cuentaContableId: 1, debe: 100, haber: 0 });
    component.detallesFormArray.at(1).patchValue({ cuentaContableId: 2, debe: 0, haber: 100 });
    component.asientoForm.updateValueAndValidity();
    expect(component.asientoForm.hasError('descuadrado')).toBe(false);
  });
});
