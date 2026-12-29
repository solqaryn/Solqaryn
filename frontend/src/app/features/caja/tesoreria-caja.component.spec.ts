import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { CajaSesionVista, CajaVista } from './caja-flujo-shell.component';
import { TesoreriaCajaComponent } from './tesoreria-caja.component';

describe('TesoreriaCaja PHY01 autoridad del turno activo',()=>{
  let c:TesoreriaCajaComponent;
  const permisos=new Set(['Ver','Crear','Actualizar','Activar','Desactivar','Cerrar']);
  const caja:CajaVista={id:1,nombre:'Caja física',estado:2,sesionActivaId:null,identidadFisicaCompleta:true,codigo:'PHY',sucursalId:1,almacenId:2,ubicacionAlmacenId:3,responsableUsuarioId:9};
  const turno=(id:number,estado:CajaSesionVista['estado'],cajaId=1):CajaSesionVista=>({
    id,cajaId,usuarioId:9,fechaApertura:'2026-12-28T10:00:00Z',fechaCierre:estado===4?'2026-12-28T12:00:00Z':null,estado,
    fondoInicial:25,totalIngresos:0,totalRetiros:0,totalDepositos:0,saldoEsperado:null,saldoContado:null,diferencia:null,
    observacionesArqueo:null,movimientos:[]
  });
  beforeEach(()=>{
    permisos.add('Activar');permisos.add('Desactivar');
    TestBed.configureTestingModule({
      imports:[TesoreriaCajaComponent],
      providers:[provideHttpClient(),provideHttpClientTesting(),
        {provide:PermisosRuntimeService,useValue:{puede:(m:string,a:string)=>m==='Caja'&&permisos.has(a)}},
        {provide:TenantContextService,useValue:{contextoVerificado:signal({empresaId:1})}},
        {provide:AppAlertService,useValue:{confirmar:()=>Promise.resolve(false)}}]
    });
    c=TestBed.createComponent(TesoreriaCajaComponent).componentInstance;
    c.caja.set({...caja});c.cajas.set([{...caja}]);
  });
  it('acredita apertura y cierre sin recargar y deja consulta histórica sin alterar puntero',()=>{
    c['mostrarTurno'](turno(10,1),true);
    expect(c.caja()?.sesionActivaId).toBe(10);expect(c.cajas()[0].sesionActivaId).toBe(10);
    expect(c.turnoActivo(c.caja()!)).toBe(true);
    c['mostrarTurno'](turno(5,4),false);
    expect(c.caja()?.sesionActivaId).toBe(10);expect(c.turnoActivo(c.caja()!)).toBe(true);
    c['mostrarTurno'](turno(10,4),true);
    expect(c.caja()?.sesionActivaId).toBeNull();expect(c.cajas()[0].sesionActivaId).toBeNull();
    expect(c.turnoActivo(c.caja()!)).toBe(false);
  });
  it('no acepta un turno de otra caja ni cambia su identidad histórica',()=>{
    c['mostrarTurno'](turno(10,1),true);
    c['mostrarTurno'](turno(99,4,2),true);
    expect(c.sesion()?.id).toBe(10);expect(c.caja()?.sesionActivaId).toBe(10);
    expect(c.error()).toContain('pertenece a la caja');
  });
  it('exige permiso de estado específico además de Actualizar',()=>{
    expect(c.puedeCambiarEstado(caja)).toBe(true);
    permisos.delete('Desactivar');expect(c.puedeCambiarEstado(caja)).toBe(false);
    permisos.delete('Activar');expect(c.puedeCambiarEstado({...caja,estado:1})).toBe(false);
  });
});
