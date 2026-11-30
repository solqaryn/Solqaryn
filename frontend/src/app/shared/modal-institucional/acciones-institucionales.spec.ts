import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { Subject } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../alerts/app-alert.service';
import { crearAccionesInstitucionales } from './acciones-institucionales';

describe('Acciones institucionales', () => {
  let contexto: object | null;
  let autorizado: boolean;
  let confirmar: ReturnType<typeof vi.fn>;
  let resultadoModal: Subject<boolean>;
  let abrirModal: ReturnType<typeof vi.fn>;
  class EditorPrueba {}
  beforeEach(() => {
    contexto = { empresaId: 1, usuarioId: 2, rolId: 3 };
    autorizado = true;
    confirmar = vi.fn(async () => true);
    resultadoModal = new Subject<boolean>();
    abrirModal = vi.fn(() => ({ afterClosed: () => resultadoModal }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: () => contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: () => autorizado } },
      { provide: AppAlertService, useValue: { confirmar } },
      { provide: MatDialog, useValue: { open: abrirModal } }
    ] });
  });
  const control = () => TestBed.runInInjectionContext(() => crearAccionesInstitucionales('Clientes'));
  const datos = { titulo: 'Guardar', mensaje: 'Confirmar cambios' };
  it('solo confirma una aceptación explícita', async () => {
    const c = control();
    confirmar.mockResolvedValue(false);
    expect(await c.confirmar('Editar', datos)).toBe(false);
    confirmar.mockResolvedValue(true);
    expect(await c.confirmar('Editar', datos)).toBe(true);
  });
  it('no abre alerta sin contexto o autorización', async () => {
    const c = control();
    autorizado = false;
    expect(await c.confirmar('Editar', datos)).toBe(false);
    autorizado = true;
    contexto = null;
    expect(await c.confirmar('Editar', datos)).toBe(false);
    expect(confirmar).not.toHaveBeenCalled();
  });
  it('rechaza cambio de empresa y revocación de permiso mientras se confirma', async () => {
    const c = control();
    confirmar.mockImplementationOnce(async () => { contexto = { empresaId: 9 }; return true; });
    expect(await c.confirmar('Editar', datos)).toBe(false);
    confirmar.mockImplementationOnce(async () => { autorizado = false; return true; });
    expect(await c.confirmar('Editar', datos)).toBe(false);
  });
  it('revalida el permiso después de cerrar el modal y libera el bloqueo', async () => {
    const c = control();
    const pendiente = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    await Promise.resolve();
    expect(abrirModal).toHaveBeenCalledTimes(1);
    expect(c.pendiente()).toBe(true);
    autorizado = false;
    resultadoModal.next(true);
    expect(await pendiente).toBe(false);
    expect(c.pendiente()).toBe(false);
  });
  it('acepta cierre exitoso solo con contexto y permiso vigentes y evita doble apertura', async () => {
    const c = control();
    const pendiente = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    expect(await c.abrir(async () => EditorPrueba, 'm', 'Editar', 1)).toBe(false);
    expect(abrirModal).toHaveBeenCalledTimes(1);
    resultadoModal.next(true);
    expect(await pendiente).toBe(true);
    const posterior = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    await Promise.resolve();
    contexto = { empresaId: 9 };
    resultadoModal.next(true);
    expect(await posterior).toBe(false);
  });
});
