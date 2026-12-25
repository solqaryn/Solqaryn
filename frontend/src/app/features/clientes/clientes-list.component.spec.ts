import { signal } from '@angular/core';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisoService } from '../../services/permiso.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { Cliente } from '../../core/models/cliente.model';
import { ClienteService } from '../../services/cliente.service';
import { TipoClienteService } from '../../services/tipo-cliente.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ListNavigationStateService } from '../../core/navigation/list-navigation-state.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { ClientesListComponent } from './clientes-list.component';

describe('ClientesListComponent: tabla única con scroll propio', () => {
  const cliente: Cliente = {
    id: 1, nombre: 'Cliente de prueba', telefono: '00000000',
    identidadORTN: '00000000000000', correo: 'cliente@example.test',
    activo: true, totalVentas: 2, totalVendido: 100,
    tipoClienteId: 1, tipoClienteNombre: 'Sin clasificar',
    tipoClienteColorHex: '#808080', fechaCreacion: '2026-01-01'
  };
  let fixture: ComponentFixture<ClientesListComponent>;
  let clientes: Cliente[];
  let puedeOperar: boolean;
  const contexto=signal({empresaId:1,usuarioId:3,rolId:1,rolNombre:'QA',esAdministrador:true});
  const exportar=signal(true),confirmar=vi.fn(),getMisPermisos=vi.fn();
  const getAll = vi.fn();
  const getTipos = vi.fn();

  beforeEach(() => {
    clientes = [cliente];
    puedeOperar = true;exportar.set(true);contexto.set({empresaId:1,usuarioId:3,rolId:1,rolNombre:'QA',esAdministrador:true});confirmar.mockReset().mockResolvedValue(false);getMisPermisos.mockReset().mockReturnValue(of({success:true,data:{permisos:['Clientes:Ver','Clientes:Exportar'],esAdministrador:true}}));
    getAll.mockReset().mockImplementation(() => of({ success: true, data: clientes }));
    getTipos.mockReset().mockImplementation(() => of({ success: true, data: [] }));
    TestBed.configureTestingModule({
      imports: [ClientesListComponent],
      providers: [
        provideRouter([]),
        { provide: ClienteService, useValue: { getAll } },
        { provide: TipoClienteService, useValue: { getAll: getTipos } },
        { provide: PermisosRuntimeService, useValue: { puede: (_:string,accion:string) => accion==='Ver'?true:accion==='Exportar'?exportar():puedeOperar } },
        {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
        {provide:PermisoService,useValue:{getMisPermisos}},
        { provide: ListNavigationStateService, useValue: {
          restore: (_scope: string, _route: unknown, defaults: object) => defaults,
          persist: vi.fn(), clear: vi.fn()
        } },
        { provide: MatSnackBar, useValue: { open: vi.fn() } },
        { provide: AppAlertService, useValue: { confirmar } }
      ]
    });
  });

  async function render(): Promise<HTMLElement> {
    fixture = TestBed.createComponent(ClientesListComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('mantiene las nueve columnas, una sola fila y el paginador fuera del scroll', async () => {
    const root = await render();
    const scroll = root.querySelector<HTMLElement>('.table-scroll')!;
    expect(scroll).toBeTruthy();
    expect(scroll.getAttribute('role')).toBe('region');
    expect(scroll.getAttribute('aria-label')).toBe('Tabla de clientes');
    expect(scroll.tabIndex).toBe(0);
    expect(root.querySelectorAll('table')).toHaveLength(1);
    expect(scroll.querySelectorAll('thead th')).toHaveLength(9);
    expect(scroll.querySelectorAll('tbody tr')).toHaveLength(1);
    expect(scroll.querySelector('tbody tr')?.textContent).toContain(cliente.nombre);
    expect(scroll.querySelectorAll('tbody td')).toHaveLength(9);
    expect(root.querySelector('.cards-mobile')).toBeNull();
    expect(root.querySelector('mat-paginator')).toBeTruthy();
    expect(scroll.querySelector('mat-paginator')).toBeNull();
    expect(scroll.querySelector('[title="Ver detalle"]')).toBeTruthy();
    expect(scroll.querySelector('[title="Editar"]')).toBeTruthy();
    expect(scroll.querySelector('[title="Eliminar"]')).toBeTruthy();
  });

  it('conserva el estado vacío en la misma tabla', async () => {
    clientes = [];
    const root = await render();
    const empty = root.querySelector('.table-scroll tbody td.empty');
    expect(empty?.getAttribute('colspan')).toBe('9');
    expect(empty?.textContent).toContain('No hay clientes');
    expect(root.querySelector('.cards-mobile')).toBeNull();
  });

  it('mantiene las restricciones de permisos sin duplicar acciones', async () => {
    puedeOperar = false;
    const root = await render();
    expect(root.querySelector('.table-scroll .actions [title="Ver detalle"]')).toBeTruthy();
    expect(root.querySelector('.table-scroll .actions [title="Editar"]')).toBeNull();
    expect(root.querySelector('.table-scroll .actions [title="Eliminar"]')).toBeNull();
    const estado=root.querySelector('.table-scroll mat-slide-toggle button[role="switch"]') as HTMLButtonElement;
    expect(estado).not.toBeNull();expect(estado.disabled).toBe(true);
    expect(estado.getAttribute('aria-checked')).toBe('true');
  });

  it('limpia filas, métricas y exportación al recargar; distingue rechazo de vacío y recupera filtros', async () => {
    const root = await render();
    const component = fixture.componentInstance;
    const anterior = new Subject<unknown>();
    getAll.mockReturnValueOnce(anterior);
    component.cargar();
    expect(component.loading()).toBe(true);
    expect(component.clientes()).toEqual([]);
    expect(component.totalCount()).toBe(0);
    expect(component.resumenSegmentos()).toEqual([]);
    const actual = new Subject<unknown>();
    getAll.mockReturnValueOnce(actual);
    component.cargar();
    expect(anterior.observed).toBe(false);
    actual.next({ success: false, data: null });
    fixture.detectChanges();
    expect(component.errorMessage()).toBeTruthy();
    expect(root.querySelector('[role="alert"]')?.textContent).toContain('No fue posible cargar los clientes');
    expect(root.querySelector('table')).toBeNull();
    expect(root.querySelector('mat-paginator')).toBeNull();
    expect(Array.from(root.querySelectorAll('button')).find(b => b.textContent?.includes('Exportar CSV'))?.disabled).toBe(true);
    component.search = cliente.nombre;
    getAll.mockReturnValueOnce(throwError(() => new Error('transporte')));
    component.cargar();
    expect(component.errorMessage()).toBeTruthy();
    component.cargar();
    fixture.detectChanges();
    expect(component.errorMessage()).toBeNull();
    expect(component.clientes()).toEqual([cliente]);
    expect(component.search).toBe(cliente.nombre);
    expect(component.totalCount()).toBe(1);
  });

  it('distingue catálogo rechazado y recupera clasificaciones sin perder clientes', async () => {
    await render();
    const component = fixture.componentInstance;
    getTipos.mockReturnValueOnce(of({ success: false, data: null }));
    component.cargarTiposCliente();
    expect(component.tiposError()).toBeTruthy();
    expect(component.clientes()).toEqual([cliente]);
    expect(component.tiposCliente().map(t => t.id)).toEqual([cliente.tipoClienteId]);
    component.cargarTiposCliente();
    expect(component.tiposError()).toBeNull();
    expect(component.clientes()).toEqual([cliente]);
  });
  it('protege exportación con autorización, contexto y confirmación',async()=>{
    await render();const c=fixture.componentInstance;
    exportar.set(false);await c.exportarCsv();expect(confirmar).not.toHaveBeenCalled();
    exportar.set(true);confirmar.mockResolvedValueOnce(false);await c.exportarCsv();expect(confirmar).toHaveBeenCalledTimes(1);
    let aceptar!:(v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));const p=c.exportarCsv();contexto.set({...contexto(),empresaId:2});
    aceptar(true);await p;expect(c.puedeExportar()).toBe(false);expect(getMisPermisos).not.toHaveBeenCalled();
  });
  it('revalida el permiso explícito con el servidor y no descarga si fue revocado',async()=>{
    await render();const c=fixture.componentInstance;
    confirmar.mockResolvedValueOnce(true);
    getMisPermisos.mockReturnValueOnce(of({success:true,data:{permisos:['Clientes:Ver'],esAdministrador:true}}));
    const click=vi.spyOn(HTMLAnchorElement.prototype,'click');
    try{await c.exportarCsv();expect(getMisPermisos).toHaveBeenCalledWith(1);expect(click).not.toHaveBeenCalled();expect(c.exportando()).toBe(false);}
    finally{click.mockRestore();}
  });
  it('neutraliza operadores de fórmula y conserva escapes CSV',async()=>{
    await render();const cell=(fixture.componentInstance as unknown as {csvCell:(v:string)=>string});
    for(const v of ['=1+1','+123','-1','@SUM(1)','  =1','\t=1','\r=1'])expect(cell.csvCell(v)).toBe('"\''+v+'"');
    expect(cell.csvCell('normal"texto')).toBe('"normal""texto"');
  });
});
