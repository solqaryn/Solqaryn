import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { ProveedorService } from '../../services/proveedor.service';
import { ProveedorFormComponent } from './proveedor-form.component';

describe('ProveedorFormComponent edit and submit boundaries', () => {
  let fixture: ComponentFixture<ProveedorFormComponent>;
  let component: ProveedorFormComponent;
  const service = { getById: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };
  const route = { snapshot: { paramMap: convertToParamMap({}) } };
  const proveedor = { id: 7, nombre: 'Proveedor de prueba', telefono: '123', documento: 'D1',
    correo: 'test@example.invalid', direccion: 'Dirección de prueba', activo: false };
  const value = { nombre: proveedor.nombre, telefono: proveedor.telefono, documento: proveedor.documento,
    correo: proveedor.correo, direccion: proveedor.direccion };

  beforeEach(async () => {
    vi.resetAllMocks();
    route.snapshot.paramMap = convertToParamMap({});
    await TestBed.configureTestingModule({
      imports: [ProveedorFormComponent],
      providers: [
        { provide: ProveedorService, useValue: service },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route }
      ]
    }).overrideComponent(ProveedorFormComponent, { set: { template: '' } }).compileComponents();
  });

  function start(id?: string): void {
    route.snapshot.paramMap = convertToParamMap(id === undefined ? {} : { id });
    fixture = TestBed.createComponent(ProveedorFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it.each(['0', '-1', '7.5', '2147483648', 'NaN'])('rejects malformed ID %s without any read or write', id => {
    start(id);
    component.form.patchValue({ nombre: 'Intento' });
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toBeTruthy();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  it.each([403, 404, 500])('blocks mutation after read error %s', status => {
    service.getById.mockReturnValue(throwError(() => ({ status })));
    start('7');
    component.form.patchValue({ nombre: 'Intento' });
    component.submit();
    expect(component.loading()).toBe(false);
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toBeTruthy();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('rejects a mismatched response ID', () => {
    service.getById.mockReturnValue(of({ data: { ...proveedor, id: 8 } }));
    start('7');
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('waits for the exact record and submits once without changing activation', () => {
    const read = new Subject<{ data: typeof proveedor }>();
    const write = new Subject<unknown>();
    service.getById.mockReturnValue(read);
    service.update.mockReturnValue(write);
    start('7');
    component.form.patchValue({ nombre: 'Prematuro' });
    component.submit();
    expect(component.loading()).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
    read.next({ data: proveedor });
    read.complete();
    expect(component.loading()).toBe(false);
    expect(component.form.enabled).toBe(true);
    expect(component.form.value).toEqual(value);
    component.submit();
    component.submit();
    expect(service.update).toHaveBeenCalledTimes(1);
    expect(service.update).toHaveBeenCalledWith(7, value);
    write.next({});
    write.complete();
    expect(router.navigate).toHaveBeenCalledWith(['/proveedores']);
  });

  it('prevents duplicate creates and permits retry after a failed save', () => {
    const write = new Subject<unknown>();
    service.create.mockReturnValue(write);
    start();
    component.form.patchValue({ nombre: 'Nuevo proveedor' });
    component.submit();
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
    write.error({ error: { message: 'No guardado' } });
    expect(component.saving()).toBe(false);
    expect(component.errorMessage()).toBe('No guardado');
    service.create.mockReturnValue(of({}));
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith(['/proveedores']);
  });
});
