import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject } from 'rxjs';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { AuditoriaListComponent } from './auditoria-list.component';
import { AuditoriaService } from '../../services/auditoria.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ApiResponse, PagedResult } from '../../core/models/api-response.model';
import { RegistroAuditoria } from '../../core/models/auditoria.model';

describe('AuditoriaListComponent: estados y consultas obsoletas', () => {
  type Respuesta = ApiResponse<PagedResult<RegistroAuditoria>>;
  const actorA: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Admin', esAdministrador: true };
  const actorB: TenantContextoVerificado = { ...actorA, empresaId: 2 };
  const registro: RegistroAuditoria = { id: 1, fecha: '2026-01-01', nombreUsuario: 'fixture', modulo: 'Auditoria', accion: 'Ver', descripcion: 'fixture', resultado: 'Exito' };
  const respuesta = (items: RegistroAuditoria[]): Respuesta => ({ success: true, data: { items, page: 1, pageSize: 25, totalCount: items.length, totalPages: 1 }, message: '', errors: [] });
  function montar() {
    TestBed.configureTestingModule({});
    const contexto = signal<TenantContextoVerificado | null>(actorA);
    const solicitudes: Subject<Respuesta>[] = [];
    const getFiltered = vi.fn(() => {
      const solicitud = new Subject<Respuesta>();
      solicitudes.push(solicitud);
      return solicitud;
    });
    const servicio = { getFiltered } as unknown as AuditoriaService;
    const tenant = { contextoVerificado: contexto, contextoParaPermisos: () => contexto() } as unknown as TenantContextService;
    const componente = TestBed.runInInjectionContext(() => new AuditoriaListComponent(servicio, tenant));
    return { componente, contexto, solicitudes, getFiltered };
  }
  afterEach(() => TestBed.resetTestingModule());

  it('distingue carga, datos y vacío sin conservar detalle anterior', () => {
    const { componente, solicitudes } = montar();
    componente.cargar();
    expect(componente.loading()).toBe(true);
    solicitudes[0].next(respuesta([registro]));
    expect(componente.registros()).toEqual([registro]);
    componente.toggleDetalle(1);
    componente.cargar();
    expect(componente.registros()).toEqual([]);
    expect(componente.expandidoId()).toBeNull();
    solicitudes[1].next(respuesta([]));
    expect(componente.error()).toBeNull();
    expect(componente.loading()).toBe(false);
    expect(componente.totalCount()).toBe(0);
    componente.ngOnDestroy();
  });

  it.each([401, 403, 404, 429, 500, 0])('error HTTP %s: no expone payload ni registros previos y permite recuperación', status => {
    const { componente, solicitudes } = montar();
    componente.cargar();
    solicitudes[0].next(respuesta([registro]));
    componente.cargar();
    solicitudes[1].error(new HttpErrorResponse({ status, error: 'PAYLOAD_PRIVADO' }));
    expect(componente.error()).toBeTruthy();
    expect(componente.error()).not.toContain('PAYLOAD_PRIVADO');
    expect(componente.registros()).toEqual([]);
    expect(componente.totalCount()).toBe(0);
    expect(componente.loading()).toBe(false);
    componente.cargar();
    solicitudes[2].next(respuesta([registro]));
    expect(componente.error()).toBeNull();
    expect(componente.registros()).toEqual([registro]);
    componente.ngOnDestroy();
  });

  it('rechaza respuesta tardía y revoca la vista al cambiar el contexto', () => {
    const { componente, solicitudes, contexto } = montar();
    componente.cargar();
    contexto.set(actorB);
    expect(componente.contextoVigente()).toBe(false);
    solicitudes[0].next(respuesta([registro]));
    expect(componente.registros()).toEqual([]);
    componente.cargar();
    solicitudes[1].next(respuesta([]));
    solicitudes[0].next(respuesta([registro]));
    expect(componente.registros()).toEqual([]);
    componente.ngOnDestroy();
  });

  it('cancela una búsqueda previa y no consulta sin contexto verificado', () => {
    const { componente, solicitudes, contexto, getFiltered } = montar();
    componente.cargar();
    componente.cargar();
    solicitudes[0].next(respuesta([registro]));
    expect(componente.registros()).toEqual([]);
    expect(componente.loading()).toBe(true);
    contexto.set(null);
    componente.cargar();
    expect(getFiltered).toHaveBeenCalledTimes(2);
    expect(componente.error()).toBeTruthy();
    expect(componente.contextoVigente()).toBe(false);
    componente.ngOnDestroy();
  });
});
