import { of, Subject } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { AuditoriaListComponent } from './auditoria-list.component';
import { AuditoriaService } from '../../services/auditoria.service';
import { RegistroAuditoria } from '../../core/models/auditoria.model';

describe('QA auditoría: filtros, detalle y recuperación', () => {
  const row: RegistroAuditoria = { id: 1, fecha: '2026-12-02T13:20:00Z', nombreUsuario: 'qa', modulo: 'Configuracion', accion: 'Cerrar', descripcion: 'Cierre', resultado: 'Denegado', correlationId: 'qa-ref' };
  const result = { success: true, message: '', errors: [], data: { items: [row], page: 1, pageSize: 25, totalCount: 1, totalPages: 1 } };
  function setup() {
    const service = { getFiltered: vi.fn(() => of(result)) };
    const contexto = signal<TenantContextoVerificado | null>({ usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true });
    TestBed.configureTestingModule({ providers: [{ provide: TenantContextService, useValue: { contextoVerificado: contexto } }] });
    const component = TestBed.runInInjectionContext(() => new AuditoriaListComponent(service as unknown as AuditoriaService));
    component.ngOnInit();
    return { component, service, contexto };
  }
  it('ofrece todos los módulos y acciones vigentes, incluido cierre y reapertura', () => {
    const { component } = setup();
    expect(new Set(component.modulos).size).toBe(32);
    expect(new Set(component.acciones).size).toBe(29);
    expect(component.acciones).toContain('Cerrar');
    expect(component.modulos).toContain('TiposClientes');
    expect(component.esResultadoAdverso('Denegado')).toBe(true);
    expect(component.esResultadoAdverso('Exito')).toBe(false);
    component.ngOnDestroy();
  });
  it('incluye el último instante del día, rechaza rangos invertidos y restablece filtros', () => {
    const { component, service } = setup();
    component.filtroDesde = '2026-12-03';
    component.filtroHasta = '2026-12-02';
    component.aplicarFiltros();
    expect(service.getFiltered).toHaveBeenCalledTimes(1);
    expect(component.errorMessage()).toContain('fecha inicial');
    expect(component.registros()).toEqual([]);
    expect(component.loading()).toBe(false);
    component.filtroDesde = '2026-12-02';
    component.filtroAccion = 'Cerrar';
    component.filtroResultado = 'Denegado';
    component.aplicarFiltros();
    expect(service.getFiltered).toHaveBeenLastCalledWith(expect.objectContaining({ desde: '2026-12-02', hasta: '2026-12-02T23:59:59.999999Z', accion: 'Cerrar', resultado: 'Denegado' }));
    component.toggleDetalle(1);
    expect(component.expandidoId()).toBe(1);
    component.toggleDetalle(1);
    expect(component.expandidoId()).toBeNull();
    component.toggleDetalle(999);
    expect(component.expandidoId()).toBeNull();
    component.limpiarFiltros();
    expect(service.getFiltered).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, desde: undefined, hasta: undefined, accion: undefined, resultado: undefined }));
    component.ngOnDestroy();
  });
  it('cancela respuestas pendientes y no muestra datos anteriores durante recuperación', () => {
    const { component, service } = setup();
    const pending = new Subject<typeof result>();
    service.getFiltered.mockReturnValueOnce(pending);
    component.cargar();
    expect(component.registros()).toEqual([]);
    expect(component.loading()).toBe(true);
    component.limpiarFiltros();
    expect(pending.observed).toBe(false);
    expect(component.registros()).toEqual([row]);
    expect(component.errorMessage()).toBeNull();
    component.ngOnDestroy();
  });
  it('rechaza página ajena, duplicados y total incoherente', () => {
    const { component, service } = setup();
    for (const respuesta of [
      { ...result.data, page: 2 },
      { ...result.data, items: [row, row], totalCount: 2 },
      { ...result.data, totalPages: 2 }
    ]) {
      service.getFiltered.mockReturnValueOnce(of({ ...result, data: respuesta }));
      component.cargar();
      expect(component.registros()).toEqual([]);
      expect(component.errorMessage()).toBeTruthy();
    }
    component.cargar();
    expect(component.registros()).toEqual([row]);
    component.ngOnDestroy();
  });
  it('oculta registros y descarta respuestas pendientes al cambiar empresa', () => {
    const { component, service, contexto } = setup();
    component.toggleDetalle(row.id);
    expect(component.expandidoId()).toBe(row.id);
    const pending = new Subject<typeof result>();
    service.getFiltered.mockReturnValueOnce(pending);
    component.cargar();
    contexto.set({ ...contexto()!, empresaId: 2 });
    pending.next(result);
    expect(component.registros()).toEqual([]);
    expect(component.expandidoId()).toBeNull();
    expect(component.totalCount()).toBe(0);
    expect(component.errorMessage()).toContain('contexto');
    component.cargar();
    expect(service.getFiltered).toHaveBeenCalledTimes(2);
    component.ngOnDestroy();
  });
});
