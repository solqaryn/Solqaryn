import { Subject } from 'rxjs';
import { ApiResponse } from '../core/models/api-response.model';
import { TemaVisual } from '../core/models/tema-visual.model';
import { ColorContrastService } from './color-contrast.service';
import { TemaVisualService } from './tema-visual.service';
import { ThemeApplierService } from './theme-applier.service';

describe('QA — contrato visual empresarial', () => {
  const tema: TemaVisual = {
    colorPrimario: '#245b49', colorSecundario: '#204a3a', colorAcento: '#996b22',
    fondoPrincipal: '#f4eee4', fondoTarjetas: '#e7f0e8', menuLateral: '#182c25',
    barraSuperior: '#14251e', encabezados: '#182c25', botonesPrincipales: '#245b49',
    textoPrincipal: '#182c25', textoSecundario: '#354c40', colorExito: '#166534',
    colorAdvertencia: '#a16207', colorError: '#b91c1c', colorInformacion: '#1d4ed8'
  };
  const contraste = new ColorContrastService();
  let applier: ThemeApplierService;
  let solicitudes: Subject<ApiResponse<TemaVisual>>[];
  let original: string | null;
  const token = (name: string) => document.documentElement.style.getPropertyValue(name);
  const respuesta = (data: TemaVisual) => ({ success: true, data, message: '', errors: [] });

  beforeEach(() => {
    original = document.documentElement.getAttribute('style');
    solicitudes = [];
    applier = new ThemeApplierService({ get: () => {
      const solicitud = new Subject<ApiResponse<TemaVisual>>();
      solicitudes.push(solicitud);
      return solicitud;
    } } as unknown as TemaVisualService, contraste);
  });
  afterEach(() => {
    applier.aplicarTemaPlataforma();
    if (original === null) document.documentElement.removeAttribute('style');
    else document.documentElement.setAttribute('style', original);
  });

  it('conserva los fondos configurados y calcula el contraste sobre la barra superior real', () => {
    applier.aplicar(tema);
    expect(token('--color-bg')).toBe(tema.fondoPrincipal);
    expect(token('--color-surface')).toBe(tema.fondoTarjetas);
    expect(token('--color-topbar')).toBe(tema.barraSuperior);
    expect(contraste.contrastBetween(token('--color-on-topbar'), tema.barraSuperior)).toBeGreaterThanOrEqual(4.5);
    expect(contraste.contrastBetween(token('--color-on-primary'), tema.botonesPrincipales)).toBeGreaterThanOrEqual(4.5);
    applier.aplicar({ ...tema, barraSuperior: '#ffffff', fondoTarjetas: '' });
    expect(token('--color-surface')).toBe('');
    expect(contraste.contrastBetween(token('--color-on-topbar'), '#ffffff')).toBeGreaterThanOrEqual(4.5);
    applier.aplicarTemaPlataforma();
    expect(token('--color-on-topbar')).toBe('');
  });

  it('encuentra texto legible en fondos negro y blanco sin cambiar los fondos configurados', () => {
    const mixto = { ...tema, fondoPrincipal: '#000000', fondoTarjetas: '#ffffff',
      textoPrincipal: '#ffffff', textoSecundario: '#000000', encabezados: '#2563eb' };
    applier.aplicar(mixto);
    expect(token('--color-bg')).toBe('#000000');
    expect(token('--color-surface')).toBe('#ffffff');
    for (const name of ['--color-text', '--color-text-muted', '--color-heading']) {
      for (const background of [mixto.fondoPrincipal, mixto.fondoTarjetas]) {
        expect(contraste.contrastBetween(token(name), background)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(token('--color-on-primary')).toBe(contraste.foregroundFor(mixto.botonesPrincipales));
  });

  it('conserva el texto ya legible y la alternativa institucional válida', () => {
    expect(contraste.ensureReadable('#123456', ['#ffffff', '#eeeeee'])).toBe('#123456');
    expect(contraste.ensureReadable('#ffffff', ['#ffffff', '#eeeeee'])).toBe('#000000');
    expect(contraste.ensureReadable('inherit', ['#ffffff'])).toBe('inherit');
  });

  it('maximiza el contraste mínimo si ningún color neutro alcanza AA en ambos fondos', () => {
    const fondos = ['#404040', '#bfbfbf'];
    const peor = (color: string) => Math.min(...fondos.map(fondo => contraste.contrastBetween(color, fondo)!));
    const elegido = contraste.ensureReadable('#404040', fondos);
    expect(peor(elegido)).toBeLessThan(4.5);
    expect(peor(elegido)).toBeGreaterThan(Math.max(...['#111827', '#000000', '#ffffff'].map(peor)));
    for (let shade = 0; shade <= 255; shade++) {
      const hex = shade.toString(16).padStart(2, '0');
      expect(peor(elegido)).toBeGreaterThanOrEqual(peor('#' + hex.repeat(3)) - 1e-12);
    }
  });

  it('una carga anterior no restaura el tema después de un cambio más reciente', () => {
    applier.aplicarTemaGuardado();
    applier.aplicarTemaGuardado();
    const reciente = { ...tema, fondoTarjetas: '#e2e8f0' };
    solicitudes[1].next(respuesta(reciente));
    solicitudes[0].next(respuesta(tema));
    expect(token('--color-surface')).toBe(reciente.fondoTarjetas);
    applier.aplicarTemaGuardado();
    applier.aplicarTemaPlataforma();
    solicitudes[2].next(respuesta(tema));
    expect(token('--color-surface')).toBe('');
  });

  it('limita la vista previa de plataforma a su panel y no cancela la carga del tema activo', () => {
    const panel = document.createElement('section');
    applier.aplicar(tema);
    applier.aplicarTemaGuardado();
    applier.previsualizarEn(panel, { ...tema, colorPrimario: '#993311' });
    expect(panel.style.getPropertyValue('--color-primary')).toBe('#993311');
    expect(token('--color-primary')).toBe(tema.colorPrimario);
    solicitudes[0].next(respuesta({ ...tema, colorPrimario: '#224466' }));
    expect(token('--color-primary')).toBe('#224466');
    expect(panel.style.getPropertyValue('--color-primary')).toBe('#993311');
  });

  it('no aplica una respuesta rechazada por la API', () => {
    applier.aplicar(tema);
    applier.aplicarTemaGuardado();
    solicitudes[0].next({ ...respuesta({ ...tema, fondoTarjetas: '#eeeeee' }), success: false });
    expect(token('--color-surface')).toBe(tema.fondoTarjetas);
  });
  it('limpia el tema al cambiar de empresa e ignora una respuesta anterior tardía', () => {
    const a = new Subject<ApiResponse<TemaVisual>>();
    const b = new Subject<ApiResponse<TemaVisual>>();
    const request = { getEmpresa: (id: number) => id === 1 ? a : b };
    applier = new ThemeApplierService(request as unknown as TemaVisualService, contraste);
    applier.aplicarTemaGuardado(1);
    a.next(respuesta(tema));
    expect(token('--color-primary')).toBe(tema.colorPrimario);
    applier.aplicarTemaGuardado(2);
    expect(token('--color-primary')).toBe('');
    b.next(respuesta({ ...tema, colorPrimario: '#224466' }));
    a.next(respuesta({ ...tema, colorPrimario: '#993311' }));
    expect(token('--color-primary')).toBe('#224466');
    applier.aplicarTemaPlataforma();
    expect(token('--color-primary')).toBe('');
  });

});
