import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../environments/environment';
import { CatalogoGeograficoService, GeoTipoTerritorial } from './catalogo-geografico.service';

describe('GEO-02 contrato HTTP de estado territorial', () => {
  let servicio: CatalogoGeograficoService;
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    servicio = TestBed.inject(CatalogoGeograficoService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());
  for (const tipo of ['Nivel', 'Division', 'Localidad'] as const satisfies readonly GeoTipoTerritorial[]) {
    for (const activo of [true, false]) {
      it(`conserva id, acción y revisión para ${tipo} ${activo ? 'activar' : 'desactivar'}`, () => {
        servicio.estadoTerritorio(tipo, 53, activo, 7).subscribe();
        const req = http.expectOne(`${environment.apiUrl}/geografia/plataforma/territorial/${tipo}/53/${activo ? 'activar' : 'desactivar'}`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.body).toEqual({revision: 7});
        req.flush({success: true, data: null, message: '', errors: []});
      });
    }
  }
});
