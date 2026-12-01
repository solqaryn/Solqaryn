import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import type { ApiResponse } from '../../core/models/api-response.model';
import type { Categoria, CategoriaGaleria } from '../../core/models/categoria.model';
import { CategoriaService } from '../../services/categoria.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CategoriaFormComponent } from './categoria-form.component';

describe('CategoriaFormComponent: hidratación y guardado de imágenes', () => {
  const contexto = { empresaId: 1, usuarioId: 2, rolId: 3 };
  const datos: Categoria = {
    id: 41, nombre: 'Categoría QA', descripcion: '', activa: true, totalProductos: 0,
    fechaCreacion: '2026-12-01T00:00:00Z', fechaActualizacion: '2026-12-01T00:00:00Z'
  };
  const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
  const version = 'a'.repeat(32);
  const foto = () => new File(['imagen'], 'foto.webp', { type: 'image/webp' });
  function evento(archivo: File): Event {
    return { target: { files: [archivo], value: '' } } as unknown as Event;
  }
  function preparar(categoria: ApiResponse<Partial<Categoria> | null> = ok(datos)) {
    const lectura = new Subject<ApiResponse<CategoriaGaleria>>();
    const navegar = vi.fn(async () => true);
    const actualizar = vi.fn(() => of(ok(datos)));
    const guardarGaleria = vi.fn((_id: number, _version: string, _orden: string[], _archivos: File[]) =>
      of(ok({ version: 'b'.repeat(32), imagenes: [{ id: 'c'.repeat(32), url: 'https://example.invalid/foto.webp' }] })));
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => '41' } } } },
        { provide: Router, useValue: { navigate: navegar } },
        { provide: CategoriaService, useValue: {
          getById: () => of(categoria), obtenerGaleria: () => lectura,
          update: actualizar, guardarGaleria
        } },
        { provide: PermisosRuntimeService, useValue: { puede: () => true } },
        { provide: TenantContextService, useValue: { contextoVerificado: () => contexto, empresaIdVerificada: () => 1 } },
        { provide: AppAlertService, useValue: { confirmar: async () => true } }
      ]
    });
    const componente = TestBed.runInInjectionContext(() => new CategoriaFormComponent(
      TestBed.inject(CategoriaService), TestBed.inject(ActivatedRoute), TestBed.inject(Router)));
    componente.ngOnInit();
    const completar = () => { lectura.next(ok({ version, imagenes: [] })); lectura.complete(); };
    return { componente, completar, guardarGaleria, actualizar, navegar };
  }
  beforeEach(() => {
    class UrlPrueba extends URL {
      static override createObjectURL = vi.fn(() => 'blob:solqaryn-qa');
      static override revokeObjectURL = vi.fn();
    }
    vi.stubGlobal('URL', UrlPrueba);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('bloquea el input hasta completar ambas lecturas y conserva la selección posterior', async () => {
    const { componente, completar, guardarGaleria, navegar } = preparar();
    expect(componente.loading()).toBe(true);
    await componente.seleccionarImagenes(evento(foto()));
    expect(componente.imagenes()).toHaveLength(0);
    completar();
    expect(componente.loading()).toBe(false);
    const archivo = foto();
    await componente.seleccionarImagenes(evento(archivo));
    expect(componente.imagenes()).toHaveLength(1);
    await componente.submit();
    expect(guardarGaleria).toHaveBeenCalledExactlyOnceWith(41, version, ['n:0'], [archivo]);
    expect(navegar).toHaveBeenCalledExactlyOnceWith(['/categorias']);
    componente.ngOnDestroy();
  });

  it.each([
    { caso: 'respuesta rechazada', categoria: { ...ok(datos), success: false } },
    { caso: 'respuesta incompleta con el ID correcto', categoria: ok({ id: datos.id, nombre: datos.nombre }) }
  ])('bloquea edición y galería tras $caso', async ({ categoria }) => {
    const { componente, completar, actualizar, guardarGaleria, navegar } = preparar(categoria);
    completar();
    expect(componente.loading()).toBe(false);
    expect(componente.form.disabled).toBe(true);
    expect(componente.errorMessage()).toContain('No pudimos cargar la categoría');
    await componente.seleccionarImagenes(evento(foto()));
    await componente.submit();
    expect(componente.imagenes()).toEqual([]);
    expect(actualizar).not.toHaveBeenCalled();
    expect(guardarGaleria).not.toHaveBeenCalled();
    expect(navegar).not.toHaveBeenCalled();
    componente.ngOnDestroy();
  });

  it('no cierra el formulario si la API devuelve una galería incompleta', async () => {
    const { componente, completar, guardarGaleria, navegar } = preparar();
    completar();
    await componente.seleccionarImagenes(evento(foto()));
    guardarGaleria.mockReturnValueOnce(of(ok({ version: 'b'.repeat(32), imagenes: [] })));
    await componente.submit();
    expect(guardarGaleria).toHaveBeenCalledTimes(1);
    expect(navegar).not.toHaveBeenCalled();
    expect(componente.errorMessage()).toContain('No se confirmó la galería completa');
    expect(componente.imagenes()).toHaveLength(1);
    expect(componente.saving()).toBe(false);
    componente.ngOnDestroy();
  });
});
