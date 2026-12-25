import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CentroCosto, TipoCentroCosto } from '../../core/models/centro-costo.model';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CentroCostoService } from '../../services/centro-costo.service';
import { CentrosCostoComponent } from './centros-costo.component';

describe('N4.11.E CentrosCostoComponent deterministic states', () => {
  const service = {
    buscar: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    cambiarEstado: vi.fn(),
    delete: vi.fn()
  };
  const snack = { open: vi.fn() };
  const alerts = { confirmar: vi.fn() };
  const item: CentroCosto = { id: 7, codigo: 'CC-07', nombre: 'Operaciones', tipo: TipoCentroCosto.Departamento, activo: true, eliminado: false, fechaCreacion: '', fechaActualizacion: '' };
  const permisosRuntime = { puede: vi.fn(() => true) };

  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  beforeEach(() => {
    vi.clearAllMocks();
    alerts.confirmar.mockResolvedValue(true);
    contexto.set(inicial);
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
        { provide: CentroCostoService, useValue: service },
        { provide: MatSnackBar, useValue: snack },
        { provide: PermisosRuntimeService, useValue: permisosRuntime },
        { provide: AppAlertService, useValue: alerts }
      ]
    });
  });

  function createComponent(): CentrosCostoComponent {
    return TestBed.runInInjectionContext(() => new CentrosCostoComponent());
  }

  it('settles loading into the empty state after an empty response', () => {
    service.buscar.mockReturnValue(of({ success: true, message: '', errors: [], data: { items: [], total: 0, pagina: 1, tamanoPagina: 20 } }));
    const component = createComponent();

    component.ngOnInit();

    expect(component.loading()).toBe(false);
    expect(component.errorCarga()).toBe('');
    expect(component.items()).toEqual([]);
  });

  it('settles loading into a safe error state when the request fails', () => {
    service.buscar.mockReturnValue(throwError(() => new Error('network')));
    const component = createComponent();

    component.cargar();

    expect(component.loading()).toBe(false);
    expect(component.items()).toEqual([]);
    expect(component.errorCarga()).toBe('No se pudieron cargar los centros de costo.');
  });

  it('rechaza identificadores de sucursal negativos, cero o fraccionarios', async () => {
    const component = createComponent();
    component.puedeCrear.set(true);
    await component.nuevo();
    for (const id of [-1, 0, 1.5]) {
      component.form.patchValue({ codigo: 'CC-01', nombre: 'Centro principal', tipo: TipoCentroCosto.Sucursal, sucursalId: id });
      await component.guardar();
      expect(service.create).not.toHaveBeenCalled();
      expect(component.mostrandoFormulario()).toBe(true);
    }
  });

  it('mantiene estado confirmado ante rechazo y bloquea cambios simultáneos', async () => {
    const response = new Subject<{ success: boolean; data: CentroCosto; message: string; errors: string[] }>();
    service.cambiarEstado.mockReturnValue(response);
    const component = createComponent();
    component.puedeDesactivar.set(true);
    component.items.set([item]);
    await component.cambiarEstado(item);
    await component.cambiarEstado(item);
    expect(service.cambiarEstado).toHaveBeenCalledTimes(1);
    response.next({ success: false, data: item, message: 'Estado rechazado.', errors: [] });
    response.complete();
    expect(component.items()).toEqual([item]);
    expect(component.accionEnCurso()).toBeNull();
    expect(service.buscar).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Estado rechazado.', 'Cerrar', { duration: 3000 });
  });

  it('cancelar o rechazar eliminación conserva el registro y no recarga', async () => {
    const component = createComponent();
    component.puedeEliminar.set(true);
    component.items.set([item]);
    alerts.confirmar.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    service.delete.mockReturnValue(of({ success: false, data: {}, message: 'Eliminación rechazada.', errors: [] }));
    await component.eliminar(item);
    expect(service.delete).not.toHaveBeenCalled();
    expect(component.accionEnCurso()).toBeNull();
    await component.eliminar(item);
    expect(service.delete).toHaveBeenCalledTimes(1);
    expect(component.items()).toEqual([item]);
    expect(component.accionEnCurso()).toBeNull();
    expect(service.buscar).not.toHaveBeenCalled();
    expect(snack.open).toHaveBeenCalledWith('Eliminación rechazada.', 'Cerrar', { duration: 3000 });
  });

  it('rejects Sucursal submissions without a sucursalId before calling the API', async () => {
    const component = createComponent();
    component.puedeCrear.set(true);
    await component.nuevo();
    component.form.patchValue({
      codigo: 'CC-01',
      nombre: 'Centro principal',
      tipo: TipoCentroCosto.Sucursal,
      sucursalId: null
    });

    await component.guardar();

    expect(component.errorFormulario()).toBe('Indica la sucursal para crear o editar un centro de tipo Sucursal.');
    expect(service.create).not.toHaveBeenCalled();
    expect(service.update).not.toHaveBeenCalled();
  });
  it('bloquea cancelar y otras operaciones durante el guardado', async () => {
    const component = createComponent();
    component.puedeCrear.set(true);
    component.puedeEliminar.set(true);
    component.puedeDesactivar.set(true);
    component.items.set([item]);
    await component.nuevo();
    component.form.patchValue({ codigo: 'CC-08', nombre: 'Proyecto', tipo: TipoCentroCosto.Proyecto });
    const pending = new Subject<{ success: boolean; data: CentroCosto | null; message: string; errors: string[] }>();
    service.create.mockReturnValue(pending);
    await component.guardar();
    expect(component.saving()).toBe(true);
    await component.cancelar();
    await component.cambiarEstado(item);
    await component.eliminar(item);
    expect(component.mostrandoFormulario()).toBe(true);
    expect(service.cambiarEstado).not.toHaveBeenCalled();
    expect(service.delete).not.toHaveBeenCalled();
    pending.next({ success: true, data: item, message: '', errors: [] });
    pending.complete();
    expect(component.saving()).toBe(false);
    expect(component.mostrandoFormulario()).toBe(true);
    expect(component.errorFormulario()).toContain('verificar');
  });
  it('rechaza identificadores duplicados en el listado', () => {
    const component = createComponent();
    service.buscar.mockReturnValue(of({ success: true, message: '', errors: [], data: { items: [item, item], total: 2, pagina: 1, tamanoPagina: 20 } }));
    component.cargar();
    expect(component.items()).toEqual([]);
    expect(component.errorCarga()).toBeTruthy();
  });
  it('recupera una página desaparecida y conserva el filtro', () => {
    const component = createComponent();
    component.termino.set('Operaciones');
    component.filtroAplicado = 'Operaciones';
    component.page = 2;
    service.buscar.mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { items: [], total: 1, pagina: 2, tamanoPagina: 20 } }))
      .mockReturnValueOnce(of({ success: true, message: '', errors: [], data: { items: [item], total: 1, pagina: 1, tamanoPagina: 20 } }));
    component.cargar();
    expect(component.page).toBe(1);
    expect(component.items()).toEqual([item]);
    expect(service.buscar).toHaveBeenLastCalledWith({ termino: 'Operaciones', pagina: 1, tamanoPagina: 20 });
  });
  it('no elimina tras cambiar la empresa durante la confirmación', async () => {
    const component = createComponent();
    component.puedeEliminar.set(true);
    component.items.set([item]);
    alerts.confirmar.mockImplementationOnce(async () => { contexto.set({ ...inicial, empresaId: 2 }); return true; });
    await component.eliminar(item);
    expect(service.delete).not.toHaveBeenCalled();
    expect(component.contextoVigente()).toBe(false);
  });

  it('abre edición y alta directamente; protege guardar y descartar', async () => {
    const c=createComponent();c.puedeCrear.set(true);c.puedeEditar.set(true);c.items.set([item]);
    await c.editar(item);expect(c.mostrandoFormulario()).toBe(true);expect(alerts.confirmar).not.toHaveBeenCalled();
    await c.cancelar();expect(c.mostrandoFormulario()).toBe(false);expect(alerts.confirmar).not.toHaveBeenCalled();
    await c.nuevo();c.form.patchValue({codigo:'CC-08',nombre:'Centro QA',tipo:TipoCentroCosto.Proyecto});
    alerts.confirmar.mockResolvedValueOnce(false);await c.guardar();expect(service.create).not.toHaveBeenCalled();
    alerts.confirmar.mockResolvedValueOnce(false);await c.cancelar();
    expect(c.form.controls.nombre.value).toBe('Centro QA');expect(c.mostrandoFormulario()).toBe(true);
    await c.cancelar();expect(c.mostrandoFormulario()).toBe(false);
    expect(service.update).not.toHaveBeenCalled();
  });
  it('no cambia estado al rechazar ni cuando cambia el contexto en el modal',async()=>{
    const c=createComponent();c.puedeDesactivar.set(true);
    c.items.set([item]);alerts.confirmar.mockResolvedValueOnce(false);await c.cambiarEstado(item);expect(service.cambiarEstado).not.toHaveBeenCalled();
    alerts.confirmar.mockImplementationOnce(async()=>{contexto.set({...inicial,empresaId:2});return true;});
    await c.cambiarEstado(item);expect(service.cambiarEstado).not.toHaveBeenCalled();
  });
});
