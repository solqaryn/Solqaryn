import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { CentroReportesComponent } from './centro-reportes.component';

@Component({standalone:true,template:'<p>Contenido de ventas autorizado</p>'})
class ReporteVentasFixture {}

describe('QA lote 38: centro de reportes, navegación autorizada y recuperación', () => {
  const inicial: TenantContextoVerificado = {usuarioId:1,empresaId:1,rolId:1,rolNombre:'Operador',esAdministrador:false};
  const contexto = signal<TenantContextoVerificado | null>(inicial);
  const cargado = signal(true);
  const permisos = {
    puede: vi.fn((_modulo: string, _accion: string) => false),
    esAdministrador: vi.fn(() => false),
    cargado,
    cargar: vi.fn(() => {cargado.set(true); return of(true);})
  };
  beforeEach(async () => {
    vi.resetAllMocks();
    contexto.set(inicial);
    cargado.set(true);
    permisos.puede.mockReturnValue(false);
    permisos.esAdministrador.mockReturnValue(false);
    permisos.cargar.mockImplementation(() => {cargado.set(true); return of(true);});
    await TestBed.configureTestingModule({
      imports:[CentroReportesComponent],
      providers:[provideRouter([{path:'centro-reportes',component:CentroReportesComponent,children:[
        {path:'ventas',component:ReporteVentasFixture,data:{modulo:'Ventas',accion:'Ver'}}
      ]}]),{provide:PermisosRuntimeService,useValue:permisos},
        {provide:TenantContextService,useValue:{contextoVerificado:contexto}}]
    }).compileComponents();
  });
  function crear() {
    const fixture=TestBed.createComponent(CentroReportesComponent);
    fixture.detectChanges();
    return fixture;
  }
  function links(element: HTMLElement): string[] {
    return Array.from(element.querySelectorAll('nav a')).map(link=>link.getAttribute('href') ?? '');
  }
  it('expone navegación accesible de inventario sólo para permisos autorizados', () => {
    permisos.puede.mockImplementation((m,a)=>(m==='Inventario' && a==='Ver') ||
      (m==='MovimientosInventario' && a==='ConsultarHistorial'));
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(e.querySelector('section[aria-labelledby="centro-reportes-title"]')).not.toBeNull();
    expect(e.querySelector('nav[aria-label="Tipos de reportes disponibles"]')).not.toBeNull();
    expect(links(e)).toEqual(['/centro-reportes/inventario/valorizacion','/centro-reportes/inventario/kardex',
      '/centro-reportes/inventario/stock-health','/centro-reportes/inventario/reconciliacion']);
    expect(permisos.cargar).toHaveBeenCalledTimes(1);
  });
  it('mantiene fail-closed la superficie sin reportes autorizados', () => {
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(links(e)).toEqual([]);
    expect(e.querySelector('router-outlet')).toBeNull();
    expect(e.querySelector('[role="status"]')?.textContent).toContain('No tienes reportes habilitados');
  });
  it('no expone reportes administrativos sólo por rol sin permiso', () => {
    permisos.esAdministrador.mockReturnValue(true);
    const f=crear();
    expect(links(f.nativeElement)).toEqual([]);
  });
  it.each([
    ['Ventas',['/centro-reportes/ventas','/centro-reportes/rentabilidad']],
    ['Compras',['/centro-reportes/compras']],
    ['Finanzas',['/centro-reportes/financieros']],
    ['MovimientosInventario',['/centro-reportes/inventario/kardex']]
  ] as const)('reconcilia accesos comerciales y financieros para %s', (modulo,esperadas) => {
    permisos.puede.mockImplementation((m,a)=>m===modulo && a===(modulo==='MovimientosInventario'?'ConsultarHistorial':'Ver'));
    const f=crear();
    expect(links(f.nativeElement)).toEqual(esperadas);
  });
  it('reconcilia las nueve rutas hijas registradas con la navegación completa', () => {
    permisos.puede.mockReturnValue(true);
    permisos.esAdministrador.mockReturnValue(true);
    const f=crear();
    const hijos=routes.find(r=>r.path==='centro-reportes')?.children ?? [];
    expect(hijos).toHaveLength(9);
    expect(links(f.nativeElement).sort()).toEqual(hijos.map(r=>'/centro-reportes/'+r.path).sort());
    expect(new Set(links(f.nativeElement)).size).toBe(9);
  });
  it('distingue carga de permisos de falta de permisos y oculta el outlet hasta respuesta válida', () => {
    cargado.set(false);
    permisos.puede.mockReturnValue(true);
    const pending=new Subject<boolean>();
    permisos.cargar.mockReturnValue(pending);
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(e.querySelector('[role="status"]')?.textContent).toContain('Verificando permisos');
    expect(links(e)).toEqual([]); expect(e.querySelector('router-outlet')).toBeNull();
    cargado.set(true); pending.next(true); pending.complete(); f.detectChanges();
    expect(links(e).length).toBeGreaterThan(0);
  });
  it.each(['rechazo','vacio','error'])('recupera carga fallida sin exponer navegación: %s', caso => {
    cargado.set(false); permisos.puede.mockReturnValue(true);
    if(caso==='rechazo') permisos.cargar.mockReturnValueOnce(of(false));
    if(caso==='vacio') permisos.cargar.mockReturnValueOnce(EMPTY);
    if(caso==='error') permisos.cargar.mockReturnValueOnce(throwError(()=>new Error('red')));
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(links(e)).toEqual([]);
    expect(e.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron verificar');
    (e.querySelector('button') as HTMLButtonElement).click(); f.detectChanges();
    expect(links(e).length).toBeGreaterThan(0);
    expect(permisos.cargar).toHaveBeenCalledTimes(2);
  });
  it('oculta rutas y descarta respuesta tardía tras cambio de empresa', () => {
    cargado.set(false); permisos.puede.mockReturnValue(true);
    const pending=new Subject<boolean>(); permisos.cargar.mockReturnValue(pending);
    const f=crear(),e:HTMLElement=f.nativeElement;
    contexto.set({...inicial,empresaId:2});
    cargado.set(true); pending.next(true); pending.complete(); f.detectChanges();
    expect(links(e)).toEqual([]); expect(e.querySelector('router-outlet')).toBeNull();
    expect(e.querySelector('[role="alert"]')?.textContent).toContain('contexto empresarial cambió');
    f.componentInstance.recargar();
    expect(permisos.cargar).toHaveBeenCalledTimes(1);
  });
  it('revalida la entrada principal aunque cargado indique una solicitud anterior fallida', () => {
    cargado.set(true);
    permisos.cargar.mockReturnValueOnce(of(false));
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(permisos.cargar).toHaveBeenCalledTimes(1);
    expect(links(e)).toEqual([]);
    expect(e.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron verificar');
  });
  it('reutiliza la autorización de la ruta hija y retira sólo el reporte que pierde permiso', async () => {
    permisos.puede.mockImplementation((m,a)=>a==='Ver' && (m==='Ventas'||m==='Finanzas'));
    const harness=await RouterTestingHarness.create('/centro-reportes/ventas');
    const e=harness.routeNativeElement!;
    expect(e.textContent).toContain('Contenido de ventas autorizado');
    expect(permisos.cargar).not.toHaveBeenCalled();
    permisos.puede.mockImplementation((m,a)=>m==='Finanzas'&&a==='Ver');
    harness.detectChanges();
    expect(links(e)).toEqual(['/centro-reportes/financieros']);
    expect(e.textContent).not.toContain('Contenido de ventas autorizado');
    expect(e.querySelector('[role="alert"]')?.textContent).toContain('Ya no tienes permiso');
  });
  it('revoca navegación ya visible al perder el contexto verificado', () => {
    permisos.puede.mockReturnValue(true);
    const f=crear(),e:HTMLElement=f.nativeElement;
    expect(links(e).length).toBeGreaterThan(0);
    contexto.set(null); f.detectChanges();
    expect(links(e)).toEqual([]); expect(e.querySelector('router-outlet')).toBeNull();
  });
});
