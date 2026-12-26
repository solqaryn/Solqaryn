import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { CatalogoGeograficoService, GeoTipoTerritorial, GeoTerritorio, GeoTerritorioGlobal, GeoTerritorioGuardar } from '../../services/catalogo-geografico.service';
type Permiso = 'Ver' | 'Crear' | 'Editar' | 'Activar' | 'Desactivar';
type Lookup = 'pais' | 'fuente' | 'nivel' | 'padre' | 'division';
interface Opcion { id:number; nombre:string; orden?:number; nivelId?:number|null; }
interface Editor { id:number|null; datos:GeoTerritorioGuardar; }
@Component({
  selector:'app-catalogo-territorial-dialog', standalone:true,
  imports:[FormsModule,MatDialogModule,MatButtonModule,MatIconModule,MatTooltipModule],
  templateUrl:'./catalogo-territorial-dialog.component.html',styleUrl:'./catalogo-territorial-dialog.component.scss',
})
export class CatalogoTerritorialDialogComponent implements OnInit {
  private readonly api=inject(CatalogoGeograficoService);private readonly auth=inject(AuthService);
  private readonly tenant=inject(TenantContextService);private readonly alerts=inject(AppAlertService);
  private readonly destroy=inject(DestroyRef);private readonly dialog=inject(MatDialogRef<CatalogoTerritorialDialogComponent>);
  readonly plataforma=inject<{plataforma:boolean}>(MAT_DIALOG_DATA).plataforma;
  private readonly sesion=this.auth.generacionSesion();private readonly contexto=this.tenant.contextoVerificado();
  private readonly permisos=signal<ReadonlySet<string>>(new Set());
  readonly ocupado=signal(false);readonly cargando=signal(false);readonly cargandoLookup=signal(false);
  readonly error=signal(false);readonly errorLookup=signal(false);readonly recarga=signal(false);
  readonly filas=signal<GeoTerritorio[]>([]);readonly globales=signal<GeoTerritorioGlobal[]>([]);
  readonly opciones=signal<Opcion[]>([]);readonly total=signal(0);readonly totalLookup=signal(0);
  tipo:GeoTipoTerritorial='Nivel'; pais:Opcion|null=null; buscar=''; pagina=1; filtro:'todos'|'activos'|'inactivos'='todos';
  lookup:Lookup='pais'; buscarLookup=''; paginaLookup=1; editor:Editor|null=null;
  private firmaInicial='';private solicitud=0;private solicitudLookup=0;private nombres=new Map<string,string>();
  private ordenNivel:number|null=null;private nivelPadre:number|null=null;
  constructor(){
    effect(()=>{if(!this.vigente()){this.solicitud++;this.solicitudLookup++;this.filas.set([]);this.globales.set([]);this.opciones.set([]);this.editor=null;this.dialog.close();}});
    this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e=>{if(e.key==='Escape'&&!this.ocupado()){e.preventDefault();void this.cerrar();}});
  }
  ngOnInit(){void this.cargarLookup();}
  vigente():boolean{
    if(this.destroy.destroyed||!this.auth.isAuthenticated()||this.auth.generacionSesion()!==this.sesion)return false;
    return this.plataforma ? this.auth.sesionPlataforma()&&!this.tenant.contextoVerificado() :
      !this.auth.sesionPlataforma()&&!!this.contexto&&!this.contexto.esRevisionPlataforma&&this.tenant.contextoVerificado()===this.contexto;
  }
  puede(p:Permiso){return this.plataforma&&this.vigente()&&this.permisos().has(`ConfiguracionPlataforma:${p}`);}
  private async leer<T>(o:Observable<ApiResponse<T>>):Promise<T>{const r=await firstValueFrom(o.pipe(takeUntilDestroyed(this.destroy)));if(r.success!==true||r.data==null)throw Error('Respuesta no válida');return r.data;}
  private async permisosActuales(){if(!this.plataforma||!this.vigente())return;const p=await this.leer(this.auth.capacidadesPlataforma());if(this.vigente())this.permisos.set(new Set(p));}
  private async avisar(titulo:string,mensaje:string,tipo:'success'|'warning'|'error'){if(this.vigente())await this.alerts.notificar({titulo,mensaje,tipo}).catch(()=>undefined);}
  private mensaje(e:unknown){const x=e as {status?:number;error?:{message?:unknown}};if(x?.status===403)return 'No tienes permiso vigente.';if(x?.status===409)return 'El registro cambió o ya existe. Recarga antes de guardar.';if(x?.status===400&&typeof x.error?.message==='string'&&x.error.message.length<=250)return x.error.message;return 'No se pudo confirmar el resultado. Consulta los datos vigentes.';}
  puedeElegirPadre(){return this.ordenNivel!==null&&this.ordenNivel>1&&this.nivelPadre!==null;}
  nombreTipo(t:GeoTipoTerritorial){return t==='Nivel'?'Niveles':t==='Division'?'Divisiones administrativas':'Localidades';}
  etiqueta(k:Lookup,id:number|null){return id?this.nombres.get(k+':'+id)??'Referencia registrada':'Sin seleccionar';}
  async cargar(){
    if(!this.pais||!this.vigente()||this.ocupado())return;
    const n=++this.solicitud,pais=this.pais.id,tipo=this.tipo;
    this.cargando.set(true);this.error.set(false);this.recarga.set(false);this.filas.set([]);this.globales.set([]);this.total.set(0);
    try{
      await this.permisosActuales();if(n!==this.solicitud||!this.vigente())return;
      if(this.plataforma){
        if(!this.puede('Ver'))throw {status:403};
        const r=await this.leer(this.api.territorioGlobal(tipo,pais,this.buscar,this.pagina,this.filtro==='todos'?undefined:this.filtro==='activos'));
        if(n!==this.solicitud||!this.vigente())return;this.globales.set(r.items);this.filas.set(r.items.map(x=>x.registro));this.total.set(r.total);
      }else{
        const r=await this.leer(this.api.territorioEmpresa(tipo,pais,this.buscar,this.pagina));
        if(n!==this.solicitud||!this.vigente())return;this.filas.set(r.items);this.total.set(r.total);
      }
    }catch(e){if(n===this.solicitud&&this.vigente()){this.error.set(true);await this.avisar('Consulta no disponible',this.mensaje(e),'error');}}
    finally{if(n===this.solicitud)this.cargando.set(false);}
  }
  filtrar(){if(this.editor)return;this.pagina=1;void this.cargar();}
  cambiarTipo(){this.solicitud++;this.filtrar();}
  paginar(d:number){if(this.editor||this.ocupado())return;this.pagina+=d;void this.cargar();}
  async nuevoLookup(tipo:Lookup){this.lookup=tipo;this.buscarLookup='';this.paginaLookup=1;await this.cargarLookup();}
  async cargarLookup(){
    if(!this.vigente()||this.ocupado())return;const n=++this.solicitudLookup,t=this.lookup,pais=this.pais?.id;
    this.opciones.set([]);this.totalLookup.set(0);this.errorLookup.set(false);this.cargandoLookup.set(true);
    try{
      await this.permisosActuales();if(n!==this.solicitudLookup||!this.vigente())return;
      let opciones:Opcion[]=[];let total=0;
      if(t==='pais'){
        if(this.plataforma){const r=await this.leer(this.api.paisesPlataforma(this.buscarLookup,this.paginaLookup,true));opciones=r.items.map(x=>({id:x.pais.id,nombre:x.pais.nombre}));total=r.total;}
        else{const r=await this.leer(this.api.paisesEmpresa(this.buscarLookup,this.paginaLookup));opciones=r.items.map(x=>({id:x.id,nombre:x.nombre}));total=r.total;}
      }else if(t==='fuente'&&this.plataforma&&this.editor){const r=await this.leer(this.api.fuentes(this.buscarLookup,this.paginaLookup));opciones=r.items.map(x=>({id:x.id,nombre:`${x.proveedor} / ${x.version} · ${x.documento}`}));total=r.total;}
      else if(pais&&this.plataforma&&this.editor&&(t!=='padre'||this.puedeElegirPadre())){
        const filtro=t==='padre'&&this.nivelPadre?{nivelId:this.nivelPadre}:{};
        const r=await this.leer(this.api.territorioGlobal(t==='nivel'?'Nivel':'Division',pais,this.buscarLookup,this.paginaLookup,true,filtro));
        opciones=r.items.map(x=>({id:x.registro.id,nombre:`${x.registro.codigo??''} ${x.registro.nombre}`.trim(),orden:x.registro.orden??undefined,nivelId:x.registro.nivelId}));total=r.total;
      }
      if(n!==this.solicitudLookup||!this.vigente())return;this.opciones.set(opciones);this.totalLookup.set(total);
    }catch(e){if(n===this.solicitudLookup&&this.vigente()){this.errorLookup.set(true);await this.avisar('Referencia no disponible',this.mensaje(e),'error');}}
    finally{if(n===this.solicitudLookup)this.cargandoLookup.set(false);}
  }
  buscarOpciones(){this.paginaLookup=1;void this.cargarLookup();}
  paginarOpciones(d:number){this.paginaLookup+=d;void this.cargarLookup();}
  async elegir(o:Opcion){
    if(!this.vigente()||this.ocupado())return;
    if(this.lookup==='pais'&&!this.editor){this.pais=o;this.solicitud++;this.solicitudLookup++;this.filas.set([]);this.globales.set([]);this.pagina=1;this.buscar='';await this.cargar();return;}
    const e=this.editor;if(!e||!this.plataforma)return;
    this.nombres.set(this.lookup+':'+o.id,o.nombre);
    if(this.lookup==='fuente')e.datos.fuenteId=o.id;
    else if(e.id===null&&this.lookup==='nivel'){
      e.datos.nivelId=o.id;e.datos.padreId=null;this.ordenNivel=o.orden??null;this.nivelPadre=null;
      if(this.ordenNivel!==null&&this.ordenNivel>1&&this.pais){
        const pais=this.pais.id,orden=this.ordenNivel-1;
        try {
          const a=await this.leer(this.api.territorioGlobal('Nivel',pais,'',1,true));
          const b=a.total>25?await this.leer(this.api.territorioGlobal('Nivel',pais,'',2,true)):null;
          if(this.editor===e&&e.datos.nivelId===o.id&&this.vigente())this.nivelPadre=[...a.items,...(b?.items??[])].find(x=>x.registro.orden===orden)?.registro.id??null;
        }catch(err){if(this.editor===e)await this.avisar('Nivel padre no disponible',this.mensaje(err),'error');}
      }
    }
    else if(e.id===null&&this.lookup==='padre')e.datos.padreId=o.id;
    else if(e.id===null&&this.lookup==='division')e.datos.divisionId=o.id;
  }
  nuevo(){
    if(!this.pais||!this.puede('Crear')||this.ocupado())return;
    this.editor={id:null,datos:{paisId:this.pais.id,nivelId:null,padreId:null,divisionId:null,orden:this.tipo==='Nivel'?1:null,codigo:null,nombre:'',nombrePlural:this.tipo==='Nivel'?'':null,fuenteId:0,revision:null}};
    this.ordenNivel=null;this.nivelPadre=null;this.firmaInicial=this.firma();void this.nuevoLookup('fuente');
  }
  editar(row:GeoTerritorioGlobal){
    if(!this.puede('Editar')||this.ocupado())return;
    const {id,...rest}=row.registro;this.editor={id,datos:{...rest,fuenteId:row.fuenteId,revision:row.revision}};
    this.firmaInicial=this.firma();void this.nuevoLookup('fuente');
  }
  global(id:number){return this.globales().find(x=>x.registro.id===id);}
  private firma(){return JSON.stringify(this.editor?.datos??null);}
  modificado(){return this.firma()!==this.firmaInicial;}
  valido(){
    const e=this.editor;if(!e||!this.modificado()||this.recarga()||!e.datos.nombre.trim()||e.datos.fuenteId<=0)return false;
    const d=e.datos;
    if(this.tipo==='Nivel')return !!d.nombrePlural?.trim()&&!!d.codigo?.trim()&&!!d.orden&&d.orden>0&&d.orden<=50;
    if(this.tipo==='Division')return !!d.nivelId&&(e.id!==null||(this.ordenNivel===1?!d.padreId:!!d.padreId));
    return !!d.divisionId;
  }
  private async mutar<T>(accion:Permiso,confirmacion:AccionConfirmacion,entidad:string,datos:()=>boolean,enviar:()=>Observable<ApiResponse<T>>){
    if(!this.puede(accion)||this.ocupado()||this.recarga())return false;
    const r=await ejecutarConfirmacionInstitucional({
      ocupado:this.ocupado,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.puede(accion),datosVigentes:datos,
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(confirmacion,entidad,'Solo modifica el catálogo territorial global.')),
      aceptar:x=>x===true,ejecutar:async(_,vigente)=>{await this.permisosActuales();if(!vigente())throw {status:403};return this.leer(enviar());}
    });
    if(r.estado==='ejecutada'){await this.avisar('Operación realizada','Catálogo territorial actualizado.','success');return true;}
    if(r.estado==='resultado-incierto'){this.recarga.set(true);await this.avisar('Operación no confirmada',this.mensaje(r.error),'error');}
    return false;
  }
  async guardar(){
    const e=this.editor;if(!e||!this.valido())return;const tipo=this.tipo,firma=this.firma(),dto=structuredClone(e.datos);
    const ok=await this.mutar(e.id===null?'Crear':'Editar',e.id===null?'crear':'guardar',dto.nombre,()=>this.editor===e&&this.tipo===tipo&&this.firma()===firma&&this.valido(),()=>this.api.guardarTerritorio(tipo,e.id,dto));
    if(ok&&this.vigente()){this.editor=null;this.solicitudLookup++;await this.nuevoLookup('pais');await this.cargar();}
  }
  async estado(row:GeoTerritorioGlobal){
    const tipo=this.tipo,activo=!row.activo;
    if(await this.mutar(activo?'Activar':'Desactivar',activo?'activar':'desactivar',row.registro.nombre,()=>!this.editor&&this.tipo===tipo&&this.globales().some(x=>x.registro.id===row.registro.id&&x.revision===row.revision),()=>this.api.estadoTerritorio(tipo,row.registro.id,activo,row.revision)))await this.cargar();
  }
  async cancelar(){
    if(this.ocupado())return false;if(!this.editor)return true;
    if(this.modificado()){
      const firma=this.firma();const r=await ejecutarConfirmacionInstitucional({ocupado:this.ocupado,autoridad:()=>this.vigente()?this.sesion:null,permisoVigente:()=>this.vigente(),datosVigentes:()=>this.firma()===firma,solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Formulario territorial','Se descartan solo los cambios no guardados.')),aceptar:x=>x===true,ejecutar:async()=>true});
      if(r.estado!=='ejecutada')return false;
    }
    this.editor=null;this.solicitudLookup++;await this.nuevoLookup('pais');if(this.recarga())await this.cargar();return true;
  }
  async cerrar(){if(!this.ocupado()&&await this.cancelar())this.dialog.close();}
}
