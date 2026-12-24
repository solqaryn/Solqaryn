import { TestBed } from '@angular/core/testing';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { signal } from '@angular/core';
import { of, Subject } from 'rxjs';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { MetodoPagoService } from '../../services/metodo-pago.service';
import { MetodoPago } from '../../core/models/metodo-pago.model';
import { MetodosPagoComponent } from './metodos-pago.component';

describe('QA-UI-01 /metodos-pago: contratos de formulario, autoridad y persistencia', () => {
  const base = { empresaId: 1, usuarioId: 1, rolId: 1, rolNombre: 'Administrador QA', esAdministrador: true };
  const actions = ['Ver', 'Crear', 'Editar', 'Activar', 'Desactivar', 'EliminarLogico'];
  let tenant = signal<TenantContextoVerificado | null>(base);
  let grants = signal<Set<string>>(new Set(actions));
  const row = (id = 21, nombre = 'Efectivo QA', codigo = 'EFECTIVO_QA'): MetodoPago => ({
    id, codigo, nombre, tipo: 'Efectivo', activo: true,
    requiereReferencia: false, requiereBanco: false, permiteCambio: true, orden: id - 21, metadata: null
  });
  const service = {
    getAll: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    desactivar: vi.fn(),
    activar: vi.fn(),
    delete: vi.fn(),
    reordenar: vi.fn()
  };
  const confirmar = vi.fn(async () => true);
  const open = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    tenant = signal<TenantContextoVerificado | null>(base);
    grants = signal(new Set(actions));
    service.getAll.mockReturnValue(of({ success: true, data: [row()] }));
    service.create.mockReturnValue(of({ success: true, data: row(25, 'Método QA', 'METODO_QA') }));
    service.update.mockReturnValue(of({ success: true, data: row() }));
    service.desactivar.mockReturnValue(of({ success: true, data: { ...row(), activo: false } }));
    service.activar.mockReturnValue(of({ success: true, data: row() }));
    service.delete.mockReturnValue(of({ success: true, data: {} }));
    service.reordenar.mockReturnValue(of({ success: true, data: {} }));
    confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      providers: [
        FormBuilder,
        { provide: MetodoPagoService, useValue: service },
        { provide: TenantContextService, useValue: { contextoVerificado: () => tenant() } },
        { provide: PermisosRuntimeService, useValue: { puede: (modulo: string, accion: string) => modulo === 'MetodosPago' && grants().has(accion) } },
        { provide: MatSnackBar, useValue: { open } },
        { provide: AppAlertService, useValue: { confirmar } }
      ]
    });
  });
  afterEach(() => TestBed.resetTestingModule());

  function component() {
    const value = TestBed.runInInjectionContext(() => new MetodosPagoComponent());
    value.ngOnInit();
    return value;
  }
  async function draft(c: MetodosPagoComponent, nombre = 'Método QA', codigo = 'METODO_QA') {
    await c.nuevo();
    c.form.controls.codigo.setValue(codigo);
    c.form.controls.nombre.setValue(nombre);
    c.form.controls.tipo.setValue('Efectivo');
  }

  it('aplica el mismo código de 40 posiciones y solo guion bajo admitido por API', async () => {
    const c = component();
    await draft(c, 'Nombre QA', 'CODIGO_QA');
    expect(c.form.controls.codigo.valid).toBe(true);
    c.form.controls.codigo.setValue('CODIGO-CON-GUION');
    expect(c.form.controls.codigo.invalid).toBe(true);
    c.form.controls.codigo.setValue('A'.repeat(41));
    expect(c.form.controls.codigo.invalid).toBe(true);
    c.form.controls.codigo.setValue('A'.repeat(40));
    expect(c.form.controls.codigo.valid).toBe(true);
    c.form.controls.orden.setValue(-1);
    expect(c.form.controls.orden.invalid).toBe(true);
    c.form.controls.orden.setValue(1.5);
    expect(c.form.controls.orden.invalid).toBe(true);
  });

  it('bloquea código inválido y JSON de metadata antes de emitir POST', async () => {
    const c = component();
    await draft(c, 'Método QA', 'NO-VALIDO');
    await c.guardar();
    expect(service.create).not.toHaveBeenCalled();
    c.form.controls.codigo.setValue('VALIDO');
    c.form.controls.metadata.setValue('{no-json');
    await c.guardar();
    expect(service.create).not.toHaveBeenCalled();
    expect(c.metadataError()).toContain('JSON inválido');
  });

  it('acepta únicamente confirmación explícita y respuesta persistida coherente', async () => {
    const c = component();
    await draft(c);
    confirmar.mockResolvedValueOnce(false);
    await c.guardar();
    expect(service.create).not.toHaveBeenCalled();
    expect(c.mostrandoFormulario()).toBe(true);
    await c.guardar();
    expect(service.create).toHaveBeenCalledTimes(1);
    expect(service.create.mock.calls[0][0].codigo).toBe('METODO_QA');
    expect(c.mostrandoFormulario()).toBe(false);
    expect(open).toHaveBeenCalledWith('Método de pago guardado correctamente.', 'Cerrar', expect.any(Object));
  });

  it('rechaza una respuesta HTTP 200 success=false sin afirmar guardado', async () => {
    service.create.mockReturnValue(of({ success: false, data: row(25, 'Método QA', 'METODO_QA') }));
    const c = component();
    await draft(c);
    await c.guardar();
    expect(c.mostrandoFormulario()).toBe(true);
    expect(service.getAll).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalledWith('Método de pago guardado correctamente.', 'Cerrar', expect.any(Object));
  });

  it('rechaza una respuesta success=true cuyo identificador o código no concuerda', async () => {
    service.create.mockReturnValue(of({ success: true, data: row(25, 'Método QA', 'CODIGO_AJENO') }));
    const c = component();
    await draft(c);
    await c.guardar();
    expect(c.mostrandoFormulario()).toBe(true);
    expect(open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar'), 'Cerrar', expect.any(Object));
  });

  it('no publica un resultado de alta si cambia el tenant durante la solicitud', async () => {
    const response = new Subject<unknown>();
    service.create.mockReturnValue(response);
    const c = component();
    await draft(c);
    const task = c.guardar();
    await vi.waitFor(() => expect(service.create).toHaveBeenCalledTimes(1));
    tenant.set({ ...base, empresaId: 2 });
    response.next({ success: true, data: row(25, 'Método QA', 'METODO_QA') });
    response.complete();
    await task;
    expect(service.getAll).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalledWith('Método de pago guardado correctamente.', 'Cerrar', expect.any(Object));
  });

  it('niega crear o editar inmediatamente al revocar permisos del usuario', async () => {
    const c = component();
    expect(c.puedeCrear()).toBe(true);
    grants.set(new Set(['Ver']));
    expect(c.puedeCrear()).toBe(false);
    expect(c.puedeEditar()).toBe(false);
    await c.nuevo();
    expect(c.mostrandoFormulario()).toBe(false);
    grants.set(new Set(actions));
    await draft(c);
    grants.set(new Set(['Ver']));
    await c.guardar();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('no presenta registros de una consulta vieja tras cambiar de empresa', () => {
    const response = new Subject<unknown>();
    service.getAll.mockReturnValue(response);
    const c = component();
    tenant.set({ ...base, empresaId: 2 });
    response.next({ success: true, data: [row()] });
    expect(c.metodos()).toEqual([]);
  });

  it('rechaza filas duplicadas y recupera después de un fallo de transporte', () => {
    service.getAll.mockReturnValueOnce(of({ success: true, data: [row(), row()] }))
      .mockReturnValueOnce(of({ success: true, data: [row()] }));
    const c = component();
    expect(c.errorMessage()).toBeTruthy();
    expect(c.metodos()).toEqual([]);
    c.cargar();
    expect(c.errorMessage()).toBeNull();
    expect(c.metodos()).toHaveLength(1);
  });

  it('no elimina la fila cuando la API rechaza la eliminación', async () => {
    service.delete.mockReturnValue(of({ success: false, data: null }));
    const c = component();
    await c.eliminar(row());
    expect(c.metodos()).toHaveLength(1);
    expect(open).not.toHaveBeenCalledWith('Método de pago eliminado correctamente.', 'Cerrar', expect.any(Object));
  });

  it('revoca un cambio de estado no confirmado por API y restaura lectura del servidor', async () => {
    service.desactivar.mockReturnValue(of({ success: false, data: { ...row(), activo: false } }));
    const c = component();
    const toggle = { source: { checked: false } };
    await c.cambiarEstado(row(), toggle as never);
    expect(toggle.source.checked).toBe(true);
    expect(c.metodos()[0].activo).toBe(true);
    expect(service.getAll).toHaveBeenCalledTimes(2);
  });

  it('no muestra un reordenamiento rechazado como persistido', async () => {
    service.getAll.mockReturnValue(of({ success: true, data: [row(), row(22, 'Transferencia QA', 'TRANSFER_QA')] }));
    service.reordenar.mockReturnValue(of({ success: false, data: null }));
    const c = component();
    await c.mover(0, 1);
    expect(service.reordenar).toHaveBeenCalledTimes(1);
    expect(c.metodos().map(m => m.id)).toEqual([21, 22]);
    expect(open).toHaveBeenCalledWith(expect.stringContaining('No se pudo confirmar el orden'), 'Cerrar', expect.any(Object));
  });

  it('mantiene cancelación y no persiste la edición sin contexto verificado', async () => {
    const c = component();
    await c.editar(c.metodos()[0]);
    tenant.set(null);
    await c.guardar();
    expect(service.update).not.toHaveBeenCalled();
    await c.cancelar();
    expect(c.mostrandoFormulario()).toBe(false);
  });
  it('no abre ni descarta sin confirmación; no emite solicitud de guardado',async()=>{
    const c=component();confirmar.mockResolvedValueOnce(false);await c.nuevo();
    expect(c.mostrandoFormulario()).toBe(false);await draft(c);
    confirmar.mockResolvedValueOnce(false);await c.cancelar();
    expect(c.mostrandoFormulario()).toBe(true);expect(c.form.controls.nombre.value).toBe('Método QA');
    expect(service.create).not.toHaveBeenCalled();expect(service.update).not.toHaveBeenCalled();
    await c.cancelar();expect(c.mostrandoFormulario()).toBe(false);
  });
  it('no abre la edición si cambia el permiso durante el diálogo',async()=>{
    const c=component();let aceptar!:(v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=c.editar(c.metodos()[0]);grants.set(new Set(['Ver']));aceptar(true);await op;
    expect(c.mostrandoFormulario()).toBe(false);expect(service.update).not.toHaveBeenCalled();
  });

});
