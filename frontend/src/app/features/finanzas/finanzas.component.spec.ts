import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { of, Subject, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FinanzasComponent } from './finanzas.component';
import { FinanzasSolicitud } from './finanzas-solicitud';
import { FinanzasService } from '../../services/finanzas.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { FinanzasResumen, MovimientoFinanciero, RevisionFinanciera } from '../../core/models/finanzas.model';

const ok = <T>(data: T): ApiResponse<T> => ({success: true, data, message: '', errors: []});
const row: MovimientoFinanciero = {
  id: 1, fecha: '2026-12-10T00:00:00Z', tipo: 'Egreso', categoria: 'GastoOperativo',
  concepto: 'Pago QA', monto: 10, estado: 'Pagado', esAutomatico: false, moduloOrigen: 'Manual',
  metodoPago: 'Efectivo', metodoPagoCodigo: 'EFECTIVO'
};
const summary: FinanzasResumen = {
  solicitudesPersistentes: true,
  ingresosTotales: 0, egresosTotales: 10, gastosOperativos: 10, utilidadBruta: 0, margenUtilidadBruta: 0,
  utilidadNeta: -10, valorInventarioCosto: 0, valorInventarioCostoMercaderia: 0, valorInventarioCostoInsumosAdministrativos: 0,
  valorPotencialVenta: 0, valorPotencialVentaMercaderia: 0, utilidadInventarioPotencial: 0, margenInventarioPotencial: 0,
  cuentasPorCobrar: 0, cuentasPorPagar: 0, balanceOperativo: -10, ventasDelMes: 0, comprasDelMes: 0, ingresosDelMes: 0
};
const tenant = (empresaId: number): TenantContextoVerificado => ({empresaId, usuarioId: 9, rolId: 1, rolNombre: 'Administrador', esAdministrador: true});
describe('Finanzas: contexto vigente y confirmación por lectura', () => {
  let c: FinanzasComponent;
  const ctx = signal<TenantContextoVerificado | null>(null);
  const create = signal(true);
  const read = signal(true);
  const admin = signal(true);
  const service = {getResumen: vi.fn(), getMovimientos: vi.fn(), getRevisiones: vi.fn(),
    registrarManual: vi.fn(), anularMovimiento: vi.fn(), registrarRevision: vi.fn()};
  const dialog = {open: vi.fn()};
  const confirmar=vi.fn(async()=>true);
  beforeEach(() => {
    vi.resetAllMocks();
    confirmar.mockResolvedValue(true);
    sessionStorage.clear();
    ctx.set(tenant(1)); create.set(true); read.set(true); admin.set(true);
    service.getResumen.mockReturnValue(of(ok(summary)));
    service.getMovimientos.mockReturnValue(of(ok([row])));
    service.getRevisiones.mockReturnValue(of(ok([])));
    dialog.open.mockReturnValue({afterClosed: () => of('Motivo QA')});
    const permissions = {esAdministrador: admin, puede: (_: string, action: string) => action === 'Ver' ? read() : create()};
    const navigation = {restore: () => ({search: '', filtroTipo: 'todos', sortBy: 'fecha', sortDirection: 'desc'}), persist: vi.fn(), clear: vi.fn()};
    TestBed.configureTestingModule({providers: [
      {provide: FinanzasService, useValue: service}, {provide: PermisosRuntimeService, useValue: permissions},
      {provide: TenantContextService, useValue: {contextoVerificado: ctx}},
      {provide: ActivatedRoute, useValue: {}}, {provide: MatDialog, useValue: dialog},
      {provide: ListNavigationStateService, useValue: navigation},{provide:AppAlertService,useValue:{confirmar}}
    ]});
    c = TestBed.runInInjectionContext(() => new FinanzasComponent(service as unknown as FinanzasService,
      dialog as unknown as MatDialog, {} as ActivatedRoute, navigation as unknown as ListNavigationStateService));
    c.ngOnInit();
  });

  it('rechaza filas duplicadas y recupera una consulta coherente', () => {
    expect(c.datosVigentes()).toBe(true);
    service.getMovimientos.mockReturnValueOnce(of(ok([row, row])));
    c.cargarTodo();
    expect(c.datosVigentes()).toBe(false);
    expect(c.movimientos()).toEqual([]);
    expect(c.error()).toBeTruthy();
    c.cargarTodo();
    expect(c.datosVigentes()).toBe(true);
  });

  it('revoca permisos al instante y no muta con una concesión anterior', async () => {
    c.movimientoForm.patchValue({concepto: 'Pago QA', monto: 10});
    create.set(false);
    expect(c.puedeCrearMovimiento()).toBe(false);
    await c.registrarMovimiento();
    c.anularMovimiento(row);
    expect(service.registrarManual).not.toHaveBeenCalled();
    expect(dialog.open).not.toHaveBeenCalled();
  });

  it('oculta información de otra empresa e ignora su respuesta tardía', () => {
    const pending = new Subject<ApiResponse<MovimientoFinanciero[]>>();
    service.getMovimientos.mockReturnValueOnce(pending);
    c.cargarTodo();
    ctx.set(tenant(2));
    pending.next(ok([row])); pending.complete();
    expect(c.datosVigentes()).toBe(false);
    expect(c.movimientos()).toEqual([]);
  });

  it('no cierra un alta sin confirmación de lectura independiente', async () => {
    c.mostrarFormMovimiento.set(true);
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    service.registrarManual.mockReturnValue(of(ok({...row, id: 2})));
    await c.registrarMovimiento();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
    expect(c.mostrarFormMovimiento()).toBe(true);
    expect(c.error()).toBeTruthy();
    expect(c.datosVigentes()).toBe(false);
    await c.registrarMovimiento();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
  });


  it('recupera el movimiento aceptado mediante consulta sin enviar un segundo POST', async () => {
    c.mostrarFormMovimiento.set(true);
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    const ack = {...row, id: 12};
    service.registrarManual.mockReturnValue(of(ok(ack)));
    await c.registrarMovimiento();
    expect(c.confirmacionMovimientoPendiente()).toBe(true);
    c.cargarTodo();
    expect(c.datosVigentes()).toBe(true);
    expect(c.confirmacionMovimientoPendiente()).toBe(true);
    await c.registrarMovimiento();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
    service.getMovimientos.mockReturnValue(of(ok([row, {...ack, metodoPagoCodigo: 'OTRO'}])));
    c.cargarTodo();
    expect(c.confirmacionMovimientoPendiente()).toBe(true);
    service.getMovimientos.mockReturnValue(of(ok([row, ack])));
    c.cargarTodo();
    expect(c.confirmacionMovimientoPendiente()).toBe(false);
    expect(c.mostrarFormMovimiento()).toBe(false);
    expect(c.error()).toBeNull();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
  });

  it('recupera la revisión aceptada sin repetir POST y conserva el control de identidad', async () => {
    c.mostrarFormRevision.set(true);
    c.revisionForm.patchValue({fechaDesde: '2026-12-01', fechaHasta: '2026-12-10', estadoRevision: 'Revisado'});
    const ack: RevisionFinanciera = {id: 12, fechaDesde: '2026-12-01T00:00:00',
      fechaHasta: '2026-12-10T00:00:00', fechaRevision: '2026-12-10T12:00:00Z',
      estadoRevision: 'Revisado', revisadoPorNombreUsuario: 'Administrador'};
    service.registrarRevision.mockReturnValue(of(ok(ack)));
    await c.registrarRevision();
    expect(c.confirmacionRevisionPendiente()).toBe(true);
    c.cargarTodo();
    await c.registrarRevision();
    expect(service.registrarRevision).toHaveBeenCalledTimes(1);
    service.getRevisiones.mockReturnValue(of(ok([{...ack, observaciones: 'Otra revisión'}])));
    c.cargarTodo();
    expect(c.confirmacionRevisionPendiente()).toBe(true);
    service.getRevisiones.mockReturnValue(of(ok([ack])));
    c.cargarTodo();
    expect(c.confirmacionRevisionPendiente()).toBe(false);
    expect(c.mostrarFormRevision()).toBe(false);
    expect(c.error()).toBeNull();
    expect(service.registrarRevision).toHaveBeenCalledTimes(1);
  });

  it('no aplica el acuse de una empresa en el contexto de otra', async () => {
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    service.registrarManual.mockReturnValue(of(ok({...row, id: 12})));
    await c.registrarMovimiento();
    expect(c.confirmacionMovimientoPendiente()).toBe(true);
    ctx.set(tenant(2));
    expect(c.confirmacionMovimientoPendiente()).toBe(false);
    c.cargarTodo();
    expect(c.datosVigentes()).toBe(true);
    expect(c.error()).toBeNull();
  });

  it('no envia altas contra un backend anterior sin confirmacion de solicitudes persistentes', async () => {
    service.getResumen.mockReturnValue(of(ok({...summary, solicitudesPersistentes: undefined})));
    c.cargarTodo();
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    await c.registrarMovimiento();
    expect(service.registrarManual).not.toHaveBeenCalled();
    expect(c.error()).toContain('solicitudes persistentes');
    c.revisionForm.patchValue({fechaDesde:'2026-12-01',fechaHasta:'2026-12-10',estadoRevision:'Revisado'});
    await c.registrarRevision();
    expect(service.registrarRevision).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('solqaryn_finanzas_solicitud:1:9:movimiento')).toBeNull();
  });

  it('conserva la clave después de perder el acuse y sólo la cierra tras lectura verificada', async () => {
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    service.registrarManual.mockReturnValueOnce(throwError(() => ({status:503})));
    await c.registrarMovimiento();
    const clave = service.registrarManual.mock.calls[0][1];
    expect(clave).toMatch(/^[0-9a-f-]{36}$/i);
    expect(FinanzasSolicitud.obtener(tenant(1), 'movimiento')).toBe(clave);
    c.cargarTodo();
    const ack = {...row, id: 19};
    service.registrarManual.mockReturnValue(of(ok(ack)));
    service.getMovimientos.mockReturnValue(of(ok([row, ack])));
    await c.registrarMovimiento();
    expect(service.registrarManual.mock.calls[1][1]).toBe(clave);
    expect(sessionStorage.getItem('solqaryn_finanzas_solicitud:1:9:movimiento')).toBeNull();
    expect(FinanzasSolicitud.obtener(tenant(1), 'movimiento')).not.toBe(clave);
  });

  it('aísla la clave persistida por actor, empresa y operación', () => {
    const clave = FinanzasSolicitud.obtener(tenant(1), 'revision');
    expect(FinanzasSolicitud.obtener({...tenant(1)}, 'revision')).toBe(clave);
    expect(FinanzasSolicitud.obtener(tenant(2), 'revision')).not.toBe(clave);
    expect(FinanzasSolicitud.obtener({...tenant(1), usuarioId:10}, 'revision')).not.toBe(clave);
    expect(FinanzasSolicitud.obtener(tenant(1), 'movimiento')).not.toBe(clave);
  });

  it('confirma el alta y sólo entonces cierra el formulario', async () => {
    c.mostrarFormMovimiento.set(true);
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    const saved = {...row, id: 2};
    service.registrarManual.mockReturnValue(of(ok(saved)));
    service.getMovimientos.mockReturnValue(of(ok([row, saved])));
    await c.registrarMovimiento();
    expect(c.mostrarFormMovimiento()).toBe(false);
    expect(c.error()).toBeNull();
    expect(c.movimientos()).toHaveLength(2);
  });

  it('no envía un monto que perdería precisión', async () => {
    c.movimientoForm.patchValue({concepto: 'Pago QA', monto: 1.001});
    await c.registrarMovimiento();
    expect(service.registrarManual).not.toHaveBeenCalled();
    expect(c.error()).toBeTruthy();
  });

  it('conserva bloqueo de doble operación y confirma motivo de anulación', () => {
    const pending = new Subject<ApiResponse<MovimientoFinanciero>>();
    service.anularMovimiento.mockReturnValue(pending);
    c.anularMovimiento(row);
    c.anularMovimiento(row);
    expect(service.anularMovimiento).toHaveBeenCalledTimes(1);
    const saved: MovimientoFinanciero = {...row, estado: 'Anulado', motivoAnulacion: 'Motivo QA',
      fechaAnulacion: '2026-12-10T12:00:00Z'};
    service.getMovimientos.mockReturnValue(of(ok([saved])));
    pending.next(ok(saved)); pending.complete();
    expect(c.movimientos()[0].estado).toBe('Anulado');
    expect(c.operacionPendiente()).toBe(false);
  });

  it('verifica revisión persistida con precisión del proveedor y no acepta un acuse ajeno', async () => {
    c.mostrarFormRevision.set(true);
    c.revisionForm.patchValue({fechaDesde: '2026-12-01', fechaHasta: '2026-12-10', estadoRevision: 'Revisado'});
    const ack: RevisionFinanciera = {id: 7, fechaDesde: '2026-12-01T00:00:00',
      fechaHasta: '2026-12-10T00:00:00', fechaRevision: '2026-12-10T12:00:00.1234567Z',
      estadoRevision: 'Revisado', revisadoPorNombreUsuario: 'Administrador'};
    service.registrarRevision.mockReturnValue(of(ok(ack)));
    service.getRevisiones.mockReturnValue(of(ok([{...ack, fechaRevision: '2026-12-10T12:00:00.123456'}])));
    await c.registrarRevision();
    expect(c.mostrarFormRevision()).toBe(false);
    expect(c.error()).toBeNull();
    c.mostrarFormRevision.set(true);
    c.revisionForm.patchValue({fechaDesde: '2026-12-01', fechaHasta: '2026-12-10', estadoRevision: 'Revisado'});
    service.registrarRevision.mockReturnValue(of(ok({...ack, id: 8})));
    await c.registrarRevision();
    expect(c.mostrarFormRevision()).toBe(true);
    expect(c.datosVigentes()).toBe(false);
  });

  it('no vuelve a enviar una anulación si se revocó el permiso dentro del diálogo', () => {
    const modal = new Subject<string>();
    dialog.open.mockReturnValue({afterClosed: () => modal});
    c.anularMovimiento(row);
    create.set(false);
    modal.next('Motivo QA'); modal.complete();
    expect(service.anularMovimiento).not.toHaveBeenCalled();
    expect(c.operacionPendiente()).toBe(false);
  });

  it('exige una consulta nueva si el permiso desaparece después de enviar el alta', async () => {
    const pending = new Subject<ApiResponse<MovimientoFinanciero>>();
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    service.registrarManual.mockReturnValue(pending);
    await c.registrarMovimiento();
    create.set(false);
    pending.next(ok({...row, id: 3})); pending.complete();
    expect(c.datosVigentes()).toBe(false);
    expect(c.operacionPendiente()).toBe(false);
    create.set(true);
    await c.registrarMovimiento();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
  });

  it('acepta el mismo instante UTC con offset explícito en el readback', async () => {
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto});
    const ack = {...row, id: 4};
    service.registrarManual.mockReturnValue(of(ok(ack)));
    service.getMovimientos.mockReturnValue(of(ok([row, {...ack, fecha: '2026-12-09T18:00:00-06:00'}])));
    await c.registrarMovimiento();
    expect(c.error()).toBeNull();
    expect(c.datosVigentes()).toBe(true);
  });

  it('rechaza un acuse con el mismo nombre pero otro código de pago', async () => {
    c.mostrarFormMovimiento.set(true);
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto, metodoPago: 'EFECTIVO'});
    const wrong = {...row, id: 5, metodoPagoCodigo: 'OTRO'};
    service.registrarManual.mockReturnValue(of(ok(wrong)));
    service.getMovimientos.mockReturnValue(of(ok([row, wrong])));
    await c.registrarMovimiento();
    expect(c.mostrarFormMovimiento()).toBe(true);
    expect(c.datosVigentes()).toBe(false);
    expect(c.error()).toBeTruthy();
    await c.registrarMovimiento();
    expect(service.registrarManual).toHaveBeenCalledTimes(1);
  });

  it('no confirma un alta si el código persistido cambia respecto al acuse', async () => {
    c.mostrarFormMovimiento.set(true);
    c.movimientoForm.patchValue({concepto: row.concepto, monto: row.monto, metodoPago: 'EFECTIVO'});
    const ack = {...row, id: 6};
    service.registrarManual.mockReturnValue(of(ok(ack)));
    service.getMovimientos.mockReturnValue(of(ok([row, {...ack, metodoPagoCodigo: 'OTRO'}])));
    await c.registrarMovimiento();
    expect(c.mostrarFormMovimiento()).toBe(true);
    expect(c.error()).toBeTruthy();
    expect(c.datosVigentes()).toBe(false);
  });

  it('no confirma una anulación que altere el método de pago original', () => {
    const ack: MovimientoFinanciero = {...row, estado: 'Anulado', motivoAnulacion: 'Motivo QA',
      fechaAnulacion: '2026-12-10T12:00:00Z', metodoPagoCodigo: 'OTRO'};
    service.anularMovimiento.mockReturnValue(of(ok(ack)));
    service.getMovimientos.mockReturnValue(of(ok([ack])));
    c.anularMovimiento(row);
    expect(c.datosVigentes()).toBe(false);
    expect(c.error()).toBeTruthy();
  });
  it('no crea clave ni POST al rechazar o perder empresa durante la confirmación', async () => {
    c.movimientoForm.patchValue({concepto:row.concepto,monto:row.monto});
    confirmar.mockResolvedValueOnce(false);
    await c.registrarMovimiento();
    expect(service.registrarManual).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    c.revisionForm.patchValue({fechaDesde:'2026-12-01',fechaHasta:'2026-12-10',estadoRevision:'Revisado'});
    confirmar.mockResolvedValueOnce(false);
    await c.registrarRevision();
    expect(service.registrarRevision).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
    let aceptar!:(v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const espera=c.registrarMovimiento();
    expect(c.operacionPendiente()).toBe(true);
    expect(service.registrarManual).not.toHaveBeenCalled();
    ctx.set(tenant(2));
    aceptar(true);await espera;
    expect(service.registrarManual).not.toHaveBeenCalled();
    expect(sessionStorage.length).toBe(0);
  });
});
