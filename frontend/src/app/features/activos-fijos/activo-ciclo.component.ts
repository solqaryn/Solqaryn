import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { ActivosFijosService, Activo, DocumentoActivo, OpcionActivo } from './activos-fijos.service';
import { ActivoCicloApi, EstadoCiclo, EventoActivo, EventoEntrada } from './activo-ciclo.service';

const TIPOS=[{id:1,nombre:'Asignación de custodio'},{id:2,nombre:'Traslado físico'},{id:3,nombre:'Inspección'},{id:4,nombre:'Garantía'},
  {id:5,nombre:'Apertura de reparación'},{id:6,nombre:'Cierre de reparación'},{id:7,nombre:'Programar mantenimiento'},
  {id:8,nombre:'Apertura de mantenimiento'},{id:9,nombre:'Cierre de mantenimiento'},{id:10,nombre:'Baja o disposición'}] as const;
const ESTADOS=['','Operativo','En reparación','En mantenimiento','Dispuesto'];
type Ref='sucursales'|'almacenes'|'ubicaciones'|'custodios';
const op=()=>crypto.randomUUID().replace(/-/g,'');
const nuevo=(version:number,tipo:number):EventoEntrada=>({operacionId:op(),version,tipo,fecha:'',motivo:'',
  sucursalId:null,almacenId:null,ubicacionAlmacenId:null,custodioUsuarioId:null,condicion:null,garantiaHasta:null,
  kilometros:null,horas:null,proximaFecha:null,proximosKilometros:null,proximasHoras:null,costo:null,documentoId:null});
@Component({selector:'app-activo-ciclo',standalone:true,imports:[CommonModule,FormsModule,MatButtonModule,MatIconModule,MatTooltipModule],
  templateUrl:'./activo-ciclo.component.html',styleUrl:'./activo-ciclo.component.scss'})
export class ActivoCicloComponent {
  readonly empresa=input.required<number>();readonly activo=input.required<Activo>();readonly documentos=input.required<DocumentoActivo[]>();
  readonly actualizado=output<Activo>();
  private readonly tenant=inject(TenantContextService);private readonly permisos=inject(PermisosRuntimeService);
  private readonly api=inject(ActivoCicloApi);private readonly refs=inject(ActivosFijosService);private readonly alerts=inject(AppAlertService);
  private readonly destroy=inject(DestroyRef);private readonly inicial=this.tenant.contextoVerificado();
  private sec=0;private refsSec:Record<Ref,number>={sucursales:0,almacenes:0,ubicaciones:0,custodios:0};
  readonly ciclo=signal<EstadoCiclo|null>(null);readonly eventos=signal<EventoActivo[]>([]);readonly total=signal(0);readonly pagina=signal(1);
  readonly borrador=signal<EventoEntrada|null>(null);readonly cargando=signal(false);readonly ocupado=signal(false);readonly error=signal('');
  readonly clase=signal(0);readonly tipo=signal(1);readonly refsOpciones=signal<Record<Ref,OpcionActivo[]>>({sucursales:[],almacenes:[],ubicaciones:[],custodios:[]});
  readonly tipoOpciones=computed(()=>{const p=this.ciclo()?.proyeccion.estado;if(!p||p===4)return [];return TIPOS.filter(t=>{
    if(t.id===10)return p===1&&this.permite('Confirmar');
    if(!this.permite('CambiarEstado'))return false;
    if(p===2)return [3,4,6].includes(t.id);
    if(p===3)return [3,4,9].includes(t.id);
    return ![6,9].includes(t.id);
  });});
  readonly documentosValidos=computed(()=>this.documentos().filter(d=>d.estado===1&&d.empresaId===this.empresa()&&d.activoFijoId===this.activo().id));
  constructor(){effect(()=>{const a=this.activo();if(!this.permite('ConsultarHistorial')||a.empresaId!==this.empresa()){++this.sec;this.ciclo.set(null);this.eventos.set([]);this.borrador.set(null);return;}
    ++this.sec;this.borrador.set(null);this.pagina.set(1);untracked(()=>void this.cargar());});this.destroy.onDestroy(()=>{++this.sec;});}
  permite(accion:string){return !this.destroy.destroyed&&this.inicial===this.tenant.contextoVerificado()&&this.empresa()>0&&this.empresa()===this.inicial?.empresaId&&this.activo().empresaId===this.empresa()&&this.permisos.puede('ActivosFijos','Ver')&&this.permisos.puede('ActivosFijos',accion);}
  estado(id:number){return ESTADOS[id]??'Sin estado';} etiqueta(tipo:number){return TIPOS.find(x=>x.id===tipo)?.nombre??'Evento';}
  exigeDoc(t:number){return [3,4,6,9,10].includes(t);}
  async cargar(){
    if(!this.permite('ConsultarHistorial'))return;const seq=++this.sec,e=this.empresa(),id=this.activo().id;this.cargando.set(true);this.error.set('');
    try{const [s,h,t]=await Promise.all([firstValueFrom(this.api.estado(e,id)),firstValueFrom(this.api.historial(e,id,this.pagina())),firstValueFrom(this.refs.obtenerTipo(e,this.activo().tipoId))]);
      if(seq!==this.sec||!this.permite('ConsultarHistorial')||this.activo().id!==id)return;
      if(!s.success||!h.success||!t.success||t.data.empresaId!==e||s.data.activo.empresaId!==e||s.data.activo.id!==id||h.data.items.some(x=>x.empresaId!==e||x.activoFijoId!==id))throw Error();
      this.clase.set(t.data.clase);this.ciclo.set(s.data);this.eventos.set(h.data.items);this.total.set(h.data.totalCount);if(!this.tipoOpciones().some(t=>t.id===this.tipo())&&this.tipoOpciones().length)this.tipo.set(this.tipoOpciones()[0].id);
    }catch{if(seq===this.sec){this.ciclo.set(null);this.eventos.set([]);this.error.set('No fue posible consultar el ciclo patrimonial.');}}finally{if(seq===this.sec)this.cargando.set(false);}
  }
  mover(n:number){if(this.ocupado()||this.borrador())return;const p=this.pagina()+n;if(p<1||p>Math.max(1,Math.ceil(this.total()/20)))return;this.pagina.set(p);void this.cargar();}
  iniciar(){const t=this.tipoOpciones().find(x=>x.id===this.tipo())??this.tipoOpciones()[0];const c=this.ciclo();if(!t||!c||!c.activo.activo||this.ocupado())return;this.borrador.set(nuevo(c.activo.version,t.id));void this.cargarRef(t.id===1?'custodios':'sucursales','');}
  cambiar<K extends keyof EventoEntrada>(k:K,v:EventoEntrada[K]){
    const d=this.borrador();if(!d||this.ocupado())return;
    if((k==='garantiaHasta'||k==='proximaFecha')&&v==='')v=null as EventoEntrada[K];
    if(d[k]===v)return;const n={...d,[k]:v,operacionId:op()};
    if(k==='sucursalId'){n.almacenId=null;n.ubicacionAlmacenId=null;}
    if(k==='almacenId')n.ubicacionAlmacenId=null;
    this.borrador.set(n);if(k==='sucursalId')void this.cargarRef('almacenes','');if(k==='almacenId')void this.cargarRef('ubicaciones','');
  }
  async cargarRef(ref:Ref,q:string){
    const d=this.borrador();if(!d||!this.permite('ConsultarHistorial'))return;
    if(ref==='custodios'&&d.tipo!==1||ref!=='custodios'&&d.tipo!==2)return;
    const padre=ref==='almacenes'?d.sucursalId:ref==='ubicaciones'?d.almacenId:null;
    if((ref==='almacenes'||ref==='ubicaciones')&&!padre){this.refsOpciones.update(x=>({...x,[ref]:[]}));return;}
    const sel=ref==='sucursales'?d.sucursalId:ref==='almacenes'?d.almacenId:ref==='ubicaciones'?d.ubicacionAlmacenId:d.custodioUsuarioId;
    const seq=++this.refsSec[ref],a=this.activo().id;
    try{const r=await firstValueFrom(this.refs.referencias(this.empresa(),ref,padre,sel,q.slice(0,80)));
      if(!r.success||seq!==this.refsSec[ref]||this.activo().id!==a||!this.borrador()||!this.permite('ConsultarHistorial'))return;
      const rows=r.data.pagina.items,selected=r.data.seleccionada;
      this.refsOpciones.update(x=>({...x,[ref]:selected&&!rows.some(y=>y.id===selected.id)?[selected,...rows]:rows}));
    }catch{if(seq===this.refsSec[ref])this.error.set('No se pudo consultar la referencia.');}
  }
  async cancelar(){const d=this.borrador();if(!d||this.ocupado())return;if(!d.fecha&&!d.motivo&&!d.documentoId){this.borrador.set(null);return;}
    if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Evento patrimonial','Se perderán únicamente los cambios sin guardar.')))this.borrador.set(null);}
  async registrar(){
    const d=this.borrador(),a=this.activo(),e=this.empresa(),accion=d?.tipo===10?'Confirmar':'CambiarEstado';
    if(!d||!a.activo||this.ocupado()||!this.permite(accion)||!d.fecha||!d.motivo.trim()||this.exigeDoc(d.tipo)&&!d.documentoId)return;
    const firma=JSON.stringify(d);this.ocupado.set(true);
    try{const ok=await this.alerts.confirmar(datosConfirmacionInstitucional('guardar',this.etiqueta(d.tipo),d.tipo===10?'La disposición es irreversible y conserva todo el historial. No genera pagos ni asientos.':'El evento se registrará con su responsable y evidencia; no genera compras ni pagos.'));
      if(!ok||!this.permite(accion)||this.activo().id!==a.id||JSON.stringify(this.borrador())!==firma)return;
      const r=await firstValueFrom(this.api.registrar(e,a.id,d));
      if(!this.permite('ConsultarHistorial')||this.activo().id!==a.id)return;
      if(!r.success||r.data.empresaId!==e||r.data.activoFijoId!==a.id||r.data.fichaNueva.empresaId!==e)throw Error();
      const actualizado=await firstValueFrom(this.api.estado(e,a.id));if(!this.permite('ConsultarHistorial')||this.activo().id!==a.id)return;if(!actualizado.success||actualizado.data.activo.empresaId!==e||actualizado.data.activo.id!==a.id)throw Error();
      this.borrador.set(null);this.pagina.set(1);this.actualizado.emit(actualizado.data.activo);
      await this.alerts.notificar({titulo:'Operación realizada',mensaje:'Evento patrimonial registrado.',tipo:'success'});
    }catch{await this.alerts.notificar({titulo:'No fue posible completar la operación',mensaje:'Revisa el estado, evidencias y versión. Puedes reintentar el mismo evento.',tipo:'error'});}finally{this.ocupado.set(false);}
  }
}
