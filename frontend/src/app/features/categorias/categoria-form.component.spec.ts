import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { CategoriaService } from '../../services/categoria.service';
import { CategoriaFormComponent } from './categoria-form.component';

describe('CategoriaFormComponent edit and submit boundaries', () => {
  let fixture: ComponentFixture<CategoriaFormComponent>;
  let component: CategoriaFormComponent;
  const service = { getById: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };
  const route = { snapshot: { paramMap: convertToParamMap({}) } };
  const category = { id: 7, nombre: 'Categoría', descripcion: null };

  beforeEach(async () => {
    vi.resetAllMocks();
    route.snapshot.paramMap = convertToParamMap({});
    await TestBed.configureTestingModule({
      imports: [CategoriaFormComponent],
      providers: [
        { provide: CategoriaService, useValue: service },
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: route }
      ]
    }).overrideComponent(CategoriaFormComponent, { set: { template: '' } }).compileComponents();
  });

  function start(id?: string): void {
    route.snapshot.paramMap = convertToParamMap(id === undefined ? {} : { id });
    fixture = TestBed.createComponent(CategoriaFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('blocks malformed edit IDs without reading or writing', () => {
    start('0');
    component.form.patchValue({ nombre: 'Intento' });
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(component.errorMessage()).toBeTruthy();
    expect(service.getById).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  it.each([403, 404])('blocks writes after edit read returns %s', (status) => {
    service.getById.mockReturnValue(throwError(() => ({ status })));
    start('7');
    component.form.patchValue({ nombre: 'Intento' });
    component.submit();
    expect(component.loading()).toBe(false);
    expect(component.errorMessage()).toBeTruthy();
    expect(component.form.disabled).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('rejects an unexpected record ID', () => {
    service.getById.mockReturnValue(of({ data: { ...category, id: 8 } }));
    start('7');
    component.submit();
    expect(component.form.disabled).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
  });

  it('waits for the requested record and then sends one edit without a status mutation', () => {
    const read = new Subject<{ data: typeof category }>();
    const write = new Subject<unknown>();
    service.getById.mockReturnValue(read);
    service.update.mockReturnValue(write);
    start('7');
    component.form.patchValue({ nombre: 'Prematuro' });
    component.submit();
    expect(component.loading()).toBe(true);
    expect(service.update).not.toHaveBeenCalled();
    read.next({ data: category });
    read.complete();
    expect(component.loading()).toBe(false);
    expect(component.form.enabled).toBe(true);
    expect(component.form.value.nombre).toBe('Categoría');
    component.submit();
    component.submit();
    expect(service.update).toHaveBeenCalledTimes(1);
    expect(service.update).toHaveBeenCalledWith(7, { nombre: 'Categoría', descripcion: undefined });
    write.next({});
    write.complete();
    expect(router.navigate).toHaveBeenCalledWith(['/categorias']);
  });

  it('prevents duplicate creates and permits a deliberate retry after failure', () => {
    const write = new Subject<unknown>();
    service.create.mockReturnValue(write);
    start();
    component.form.patchValue({ nombre: 'Nueva' });
    component.submit();
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
    write.error({ error: { message: 'No guardada' } });
    expect(component.saving()).toBe(false);
    expect(component.errorMessage()).toBe('No guardada');
    service.create.mockReturnValue(of({}));
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(2);
    expect(router.navigate).toHaveBeenCalledWith(['/categorias']);
  });
});
