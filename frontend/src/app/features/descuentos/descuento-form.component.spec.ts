import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { DescuentoFormComponent } from './descuento-form.component';
import { DescuentoService } from '../../services/descuento.service';

describe('DescuentoFormComponent', () => {
  let fixture: ComponentFixture<DescuentoFormComponent>;
  let component: DescuentoFormComponent;
  const service = { getById: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };
  const route = { snapshot: { paramMap: convertToParamMap({}) } };
  const discount = { id: 7, nombre: 'Prueba', tipo: 'Porcentaje', valor: 10,
    prioridad: 100, productoIds: [2], categoriaIds: [], clienteIds: [], rolIds: [] };
  beforeEach(async () => {
    vi.resetAllMocks();
    route.snapshot.paramMap = convertToParamMap({});
    service.create.mockReturnValue(of({ success: true }));
    service.update.mockReturnValue(of({ success: true }));
    await TestBed.configureTestingModule({
      imports: [DescuentoFormComponent],
      providers: [
        { provide: DescuentoService, useValue: service },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route }
      ]
    }).overrideComponent(DescuentoFormComponent, { set: { template: '' } }).compileComponents();
  });
  function start(id?: string) {
    route.snapshot.paramMap = convertToParamMap(id === undefined ? {} : { id });
    fixture = TestBed.createComponent(DescuentoFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }
  it('blocks invalid edit IDs', () => {
    start('1e2');
    component.form.patchValue({ nombre: 'Prueba' });
    component.submit();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
    expect(component.loadError()).toBeTruthy();
  });
  it('waits for the exact record and preserves scope', () => {
    const pending = new Subject<unknown>();
    service.getById.mockReturnValue(pending);
    start('7');
    component.submit();
    expect(service.update).not.toHaveBeenCalled();
    pending.next({ success: true, data: discount });
    component.submit();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({ productoIds: [2] }));
  });
  it('blocks a mismatched response', () => {
    service.getById.mockReturnValue(of({ success: true, data: { ...discount, id: 8 } }));
    start('7');
    component.submit();
    expect(service.update).not.toHaveBeenCalled();
    expect(component.loadError()).toBeTruthy();
  });
  it('blocks save after a read error', () => {
    service.getById.mockReturnValue(throwError(() => new Error('denied')));
    start('7');
    component.submit();
    expect(service.update).not.toHaveBeenCalled();
    expect(component.loadError()).toBeTruthy();
  });
  it.each(['2, x', '0', '1.5', '1e2', '1,', '2147483648'])('rejects malformed scope %s', input => {
    start();
    component.form.patchValue({ nombre: 'Prueba', productoIdsTexto: input });
    component.submit();
    expect(service.create).not.toHaveBeenCalled();
    expect(component.errorMessage()).toBeTruthy();
  });
  it('preserves explicit empty and valid scopes and blocks duplicate requests', () => {
    const pending = new Subject<unknown>();
    service.create.mockReturnValue(pending);
    start();
    component.form.patchValue({ nombre: 'Prueba', clienteIdsTexto: '2, 5' });
    component.submit();
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
    expect(service.create).toHaveBeenCalledWith(expect.objectContaining({ productoIds: [], clienteIds: [2, 5] }));
    pending.next({ success: false, message: 'No guardado' });
    expect(router.navigate).not.toHaveBeenCalled();
    expect(component.saving()).toBe(false);
  });
});
