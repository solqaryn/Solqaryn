import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { authGuard } from '../../core/guards/auth.guard';
import { permisoGuard } from '../../core/guards/permiso.guard';
import { ExistenciaVarianteService } from '../../services/existencia-variante.service';
import type { ExistenciaVariante } from '../../core/models/existencia-variante.model';
import { ExistenciasVarianteListComponent } from './existencias-variante-list.component';
import { AJUSTES_INVENTARIO_ROUTES } from './ajustes.routes';

describe('PHY03 acceso de consulta al expediente sin conceder edición', () => {
  const tenant: TenantContextoVerificado = { usuarioId: 1, empresaId: 1, rolId: 1, rolNombre: 'Lector', esAdministrador: false };
  const contexto = signal<TenantContextoVerificado | null>(tenant);
  const grants = signal(new Set(['Inventario:Ver', 'MovimientosInventario:Ver']));
  const puede = (modulo: string, accion: string) => grants().has(modulo + ':' + accion);
  const permisos = { puede };
  const navigate = vi.fn().mockResolvedValue(true);
  const item = { id: 9, productoVarianteId: 10, almacenId: 20, ubicacionAlmacenId: 30,
    stockFisico: 5, stockReservado: 0, stockTransito: 0, stockMinimo: 0, stockDisponible: 5,
    stockMaximo: null, varianteSku: 'QA', productoNombre: 'QA' } as ExistenciaVariante;
  const service = { getPaged: vi.fn(() => of({ success: true, data: { items: [item], page: 1, pageSize: 25, totalCount: 1, totalPages: 1 } })) };

  beforeEach(() => {
    contexto.set(tenant);
    grants.set(new Set(['Inventario:Ver', 'MovimientosInventario:Ver']));
    navigate.mockClear();
    TestBed.configureTestingModule({providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
      { provide: PermisosRuntimeService, useValue: permisos },
      { provide: Router, useValue: { navigate } }
    ]});
  });
  function componente() {
    const c = TestBed.runInInjectionContext(() => new ExistenciasVarianteListComponent(
      service as unknown as ExistenciaVarianteService, permisos as unknown as PermisosRuntimeService,
      { navigate } as unknown as Router));
    c.cargar();
    return c;
  }
  it('protege ruta de consulta con autenticación y el permiso de lectura de su API', () => {
    const route = AJUSTES_INVENTARIO_ROUTES.find(r => r.path === 'inventario/trazabilidad/:varianteId');
    expect(route?.data).toMatchObject({ modulo: 'MovimientosInventario', accion: 'Ver' });
    expect(route?.canActivate).toEqual([authGuard, permisoGuard]);
    expect(route?.canDeactivate?.length).toBe(1);
  });
  it('lector de ambas consultas abre expediente y no obtiene autorización de edición', async () => {
    const c = componente();
    expect(c.puedeEditar()).toBe(false);
    expect(c.puedeConsultarTrazabilidad()).toBe(true);
    await c.trazabilidad(item);
    expect(navigate).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(['/inventario/trazabilidad', 10]);
    expect(puede('MovimientosInventario','Crear')).toBe(false);
    expect(puede('MovimientosInventario','Editar')).toBe(false);
  });
  it('no abre sin MovimientosInventario.Ver aunque posea Inventario.Editar', async () => {
    grants.set(new Set(['Inventario:Ver','Inventario:Editar']));
    const c = componente();
    expect(c.puedeConsultarTrazabilidad()).toBe(false);
    await c.trazabilidad(item);
    expect(navigate).not.toHaveBeenCalled();
  });
  it('bloquea contexto cambiado, permiso revocado e identidad de fila no verificada', async () => {
    const c = componente();
    await c.trazabilidad({ ...item });
    grants.set(new Set(['Inventario:Ver']));
    await c.trazabilidad(item);
    grants.set(new Set(['Inventario:Ver','MovimientosInventario:Ver']));
    contexto.set({ ...tenant, empresaId: 2 });
    await c.trazabilidad(item);
    expect(navigate).not.toHaveBeenCalled();
  });
});
