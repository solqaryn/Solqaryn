import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { RegistroGaleriaService } from './registro-galeria.service';

for (const tipo of ['almacenes', 'ubicaciones-almacen', 'proveedores', 'cajas', 'activos-fijos'] as const) {
describe('RegistroGaleriaService: contrato privado ' + tipo, () => {
  let service: RegistroGaleriaService;
  let http: HttpTestingController;
  const ruta = `${environment.apiUrl}/${tipo}/4/galeria/empresas/7`;
  const id = 'a'.repeat(32);
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    service = TestBed.inject(RegistroGaleriaService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('consulta y descarga blobs por la ruta explícita de empresa', () => {
    service.obtener(tipo, 4, 7).subscribe();
    const lectura = http.expectOne(ruta);
    expect(lectura.request.method).toBe('GET');
    lectura.flush({ success: true, data: { version: '', imagenes: [], retirosPendientes: 0 } });
    service.imagen(tipo, 4, 7, id).subscribe();
    const imagen = http.expectOne(ruta + '/imagenes/' + id);
    expect(imagen.request.responseType).toBe('blob');
    expect(imagen.request.method).toBe('GET');
    imagen.flush(new Blob(['imagen'], { type: 'image/png' }));
    expect(() => service.imagen(tipo, 4, 7, '../otra')).toThrow();
    expect(() => service.obtener(tipo, 4, 0)).toThrow();
    expect(() => service.obtener('../sucursales' as typeof tipo, 4, 7)).toThrow();
  });

  it('serializa versión, orden y archivos; no envía owner ni locator en el multipart', () => {
    const archivo = new File(['foto'], 'registro.webp', { type: 'image/webp' });
    service.guardar(tipo, 4, 7, id, ['e:' + id, 'n:0'], [archivo]).subscribe();
    const req = http.expectOne(ruta);
    expect(req.request.method).toBe('PUT');
    const form = req.request.body as FormData;
    expect(form.get('Version')).toBe(id);
    expect(form.getAll('Orden')).toEqual(['e:' + id, 'n:0']);
    expect(form.getAll('Archivos')).toHaveLength(1);
    expect((form.get('Archivos') as File).name).toBe('registro.webp');
    expect(Array.from(form.keys())).toEqual(['Version', 'Orden', 'Orden', 'Archivos']);
    req.flush({ success: true });
  });
});
}
