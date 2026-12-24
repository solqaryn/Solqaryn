import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { of, Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { CuentaContableService } from '../../core/services/cuenta-contable.service';
import { CuentaContable, TipoCuentaContable } from '../../core/models/cuenta-contable.model';
import { PlanCuentasComponent } from './plan-cuentas.component';

describe('Plan de cuentas: integridad y contexto vigente', () => {
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const cuenta: CuentaContable = { id: 1, codigo: '100', nombre: 'Activo', descripcion: null, tipo: TipoCuentaContable.Activo, cuentaPadreId: null, aceptaMovimientos: false, activa: true, esRaiz: true, subcuentas: [] };
  const respuesta = <T>(data: T) => ({ success: true, message: '', errors: [], data });
  const servicio = { getAll: vi.fn(), create: vi.fn(), update: vi.fn() };
  let component: PlanCuentasComponent;
  const confirmar=vi.fn(async () => true);
  beforeEach(() => {
    vi.clearAllMocks();
    confirmar.mockResolvedValue(true);
    contexto.set(inicial);
    servicio.getAll.mockReturnValue(of(respuesta([cuenta])));
    TestBed.configureTestingModule({ providers: [FormBuilder, { provide: CuentaContableService, useValue: servicio },
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: AppAlertService, useValue: { confirmar } }, { provide: PermisosRuntimeService, useValue: { puede: () => true } }] });
    component = TestBed.runInInjectionContext(() => new PlanCuentasComponent());
    component.ngOnInit();
  });
  it('oculta las cuentas y rechaza una respuesta de la empresa anterior', async () => {
    const pendiente = new Subject<ReturnType<typeof respuesta<CuentaContable[]>>>();
    servicio.getAll.mockReturnValueOnce(pendiente);
    component.cargar();
    contexto.set({ ...inicial, empresaId: 2 });
    pendiente.next(respuesta([cuenta]));
    expect(component.accounts()).toEqual([]);
    expect(component.puedeCrear()).toBe(false);
    await component.nuevo();
    expect(component.mostrarFormulario()).toBe(false);
    component.ngOnDestroy();
  });
  it('rechaza un padre que no existe y nombres vacíos antes de guardar', async () => {
    await component.nuevo();
    component.form.patchValue({ codigo: '200', nombre: '  ', cuentaPadreId: null });
    await component.guardar();
    expect(servicio.create).not.toHaveBeenCalled();
    component.form.patchValue({ nombre: 'Cuenta', cuentaPadreId: 99 });
    await component.guardar();
    expect(servicio.create).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('cuenta padre');
  });
  it('rechaza una jerarquía cuyo hijo declara otro padre o tipo', () => {
    servicio.getAll.mockReturnValueOnce(of(respuesta([{ ...cuenta, subcuentas: [{ ...cuenta, id: 2, cuentaPadreId: 9, tipo: TipoCuentaContable.Pasivo }] }])));
    component.cargar();
    expect(component.rows()).toEqual([]);
    expect(component.errorConsulta()).toBeTruthy();
  });

  it('confirma apertura y permite rechazar descarte y guardado sin escritura', async () => {
    confirmar.mockResolvedValueOnce(false);
    await component.nuevo();expect(component.mostrarFormulario()).toBe(false);
    await component.nuevo();component.form.patchValue({codigo:'200',nombre:'Cuenta QA'});
    confirmar.mockResolvedValueOnce(false);
    await component.guardar();expect(servicio.create).not.toHaveBeenCalled();
    confirmar.mockResolvedValueOnce(false);
    await component.cancelar();expect(component.form.controls.nombre.value).toBe('Cuenta QA');
    expect(component.mostrarFormulario()).toBe(true);
    await component.cancelar();expect(component.mostrarFormulario()).toBe(false);
    expect(servicio.create).not.toHaveBeenCalled();
  });
  it('rechaza autorización de guardado tras cambiar de empresa', async () => {
    await component.nuevo();component.form.patchValue({codigo:'200',nombre:'Cuenta QA'});
    let aceptar!: (v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=component.guardar();contexto.set({...inicial,empresaId:2});aceptar(true);await pendiente;
    expect(servicio.create).not.toHaveBeenCalled();
  });
});
