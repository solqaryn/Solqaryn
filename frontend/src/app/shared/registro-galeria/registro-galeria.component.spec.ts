import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { RegistroGaleria, RegistroGaleriaService, MODULOS_REGISTRO_GALERIA, TipoRegistroGaleria } from '../../services/registro-galeria.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { estadoRegistroValido, fotoRegistroValida, MAX_ORIGINAL_REGISTRO, RegistroGaleriaComponent } from './registro-galeria.component';

const a = 'a'.repeat(32), b = 'b'.repeat(32), version = 'c'.repeat(32);
const ok = (data: RegistroGaleria): ApiResponse<RegistroGaleria> => ({ success: true, data, message: '', errors: [] });
const inicial = ok({ version, imagenes: [{ id: a, portada: true }, { id: b, portada: false }], retirosPendientes: 0 });

for (const tipo of ['almacenes', 'ubicaciones-almacen', 'proveedores', 'cajas'] as const) {
describe('RegistroGaleria: contexto privado de ' + tipo, () => {
  it('admite exactamente 15 MiB y rechaza extensión, MIME y tamaño inválidos', () => {
    expect(fotoRegistroValida(new File([new Uint8Array(MAX_ORIGINAL_REGISTRO)], 'fachada.PNG', { type: 'image/png' }))).toBe(true);
    expect(fotoRegistroValida(new File([new Uint8Array(MAX_ORIGINAL_REGISTRO + 1)], 'fachada.png', { type: 'image/png' }))).toBe(false);
    expect(fotoRegistroValida(new File(['x'], 'fachada.svg', { type: 'image/svg+xml' }))).toBe(false);
    expect(fotoRegistroValida(new File(['x'], 'fachada.jpg', { type: 'image/png' }))).toBe(false);
    expect(fotoRegistroValida(new File([], 'fachada.png', { type: 'image/png' }))).toBe(false);
    expect(fotoRegistroValida(new File(['x'], 'fachada.png', { type: 'constructor' }))).toBe(false);
  });

  it('rechaza versión ausente en galería no vacía, IDs ajenos al formato, duplicados y portada inconsistente', () => {
    expect(estadoRegistroValido(inicial)).toBe(true);
    expect(estadoRegistroValido(ok({ version: '', imagenes: [], retirosPendientes: 0 }))).toBe(true);
    expect(estadoRegistroValido(ok({ ...inicial.data, version: '' }))).toBe(false);
    expect(estadoRegistroValido(ok({ ...inicial.data, imagenes: [{ id: 'https://example.invalid/foto', portada: true }] }))).toBe(false);
    expect(estadoRegistroValido(ok({ ...inicial.data, imagenes: [{ id: a, portada: true }, { id: a, portada: false }] }))).toBe(false);
    expect(estadoRegistroValido(ok({ ...inicial.data, imagenes: [{ id: a, portada: false }] }))).toBe(false);
    expect(estadoRegistroValido(ok({ ...inicial.data, retirosPendientes: 51 }))).toBe(false);
  });

  let numero = 0;
  beforeEach(() => {
    numero = 0;
    class UrlPrueba extends URL {
      static override createObjectURL = vi.fn(() => 'blob:qa-registro-' + (++numero));
      static override revokeObjectURL = vi.fn();
    }
    vi.stubGlobal('URL', UrlPrueba);
  });
  afterEach(() => vi.unstubAllGlobals());

  async function montar(empresaId = 7, permiteEditar = true, soloLectura = false) {
    const contexto = signal<TenantContextoVerificado | null>({ usuarioId: 2, empresaId: 7, rolId: 1, rolNombre: 'QA', esAdministrador: false });
    const editar = signal(permiteEditar);
    const guardar = vi.fn((_tipo: TipoRegistroGaleria, _s: number, _e: number, _v: string, _o: string[], _f: File[]) =>
      of(ok({ version: 'd'.repeat(32), imagenes: [{ id: b, portada: true }], retirosPendientes: 0 })));
    const api = {
      obtener: vi.fn(() => of(inicial)),
      imagen: vi.fn(() => of(new Blob(['imagen'], { type: 'image/png' }))),
      guardar
    };
    TestBed.configureTestingModule({
      imports: [RegistroGaleriaComponent],
      providers: [
        { provide: TenantContextService, useValue: { contextoVerificado: contexto } },
        { provide: PermisosRuntimeService, useValue: { puede: (m: string, a: string) => m === MODULOS_REGISTRO_GALERIA[tipo] && (a === 'Ver' || (a === (tipo === 'cajas' ? 'Actualizar' : 'Editar') && editar())) } },
        { provide: RegistroGaleriaService, useValue: api },
        { provide: AppAlertService, useValue: { confirmar: async () => true } }
      ]
    });
    const fixture = TestBed.createComponent(RegistroGaleriaComponent);
    fixture.componentRef.setInput('empresaId', empresaId);
    fixture.componentRef.setInput('tipo', tipo);
    fixture.componentRef.setInput('registroId', 4);
    fixture.componentRef.setInput('soloLectura', soloLectura);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, componente: fixture.componentInstance, api, contexto, editar };
  }

  it('guarda únicamente la versión y orden de la registro autorizado; libera miniaturas anteriores', async () => {
    const { fixture, componente, api } = await montar();
    expect(componente.fotos().map(f => f.id)).toEqual([a, b]);
    componente.mover(1, 0);
    componente.quitar(1);
    await componente.guardar();
    expect(api.guardar).toHaveBeenCalledExactlyOnceWith(tipo, 4, 7, version, ['e:' + b], []);
    expect(componente.fotos().map(f => f.id)).toEqual([b]);
    expect(componente.modificada()).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalled();
    fixture.destroy();
  });

  it('bloquea lecturas ajenas y escrituras sin Editar', async () => {
    const { fixture, componente, api } = await montar(8);
    expect(api.obtener).not.toHaveBeenCalled();
    expect(componente.puedeVer()).toBe(false);
    await componente.guardar();
    expect(api.guardar).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('la pérdida de contexto revoca previews y bloquea reintentos', async () => {
    const { fixture, componente, api, contexto } = await montar();
    componente.mover(1, 0);
    contexto.set({ usuarioId: 2, empresaId: 8, rolId: 1, rolNombre: 'QA', esAdministrador: false });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(componente.puedeVer()).toBe(false);
    expect(componente.fotos()).toHaveLength(0);
    expect(componente.modificada()).toBe(false);
    await componente.guardar();
    expect(api.guardar).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('presenta un detalle de solo lectura incluso con permiso de edición y conserva blobs privados', async () => {
    const { fixture, componente, api } = await montar(7, true, true);
    const root = fixture.nativeElement as HTMLElement;
    expect(componente.puedeVer()).toBe(true);
    expect(componente.puedeEditar()).toBe(false);
    expect(root.querySelector('app-galeria-lectura')).not.toBeNull();
    expect(root.querySelector('input[type=file]')).toBeNull();
    expect(root.querySelector('[aria-label="Quitar foto 1"]')).toBeNull();
    const hero = root.querySelector('.hero-img') as HTMLImageElement;
    expect(hero.getAttribute('src')).toBe('blob:qa-registro-1');
    const siguiente = root.querySelector('button[aria-label="Ver fotografía 2"]') as HTMLButtonElement;
    siguiente.click();
    fixture.detectChanges();
    expect(root.querySelector('.hero-img')?.getAttribute('src')).toBe('blob:qa-registro-2');
    expect(siguiente.getAttribute('aria-pressed')).toBe('true');
    componente.mover(1, 0);
    componente.quitar(0);
    await componente.guardar();
    expect(api.guardar).not.toHaveBeenCalled();
    expect(componente.fotos().map(f => f.id)).toEqual([a, b]);
    fixture.destroy();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:qa-registro-1');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:qa-registro-2');
  });

  it('muestra miniaturas y tarjeta de carga sin alterar el límite de fotos', async () => {
    const { fixture, componente } = await montar();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('.gallery-item')).toHaveLength(2);
    expect(root.querySelector('.gallery-item.principal .badge-principal')?.textContent).toContain('Portada');
    expect(root.querySelector('.gallery-upload')?.getAttribute('aria-label')).toBe('Agregar foto');
    expect(root.querySelector('.gallery-upload mat-icon')?.textContent).toContain('add_photo_alternate');
    expect(root.querySelector('input[type=file]')?.hasAttribute('hidden')).toBe(true);
    componente.quitar(0);
    fixture.detectChanges();
    expect(root.querySelectorAll('.gallery-item')).toHaveLength(1);
    expect(root.querySelector('.gallery-item.principal')).not.toBeNull();
    fixture.destroy();
  });

  it('permite leer sin Editar y no modifica las fotos', async () => {
    const { fixture, componente, api } = await montar(7, false);
    expect(componente.fotos().map(f => f.id)).toEqual([a, b]);
    expect(componente.puedeEditar()).toBe(false);
    componente.mover(1, 0);
    componente.quitar(0);
    await componente.guardar();
    expect(componente.fotos().map(f => f.id)).toEqual([a, b]);
    expect(api.guardar).not.toHaveBeenCalled();
    fixture.destroy();
  });
  it('invalida fotografías si cambia la identidad del registro abierto', async () => {
    const { fixture, componente, api } = await montar();
    fixture.componentRef.setInput('registroId', 5);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(componente.puedeVer()).toBe(false);
    expect(componente.fotos()).toHaveLength(0);
    await componente.guardar();
    expect(api.guardar).not.toHaveBeenCalled();
    fixture.destroy();
  });
});
}
