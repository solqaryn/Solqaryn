import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { PermisosRuntimeService } from '../auth/permisos-runtime.service';
import { TenantContextService } from '../auth/tenant-context.service';
import { permisoGuard } from './permiso.guard';

@Component({ template: 'Reporte protegido', standalone: true })
class ReporteTestComponent {}
@Component({ template: 'Inicio', standalone: true })
class InicioTestComponent {}

describe('permisoGuard: reportes administrativos', () => {
  let admin: boolean;
  let grant: boolean;
  let projection: boolean;
  let loaded: boolean;
  let verified: boolean;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    admin = false;
    grant = projection = loaded = verified = true;
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'login', component: InicioTestComponent },
          { path: 'inicio', component: InicioTestComponent },
          { path: 'centro-reportes', children: [
            { path: 'administrativos', component: ReporteTestComponent, canActivate: [permisoGuard], data: { modulo: 'ReportesAdministrativos', accion: 'Ver' } },
            { path: 'ventas', component: ReporteTestComponent, canActivate: [permisoGuard], data: { modulo: 'Ventas', accion: 'Ver' } }
          ] }
        ]),
        { provide: PermisosRuntimeService, useValue: {
          cargar: () => of(loaded),
          puede: () => grant,
          rutaHabilitada: () => projection,
          esAdministrador: () => admin,
          rutaInicialPermitida: () => '/inicio'
        } },
        { provide: TenantContextService, useValue: {
          tieneContextoVerificado: () => verified,
          contextoParaPermisos: () => verified ? {} : null,
          empresaSolicitadaId: () => null
        } }
      ]
    });
    harness = await RouterTestingHarness.create('/inicio');
  });

  it('rechaza URL directa con grant y proyección pero sin administrador', async () => {
    await harness.navigateByUrl('/centro-reportes/administrativos', InicioTestComponent);
    expect(TestBed.inject(Router).url).toBe('/inicio');
  });
  it('permite administrador con grant y proyección vigentes', async () => {
    admin = true;
    await harness.navigateByUrl('/centro-reportes/administrativos', ReporteTestComponent);
    expect(TestBed.inject(Router).url).toBe('/centro-reportes/administrativos');
  });
  for (const missing of ['grant', 'projection', 'load'] as const) {
    it('deniega administrador sin ' + missing, async () => {
      admin = true;
      if (missing === 'grant') grant = false;
      if (missing === 'projection') projection = false;
      if (missing === 'load') loaded = false;
      await harness.navigateByUrl('/centro-reportes/administrativos', InicioTestComponent);
      expect(TestBed.inject(Router).url).toBe('/inicio');
    });
  }
  it('mantiene acceso de no administrador a ventas autorizadas', async () => {
    await harness.navigateByUrl('/centro-reportes/ventas', ReporteTestComponent);
    expect(TestBed.inject(Router).url).toBe('/centro-reportes/ventas');
  });
  it('deniega sin contexto tenant verificado', async () => {
    verified = false;
    await harness.navigateByUrl('/centro-reportes/administrativos', InicioTestComponent);
    expect(TestBed.inject(Router).url).toBe('/login');
  });
});
