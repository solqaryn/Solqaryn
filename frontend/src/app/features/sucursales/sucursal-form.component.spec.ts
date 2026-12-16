import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { HttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { convertToParamMap, ActivatedRoute, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SucursalService } from '../../services/sucursal.service';
import { SucursalFormComponent } from './sucursal-form.component';

describe('SucursalFormComponent tenant ownership', () => {
  let fixture: ComponentFixture<SucursalFormComponent>;
  let component: SucursalFormComponent;
  const tenant = Object.freeze({ empresaId: 7 });
  const route = { snapshot: { paramMap: convertToParamMap({}) } };
  const rol = { puede: (m: string, a: string) => m === 'Sucursales' && ['Crear', 'Editar'].includes(a) };
  const alerts = { confirmar: vi.fn(async () => true) };
  const sucursalService = {
    getById: vi.fn(),
    create: vi.fn(),
    update: vi.fn()
  };
  const router = {
    navigate: vi.fn()
  };
  const http = {
    get: vi.fn(() => of({ success: true, data: [{ id: 7, nombre: 'Empresa Siete', activa: true }] }))
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    route.snapshot.paramMap = convertToParamMap({});

    await TestBed.configureTestingModule({
      imports: [SucursalFormComponent],
      providers: [
        { provide: SucursalService, useValue: sucursalService },
        { provide: HttpClient, useValue: http },
        { provide: Router, useValue: router },
        { provide: TenantContextService, useValue: { contextoVerificado: () => tenant, empresaIdVerificada: () => tenant.empresaId } },
        { provide: PermisosRuntimeService, useValue: rol },
        { provide: AppAlertService, useValue: alerts },
        { provide: ActivatedRoute, useValue: route }
      ]
    })
      .overrideComponent(SucursalFormComponent, { set: { template: '' } })
      .compileComponents();

    fixture = TestBed.createComponent(SucursalFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the Empresa catalog used by the owner selector', () => {
    expect(http.get).toHaveBeenCalledWith(`${environment.apiUrl}/empresas`);
    expect(component.empresas()).toEqual([{ id: 7, nombre: 'Empresa Siete', activa: true }]);
    expect(component.empresasLoading()).toBe(false);
  });

  it('requires an explicit EmpresaId greater than zero', () => {
    const empresaId = component.form.controls.empresaId;

    expect(empresaId.hasError('required')).toBe(true);

    empresaId.setValue(0);
    expect(empresaId.hasError('min')).toBe(true);

    empresaId.setValue(7);
    expect(empresaId.valid).toBe(true);
  });

  it('keeps Empresa ownership fail-closed when catalog loading fails before edit data arrives', async () => {
    fixture.destroy();
    route.snapshot.paramMap = convertToParamMap({ id: '1' });
    http.get.mockReturnValueOnce(throwError(() => new Error('catalog unavailable')));
    const detail = new Subject<unknown>();
    sucursalService.getById.mockReturnValueOnce(detail);
    fixture = TestBed.createComponent(SucursalFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    detail.next({
      success: true,
      data: { id: 1, empresaId: 7, codigo: 'TGU-01', nombre: 'Tegucigalpa', zonaHoraria: 'America/Tegucigalpa' }
    });
    detail.complete();

    expect(component.empresasError()).toBe('No se pudieron cargar las empresas. Reintenta antes de guardar.');
    expect(component.form.controls.empresaId.disabled).toBe(true);
    await component.submit();

    expect(sucursalService.create).not.toHaveBeenCalled();
    expect(sucursalService.update).not.toHaveBeenCalled();
  });

  it('does not write a sucursal without tenant ownership', async () => {
    component.form.patchValue({
      empresaId: null,
      codigo: 'TGU-01',
      nombre: 'Tegucigalpa',
      zonaHoraria: 'America/Tegucigalpa'
    });

    await component.submit();

    expect(sucursalService.create).not.toHaveBeenCalled();
    expect(sucursalService.update).not.toHaveBeenCalled();
  });

  it('sends the explicit EmpresaId in the create contract', async () => {
    sucursalService.create.mockReturnValue(of({ success: true, data: { id: 1, empresaId: 7 } }));
    component.form.patchValue({
      empresaId: 7,
      codigo: 'TGU-01',
      nombre: 'Tegucigalpa',
      direccion: '',
      telefono: '',
      correo: '',
      zonaHoraria: 'America/Tegucigalpa'
    });

    await component.submit();

    expect(sucursalService.create).toHaveBeenCalledWith(expect.objectContaining({ empresaId: 7 }));
    expect(router.navigate).toHaveBeenCalledWith(['/sucursales']);
  });
});
