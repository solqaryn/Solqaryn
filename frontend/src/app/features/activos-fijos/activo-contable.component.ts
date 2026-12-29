import { CommonModule } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import type { Activo } from './activos-fijos.service';
import { ActivoContableApi, ActivoContable, EventoContableActivo, OpcionesContablesActivo, ContratoContableEntrada, MovimientoContableEntrada, ReferenciaContableActivo, ClaseReferenciaContable } from './activo-contable.service';

type Accion='depreciacion'|'baja'|'reversion';
type Referencias={items:ReferenciaContableActivo[];pagina:number;total:number;q:string};
const op=()=>crypto.randomUUID().replace(/-/g,'');
const refsVacias=():Referencias=>({items:[],pagina:1,total:0,q:''});
const etiqueta:Record<Accion,string>={depreciacion:'Registrar depreciación',baja:'Dar de baja contablemente sin contraprestación',reversion:'Revertir último movimiento contable'};
type Movimiento=MovimientoContableEntrada&{accion:Accion;unidades:number|null;objetivo:number|null};
const camposActivos=['cuentaActivoId','cuentaAcumuladaId'] as const;
const camposGastos=['cuentaGastoDepreciacionId','cuentaPerdidaBajaId'] as const;

@Component({selector:'app-activo-contable',standalone:true,imports:[CommonModule,FormsModule,MatButtonModule,MatIconModule,MatTooltipModule],templateUrl:'./activo-contable.component.html',styleUrl:'./activo-contable.component.scss'})
export class ActivoContableComponent {
  readonly empresa=input.required<number>();readonly activo=input.required<Activo>();
  private readonly tenant=inject(TenantContextService);private readonly permisos=inject(PermisosRuntimeService);
  private readonly api=inject(ActivoContableApi);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);
  private readonly inicial=this.tenant.contextoVerificado();
  private sec=0;private firmaInicial='';private refSec:Record<ClaseReferenciaContable,number>={activo:0,gasto:0,adquisicion:0};
  readonly contrato=signal<ActivoContable|null>(null);readonly opciones=signal<OpcionesContablesActivo|null>(null);
  readonly eventos=signal<EventoContableActivo[]>([]);readonly pagina=signal(1);readonly total=signal(0);
  readonly configuracion=signal<ContratoContableEntrada|null>(null);readonly movimiento=signal<Movimiento|null>(null);
  readonly referencias=signal<Record<ClaseReferenciaContable,Referencias>>({activo:refsVacias(),gasto:refsVacias(),adquisicion:refsVacias()});
  readonly seleccion=signal<Record<ClaseReferenciaContable,ReferenciaContableActivo[]>>({activo:[],gasto:[],adquisicion:[]});
  readonly cargando=signal(false);readonly ocupado=signal(false);readonly error=signal('');readonly errorReferencia=signal('');
  readonly acciones=computed(()=>{
    const c=this.contrato(),o=this.opciones();if(!c||!o)return [];
    const resultado:Accion[]=[];
    if(!c.dispuestoContablemente&&this.permite('CambiarEstado','Crear'))resultado.push('depreciacion');
    if(!c.dispuestoContablemente&&o.eventoDisposicionId&&this.permite('Confirmar','Crear'))resultado.push('baja');
    if(o.eventoReversibleId&&this.permite('Confirmar','Anular'))resultado.push('reversion');
    return resultado;
  });
  readonly accion=signal<Accion>('depreciacion');
  readonly configuracionValida=computed(()=>{
    const d=this.configuracion();if(!d)return false;
    const ids=[d.cuentaActivoId,d.cuentaAcumuladaId,d.cuentaGastoDepreciacionId,d.cuentaPerdidaBajaId];
    return !!d.asientoAdquisicionId&&ids.every(x=>Number.isSafeInteger(x)&&Number(x)>0)&&new Set(ids).size===4&&
      d.perfilFiscalEsperadoId>0&&!!d.inicio&&Number.isInteger(d.vidaMeses)&&d.vidaMeses>=1&&d.vidaMeses<=1200&&
      (d.metodo===1&&d.vidaUnidades===null||d.metodo===2&&d.vidaUnidades!==null&&d.vidaUnidades>0)&&
      Number.isFinite(d.residual)&&d.residual>=0&&d.residual<this.activo().valorAdquisicion&&!!d.referenciaRegla.trim();
  });
  constructor(){
    effect(()=>{const a=this.activo();this.empresa();++this.sec;this.limpiar();if(this.permite('ConsultarHistorial','Ver')&&a.empresaId===this.empresa())untracked(()=>void this.cargar());});
    this.destroy.onDestroy(()=>{++this.sec;});
  }
  private limpiar(){this.pagina.set(1);this.contrato.set(null);this.opciones.set(null);this.eventos.set([]);this.total.set(0);this.configuracion.set(null);this.movimiento.set(null);this.seleccion.set({activo:[],gasto:[],adquisicion:[]});this.referencias.set({activo:refsVacias(),gasto:refsVacias(),adquisicion:refsVacias()});}
  permite(p:string,f:string){return !this.destroy.destroyed&&this.inicial===this.tenant.contextoVerificado()&&this.empresa()>0&&this.inicial?.empresaId===this.empresa()&&this.activo().empresaId===this.empresa()&&this.permisos.puede('ActivosFijos','Ver')&&this.permisos.puede('ActivosFijos','ConsultarHistorial')&&this.permisos.puede('ActivosFijos',p)&&this.permisos.puede('Finanzas','Ver')&&this.permisos.puede('Finanzas',f);}
  etiqueta(a:Accion){return etiqueta[a];}
  tipoEvento(t:number){return ['','Depreciación','Baja contable','Reversión'][t]??'Movimiento';}
  formato(c:ActivoContable){return '1.'+c.decimales+'-'+c.decimales;}
  private igual(e:number,a:number){return this.empresa()===e&&this.activo().id===a&&this.permite('ConsultarHistorial','Ver');}
  async cargar(){
    if(!this.permite('ConsultarHistorial','Ver'))return;
    const e=this.empresa(),a=this.activo().id,seq=++this.sec;this.cargando.set(true);this.error.set('');
    try{
      const [c,o,h]=await Promise.all([firstValueFrom(this.api.obtener(e,a)),firstValueFrom(this.api.opciones(e,a)),firstValueFrom(this.api.historial(e,a,this.pagina()))]);
      if(seq!==this.sec||!this.igual(e,a))return;
      if(!c.success||!o.success||!h.success||o.data.empresaId!==e||o.data.activoId!==a||
        (c.data!==null&&(c.data.empresaId!==e||c.data.activoId!==a))||h.data.items.some(x=>x.empresaId!==e||x.activoId!==a))throw Error();
      this.contrato.set(c.data);this.opciones.set(o.data);this.eventos.set(h.data.items);this.total.set(h.data.totalCount);
      if(!this.acciones().includes(this.accion())&&this.acciones().length)this.accion.set(this.acciones()[0]);
    }catch{if(seq===this.sec){this.contrato.set(null);this.opciones.set(null);this.eventos.set([]);this.error.set('No fue posible consultar la valoración contable.');}}
    finally{if(seq===this.sec)this.cargando.set(false);}
  }
  mover(n:number){if(this.ocupado()||this.movimiento()||this.configuracion())return;const p=this.pagina()+n;if(p<1||p>Math.max(1,Math.ceil(this.total()/20)))return;this.pagina.set(p);void this.cargar();}
  iniciarContrato(){
    const o=this.opciones(),a=this.activo();if(!o?.perfilFiscalId||!a.activo||this.contrato()||!this.permite('Editar','Crear')||this.ocupado())return;
    this.errorReferencia.set('');this.configuracion.set({asientoAdquisicionId:null,cuentaActivoId:null,cuentaAcumuladaId:null,cuentaGastoDepreciacionId:null,cuentaPerdidaBajaId:null,metodo:1,
      inicio:a.fechaAdquisicion,vidaMeses:12,vidaUnidades:null,residual:0,perfilFiscalEsperadoId:o.perfilFiscalId,referenciaRegla:'',operacionId:op(),versionActivo:a.version});
    this.firmaInicial=JSON.stringify(this.configuracion());
    for(const clase of ['activo','gasto','adquisicion'] as const)void this.buscar(clase,'',1);
  }
  cambiarContrato<K extends keyof ContratoContableEntrada>(k:K,v:ContratoContableEntrada[K]){
    const d=this.configuracion();if(!d||this.ocupado()||d[k]===v)return;
    const n={...d,[k]:v,operacionId:op()};if(k==='metodo'&&v===1)n.vidaUnidades=null;
    const clase:ClaseReferenciaContable|null=k==='asientoAdquisicionId'?'adquisicion':camposActivos.some(x=>x===k)?'activo':camposGastos.some(x=>x===k)?'gasto':null;
    if(clase&&typeof v==='number'){const r=this.referencias()[clase].items.find(x=>x.id===v);if(r)this.seleccion.update(s=>({...s,[clase]:[...s[clase].filter(x=>x.id!==v),r]}));}
    this.configuracion.set(n);
  }
  lista(clase:ClaseReferenciaContable){const d=this.configuracion();const lista=this.referencias()[clase].items;
    if(!d)return lista;const ids=clase==='adquisicion'?[d.asientoAdquisicionId]:clase==='activo'?[d.cuentaActivoId,d.cuentaAcumuladaId]:[d.cuentaGastoDepreciacionId,d.cuentaPerdidaBajaId];
    return [...lista,...this.seleccion()[clase].filter(x=>ids.includes(x.id)&&!lista.some(y=>y.id===x.id))];
  }
  async buscar(clase:ClaseReferenciaContable,q:string,p:number){
    if(!this.configuracion()||!this.permite('Editar','Crear')||p<1)return;
    const e=this.empresa(),a=this.activo().id,seq=++this.refSec[clase];this.errorReferencia.set('');
    try{const r=await firstValueFrom(this.api.referencias(e,a,clase,q,p));if(seq!==this.refSec[clase]||!this.configuracion()||!this.igual(e,a))return;
      if(!r.success)throw Error();this.referencias.update(x=>({...x,[clase]:{items:r.data.items,pagina:p,total:r.data.totalCount,q}}));
    }catch{if(seq===this.refSec[clase])this.errorReferencia.set('No se pudo consultar la referencia contable. Puedes reintentar la búsqueda.');}
  }
  otraPagina(clase:ClaseReferenciaContable,n:number){const r=this.referencias()[clase];if(r.pagina+n>=1&&r.pagina+n<=Math.max(1,Math.ceil(r.total/30)))void this.buscar(clase,r.q,r.pagina+n);}
  iniciarMovimiento(){
    const c=this.contrato(),o=this.opciones(),accion=this.accion();
    if(!c||!o||this.ocupado()||!this.acciones().includes(accion))return;
    this.movimiento.set({accion,fecha:o.fechaCivil,motivo:'',version:c.version,operacionId:op(),unidades:null,objetivo:accion==='baja'?o.eventoDisposicionId:accion==='reversion'?o.eventoReversibleId:null});this.firmaInicial=JSON.stringify(this.movimiento());
  }
  cambiarMovimiento<K extends keyof Movimiento>(k:K,v:Movimiento[K]){const d=this.movimiento();if(d&&!this.ocupado()&&d[k]!==v)this.movimiento.set({...d,[k]:v,operacionId:op()});}
  async cancelar(){if(this.ocupado())return;const c=this.configuracion(),m=this.movimiento();if(!c&&!m)return;
    if(JSON.stringify(c??m)!==this.firmaInicial){if(!await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Valoración contable','Se perderán únicamente los datos sin guardar.')))return;}
    this.configuracion.set(null);this.movimiento.set(null);
  }
  async guardarContrato(){
    const d=this.configuracion();if(!d||!this.configuracionValida()||!this.permite('Editar','Crear')||this.ocupado())return;
    const e=this.empresa(),a=this.activo().id,firma=JSON.stringify(d);this.ocupado.set(true);
    try{
      if(!await this.alerts.confirmar(datosConfirmacionInstitucional('guardar','Contrato de valoración','Vinculará la adquisición ya asentada y congelará método, cuentas y reglas. No crea otro asiento.')))return;
      if(!this.igual(e,a)||!this.permite('Editar','Crear')||firma!==JSON.stringify(this.configuracion()))return;
      const r=await firstValueFrom(this.api.contrato(e,a,d));if(!this.igual(e,a))return;
      if(!r.success||r.data.activoId!==a||r.data.empresaId!==e)throw Error();
      this.configuracion.set(null);this.pagina.set(1);await this.cargar();
      await this.alerts.notificar({titulo:'Operación realizada',mensaje:'Contrato de valoración registrado.',tipo:'success'});
    }catch{await this.alerts.notificar({titulo:'No fue posible guardar',mensaje:'Verifica adquisición, perfil fiscal, cuentas y versión; puedes reintentar la misma operación.',tipo:'error'});}
    finally{this.ocupado.set(false);}
  }
  async guardarMovimiento(){
    const d=this.movimiento(),c=this.contrato(),o=this.opciones();
    if(!d||!c||!o||this.ocupado()||!d.fecha||!d.motivo.trim()||!this.acciones().includes(d.accion)||d.accion!=='depreciacion'&&!d.objetivo||d.accion==='depreciacion'&&c.metodo===2&&!(Number(d.unidades)>0))return;
    const e=this.empresa(),a=this.activo().id,firma=JSON.stringify(d);this.ocupado.set(true);
    try{
      const texto=d.accion==='baja'?'Sólo disposición sin cobro ni pago: valida el asiento de pérdida y conserva la baja física.':d.accion==='reversion'?'Se crea un único contraasiento y se preserva el historial; no reactiva físicamente el activo.':'Se registrará la cuota según el contrato en el período abierto.';
      if(!await this.alerts.confirmar(datosConfirmacionInstitucional('guardar',etiqueta[d.accion],texto)))return;
      if(!this.igual(e,a)||!this.acciones().includes(d.accion)||firma!==JSON.stringify(this.movimiento()))return;
      const body={fecha:d.fecha,motivo:d.motivo,version:d.version,operacionId:d.operacionId};
      const r=await firstValueFrom(d.accion==='depreciacion'?this.api.depreciar(e,a,{...body,unidades:d.unidades}):d.accion==='baja'?this.api.baja(e,a,{...body,eventoDisposicionId:d.objetivo!}):this.api.revertir(e,a,{...body,eventoId:d.objetivo!}));
      if(!this.igual(e,a))return;if(!r.success||r.data.activoId!==a||r.data.empresaId!==e)throw Error();
      this.movimiento.set(null);this.pagina.set(1);await this.cargar();
      await this.alerts.notificar({titulo:'Operación realizada',mensaje:'Movimiento contable registrado.',tipo:'success'});
    }catch{await this.alerts.notificar({titulo:'No fue posible registrar',mensaje:'Revisa período, método, dependencias y versión. Puedes reintentar la misma operación.',tipo:'error'});}
    finally{this.ocupado.set(false);}
  }
}
