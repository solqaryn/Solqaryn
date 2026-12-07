import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ProveedoresListComponent } from './proveedores-list.component';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

describe('Proveedores: estado de error accesible y recuperacion', () => {
  let fixture: ComponentFixture<ProveedoresListComponent>;
  let http: HttpTestingController;
  const registro = { id: 1, nombre: 'Proveedor sintetico', activo: true, totalCompras: 0,
    totalComprado: 0, fechaCreacion: '2026-01-01T00:00:00Z' };
  const ok = (data: unknown[]) => ({ success: true, data, message: '', errors: [] });
  const get = () => http.expectOne(req => req.method === 'GET' && req.url.endsWith('/proveedores'));
  const render = () => { fixture.detectChanges(); return fixture.nativeElement as HTMLElement; };
  const fail = (req: ReturnType<typeof get>) => req.flush({ message: 'SYNTHETIC_PRIVATE_ERROR' },
    { status: 503, statusText: 'Service Unavailable' });
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProveedoresListComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: PermisosRuntimeService, useValue: { puede: () => false } },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
        { provide: AppAlertService, useValue: {} }]
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ProveedoresListComponent);
    fixture.detectChanges();
  });
  afterEach(() => http.verify());
  it('distingue HTTP 503 de lista vacia y recupera con un GET al reintentar', () => {
    fail(get());
    const root = render();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron cargar');
    expect(root.textContent).not.toContain('No hay proveedores registrados');
    expect(root.textContent).not.toContain('SYNTHETIC_PRIVATE_ERROR');
    const retry = root.querySelector<HTMLButtonElement>('.load-error button');
    expect(retry?.textContent).toContain('Reintentar');
    retry!.click();
    render();
    expect(fixture.componentInstance.loading()).toBe(true);
    get().flush(ok([]));
    expect(render().textContent).toContain('No hay proveedores registrados');
    expect(root.querySelector('[role="alert"]')).toBeNull();
  });
  it('oculta datos antiguos cuando una nueva carga falla', () => {
    get().flush(ok([registro]));
    expect(render().textContent).toContain(registro.nombre);
    fixture.componentInstance.cargar();
    fail(get());
    expect(render().textContent).not.toContain(registro.nombre);
    expect(fixture.componentInstance.proveedores()).toEqual([]);
    expect(fixture.componentInstance.errorCarga()).toBe(true);
  });
  it('ignora respuestas obsoletas sin esconder una carga nueva correcta', () => {
    const primera = get();
    fixture.componentInstance.cargar();
    get().flush(ok([registro]));
    fail(primera);
    expect(render().textContent).toContain(registro.nombre);
    expect(fixture.componentInstance.errorCarga()).toBe(false);
    expect(fixture.componentInstance.loading()).toBe(false);
  });
});
