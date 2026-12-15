import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TipoClienteFormComponent } from './tipo-cliente-form.component';
import { TipoClienteService } from '../../services/tipo-cliente.service';

describe('TipoClienteFormComponent', () => {
  let fixture: ComponentFixture<TipoClienteFormComponent>;
  let component: TipoClienteFormComponent;
  let service: { getById: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
  let route: { snapshot: { paramMap: ReturnType<typeof convertToParamMap> } };
  let router: { navigate: ReturnType<typeof vi.fn> };
  const data = { id: 7, nombre: 'VIP', descripcion: 'Prueba', colorHex: '#123456',
    orden: 3, activo: true, esPredeterminado: false, esSistema: false, codigo: 'VIP' };

  beforeEach(async () => {
    service = { getById: vi.fn(), update: vi.fn(), create: vi.fn() };
    route = { snapshot: { paramMap: convertToParamMap({}) } };
    router = { navigate: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [TipoClienteFormComponent],
      providers: [FormBuilder, { provide: TipoClienteService, useValue: service },
        { provide: ActivatedRoute, useValue: route }, { provide: Router, useValue: router }]
    }).overrideComponent(TipoClienteFormComponent, { set: { template: '' } }).compileComponents();
  });

  function start(id?: string): void {
    route.snapshot.paramMap = convertToParamMap(id === undefined ? {} : { id });
    fixture = TestBed.createComponent(TipoClienteFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it.each(['', '0', '-1', '1.5', '1e2', '2147483648'])('rejects invalid edit id %s', (id) => {
    start(id);
    component.form.patchValue({ nombre: 'Cambio' });
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toBeTruthy();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('blocks save until the exact requested record has loaded', () => {
    const response = new Subject<{ data: typeof data }>();
    service.getById.mockReturnValue(response);
    start('7');
    component.form.patchValue({ nombre: 'Cambio' });
    component.submit();
    expect(component.loading()).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
    response.next({ data });
    response.complete();
    expect(component.loading()).toBe(false);
    expect(component.form.enabled).toBe(true);
    expect(component.form.value.nombre).toBe('VIP');
    service.update.mockReturnValue(of({}));
    component.submit();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({ nombre: 'VIP', activo: true, esPredeterminado: false }));
  });

  it.each([403, 404, 500])('keeps edit disabled after HTTP %s', (status) => {
    service.getById.mockReturnValue(throwError(() => ({ status })));
    start('7');
    component.form.patchValue({ nombre: 'Cambio' });
    component.submit();
    expect(component.loading()).toBe(false);
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toBeTruthy();
    expect(service.update).not.toHaveBeenCalled();
  });

  it('rejects a mismatched record', () => {
    service.getById.mockReturnValue(of({ data: { ...data, id: 8 } }));
    start('7');
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('preserves protected system toggles', () => {
    service.getById.mockReturnValue(of({ data: { ...data, codigo: 'SIN_CLASIFICAR', esSistema: true } }));
    service.update.mockReturnValue(of({}));
    start('7');
    expect(component.form.get('activo')?.disabled).toBe(true);
    expect(component.form.get('esPredeterminado')?.disabled).toBe(true);
    component.submit();
    expect(service.update).toHaveBeenCalledWith(7, expect.objectContaining({ activo: true, esPredeterminado: false }));
  });

  it('blocks duplicate submission and permits retry after failure', () => {
    const pending = new Subject<unknown>();
    service.create.mockReturnValueOnce(pending).mockReturnValueOnce(of({}));
    start();
    component.form.patchValue({ nombre: 'Nueva' });
    component.submit();
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
    pending.error({ error: { message: 'Error de prueba' } });
    expect(component.saving()).toBe(false);
    expect(component.errorMessage()).toBe('Error de prueba');
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith(['/tipo-clientes']);
  });
});
