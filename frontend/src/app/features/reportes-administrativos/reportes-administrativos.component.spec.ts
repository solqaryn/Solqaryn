import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { HttpResponse } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { ReporteAdministrativoService } from '../../services/reporte-administrativo.service';
import { ReportesAdministrativosComponent } from './reportes-administrativos.component';

describe('QA reportes administrativos: integridad de consulta y descarga', () => {
  const ok = (data: unknown, success = true) => ({ success, data, message: '', errors: [] });
  const resumen = { alertas: [], actividadPorModulo: [], usuariosTotales: 1 };
  const auditoria = { porModulo: [], porAccion: [], total: 0 };
  let component: ReportesAdministrativosComponent;
  const inicial: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const service = { getResumen: vi.fn(), getUsuariosAccesos: vi.fn(), getRolesPermisos: vi.fn(), getAuditoriaResumen: vi.fn(), exportar: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    contexto.set(inicial);
    service.getResumen.mockReturnValue(of(ok(resumen)));
    service.getUsuariosAccesos.mockReturnValue(of(ok([])));
    service.getRolesPermisos.mockReturnValue(of(ok([])));
    service.getAuditoriaResumen.mockReturnValue(of(ok(auditoria)));
    TestBed.configureTestingModule({ providers: [{ provide: ReporteAdministrativoService, useValue: service }, { provide: TenantContextService, useValue: { contextoVerificado: contexto } }] });
    component = TestBed.runInInjectionContext(() => new ReportesAdministrativosComponent());
    component.ngOnInit();
  });
  afterEach(() => component.ngOnDestroy());
  it('retira resultados anteriores ante envoltorio rechazado y recupera datos reales', () => {
    expect(component.resumen()).toEqual(resumen);
    service.getRolesPermisos.mockReturnValueOnce(of(ok([], false)));
    component.cargar();
    expect(component.resumen()).toBeNull();
    expect(component.auditoria()).toBeNull();
    expect(component.roles()).toEqual([]);
    expect(component.error()).toContain('verificar');
    expect(component.loading()).toBe(false);
    component.cargar();
    expect(component.resumen()).toEqual(resumen);
    expect(component.error()).toBeNull();
  });
  it('cancela respuestas obsoletas y termina carga de un rango inválido', () => {
    const pending = new Subject<ReturnType<typeof ok>>();
    service.getResumen.mockReturnValueOnce(pending);
    component.cargar();
    expect(component.loading()).toBe(true);
    expect(component.resumen()).toBeNull();
    component.desde = '2026-12-03';
    component.hasta = '2026-12-02';
    component.cargar();
    expect(pending.observed).toBe(false);
    expect(component.loading()).toBe(false);
    expect(component.error()).toContain('fecha desde');
    component.exportar('usuarios', 'csv');
    expect(service.exportar).not.toHaveBeenCalled();
  });
  it('rechaza archivos vacíos o de tipo incorrecto y evita descargas simultáneas', () => {
    const pending = new Subject<HttpResponse<Blob>>();
    service.exportar.mockReturnValueOnce(pending);
    component.exportar('roles', 'xlsx');
    component.exportar('usuarios', 'csv');
    expect(service.exportar).toHaveBeenCalledTimes(1);
    pending.next(new HttpResponse({ body: new Blob(['rechazado'], { type: 'application/json' }) }));
    expect(component.error()).toContain('archivo válido');
    expect(component.exporting()).toBeNull();
  });
  it('clasifica estados reales sin coincidencias parciales ambiguas', () => {
    expect(component.claseEstado('Habilitado')).toBe('estado-ok');
    expect(component.claseEstado('Configurado')).toBe('estado-ok');
    expect(component.claseEstado('Media')).toBe('estado-warn');
    expect(component.claseEstado('Bloqueado')).toBe('estado-danger');
    expect(component.claseEstado('Deshabilitado')).toBe('estado-danger');
  });
  it('bloquea exportaciones de un rango todavía no actualizado', () => {
    component.desde = '2020-01-01';
    component.hasta = '2020-01-31';
    component.exportar('usuarios', 'csv');
    expect(service.exportar).not.toHaveBeenCalled();
    expect(component.error()).toContain('Actualiza');
  });
  it('retira datos y no descarga una respuesta de la empresa anterior', () => {
    const pending = new Subject<HttpResponse<Blob>>();
    service.exportar.mockReturnValueOnce(pending);
    component.exportar('usuarios', 'csv');
    expect(component.exporting()).toBe('usuarios-csv');
    contexto.set({ ...inicial, empresaId: 2 });
    pending.next(new HttpResponse({ body: new Blob(['secret'], { type: 'text/csv' }) }));
    expect(component.resumen()).toBeNull();
    expect(component.usuarios()).toEqual([]);
    expect(component.roles()).toEqual([]);
    expect(component.exporting()).toBeNull();
    expect(component.error()).toContain('contexto');
    component.cargar();
    component.exportar('usuarios', 'csv');
    expect(service.getResumen).toHaveBeenCalledTimes(1);
    expect(service.exportar).toHaveBeenCalledTimes(1);
  });
});
