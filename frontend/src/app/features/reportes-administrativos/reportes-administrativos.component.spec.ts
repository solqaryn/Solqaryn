import { TestBed } from '@angular/core/testing';
import { HttpResponse } from '@angular/common/http';
import { of, Subject } from 'rxjs';
import { ReporteAdministrativoService } from '../../services/reporte-administrativo.service';
import { ReportesAdministrativosComponent } from './reportes-administrativos.component';

describe('QA reportes administrativos: integridad de consulta y descarga', () => {
  const ok = (data: unknown, success = true) => ({ success, data, message: '', errors: [] });
  const resumen = { alertas: [], actividadPorModulo: [], usuariosTotales: 1 };
  const auditoria = { porModulo: [], porAccion: [], total: 0 };
  let component: ReportesAdministrativosComponent;
  const service = { getResumen: vi.fn(), getUsuariosAccesos: vi.fn(), getRolesPermisos: vi.fn(), getAuditoriaResumen: vi.fn(), exportar: vi.fn() };
  beforeEach(() => {
    vi.resetAllMocks();
    service.getResumen.mockReturnValue(of(ok(resumen)));
    service.getUsuariosAccesos.mockReturnValue(of(ok([])));
    service.getRolesPermisos.mockReturnValue(of(ok([])));
    service.getAuditoriaResumen.mockReturnValue(of(ok(auditoria)));
    TestBed.configureTestingModule({ providers: [{ provide: ReporteAdministrativoService, useValue: service }] });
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
});
