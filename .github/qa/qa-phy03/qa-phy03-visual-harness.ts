import { Component, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { LoteExpedienteComponent } from './app/features/inventario/lote-expediente.component';
import { LoteExpedienteService } from './app/services/lote-expediente.service';
import { TenantContextService } from './app/core/auth/tenant-context.service';
import { PermisosRuntimeService } from './app/core/auth/permisos-runtime.service';
import { AppAlertService } from './app/shared/alerts/app-alert.service';
import { FormatoRegionalService } from './app/shared/localizacion/formato-regional.service';

const lector = new URLSearchParams(location.search).get('modo') === 'lector';
const identidad=signal({ usuarioId:1, empresaId:2, rolId:3, rolNombre:'QA visual', esAdministrador:false });
const evento={empresaId:2,varianteId:3,loteId:4,partidaId:5,eventoId:6,etapa:1,detalleOrigenId:7,recepcionId:8,recepcionDetalleId:7,numeroRecepcion:'RC-QA-VISUAL-SINTETICO-12345678901234567890',fechaEventoUtc:'2026-12-29T01:20:00.000Z'};
const evidencia={id:'a'.repeat(32),eventoId:6,partidaId:5,tipo:2,etapa:1,detalleOrigenId:7,recepcionId:8,recepcionDetalleId:7,numeroRecepcion:evento.numeroRecepcion,fechaEventoUtc:evento.fechaEventoUtc,fechaRegistroUtc:evento.fechaEventoUtc,responsableUsuarioId:1,retencionDias:0,retenerHastaUtc:evento.fechaEventoUtc,mime:'application/pdf',bytes:600,estado:1,retiradoUtc:null};

@Component({selector:'app-root',standalone:true,imports:[LoteExpedienteComponent],
  template:'<main><header>QA · prueba visual aislada</header><app-lote-expediente [varianteId]="3" [loteId]="4"/></main>',
  styles:[`main{max-width:420px;width:calc(100vw - 120px);margin:24px auto;min-width:0}header{font-size:12px;margin:0 0 8px} @media (min-width:768px){main{width:420px;margin:24px auto}}`]
})
class QaPhy03VisualHarness {}

bootstrapApplication(QaPhy03VisualHarness,{providers:[
  provideAnimations(),
  {provide:TenantContextService,useValue:{contextoVerificado:identidad}},
  {provide:PermisosRuntimeService,useValue:{puede:(modulo:string,accion:string)=>modulo!=='Ventas'&&(accion==='Ver'||!lector)}},
  {provide:FormatoRegionalService,useValue:{estado:()=>({locale:'es-HN',zona:'America/Tegucigalpa',moneda:'HNL',precision:2})}},
  {provide:AppAlertService,useValue:{confirmar:async()=>false}},
  {provide:LoteExpedienteService,useValue:{consultar:(_empresa:number,_variante:number,_lote:number,_desde:number,ev:number|null)=>of({success:true,data:{eventos:[evento],evidencias:ev===6?[evidencia]:[],puedeAnexar:!lector,puedeRetirar:!lector,siguienteDesdeEvento:null}})}}
]}).catch(()=>{throw new Error('QA_VISUAL_BOOTSTRAP')});
