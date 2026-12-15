import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { SessionActivityService } from '../../core/auth/session-activity.service';
import { ApiAvailabilityService } from '../../core/auth/api-availability.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { environment } from '../../../environments/environment';

const api = environment.apiUrl.replace(/\/$/, '') + '/tenant-context';
describe('Login personal-preference lifecycle', () => {
  let http: HttpTestingController;
  let navigations: string[];
  let permisoReply: Observable<unknown>;
  let cargas: number;
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('solqaryn_token', 'fixture-actor');
    navigations = [];
    permisoReply = of(null);
    cargas = 0;
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, LoginComponent],
      providers: [
        { provide: AuthService, useValue: { isAuthenticated: () => true } },
        { provide: SessionActivityService, useValue: {} },
        { provide: ApiAvailabilityService, useValue: { estado: () => 'inactivo' } },
        { provide: PermisosRuntimeService, useValue: {
          limpiar: () => undefined, cargar: () => { cargas++; return permisoReply; }, rutaInicialPermitida: () => '/perfil'
        } },
        { provide: Router, useValue: { navigateByUrl: (url: string) => { navigations.push(url); return Promise.resolve(true); } } },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: EmpresaIdentidadService, useValue: {
          usarPlataforma: () => undefined, logoUrl: () => null, nombreSistema: () => 'SOLQARYN',
          descripcionSistema: () => 'Fixture', mensajeLogin: () => 'Fixture',
          mostrarCopyright: () => false, copyright: () => ''
        } }
      ]
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => { http.verify(); localStorage.clear(); });

  it('does not destroy the selector or cancel POST after GET confirms the context', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    http.expectOne(`${api}/empresas`).flush({ success: true, data: [{ empresaId: 7, nombre: 'Empresa' }] });
    http.expectOne(`${api}/preferencia/resolver`).flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    http.expectOne(`${api}/7`).flush({ success: true, data: {
      usuarioId: 3, empresaId: 7, rolId: 4, rolNombre: 'Operador', esAdministrador: false
    } });
    const save = http.expectOne(`${api}/preferencia/recordar`);
    expect(TestBed.inject(TenantContextService).tieneContextoVerificado()).toBe(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-tenant-selector')).not.toBeNull();
    expect(save.cancelled).toBe(false);
    expect(navigations).toEqual([]);
    save.flush({ codigo: 'OK', empresaId: 7, version: 1 });
    await fixture.whenStable();
    expect(navigations).toEqual(['/perfil']);
    expect(fixture.componentInstance.esperandoSeleccion()).toBe(false);
  });

  it('ignores duplicate confirmations and never routes a replaced session on a late permission response', async () => {
    const late = new Subject<boolean>();
    permisoReply = late;
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    http.expectOne(`${api}/empresas`).flush({ success: true, data: [{ empresaId: 7, nombre: 'Empresa' }] });
    http.expectOne(`${api}/preferencia/resolver`).flush({ codigo: 'SIN_PREFERENCIA', empresaId: null, version: null });
    http.expectOne(`${api}/7`).flush({ success: true, data: {
      usuarioId: 3, empresaId: 7, rolId: 4, rolNombre: 'Operador', esAdministrador: false
    } });
    http.expectOne(`${api}/preferencia/recordar`).flush({ codigo: 'OK', empresaId: 7, version: 1 });
    fixture.componentInstance.tenantConfirmado();
    fixture.componentInstance.tenantConfirmado();
    expect(cargas).toBe(1);
    expect(navigations).toEqual([]);
    localStorage.setItem('solqaryn_token', 'fixture-replacement');
    late.next(true);
    late.complete();
    await fixture.whenStable();
    expect(navigations).toEqual([]);
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});
