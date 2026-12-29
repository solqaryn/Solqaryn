import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { HistorialComercialButtonComponent } from '../../shared/historial-comercial/historial-comercial-button.component';
import { RegistroGaleriaComponent } from '../../shared/registro-galeria/registro-galeria.component';
import { descargarBlobSeguro } from '../../shared/descarga-segura';
import { ActivoCicloComponent } from './activo-ciclo.component';
import { ActivoContableComponent } from './activo-contable.component';
import { ActivosFijosService, Activo, ActivoEntrada, TipoActivo, TipoEntrada, DocumentoActivo, OpcionesActivo, OpcionActivo, ClaseReferenciaActivo } from './activos-fijos.service';

const CLASES=[{id:1,nombre:'Vehículos y flota'},{id:2,nombre:'Maquinaria'},{id:3,nombre:'Informática y equipos'},{id:4,nombre:'Mobiliario'},{id:5,nombre:'Otros'}] as const;
const CONDICIONES=[{id:1,nombre:'Nuevo'},{id:2,nombre:'Bueno'},{id:3,nombre:'Regular'},{id:4,nombre:'Requiere revisión'},{id:5,nombre:'No operativo'}] as const;
const DOCS=[{id:1,nombre:'Adquisición'},{id:2,nombre:'Título o registro'},{id:3,nombre:'Garantía'},{id:4,nombre:'Manual técnico'},{id:5,nombre:'Otro documento'}] as const;
const vacio=():ActivoEntrada=>({tipoId:0,codigo:'',nombre:'',serie:null,placa:null,fechaAdquisicion:'',valorAdquisicion:0,
  condicion:2,sucursalId:0,almacenId:null,ubicacionAlmacenId:null,custodioUsuarioId:0,garantiaHasta:null,compraId:null,
  referenciaOrigen:null,descripcion:null,version:null});
const copia=(a:Activo):ActivoEntrada=>({tipoId:a.tipoId,codigo:a.codigo,nombre:a.nombre,serie:a.serie,placa:a.placa,
  fechaAdquisicion:a.fechaAdquisicion,valorAdquisicion:a.valorAdquisicion,condicion:a.condicion,sucursalId:a.sucursalId,
  almacenId:a.almacenId,ubicacionAlmacenId:a.ubicacionAlmacenId,custodioUsuarioId:a.custodioUsuarioId,garantiaHasta:a.garantiaHasta,
  compraId:a.compraId,referenciaOrigen:a.referenciaOrigen,descripcion:a.descripcion,version:a.version});
@Component({selector:'app-activos-fijos',standalone:true,imports:[CommonModule,FormsModule,MatButtonModule,MatIconModule,MatTooltipModule,RegistroGaleriaComponent,HistorialComercialButtonComponent,ActivoCicloComponent,ActivoContableComponent],
  templateUrl:'./activos-fijos.component.html',styleUrl:'./activos-fijos.component.scss'})
export class ActivosFijosComponent implements OnInit {
  private readonly tenant=inject(TenantContextService); private readonly permisos=inject(PermisosRuntimeService);
  private readonly api=inject(ActivosFijosService);private readonly alerts=inject(AppAlertService);private readonly destroy=inject(DestroyRef);
  private readonly inicial=this.tenant.contextoVerificado();
  readonly empresa=this.inicial?.empresaId??0;
  readonly clases=CLASES;readonly condiciones=CONDICIONES;readonly docTipos=DOCS;
  readonly modo=signal<'activos'|'tipos'>('activos');
  readonly filas=signal<Activo[]>([]);readonly tipos=signal<TipoActivo[]>([]);readonly tipoOpciones=signal<TipoActivo[]>([]);
  readonly monedaEdicion=signal("");readonly opciones=signal<OpcionesActivo|null>(null);readonly compras=signal<OpcionActivo[]>([]);private secRefs:Record<ClaseReferenciaActivo,number>={sucursales:0,almacenes:0,ubicaciones:0,custodios:0,compras:0};readonly detalle=signal<Activo|null>(null);readonly documentos=signal<DocumentoActivo[]>([]);
  readonly pagina=signal(1);readonly total=signal(0);readonly termino=signal('');readonly cargando=signal(false);
  readonly ocupado=signal(false);readonly error=signal('');readonly editarId=signal<number|null>(null);readonly edicionConHistorial=signal(false);
  readonly borrador=signal<ActivoEntrada|null>(null);readonly tipoBorrador=signal<TipoEntrada|null>(null);
  private readonly original=signal('');readonly cambios=computed(()=>this.original()!==''&&this.original()!==JSON.stringify(this.borrador()??this.tipoBorrador()));
  readonly categoria=computed(()=>this.tipoOpciones().find(x=>x.id===this.borrador()?.tipoId));
  readonly almacenes=computed(()=>this.opciones()?.almacenes.filter(x=>x.padreId===this.borrador()?.sucursalId)??[]);
  readonly ubicaciones=computed(()=>this.opciones()?.ubicaciones.filter(x=>x.padreId===this.borrador()?.almacenId)??[]);
  readonly archivo=signal<File|null>(null);readonly nombreDoc=signal('');readonly tipoDoc=signal(1);readonly retencion=signal(0);
  private docId=crypto.randomUUID().replace(/-/g,'');private secuencia=0;private secDetalle=0;private timer:ReturnType<typeof setTimeout>|null=null;
  constructor(){
    effect(()=>{if(!this.autorizado('Ver')){++this.secuencia;++this.secDetalle;this.filas.set([]);this.tipos.set([]);this.tipoOpciones.set([]);this.opciones.set(null);this.detalle.set(null);this.documentos.set([]);this.compras.set([]);this.cerrar();}});
    this.destroy.onDestroy(()=>{if(this.timer)clearTimeout(this.timer);++this.secuencia;++this.secDetalle;});
  }
  autorizado(a:string){return !this.destroy.destroyed&&this.empresa>0&&this.inicial===this.tenant.contextoVerificado()&&this.permisos.puede('ActivosFijos',a);}
  ngOnInit(){void this.cargar();}
  clase(id:number){return CLASES.find(x=>x.id===id)?.nombre??'Sin clasificar';}
  etiquetaCondicion(id:number){return CONDICIONES.find(x=>x.id===id)?.nombre??'Sin condición';}
  etiquetaDoc(id:number){return DOCS.find(x=>x.id===id)?.nombre??'Documento';}
  cambiarModo(m:'activos'|'tipos'){if(this.ocupado()||this.borrador()||this.tipoBorrador())return;this.detalle.set(null);this.documentos.set([]);++this.secDetalle;this.modo.set(m);this.pagina.set(1);this.termino.set('');void this.cargar();}
  buscar(q:string){this.termino.set(q.slice(0,80));this.pagina.set(1);++this.secuencia;this.cargando.set(true);if(this.timer)clearTimeout(this.timer);this.timer=setTimeout(()=>void this.cargar(),250);}
  mover(n:number){const p=this.pagina()+n;if(p<1||p>Math.max(1,Math.ceil(this.total()/20)))return;this.pagina.set(p);void this.cargar();}
  async cargar(){
    if(!this.autorizado('Ver'))return;
    const sec=++this.secuencia,m=this.modo(),p=this.pagina();this.cargando.set(true);this.error.set('');this.filas.set([]);this.tipos.set([]);
    try{
      if(m==='activos'){const r=await firstValueFrom(this.api.pagina(this.empresa,p,20,this.termino()));if(sec!==this.secuencia||!this.autorizado('Ver'))return;if(!r.success||!Array.isArray(r.data.items)||r.data.items.some(x=>x.empresaId!==this.empresa))throw Error();this.filas.set(r.data.items);this.total.set(r.data.totalCount);}
      else{const r=await firstValueFrom(this.api.tipos(this.empresa,p,20,this.termino()));if(sec!==this.secuencia||!this.autorizado('Ver'))return;if(!r.success||!Array.isArray(r.data.items)||r.data.items.some(x=>x.empresaId!==this.empresa))throw Error();this.tipos.set(r.data.items);this.total.set(r.data.totalCount);}
    }catch{if(sec===this.secuencia&&this.autorizado('Ver'))this.error.set('No se pudo cargar el registro patrimonial.');}
    finally{if(sec===this.secuencia)this.cargando.set(false);}
  }
  async abrir(a?:Activo){
    if(this.ocupado()||this.borrador()||this.tipoBorrador()||!this.autorizado(a?'Editar':'Crear'))return;
    this.detalle.set(null);this.documentos.set([]);++this.secDetalle;this.ocupado.set(true);
    try{const [op,tipos]=await Promise.all([firstValueFrom(this.api.opciones(this.empresa)),firstValueFrom(this.api.tipos(this.empresa,1,50,''))]);
      if(!this.autorizado(a?'Editar':'Crear')||!op.success||!tipos.success||tipos.data.items.some(t=>t.empresaId!==this.empresa))return;
      this.opciones.set(op.data);this.monedaEdicion.set(a?.moneda??op.data.moneda);this.tipoOpciones.set(tipos.data.items);
      if(a&&!tipos.data.items.some(t=>t.id===a.tipoId)){const exacto=await firstValueFrom(this.api.obtenerTipo(this.empresa,a.tipoId));if(!this.autorizado("Editar")||!exacto.success||exacto.data.empresaId!==this.empresa)return;this.tipoOpciones.set([exacto.data,...tipos.data.items]);}
      const d=a?copia(a):vacio();this.editarId.set(a?.id??null);this.edicionConHistorial.set(a?.tieneHistorial===true);this.original.set(JSON.stringify(d));this.borrador.set(d);
      if(a){for(const k of ['sucursales','almacenes','ubicaciones','custodios','compras'] as ClaseReferenciaActivo[])void this.buscarReferencia(k,'');}
      else void this.buscarReferencia('compras','');
    }catch{await this.notificar(false,'No se pudieron cargar las referencias del activo.');}finally{this.ocupado.set(false);}
  }
  abrirTipo(t?:TipoActivo){
    if(this.ocupado()||this.borrador()||this.tipoBorrador()||!this.autorizado(t?'Editar':'Crear'))return;
    const d:TipoEntrada=t?{codigo:t.codigo,nombre:t.nombre,clase:t.clase,exigeSerie:t.exigeSerie,exigePlaca:t.exigePlaca,version:t.version}:
      {codigo:'',nombre:'',clase:5,exigeSerie:false,exigePlaca:false,version:null};
    this.editarId.set(t?.id??null);this.original.set(JSON.stringify(d));this.tipoBorrador.set(d);
  }
  cambiar<K extends keyof ActivoEntrada>(k:K,value:ActivoEntrada[K]){
    const d=this.borrador();if(!d||this.ocupado()||this.editarId()!==null&&['sucursalId','almacenId','ubicacionAlmacenId','custodioUsuarioId','condicion','garantiaHasta'].includes(k)||this.edicionConHistorial()&&['tipoId','codigo','serie','placa','fechaAdquisicion','valorAdquisicion','compraId','referenciaOrigen'].includes(k))return;
    const n={...d,[k]:value};if(k==='sucursalId'){n.almacenId=null;n.ubicacionAlmacenId=null;}if(k==='almacenId')n.ubicacionAlmacenId=null;
    if(k==='tipoId'&&this.tipoOpciones().find(x=>x.id===Number(value))?.clase!==1)n.placa=null;this.borrador.set(n);
    if(k==='sucursalId')void this.buscarReferencia('almacenes','');if(k==='almacenId')void this.buscarReferencia('ubicaciones','');
  }
  async buscarReferencia(clase:ClaseReferenciaActivo,termino:string){
    const d=this.borrador();if(!d||!this.autorizado('Ver'))return;
    const padre=clase==='almacenes'?d.sucursalId:clase==='ubicaciones'?d.almacenId:null;
    if((clase==='almacenes'||clase==='ubicaciones')&&!padre)return;
    const sel=clase==='sucursales'?d.sucursalId:clase==='almacenes'?d.almacenId:clase==='ubicaciones'?d.ubicacionAlmacenId:clase==='custodios'?d.custodioUsuarioId:d.compraId;
    const sec=++this.secRefs[clase];
    try{const r=await firstValueFrom(this.api.referencias(this.empresa,clase,padre,sel,termino.slice(0,80)));
      if(sec!==this.secRefs[clase]||!this.borrador()||!this.autorizado('Ver')||!r.success)return;
      const rows=r.data.pagina.items;const selected=r.data.seleccionada;
      const merged=selected&&!rows.some(x=>x.id===selected.id)?[selected,...rows]:rows;
      if(clase==='compras')this.compras.set(merged);else this.opciones.update(o=>o?{...o,[clase]:merged}:o);
    }catch{if(sec===this.secRefs[clase]&&this.autorizado('Ver'))this.error.set('No se pudieron buscar referencias.');}
  }
  async buscarTipo(termino:string){if(!this.autorizado('Ver')||!this.borrador())return;
    try{const r=await firstValueFrom(this.api.tipos(this.empresa,1,50,termino.slice(0,80)));if(!r.success||!this.autorizado('Ver')||!this.borrador()||r.data.items.some(x=>x.empresaId!==this.empresa))return;
      const selected=this.categoria();this.tipoOpciones.set(selected&&!r.data.items.some(x=>x.id===selected.id)?[selected,...r.data.items]:r.data.items);
    }catch{this.error.set('No se pudieron buscar categorías.');}}
  cambiarTipo<K extends keyof TipoEntrada>(k:K,value:TipoEntrada[K]){
    const d=this.tipoBorrador();if(!d||this.ocupado())return;const n={...d,[k]:value};if(k==='clase'&&Number(value)!==1)n.exigePlaca=false;this.tipoBorrador.set(n);
  }
  private async notificar(ok:boolean,mensaje:string){if(this.autorizado('Ver'))await this.alerts.notificar({titulo:ok?'Operación realizada':'No fue posible completar la operación',mensaje,tipo:ok?'success':'error'});}
  private cerrar(){this.borrador.set(null);this.tipoBorrador.set(null);this.original.set('');this.editarId.set(null);this.edicionConHistorial.set(false);}
  async descartar():Promise<boolean>{
    if(!this.autorizado('Ver')||!this.cambios()){this.cerrar();return true;}if(this.ocupado())return false;
    this.ocupado.set(true);try{const ok=await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Registro patrimonial','Se perderán únicamente los cambios sin guardar.'));if(ok)this.cerrar();return ok;}finally{this.ocupado.set(false);}
  }
  async guardar(){
    const d=this.borrador(),t=this.tipoBorrador(),id=this.editarId(),accion=id===null?'Crear':'Editar';
    if(this.ocupado()||(!d&&!t)||!this.autorizado(accion))return;
    const firma=JSON.stringify(d??t);this.ocupado.set(true);
    try{
      const ok=await this.alerts.confirmar(datosConfirmacionInstitucional('guardar',(d??t)!.nombre,'Se guardará la ficha sin afectar existencias ni contabilidad.'));
      if(!ok||!this.autorizado(accion)||this.editarId()!==id||JSON.stringify(this.borrador()??this.tipoBorrador())!==firma)return;
      const r=d?await firstValueFrom(this.api.guardar(this.empresa,id,{...d,serie:d.serie?.trim()||null,placa:d.placa?.trim()||null,garantiaHasta:d.garantiaHasta||null,referenciaOrigen:d.referenciaOrigen?.trim()||null,descripcion:d.descripcion?.trim()||null})):
        await firstValueFrom(this.api.guardarTipo(this.empresa,id,t!));
      if(!this.autorizado('Ver'))return;if(!r.success||r.data.empresaId!==this.empresa)throw Error();this.cerrar();await this.cargar();await this.notificar(true,'Registro patrimonial guardado.');
    }catch{await this.notificar(false,'Revisa los datos, permisos y la versión del registro.');}finally{this.ocupado.set(false);}
  }
  async estado(r:Activo|TipoActivo,tipo=false){
    const activo=!r.activo,accion=activo?'Activar':'Desactivar';if(this.ocupado()||!this.autorizado(accion))return;this.ocupado.set(true);
    try{if(!await this.alerts.confirmar(datosConfirmacionInstitucional(activo?'activar':'desactivar',r.nombre,'El historial se conserva; no equivale a una baja física.'))||!this.autorizado(accion))return;
      const resp=await firstValueFrom(this.api.estado(this.empresa,r.id,activo,r.version,tipo));if(!this.autorizado('Ver'))return;if(!resp.success||resp.data.empresaId!==this.empresa||resp.data.id!==r.id)throw Error();
      await this.cargar();await this.notificar(true,'Estado actualizado.');}
    catch{await this.notificar(false,'No se pudo actualizar el estado. Revisa dependencias y recarga.');}finally{this.ocupado.set(false);}
  }
  async ver(a:Activo){
    if(this.ocupado()||!this.autorizado('Ver'))return;const seq=++this.secDetalle;this.detalle.set(null);this.documentos.set([]);this.ocupado.set(true);
    try{const r=await firstValueFrom(this.api.obtener(this.empresa,a.id));if(seq!==this.secDetalle||!this.autorizado('Ver')||!r.success||r.data.id!==a.id||r.data.empresaId!==this.empresa)return;
      this.detalle.set(r.data);await this.cargarDocs();}
    catch{await this.notificar(false,'Activo no disponible.');}finally{this.ocupado.set(false);}
  }
  actualizarCiclo(a:Activo){if(this.autorizado('Ver')&&a.empresaId===this.empresa&&this.detalle()?.id===a.id){this.detalle.set(a);void this.cargar();}}
  cerrarDetalle(){if(this.ocupado())return;++this.secDetalle;this.detalle.set(null);this.documentos.set([]);this.archivo.set(null);}
  async cargarDocs(){const a=this.detalle();const seq=this.secDetalle;if(!a||!this.autorizado('Ver'))return;
    try{const r=await firstValueFrom(this.api.documentos(this.empresa,a.id));if(seq===this.secDetalle&&this.detalle()?.id===a.id&&this.autorizado('Ver')&&r.success&&Array.isArray(r.data)&&r.data.every(x=>x.empresaId===this.empresa&&x.activoFijoId===a.id))this.documentos.set(r.data);}
    catch{if(seq===this.secDetalle){this.documentos.set([]);this.error.set('La documentación privada no está disponible.');}}
  }
  seleccionarArchivo(e:Event){const f=(e.target as HTMLInputElement).files?.[0];this.archivo.set(f??null);this.docId=crypto.randomUUID().replace(/-/g,'');if(f)this.nombreDoc.set(f.name.slice(0,160));}
  async anexar(){const a=this.detalle(),f=this.archivo();if(!a?.activo||!f||this.ocupado()||!this.autorizado('Editar'))return;this.ocupado.set(true);
    try{const r=await firstValueFrom(this.api.anexar(this.empresa,a.id,this.docId,this.nombreDoc(),this.tipoDoc(),this.retencion(),f));if(!this.autorizado('Ver')||this.detalle()?.id!==a.id)return;if(!r.success||r.data.empresaId!==this.empresa||r.data.activoFijoId!==a.id)throw Error();this.archivo.set(null);this.nombreDoc.set('');await this.cargarDocs();await this.notificar(true,'Documento privado registrado.');}
    catch{await this.notificar(false,'Documento no registrado. Puedes reintentar la misma carga.');}finally{this.ocupado.set(false);}
  }
  readonly descargarDesdeHistorial=(id:string):void=>{
    const a=this.detalle();const d=this.documentos().find(x=>x.id===id&&x.activoFijoId===a?.id&&x.empresaId===this.empresa&&x.estado===1);
    if(a&&d&&this.autorizado('Ver'))void this.descargar(d);
  };
  readonly puedeDescargarDesdeHistorial=(id:string):boolean=>this.autorizado('Ver')&&this.documentos().some(x=>x.id===id&&x.activoFijoId===this.detalle()?.id&&x.empresaId===this.empresa&&x.estado===1);
  async descargar(d:DocumentoActivo){const a=this.detalle();if(!a||d.estado!==1||this.ocupado()||!this.autorizado('Ver'))return;this.ocupado.set(true);
    try{const b=await firstValueFrom(this.api.descargar(this.empresa,a.id,d.id));if(this.autorizado('Ver')&&this.detalle()?.id===a.id&&!descargarBlobSeguro(b,d.nombre))throw Error();}
    catch{await this.notificar(false,'No se pudo descargar el archivo privado.');}finally{this.ocupado.set(false);}
  }
  async retirar(d:DocumentoActivo){const a=this.detalle();if(!a||this.ocupado()||!this.autorizado('Editar')||d.estado===3)return;this.ocupado.set(true);
    try{const ok=await this.alerts.confirmar(datosConfirmacionInstitucional('desactivar',d.nombre,'Se retira el archivo si la retención lo permite; se conserva el historial.'));
      if(!ok||!this.autorizado('Editar')||this.detalle()?.id!==a.id)return;const r=await firstValueFrom(this.api.retirar(this.empresa,a.id,d.id));if(!this.autorizado('Ver'))return;if(!r.success||r.data.empresaId!==this.empresa||r.data.activoFijoId!==a.id)throw Error();await this.cargarDocs();await this.notificar(true,'Retiro confirmado.');}
    catch{await this.notificar(false,'No se pudo retirar el documento. Revisa el plazo de retención.');}finally{this.ocupado.set(false);}
  }
}
