import { CommonModule } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal, computed, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { firstValueFrom } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { VitrinaComercialService } from './vitrina-comercial.service';
import { Campana, CampanaEntrada, ClaseOpcion, Opcion, copiar, nuevaCampana, errores, campanaValida,
  opcionesVacias, paginaValida, opcionValida, coincideGuardado, campoUtc, desdeCampoUtc, TIPOS, ESTADOS, MODOS, vigente } from './vitrina-comercial.model';

@Component({
  selector:'app-vitrina-comercial', standalone:true,
  imports:[CommonModule,FormsModule,MatButtonModule,MatIconModule,MatTooltipModule],
  templateUrl:'./vitrina-comercial.component.html', styleUrl:'./vitrina-comercial.component.scss'
})
export class VitrinaComercialComponent implements OnInit {
  private readonly tenant=inject(TenantContextService);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly api=inject(VitrinaComercialService);
  private readonly alerts=inject(AppAlertService);
  private readonly destroy=inject(DestroyRef);
  private readonly inicial=this.tenant.contextoVerificado();
  private readonly modulo='VitrinaComercial';
  readonly tipos=TIPOS;readonly estados=ESTADOS;readonly modos=MODOS;
  readonly clases:ClaseOpcion[]=['productos','categorias'];
  readonly filas=signal<Campana[]>([]);readonly pagina=signal(1);readonly total=signal(0);readonly termino=signal('');
  readonly cargando=signal(false);readonly error=signal('');readonly aviso=signal('');
  readonly ocupado=signal(false);readonly conflicto=signal(false);
  readonly borrador=signal<CampanaEntrada|null>(null);readonly original=signal<CampanaEntrada|null>(null);
  readonly editarId=signal<number|null>(null);readonly preview=signal(false);
  readonly seleccion=signal<Record<ClaseOpcion,Opcion[]>>({productos:[],categorias:[]});
  readonly catalogo=signal(opcionesVacias());
  readonly errores= computed(()=>this.borrador()?errores(this.borrador()!):[]);
  readonly cambios=computed(()=>JSON.stringify(this.borrador())!==JSON.stringify(this.original()));
  readonly campoUtc=campoUtc;readonly vigente=vigente;readonly ahora=()=>Date.now();
  private secuencia=0;private secOpciones={productos:0,categorias:0};
  private temporizador:ReturnType<typeof setTimeout>|null=null;
  private tOpciones:Partial<Record<ClaseOpcion,ReturnType<typeof setTimeout>>>={};
  constructor(){
    effect(()=>{if(!this.autorizado('Ver')){++this.secuencia;this.borrador.set(null);this.original.set(null);this.filas.set([]);this.catalogo.set(opcionesVacias());this.seleccion.set({productos:[],categorias:[]});}});
    this.destroy.onDestroy(()=>{if(this.temporizador)clearTimeout(this.temporizador);for(const t of Object.values(this.tOpciones))if(t)clearTimeout(t);});
  }
  autorizado(accion:string):boolean {
    return !this.destroy.destroyed && !!this.inicial && this.inicial===this.tenant.contextoVerificado() && this.permisos.puede(this.modulo,accion);
  }
  ngOnInit(){void this.cargar();}
  buscar(v:string){this.termino.set(v.slice(0,80));this.pagina.set(1);++this.secuencia;this.filas.set([]);this.cargando.set(true);if(this.temporizador)clearTimeout(this.temporizador);this.temporizador=setTimeout(()=>void this.cargar(),250);}
  mover(delta:number){const p=this.pagina()+delta;if(p<1||p>Math.ceil(this.total()/10))return;this.pagina.set(p);void this.cargar();}
  async cargar(){
    if(!this.autorizado('Ver'))return;
    const sec=++this.secuencia,pagina=this.pagina();this.cargando.set(true);this.error.set('');this.filas.set([]);
    try{const r=await firstValueFrom(this.api.pagina(this.inicial!.empresaId,pagina,10,this.termino()));
      if(sec!==this.secuencia||!this.autorizado('Ver'))return;
      if(!r.success||!paginaValida(r.data,pagina,10,campanaValida)||new Set(r.data.items.map(x=>x.id)).size!==r.data.items.length)throw Error('respuesta');
      this.filas.set(r.data.items);this.total.set(r.data.totalCount);
    }catch{if(sec===this.secuencia&&this.autorizado('Ver'))this.error.set('No se pudieron cargar las campañas.');}
    finally{if(sec===this.secuencia)this.cargando.set(false);}
  }
  abrir(c?:Campana){
    if(this.ocupado()||this.borrador()||this.cargando()||!this.autorizado(c?'Editar':'Crear'))return;
    if(c&&!this.filas().some(x=>x.id===c.id&&x.version===c.version))return;
    const d=c?copiar(c):nuevaCampana();this.editarId.set(c?.id??null);this.original.set(copiar(d));
    this.borrador.set(d.tipo===6?this.rankingDefaults(d):copiar(d));
    this.preview.set(false);this.conflicto.set(false);this.aviso.set('');this.catalogo.set(opcionesVacias());
    this.seleccion.set({productos:[],categorias:[]});for(const clase of this.clases)void this.cargarOpciones(clase);
  }
  actualizar<K extends keyof CampanaEntrada>(k:K,v:CampanaEntrada[K]){
    if(this.ocupado()||this.conflicto()||!this.borrador()||!this.autorizado(this.editarId()===null?'Crear':'Editar'))return;this.borrador.update(d=>{if(!d)return null;const next={...d,[k]:v};return k==='tipo'?(next.tipo===6?this.rankingDefaults(next):copiar(next)):next;});
  }
  private rankingDefaults(d:CampanaEntrada):CampanaEntrada {return {...d,modo:2,rankingDias:d.rankingDias??30,rankingCanal:d.rankingCanal??1,rankingCriterio:d.rankingCriterio??1};}
  fecha(k:'inicio'|'fin',v:string){this.actualizar(k,desdeCampoUtc(v));}
  buscarOpcion(clase:ClaseOpcion,v:string){
    this.catalogo.update(c=>({...c,[clase]:{...c[clase],termino:v.slice(0,80),pagina:1,items:[],cargando:true}}));++this.secOpciones[clase];
    const t=this.tOpciones[clase];if(t)clearTimeout(t);this.tOpciones[clase]=setTimeout(()=>void this.cargarOpciones(clase),250);
  }
  moverOpcion(clase:ClaseOpcion,delta:number){
    const c=this.catalogo()[clase],p=c.pagina+delta;if(p<1||p>Math.ceil(c.total/12))return;
    this.catalogo.update(a=>({...a,[clase]:{...c,pagina:p}}));void this.cargarOpciones(clase);
  }
  async cargarOpciones(clase:ClaseOpcion){
    if(!this.borrador()||!this.autorizado('Ver'))return;
    const sec=++this.secOpciones[clase],c=this.catalogo()[clase],ids=[...this.borrador()![clase]];
    this.catalogo.update(a=>({...a,[clase]:{...c,items:[],cargando:true,error:''}}));
    try{const r=await firstValueFrom(this.api.opciones(this.inicial!.empresaId,clase,c.pagina,12,c.termino,ids));
      if(sec!==this.secOpciones[clase]||!this.borrador()||!this.autorizado('Ver'))return;
      if(!r.success||!paginaValida(r.data.pagina,c.pagina,12,opcionValida)||!Array.isArray(r.data.seleccionadas)||
         !r.data.seleccionadas.every(x=>opcionValida(x)&&ids.includes(x.id))||
         new Set(r.data.pagina.items.map(x=>x.id)).size!==r.data.pagina.items.length||new Set(r.data.seleccionadas.map(x=>x.id)).size!==r.data.seleccionadas.length)throw Error('respuesta');
      this.catalogo.update(a=>({...a,[clase]:{...a[clase],items:r.data.pagina.items,total:r.data.pagina.totalCount,cargando:false}}));
      this.seleccion.update(a=>({...a,[clase]:r.data.seleccionadas}));
    }catch{if(sec===this.secOpciones[clase]&&this.borrador())this.catalogo.update(a=>({...a,[clase]:{...a[clase],items:[],cargando:false,error:'No se pudo cargar el catálogo.'}}));}
  }
  marcar(clase:ClaseOpcion,o:Opcion){
    const d=this.borrador();if(!d||this.ocupado()||this.conflicto()||!this.autorizado(this.editarId()===null?'Crear':'Editar')||!o.activa||d[clase].includes(o.id)||d[clase].length>=100)return;
    if(!this.catalogo()[clase].items.some(x=>x.id===o.id&&x.activa))return;
    this.actualizar(clase,[...d[clase],o.id].sort((a,b)=>a-b));this.seleccion.update(s=>({...s,[clase]:[...s[clase],o]}));void this.cargarOpciones(clase);
  }
  quitar(clase:ClaseOpcion,id:number){
    const d=this.borrador();if(!d||this.ocupado()||this.conflicto()||!this.autorizado(this.editarId()===null?'Crear':'Editar'))return;this.actualizar(clase,d[clase].filter(x=>x!==id));this.seleccion.update(s=>({...s,[clase]:s[clase].filter(x=>x.id!==id)}));void this.cargarOpciones(clase);
  }
  opcion(clase:ClaseOpcion,id:number){return this.seleccion()[clase].find(x=>x.id===id);}
  puedeEstado(c:CampanaEntrada,anterior:CampanaEntrada|null):boolean{
    return (c.estado!==2||this.autorizado('Activar'))&&(anterior?.estado!==2||c.estado===2||this.autorizado('Desactivar'));
  }
  estadoDisponible(estado:number):boolean {const d=this.borrador();return !!d&&this.puedeEstado({...d,estado},this.original());}
  puedeGuardar():boolean{
    const c=this.borrador();return !!c&&!this.ocupado()&&!this.conflicto()&&this.autorizado(this.editarId()===null?'Crear':'Editar')&&
      this.errores().length===0&&this.puedeEstado(c,this.original())&&this.clases.every(k=>!this.catalogo()[k].cargando&&!this.catalogo()[k].error&&c[k].every(id=>this.opcion(k,id)?.activa===true));
  }
  async guardar(){
    if(!this.puedeGuardar())return;
    const d=this.borrador()!,id=this.editarId(),accion=id===null?'Crear':'Editar',firma=JSON.stringify(d);
    const respuesta=await ejecutarConfirmacionInstitucional({
      ocupado:this.ocupado,autoridad:()=>this.tenant.contextoVerificado(),permisoVigente:()=>this.autorizado(accion)&&this.puedeEstado(d,this.original()),
      datosVigentes:()=>this.editarId()===id&&JSON.stringify(this.borrador())===firma&&!this.conflicto(),
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('guardar',d.titulo,'Se guardará una versión. La vista previa no publica.')),
      aceptar:v=>v===true,ejecutar:()=>firstValueFrom(this.api.guardar(this.inicial!.empresaId,id,copiar(d)))
    });
    if(!this.autorizado('Ver'))return;
    if(respuesta.estado==='ejecutada'){
      const r=respuesta.resultado;
      if(r.success&&coincideGuardado(r.data,d,id)){
        this.cerrar();await this.cargar();this.aviso.set('Campaña guardada.');return;
      }
    }
    if(respuesta.estado==='resultado-incierto'||respuesta.estado==='resultado-desactualizado'||respuesta.estado==='ejecutada'){
      this.conflicto.set(true);this.aviso.set('No se pudo confirmar la escritura. Descarta y recarga antes de volver a guardar.');
    }
  }
  private cerrar(){++this.secOpciones.productos;++this.secOpciones.categorias;this.borrador.set(null);this.original.set(null);this.preview.set(false);this.catalogo.set(opcionesVacias());this.seleccion.set({productos:[],categorias:[]});this.editarId.set(null);this.conflicto.set(false);}
  async descartar():Promise<boolean>{
    if(this.ocupado())return false;
    if(!this.borrador()||!this.cambios()){this.cerrar();return true;}
    if(!this.autorizado('Ver')){this.cerrar();return true;}
    this.ocupado.set(true);
    try{const ok=await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Campaña de vitrina','Se perderán únicamente cambios sin guardar.'));
      if(!this.autorizado('Ver')){this.cerrar();return true;}
      if(ok){this.cerrar();void this.cargar();}return ok;
    }catch{return false;}finally{this.ocupado.set(false);}
  }
}
