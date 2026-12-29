import { signal, type Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { of, Subject } from 'rxjs';
import { AuthService } from '../core/auth/auth.service';
import { TenantContextService, type TenantContextoVerificado } from '../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../core/auth/permisos-runtime.service';
import { AppAlertService } from '../shared/alerts/app-alert.service';
import { CatalogoGeograficoService } from '../services/catalogo-geografico.service';
import { TipoCambioService } from '../services/tipo-cambio.service';
import { CatalogoDocumentosDialogComponent } from '../features/configuracion/catalogo-documentos-dialog.component';
import { CatalogoTelefoniaDialogComponent } from '../features/configuracion/catalogo-telefonia-dialog.component';
import { CatalogoMonedasDialogComponent } from '../features/configuracion/catalogo-monedas-dialog.component';
import { CatalogoFiscalRegionalDialogComponent } from '../features/configuracion/catalogo-fiscal-regional-dialog.component';
import { CatalogoTipoCambioDialogComponent } from '../features/configuracion/catalogo-tipo-cambio-dialog.component';

const ok=<T>(data:T)=>({success:true,data,message:'',errors:[]});
const vacio=ok({items:[],total:0,pagina:1,tamano:25});
const lectura=vi.fn();
const capacidades=vi.fn();
const ctx:TenantContextoVerificado={usuarioId:1,empresaId:1,rolId:1,rolNombre:'Lectura',esAdministrador:false};
function configurar(plataforma=true){
  capacidades.mockReturnValue(of(ok(['ConfiguracionPlataforma:Ver'])));
  TestBed.configureTestingModule({providers:[
    {provide:AuthService,useValue:{generacionSesion:signal(1),isAuthenticated:signal(true),sesionPlataforma:signal(plataforma),capacidadesPlataforma:capacidades}},
    {provide:TenantContextService,useValue:{contextoVerificado:signal(plataforma?null:ctx)}},
    {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
    {provide:HttpClient,useValue:{get:lectura}},
    {provide:CatalogoGeograficoService,useValue:{telefoniaGlobal:lectura}},
    {provide:TipoCambioService,useValue:{listar:lectura,destinos:lectura}},
    {provide:AppAlertService,useValue:{confirmar:vi.fn(async()=>false),notificar:vi.fn(async()=>undefined)}},
    {provide:MatDialogRef,useValue:{close:vi.fn(),keydownEvents:()=>of()}},
    {provide:MAT_DIALOG_DATA,useValue:{plataforma}}
  ]});
}
beforeEach(()=>vi.resetAllMocks());
const casos:[Type<{cargar(p:number):Promise<void>}>,string][]=[
  [CatalogoDocumentosDialogComponent,'Sin reglas para estos filtros.'],
  [CatalogoTelefoniaDialogComponent,'No hay reglas con estos filtros.'],
  [CatalogoMonedasDialogComponent,'Sin especificaciones.'],
  [CatalogoFiscalRegionalDialogComponent,'No hay perfiles registrados.'],
  [CatalogoTipoCambioDialogComponent,'Sin tasas registradas.']
];
describe('AUD01 estados residuales en catálogos regionales',()=>{
  it.each(casos)('catálogo %s distingue carga, fallo, vacío confirmado y permiso',async (component,empty)=>{
    configurar();
    const pendiente=new Subject<unknown>();lectura.mockReturnValue(pendiente);
    const f=TestBed.createComponent(component);f.detectChanges();
    await Promise.resolve();await Promise.resolve();f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Procesando');
    expect(el.textContent).not.toContain(empty);
    expect(lectura).toHaveBeenCalledTimes(1);
    pendiente.error(new Error('detalle privado'));
    await f.whenStable();f.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo');
    expect(el.textContent).not.toContain(empty);
    expect(el.textContent).not.toContain('detalle privado');
    lectura.mockReturnValue(of(vacio));
    await f.componentInstance.cargar(1);f.detectChanges();
    expect(el.textContent).toContain(empty);
    expect(el.querySelector('[role=alert]')).toBeNull();
    const llamadas=lectura.mock.calls.length;
    capacidades.mockReturnValue(of(ok([])));
    await f.componentInstance.cargar(1);f.detectChanges();
    expect(el.querySelector('[role=alert]')).not.toBeNull();
    expect(el.textContent).not.toContain(empty);
    expect(lectura.mock.calls.length).toBe(llamadas);
  });
  it('destinos de cotización empresarial no confunde error con ausencia de tasas',async()=>{
    configurar(false);const pendiente=new Subject<unknown>();lectura.mockReturnValue(pendiente);
    const f=TestBed.createComponent(CatalogoTipoCambioDialogComponent);f.detectChanges();
    const el=f.nativeElement as HTMLElement;
    expect(el.textContent).not.toContain('No hay destinos con tasa vigente.');
    pendiente.error(new Error('detalle privado'));await f.whenStable();f.detectChanges();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No se pudo');
    expect(el.textContent).not.toContain('No hay destinos con tasa vigente.');
    expect(el.textContent).not.toContain('detalle privado');
    lectura.mockReturnValue(of(vacio));
    await f.componentInstance.unidades(false,1);f.detectChanges();
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(el.textContent).toContain('No hay destinos con tasa vigente.');
  });
});
