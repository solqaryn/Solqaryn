import { Component, OnInit, signal, inject, ViewChild, TemplateRef, effect, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { EmpresaAdministracionCardComponent } from '../configuracion/empresa-administracion-card.component';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { firstValueFrom, from, Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { RechazoOperacion,clasificarResultadoError,mensajeConfirmado } from '../../shared/alerts/resultado-institucional';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { GRUPOS_NAVEGACION, EnlaceNavegacion, GrupoNavegacion } from '../../shared/navigation/app-navigation-menu.config';
import { RolService } from '../../services/rol.service';
import { UsuarioService } from '../../services/usuario.service';
import { PermisoService } from '../../services/permiso.service';
import { EmpresaService, EmpresaResumen, EditarPublicacionEmpresa, PublicacionEmpresaVista, ModalidadPublicacion, VinculacionDominioVista } from '../../services/empresa.service';
import { AuditoriaService } from '../../services/auditoria.service';
import { AuditoriaListComponent } from '../auditoria/auditoria-list.component';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { Rol } from '../../core/models/rol.model';
import { Usuario } from '../../core/models/usuario.model';
import { MatrizPlataforma } from '../../core/models/permiso.model';
import { PlanModulosPlataforma } from '../../core/models/suscripcion-saas.model';

type RecursoPlataforma='roles'|'usuarios'|'empresas'|'planes'|'modulos'|'revision';
@Component({
  selector:'app-plataforma',standalone:true,
  imports:[FormsModule,RouterLink,MatButtonModule,MatIconModule,MatTooltipModule,MatSlideToggleModule,MatDialogModule,MatFormFieldModule,MatInputModule,MatSelectModule,EmpresaAdministracionCardComponent,AuditoriaListComponent],
  templateUrl:'./plataforma.component.html',
  styleUrl:'./plataforma.component.scss'
})
export class PlataformaComponent implements OnInit {
  readonly auth=inject(AuthService);
  private readonly tenant=inject(TenantContextService);
  private readonly runtime=inject(PermisosRuntimeService);
  private readonly router=inject(Router);
  private readonly alerts=inject(AppAlertService);
  private readonly rolesSvc=inject(RolService);
  private readonly usuariosSvc=inject(UsuarioService);
  private readonly permisosSvc=inject(PermisoService);
  private readonly empresasSvc=inject(EmpresaService);
  private readonly planesSvc=inject(SuscripcionSaaSService);
  private readonly auditoriaSvc=inject(AuditoriaService);
  private readonly dialog=inject(MatDialog);
  @ViewChild('seccionPlataformaModal') private seccionPlataformaModal?:TemplateRef<unknown>;
  @ViewChild('rolGlobalModal') private rolGlobalModal?:TemplateRef<unknown>;
  @ViewChild('rolDetalleModal') private rolDetalleModal?:TemplateRef<unknown>;
  @ViewChild('rolMatrizModal') private rolMatrizModal?:TemplateRef<unknown>;
  @ViewChild('empresasGestionModal') private empresasGestionModal?:TemplateRef<unknown>;
  @ViewChild('planGlobalModal') private planGlobalModal?:TemplateRef<unknown>;
  @ViewChild('planDetalleModal') private planDetalleModal?:TemplateRef<unknown>;
  @ViewChild('asignacionPlanModal') private asignacionPlanModal?:TemplateRef<unknown>;
  @ViewChild('publicacionEmpresaModal') private publicacionEmpresaModal?:TemplateRef<unknown>;
  @ViewChild('administradorEmpresaModal') private administradorEmpresaModal?:TemplateRef<unknown>;
  private seccionRef?:MatDialogRef<unknown>;
  private operacionRef?:MatDialogRef<unknown>;
  private readonly seccionGen=signal<number|null>(null);
  private readonly operacionGen=signal<number|null>(null);
  private readonly operacionAutoridad=signal<{modulo:string;accion:string}|null>(null);
  rolDetalle:Rol|null=null;
  planDetalle:PlanModulosPlataforma|null=null;
  rolBusqueda='';
  planBusqueda='';
  empresaBusqueda='';
  @ViewChild('usuarioGlobalModal') private usuarioGlobalModal?:TemplateRef<unknown>;
  @ViewChild('usuarioGlobalDetalleModal') private usuarioGlobalDetalleModal?:TemplateRef<unknown>;
  @ViewChild('usuarioGlobalConversionModal') private usuarioGlobalConversionModal?:TemplateRef<unknown>;
  private usuarioModalRef?:MatDialogRef<unknown>;
  private readonly usuarioModalGen=signal<number|null>(null);
  private readonly usuarioModalModo=signal<'Crear'|'Editar'|'Ver'|'Conversion'|null>(null);
  usuarioDetalle:Usuario|null=null;
  usuarioBusqueda='';
  usuarioEstado='todos';
  usuarioPagina=1;
  readonly usuarioTamanoPagina=20;
  constructor(){
    effect(()=>{
      const gen=this.usuarioModalGen(), modo=this.usuarioModalModo(), vigente=this.auth.generacionSesion();
      const permiso=modo==='Conversion'?this.puede('UsuariosPlataforma','AsignarRol')&&this.puede('ConfiguracionPlataforma','Editar'):
        modo?this.puede('UsuariosPlataforma',modo):false;
      if(gen!==null&&(!this.auth.sesionPlataforma()||gen!==vigente||!permiso))
        untracked(()=>this.usuarioModalRef?.close(false));
      const seccionGen=this.seccionGen(),operacionGen=this.operacionGen(),autoridad=this.operacionAutoridad();
      const puedeOperacion=autoridad?this.puede(autoridad.modulo,autoridad.accion):false;
      if(operacionGen!==null&&(!this.auth.sesionPlataforma()||operacionGen!==vigente||!puedeOperacion))
        untracked(()=>this.operacionRef?.close(false));
      if(seccionGen!==null&&(!this.auth.sesionPlataforma()||seccionGen!==vigente||!this.tabDisponible(this.tab)))
        untracked(()=>this.seccionRef?.close(false));
    });
  }
  readonly ocupado=signal(false);
  readonly loading=signal(false);
  readonly error=signal('');
  readonly mensaje=signal('');
  readonly requiereRecarga=signal(false);
  private readonly seccionesBloqueadas=new Set<PlataformaComponent['tab']>();
  private readonly recursosDesactualizados=new Set<RecursoPlataforma>();
  roles:Rol[]=[];usuarios:Usuario[]=[];empresas:EmpresaResumen[]=[];planes:PlanModulosPlataforma[]=[];modulos:string[]=[];
  revisionEmpresas:{id:number;nombre:string}[]=[];
  private revisionPermisos=new Set<string>();
  empresaRevisionId=0;motivoRevision='';
  empresaPlanId=0;planAsignarId=0;planActualId=0;planActualNombre='';suscripcionActualId:number|null=null;
  empresaPublicacionId=0; publicacionActual:PublicacionEmpresaVista|null=null; vinculacionDominio:VinculacionDominioVista|null=null;
  publicacionForm:EditarPublicacionEmpresa={slug:'',publicada:false,slugAutorizado:false,subdominioAutorizado:false,dominioPropioAutorizado:false,slugHabilitado:false,subdominioHabilitado:false,dominioPropioHabilitado:false,slugPrivadoHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,dominioPropio:null,principal:'ninguna',version:null};
  empresaAdminId=0;adminForm={nombreUsuario:'',nombreCompleto:'',password:''};
  rolForm={id:0,nombre:'',descripcion:''};
  usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0};
  planForm:PlanModulosPlataforma={id:0,codigo:'',nombre:'',activo:true,modulos:[],respaldos:{habilitado:false,retencionSemanas:null,maxMiB:null}};
  rolMatrizId=0;matriz:MatrizPlataforma|null=null;
  conversionUsuarioId=0;conversionEmpresaId=0;conversionMotivo='';
  tab:'revision'|'roles'|'usuarios'|'planes'|'auditoria'='revision';

  puede(modulo:string,accion:string):boolean{return this.auth.puedePlataforma(modulo,accion);}
  private vigente(gen:number):boolean{return this.auth.isAuthenticated()&&this.auth.sesionPlataforma()&&this.auth.generacionSesion()===gen;}
  ngOnInit():void{void this.recargar();}
  private async notificar(tipo:'success'|'warning'|'error'|'info',titulo:string,mensaje:string,gen=this.auth.generacionSesion()):Promise<void>{
    if(!this.vigente(gen))return;
    this.error.set('');this.mensaje.set('');
    try{await this.alerts.notificar({tipo,titulo,mensaje});}catch{/* No duplicar una alerta ni reintentar una acción por error visual. */}
  }
  private recursosTab(tab:PlataformaComponent['tab']):RecursoPlataforma[]{
    return tab==='planes'?['empresas','planes','modulos']:tab==='roles'?['roles']:tab==='usuarios'?['usuarios','roles']:tab==='revision'?['revision']:[];
  }
  private async leerRecursos(recursos:readonly RecursoPlataforma[],gen:number):Promise<boolean>{
    const leer=<T>(peticion:Observable<ApiResponse<T>>,aplicar:(d:T)=>void)=>firstValueFrom(peticion).then(r=>{
      if(!this.vigente(gen))throw new Error('Sesión cambiada.');
      if(r?.success!==true||r.data==null)throw new Error('Lectura no confirmada.');aplicar(r.data);
    });
    const tareas:Promise<void>[]=[];
    for(const recurso of new Set(recursos)){
      let tarea:Promise<void>|undefined;
      if(recurso==='roles'&&this.puede('RolesPlataforma','Ver'))tarea=leer(this.rolesSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Roles inválidos');this.roles=d;});
      if(recurso==='usuarios'&&this.puede('UsuariosPlataforma','Ver'))tarea=leer(this.usuariosSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Usuarios inválidos');this.usuarios=d;});
      if(recurso==='empresas'&&this.puede('ConfiguracionPlataforma','Ver'))tarea=leer(this.empresasSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Empresas inválidas');this.empresas=d;});
      if(recurso==='planes'&&this.puede('ConfiguracionPlataforma','Ver'))tarea=leer(this.planesSvc.planesPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Planes inválidos');this.planes=d;});
      if(recurso==='modulos'&&this.puede('ConfiguracionPlataforma','Ver'))tarea=leer(this.planesSvc.catalogoModulosPlataforma(),d=>{if(!Array.isArray(d)||!d.every(x=>typeof x==='string'))throw new Error('Módulos inválidos');this.modulos=d;});
      if(recurso==='revision'&&this.puede('RevisionPlataforma','Ver'))tarea=leer(this.auth.catalogoRevision(),d=>{if(!Array.isArray(d.empresas)||!Array.isArray(d.permisos))throw new Error('Revisión inválida');this.revisionEmpresas=d.empresas;this.revisionPermisos=new Set(d.permisos);});
      if(tarea)tareas.push(tarea.then(()=>{this.recursosDesactualizados.delete(recurso);},err=>{this.recursosDesactualizados.add(recurso);throw err;}));
    }
    const resultados=await Promise.allSettled(tareas);return this.vigente(gen)&&resultados.every(r=>r.status==='fulfilled');
  }
  private async actualizarSeccion(tab:PlataformaComponent['tab'],recursos:readonly RecursoPlataforma[]=this.recursosTab(tab),gen=this.auth.generacionSesion()):Promise<boolean>{
    const ok=await this.leerRecursos(recursos,gen);
    if(!this.vigente(gen))return false;
    if(ok)this.seccionesBloqueadas.delete(tab);else this.seccionesBloqueadas.add(tab);
    if(this.tab===tab)this.requiereRecarga.set(!ok);
    return ok;
  }
  async recargar():Promise<void>{
    if(this.loading()||!this.auth.sesionPlataforma())return;
    const gen=this.auth.generacionSesion();this.loading.set(true);this.error.set('');this.mensaje.set('');
    try{
      await firstValueFrom(this.auth.capacidadesPlataforma());
      if(!this.vigente(gen))return;
      // Sólo se consulta la sección abierta; la entrada no carga seis listados.
      if(!this.tabDisponible(this.tab))this.tab=(['revision','roles','usuarios','planes','auditoria'] as const).find(tab=>this.tabDisponible(tab))??'revision';
      const tab=this.tab,ok=await this.actualizarSeccion(tab,this.recursosTab(tab),gen);
      if(!ok&&this.vigente(gen))await this.notificar('error','Consulta no confirmada','No se pudo actualizar esta sección. Reintenta la consulta antes de guardar.',gen);
    }catch{if(this.vigente(gen)){this.seccionesBloqueadas.add(this.tab);this.requiereRecarga.set(true);await this.notificar('error','Acceso no confirmado','No fue posible confirmar la autoridad vigente de plataforma.',gen);}}
    finally{if(this.vigente(gen))this.loading.set(false);}
  }
  tabDisponible(tab:string):boolean{
    return tab==='revision'?this.puede('RevisionPlataforma','Ver'):
      tab==='roles'?this.puede('RolesPlataforma','Ver'):
      tab==='usuarios'?this.puede('UsuariosPlataforma','Ver'):
      tab==='auditoria'?this.puede('AuditoriaPlataforma','Ver'):
      this.puede('ConfiguracionPlataforma','Ver');
  }
  tituloSeccion():string{return ({revision:'Revisión de módulos del ERP',roles:'Roles y permisos',usuarios:'Usuarios de plataforma',planes:'Empresas y módulos',auditoria:'Auditoría global'} as const)[this.tab];}
  abrirSeccion(tab:PlataformaComponent['tab']):void{
    if(!this.seccionPlataformaModal||this.seccionRef||this.ocupado()||!this.auth.sesionPlataforma()||!this.tabDisponible(tab))return;
    this.tab=tab;this.error.set('');this.mensaje.set('');this.requiereRecarga.set(true);const ref=this.dialog.open(this.seccionPlataformaModal,modalInstitucional('xl',{ariaLabel:this.tituloSeccion()}));
    this.seccionRef=ref;this.seccionGen.set(this.auth.generacionSesion());
    const gen=this.auth.generacionSesion();this.loading.set(true);void this.actualizarSeccion(tab,this.recursosTab(tab),gen).then(async ok=>{if(!ok&&this.vigente(gen)&&this.seccionRef===ref)await this.notificar('error','Consulta no confirmada','No se pudo actualizar esta sección. Recarga antes de operar.',gen);}).finally(()=>{if(this.vigente(gen))this.loading.set(false);});
    ref.afterClosed().subscribe(()=>{if(this.seccionRef!==ref)return;this.seccionRef=undefined;this.seccionGen.set(null);this.empresaRevisionId=0;this.motivoRevision='';this.usuarioModalRef?.close(false);this.operacionRef?.close(false);this.error.set('');this.mensaje.set('');});
  }
  async cerrarSeccion():Promise<void>{
    const ref=this.seccionRef;if(!ref||this.usuarioModalRef||this.operacionRef||this.ocupado())return;
    const gen=this.auth.generacionSesion();
    if(this.tab==='revision'&&(this.empresaRevisionId||this.motivoRevision.trim())){
      this.ocupado.set(true);try{if(!await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Revisión de módulos','Se descartará la selección sin abrir otra sesión.'))||!this.vigente(gen)||this.seccionRef!==ref)return;}finally{this.ocupado.set(false);}
    }
    if(this.vigente(gen)&&this.seccionRef===ref)ref.close(false);
  }
  private operacionInicial: string | null = null;
  private usuarioInicial: string | null = null;
  private firmaOperacion(): string {
    return JSON.stringify([
      { ...this.rolForm, nombre:this.rolForm.nombre.trim(), descripcion:this.rolForm.descripcion.trim() },
      this.matriz,
      { ...this.planForm, codigo:this.planForm.codigo.trim(), nombre:this.planForm.nombre.trim(), modulos:[...this.planForm.modulos].sort() },
      this.empresaPlanId,this.planAsignarId,this.empresaAdminId,this.empresaPublicacionId,this.publicacionForm,
      {nombreUsuario:this.adminForm.nombreUsuario.trim(),nombreCompleto:this.adminForm.nombreCompleto.trim(),tienePassword:!!this.adminForm.password}
    ]);
  }
  private firmaUsuario(): string {
    const u=this.usuarioForm;
    return JSON.stringify([{id:u.id,nombreUsuario:u.nombreUsuario.trim(),nombreCompleto:u.nombreCompleto.trim(),rolId:u.rolId,tienePassword:!!u.password},
      this.conversionUsuarioId,this.conversionEmpresaId,this.conversionMotivo.trim()]);
  }
  operacionModificada():boolean{return this.operacionInicial!==null&&this.operacionInicial!==this.firmaOperacion();}
  usuarioModificado():boolean{return this.usuarioInicial!==null&&this.usuarioInicial!==this.firmaUsuario();}
  private abrirOperacion(template:TemplateRef<unknown>|undefined,titulo:string,tamano:'m'|'l'|'xl',modulo:string,accion:string):MatDialogRef<unknown>|undefined{
    if(!template||this.operacionRef||this.usuarioModalRef||!this.seccionRef||!this.puede(modulo,accion))return;
    const ref=this.dialog.open(template,modalInstitucional(tamano,{ariaLabel:titulo}));this.operacionRef=ref;this.operacionInicial=this.firmaOperacion();this.operacionGen.set(this.auth.generacionSesion());this.operacionAutoridad.set({modulo,accion});
    ref.afterClosed().subscribe(()=>{if(this.operacionRef!==ref)return;this.operacionRef=undefined;this.operacionInicial=null;this.operacionGen.set(null);this.operacionAutoridad.set(null);this.rolDetalle=null;this.rolForm={id:0,nombre:'',descripcion:''};this.matriz=null;this.rolMatrizId=0;this.planDetalle=null;this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[],respaldos:{habilitado:false,retencionSemanas:null,maxMiB:null}};this.empresaPlanId=0;this.planAsignarId=0;this.planActualId=0;this.planActualNombre='';this.suscripcionActualId=null;this.empresaPublicacionId=0;this.publicacionActual=null;this.vinculacionDominio=null;this.publicacionForm={slug:'',publicada:false,slugAutorizado:false,subdominioAutorizado:false,dominioPropioAutorizado:false,slugHabilitado:false,subdominioHabilitado:false,dominioPropioHabilitado:false,slugPrivadoHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,dominioPropio:null,principal:'ninguna',version:null};this.empresaAdminId=0;this.adminForm={nombreUsuario:'',nombreCompleto:'',password:''};});
    return ref;
  }
  cerrarConsultaOperacion():void{this.operacionRef?.close(false);}
  capacidadesEmpresas(){return {ver:this.puede('ConfiguracionPlataforma','Ver'),crear:this.puede('ConfiguracionPlataforma','Crear'),editar:this.puede('ConfiguracionPlataforma','Editar'),activar:this.puede('ConfiguracionPlataforma','Activar'),desactivar:this.puede('ConfiguracionPlataforma','Desactivar'),eliminar:this.puede('ConfiguracionPlataforma','EliminarLogico')};}
  gestionarEmpresas():void{if(this.ocupado()||this.operacionRef||!this.puede('ConfiguracionPlataforma','Ver'))return;const ref=this.abrirOperacion(this.empresasGestionModal,'Gestionar empresas','xl','ConfiguracionPlataforma','Ver');ref?.afterClosed().subscribe(()=>{if(this.auth.sesionPlataforma())void this.actualizarSeccion('planes',['empresas']);});}
  async cancelarOperacionEditor(titulo:string):Promise<void>{
    const ref=this.operacionRef,gen=this.auth.generacionSesion();if(!ref||this.ocupado())return;
    if(!this.operacionModificada()){if(this.vigente(gen)&&this.operacionRef===ref)ref.close(false);return;}
    const previo=JSON.stringify([this.rolForm,this.matriz,this.planForm,this.empresaPlanId,this.planAsignarId,this.empresaAdminId,this.adminForm,this.empresaPublicacionId,this.publicacionForm]);this.ocupado.set(true);
    try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar',titulo,'Se descartarán los datos no guardados.'))&&this.vigente(gen)&&this.operacionRef===ref&&previo===JSON.stringify([this.rolForm,this.matriz,this.planForm,this.empresaPlanId,this.planAsignarId,this.empresaAdminId,this.adminForm,this.empresaPublicacionId,this.publicacionForm]))ref.close(false);}finally{this.ocupado.set(false);}
  }
  rolesFiltrados():Rol[]{const q=this.rolBusqueda.trim().toLowerCase();return this.roles.filter(r=>!q||r.nombre.toLowerCase().includes(q)||(r.descripcion??'').toLowerCase().includes(q));}
  planesFiltrados():PlanModulosPlataforma[]{const q=this.planBusqueda.trim().toLowerCase();return this.planes.filter(p=>!q||p.nombre.toLowerCase().includes(q)||p.codigo.toLowerCase().includes(q));}
  empresasFiltradas():EmpresaResumen[]{const q=this.empresaBusqueda.trim().toLowerCase();return this.empresas.filter(e=>!q||e.nombre.toLowerCase().includes(q));}
  rolesAsignables():Rol[]{return this.roles.filter(r=>r.activo&&!r.esSistema&&!r.esAdministrador);}
  esMaestro(usuario:Usuario):boolean{return this.roles.some(r=>r.id===usuario.rolId&&(r.esSistema||r.esAdministrador))||usuario.nombreUsuario===this.auth.nombreUsuario();}
  empresasActivas():EmpresaResumen[]{return this.empresas.filter(e=>e.activa);}
  gruposRevision():readonly GrupoNavegacion[]{
    const autorizado=(e:EnlaceNavegacion)=>e.permisos.some(p=>this.revisionPermisos.has(p.modulo+':'+p.accion));
    const grupos=GRUPOS_NAVEGACION.map(g=>({...g,enlaces:g.enlaces.filter(autorizado)})).filter(g=>g.enlaces.length>0);
    const existentes=new Set(grupos.flatMap(g=>g.enlaces.map(e=>e.ruta)));
    const otras:EnlaceNavegacion[]=[];
    for(const r of this.router.config){
      if(!r.path||r.path.includes(':')||r.path.includes('*')||r.path.startsWith('plataforma')||r.redirectTo!=null)continue;
      const modulo=r.data?.['modulo'],accion=r.data?.['accion'];const ruta='/'+r.path;
      if(typeof modulo==='string'&&typeof accion==='string'&&!existentes.has(ruta)&&this.revisionPermisos.has(modulo+':'+accion)){
        otras.push({ruta,nombre:r.path.replace(/-/g,' ').replace(/\//g,' · '),icono:'open_in_new',permisos:[{modulo,accion}]});existentes.add(ruta);
      }
    }
    return otras.length?[...grupos,{id:'otras',nombre:'Otras pantallas autorizadas',enlaces:otras}]:grupos;
  }
  async abrirRevision(enlace:EnlaceNavegacion):Promise<void>{
    const gen=this.auth.generacionSesion(),empresa=this.empresaRevisionId,motivo=this.motivoRevision.trim();
    const actual=()=>this.vigente(gen)&&this.puede('RevisionPlataforma','Crear')&&this.empresaRevisionId===empresa&&this.motivoRevision.trim()===motivo;
    if(this.ocupado()||this.requiereRecarga()||!this.puede('RevisionPlataforma','Crear')||!empresa||!motivo||motivo.length>250)return;
    this.ocupado.set(true);this.error.set('');
    try{
      if(!await this.alerts.confirmar(datosConfirmacionInstitucional('abrirAlta','Revisión de módulo','Se abrirá una sesión temporal para la empresa seleccionada, sin crear ninguna membresía.'))||!actual())return;
      await firstValueFrom(this.auth.abrirRevision(empresa,motivo));
      if(!this.auth.esRevisionPlataforma()||this.auth.empresaEntradaId()!==empresa)throw new Error('Contexto no confirmado.');
      this.tenant.limpiar();this.runtime.limpiar();
      await firstValueFrom(this.tenant.seleccionarEmpresa(empresa));
      const ok=await firstValueFrom(this.runtime.cargar());
      if(!ok||!enlace.permisos.some(p=>this.runtime.puede(p.modulo,p.accion)))throw new Error('El módulo no está habilitado en el plan de la empresa.');
      await this.router.navigate([enlace.ruta]);
    }catch{
      if(this.auth.esRevisionPlataforma()){
        this.auth.finalizarCambioAmbito();
        try{await firstValueFrom(this.auth.cerrarRevision());this.tenant.limpiar();this.runtime.limpiar();await this.router.navigate(['/plataforma']);}
        catch{this.auth.logout();this.tenant.limpiar();this.runtime.limpiar();await this.router.navigate(['/login']);}
      }
      if(this.auth.sesionPlataforma()){await this.notificar('error','Revisión no abierta','Verifica el plan y el permiso de la empresa seleccionada.',gen);void this.actualizarSeccion('revision');}
    }finally{this.auth.finalizarCambioAmbito();this.ocupado.set(false);}
  }
  private async mutar<T>(modulo:string,permiso:string,accion:AccionConfirmacion,titulo:string,detalle:string,
    peticion:()=>Observable<ApiResponse<T>>,aplicar:(d:T)=>void,datosVigentes:()=>boolean=()=>true,recursos?:readonly RecursoPlataforma[]):Promise<void>{
    if(this.requiereRecarga()||this.loading())return;
    const gen=this.auth.generacionSesion(),tab=this.tab;
    const afectados=recursos??(modulo==='RolesPlataforma'?['roles']:modulo==='UsuariosPlataforma'?['usuarios']:this.recursosTab(tab));
    const resultado=await ejecutarConfirmacionInstitucional({
      ocupado:this.ocupado,autoridad:()=>this.auth.sesionPlataforma()?this.auth.generacionSesion():null,
      permisoVigente:()=>this.puede(modulo,permiso),datosVigentes,
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(accion,titulo,detalle)),aceptar:r=>r===true,
      ejecutar:async()=>{const r=await firstValueFrom(peticion());if(r?.success===false)throw new RechazoOperacion(r.message||'La operación fue rechazada.');if(r?.success!==true||r.data==null)throw new Error('Resultado no confirmado');return {data:r.data,mensaje:r.message};}
    });
    if(!this.vigente(gen))return;
    if(resultado.estado==='ejecutada'){
      aplicar(resultado.resultado.data);
      this.ocupado.set(true);try{
        const ok=await this.actualizarSeccion(tab,afectados,gen);
        await this.notificar(ok?'success':'warning',accion==='eliminar'?'Eliminación confirmada':'Operación confirmada',mensajeConfirmado(resultado.resultado.mensaje,accion==='eliminar'?'El registro fue archivado correctamente.':'Los cambios se guardaron correctamente.')+(ok?'':' No se pudo actualizar el listado; recarga esta sección antes de otra operación.'),gen);
      }finally{if(this.vigente(gen))this.ocupado.set(false);}
    }else if(resultado.estado==='resultado-incierto'){
      const clasificacion=clasificarResultadoError(resultado.error);
      this.ocupado.set(true);try{
        if(clasificacion.rechazado){await this.notificar('error','Operación no ejecutada',clasificacion.mensaje,gen);return;}
        // Nunca reintentar una mutación. Consultar sólo el recurso afectado.
        this.operacionRef?.close(false);this.usuarioModalRef?.close(false);
        const ok=await this.actualizarSeccion(tab,afectados.length?afectados:this.recursosTab(tab),gen);
        await this.notificar('warning','Resultado no confirmado',ok?'Se actualizó el listado de esta sección. Verifica el estado del registro antes de intentar otra operación.':'No pudimos confirmar ni actualizar esta sección. Recárgala antes de operar. Los otros módulos no quedan bloqueados.',gen);
      }finally{if(this.vigente(gen))this.ocupado.set(false);}
    }else if(resultado.estado==='error-confirmacion')await this.notificar('error','No se abrió la confirmación','No se enviaron cambios al servidor.',gen);
  }
  async nuevoRol():Promise<void>{
    if(!this.puede('RolesPlataforma','Crear')||this.ocupado()||this.operacionRef||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('RolesPlataforma','Crear')){
      this.rolForm={id:0,nombre:'',descripcion:''};this.abrirOperacion(this.rolGlobalModal,'Nuevo rol de plataforma','l','RolesPlataforma','Crear');
    }}finally{this.ocupado.set(false);}
  }
  verRol(r:Rol):void{if(!this.puede('RolesPlataforma','Ver')||this.operacionRef)return;this.rolDetalle=r;this.abrirOperacion(this.rolDetalleModal,'Detalle de rol global','m','RolesPlataforma','Ver');}
  async editarRol(r:Rol):Promise<void>{
    if(r.esSistema||r.esAdministrador||!this.puede('RolesPlataforma','Editar')||this.ocupado()||this.operacionRef||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('RolesPlataforma','Editar')){
      this.rolForm={id:r.id,nombre:r.nombre,descripcion:r.descripcion??''};this.abrirOperacion(this.rolGlobalModal,'Editar rol de plataforma','l','RolesPlataforma','Editar');
    }}finally{this.ocupado.set(false);}
  }
  async cancelarRol():Promise<void>{await this.cancelarOperacionEditor('Rol global');}
  guardarRol():void{
    const v={...this.rolForm},ref=this.operacionRef;if(!ref||!this.operacionModificada()||v.nombre.trim().length<3||v.nombre.length>80||v.descripcion.length>300)return;
    void this.mutar('RolesPlataforma',v.id?'Editar':'Crear',v.id?'guardar':'crear','Rol global','Se guardará el rol global. No se concederán permisos automáticamente.',
      ()=>v.id?this.rolesSvc.editarPlataforma(v.id,{nombre:v.nombre,descripcion:v.descripcion}):this.rolesSvc.crearPlataforma({nombre:v.nombre,descripcion:v.descripcion,esAdministrador:false}),
      ()=>ref.close(true),()=>this.operacionRef===ref&&JSON.stringify(v)===JSON.stringify(this.rolForm));
  }
  cambiarEstadoRolToggle(r:Rol,event:MatSlideToggleChange):void{event.source.checked=r.activo;this.estadoRol(r);}
  estadoRol(r:Rol):void{
    if(r.esSistema||r.esAdministrador||!this.roles.includes(r))return;
    const id=r.id,estado=r.activo;
    void this.mutar('RolesPlataforma',estado?'Desactivar':'Activar',estado?'desactivar':'activar','Rol global','Se modificará la disponibilidad del rol y su autoridad efectiva.',
      ()=>this.rolesSvc.estadoPlataforma(id,!estado),()=>{},()=>this.roles.includes(r)&&r.id===id&&r.activo===estado&&!r.esSistema&&!r.esAdministrador);
  }
  async cargarMatriz(r:Rol):Promise<void>{
    if(this.ocupado()||this.operacionRef||!this.puede('RolesPlataforma','Ver'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);this.rolMatrizId=r.id;this.matriz=null;
    try{const res=await firstValueFrom(this.permisosSvc.getMatrizPlataforma(r.id));if(this.vigente(gen)&&this.rolMatrizId===r.id&&res.success&&res.data&&Array.isArray(res.data.globales)&&Array.isArray(res.data.revision)){
      this.matriz=res.data;this.rolDetalle=r;this.abrirOperacion(this.rolMatrizModal,'Permisos del rol global','xl','RolesPlataforma','Ver');
    }else if(this.vigente(gen))await this.notificar('error','Consulta no confirmada','No se pudo confirmar la matriz.',gen);}
    catch{if(this.vigente(gen))await this.notificar('error','Consulta no confirmada','No se pudo consultar la matriz.',gen);}
    finally{this.ocupado.set(false);}
  }
  guardarMatriz():void{
    if(!this.matriz||this.matriz.protegida||!this.rolMatrizId||!this.operacionRef||!this.operacionModificada())return;
    const id=this.rolMatrizId,m=structuredClone(this.matriz),ref=this.operacionRef,comprobar=()=>this.operacionRef===ref&&this.rolMatrizId===id&&JSON.stringify(this.matriz)===JSON.stringify(m);
    void this.mutar('RolesPlataforma','Administrar','guardar','Permisos globales','Solo se asignarán los permisos explícitamente seleccionados y autorizados.',()=>this.permisosSvc.guardarMatrizPlataforma(id,m),()=>ref.close(true),comprobar);
  }
  usuariosFiltrados():Usuario[]{
    const q=this.usuarioBusqueda.trim().toLocaleLowerCase();
    return this.usuarios.filter(u=>(!q||[u.nombreUsuario,u.nombreCompleto,u.rol].some(v=>v?.toLocaleLowerCase().includes(q)))&&
      (this.usuarioEstado==='todos'||(this.usuarioEstado==='bloqueados'?u.bloqueado:this.usuarioEstado==='activos'?u.activo&&!u.bloqueado:!u.activo&&!u.bloqueado)));
  }
  usuarioPaginas():number{return Math.max(1,Math.ceil(this.usuariosFiltrados().length/this.usuarioTamanoPagina));}
  usuariosPagina():Usuario[]{const p=Math.min(this.usuarioPagina,this.usuarioPaginas());return this.usuariosFiltrados().slice((p-1)*this.usuarioTamanoPagina,p*this.usuarioTamanoPagina);}
  cambiarPaginaUsuarios(delta:number):void{this.usuarioPagina=Math.max(1,Math.min(this.usuarioPaginas(),this.usuarioPagina+delta));}
  limpiarFiltrosUsuarios():void{this.usuarioBusqueda='';this.usuarioEstado='todos';this.usuarioPagina=1;}
  private abrirModalUsuario(template:TemplateRef<unknown>|undefined,modo:'Crear'|'Editar'|'Ver'|'Conversion',titulo:string):void{
    if(!template||this.usuarioModalRef||!this.auth.sesionPlataforma())return;
    const ref=this.dialog.open(template,modalInstitucional(modo==='Ver'?'m':'l',{ariaLabel:titulo}));
    this.usuarioModalRef=ref;this.usuarioInicial=this.firmaUsuario();this.usuarioModalGen.set(this.auth.generacionSesion());this.usuarioModalModo.set(modo);
    ref.afterClosed().subscribe(()=>{
      if(this.usuarioModalRef!==ref)return;
      this.usuarioModalRef=undefined;this.usuarioInicial=null;this.usuarioModalModo.set(null);this.usuarioModalGen.set(null);
      this.usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0};
      this.usuarioDetalle=null;this.conversionUsuarioId=0;this.conversionEmpresaId=0;this.conversionMotivo='';
    });
  }
  async crearUsuario():Promise<void>{
    if(this.usuarioModalRef||this.ocupado()||this.requiereRecarga()||!this.puede('UsuariosPlataforma','Crear')||!this.puede('UsuariosPlataforma','AsignarRol'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      if(!this.vigente(gen)||!this.puede('UsuariosPlataforma','Crear')||!this.puede('UsuariosPlataforma','AsignarRol'))return;
      this.usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0};
      this.abrirModalUsuario(this.usuarioGlobalModal,'Crear','Nuevo usuario de plataforma');
    }finally{this.ocupado.set(false);}
  }
  verUsuario(u:Usuario):void{
    if(this.usuarioModalRef||!this.puede('UsuariosPlataforma','Ver')||!this.usuarios.some(x=>x.id===u.id))return;
    this.usuarioDetalle=u;this.abrirModalUsuario(this.usuarioGlobalDetalleModal,'Ver','Detalle de usuario de plataforma');
  }
  async editarUsuario(u:Usuario):Promise<void>{
    if(this.esMaestro(u)||!this.puede('UsuariosPlataforma','Editar')||this.ocupado()||this.usuarioModalRef||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      if(!this.vigente(gen)||!this.puede('UsuariosPlataforma','Editar')||!this.usuarios.some(x=>x.id===u.id&&!this.esMaestro(x)))return;
      this.usuarioDetalle=u;this.usuarioForm={id:u.id,nombreUsuario:u.nombreUsuario,nombreCompleto:u.nombreCompleto,rolId:u.rolId??0,password:''};
      this.abrirModalUsuario(this.usuarioGlobalModal,'Editar','Editar usuario de plataforma');
    }finally{this.ocupado.set(false);}
  }
  cerrarDetalleUsuario():void{if(this.usuarioModalModo()==='Ver')this.usuarioModalRef?.close(false);}
  async cancelarUsuario():Promise<void>{
    if(!this.usuarioModalRef||this.ocupado())return;
    const ref=this.usuarioModalRef,gen=this.auth.generacionSesion(),modo=this.usuarioModalModo();
    if(!this.usuarioModificado()){if(this.vigente(gen)&&this.usuarioModalRef===ref)ref.close(false);return;}
    const previo=JSON.stringify([this.usuarioForm,this.conversionUsuarioId,this.conversionEmpresaId,this.conversionMotivo]);
    this.ocupado.set(true);
    try{
      if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Usuario global','Se descartarán los datos no guardados.'))&&this.vigente(gen)&&this.usuarioModalRef===ref&&this.usuarioModalModo()===modo&&previo===JSON.stringify([this.usuarioForm,this.conversionUsuarioId,this.conversionEmpresaId,this.conversionMotivo]))ref.close(false);
    }finally{this.ocupado.set(false);}
  }
  rolUsuarioSeleccionable():boolean{return this.rolesAsignables().some(r=>r.id===this.usuarioDetalle?.rolId);}
  usuarioFormValido():boolean{
    const v=this.usuarioForm;
    const passwordValida=(p:string)=>/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,128}$/.test(p)&&new TextEncoder().encode(p).length<=72;
    const original=this.usuarioDetalle;
    if(!this.usuarioModalRef||!this.vigente(this.usuarioModalGen()??-1)||!Number.isSafeInteger(v.rolId)||v.rolId<=0||
      !/^[a-zA-Z0-9._-]{3,50}$/.test(v.nombreUsuario.trim())||v.nombreCompleto.trim().length<3||v.nombreCompleto.trim().length>150)return false;
    if(!v.id)return this.puede('UsuariosPlataforma','Crear')&&this.puede('UsuariosPlataforma','AsignarRol')&&this.rolesAsignables().some(r=>r.id===v.rolId)&&passwordValida(v.password);
    if(!original||original.id!==v.id||this.esMaestro(original)||!this.puede('UsuariosPlataforma','Editar'))return false;
    if(v.rolId!==original.rolId&&(!this.puede('UsuariosPlataforma','AsignarRol')||!this.rolesAsignables().some(r=>r.id===v.rolId)))return false;
    return !v.password||(this.puede('UsuariosPlataforma','RestablecerContrasena')&&passwordValida(v.password));
  }
  guardarUsuario():void{
    if(!this.usuarioFormValido()||!this.usuarioModificado())return;
    const v={...this.usuarioForm},ref=this.usuarioModalRef;
    void this.mutar('UsuariosPlataforma',v.id?'Editar':'Crear',v.id?'guardar':'crear','Usuario global','El rol se asignará explícitamente y no se añadirá ninguna empresa.',
      ()=>v.id?this.usuariosSvc.editarPlataforma(v.id,{nombreUsuario:v.nombreUsuario,nombreCompleto:v.nombreCompleto,rol:'',rolId:v.rolId,nuevaPassword:v.password||undefined}):
        this.usuariosSvc.crearPlataforma({nombreUsuario:v.nombreUsuario,nombreCompleto:v.nombreCompleto,password:v.password,rol:'',rolId:v.rolId}),
      ()=>ref?.close(true),()=>this.usuarioModalRef===ref&&this.usuarioFormValido()&&Object.entries(v).every(([k,val])=>this.usuarioForm[k as keyof typeof v]===val));
  }
  cambiarEstadoUsuarioToggle(u:Usuario,event:MatSlideToggleChange):void{event.source.checked=u.activo;this.estadoUsuario(u);}
  estadoUsuario(u:Usuario):void{
    if(this.esMaestro(u)||!this.usuarios.includes(u))return;
    const id=u.id,estado=u.activo,rolId=u.rolId;
    void this.mutar('UsuariosPlataforma',estado?'Desactivar':'Activar',estado?'desactivar':'activar','Usuario global','Se actualizará el estado de acceso de la identidad seleccionada.',
      ()=>this.usuariosSvc.estadoPlataforma(id,!estado),()=>{},()=>this.usuarios.includes(u)&&u.id===id&&u.activo===estado&&u.rolId===rolId&&!this.esMaestro(u));
  }
  puedeDesbloquearIntentos(u:Usuario):boolean {
    return this.usuarios.includes(u)&&u.activo&&!u.bloqueado&&!this.esMaestro(u)&&u.nombreUsuario!==this.auth.nombreUsuario()&&
      this.puede('UsuariosPlataforma','RestablecerContrasena');
  }
  desbloquearIntentos(u:Usuario):void {
    if(!this.puedeDesbloquearIntentos(u))return;
    void this.mutar('UsuariosPlataforma','RestablecerContrasena','guardar','Desbloquear intentos de acceso',
      'Se limpiará únicamente un bloqueo temporal vigente, sin activar la cuenta ni cambiar su contraseña.',
      ()=>this.usuariosSvc.desbloquearIntentos(u.id,true),()=>{},()=>this.puedeDesbloquearIntentos(u));
  }
  async prepararConversion(u:Usuario):Promise<void>{
    if(this.esMaestro(u)||!this.puede('UsuariosPlataforma','AsignarRol')||!this.puede('ConfiguracionPlataforma','Editar')||this.usuarioModalRef||this.ocupado()||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{if(this.vigente(gen)&&this.puede('UsuariosPlataforma','AsignarRol')&&this.puede('ConfiguracionPlataforma','Editar')){
      this.usuarioDetalle=u;this.conversionUsuarioId=u.id;this.conversionEmpresaId=0;this.conversionMotivo='';
      this.abrirModalUsuario(this.usuarioGlobalConversionModal,'Conversion','Conversión de usuario a empresa');
    }}finally{this.ocupado.set(false);}
  }
  convertir():void{
    const id=this.conversionUsuarioId,e=this.conversionEmpresaId,m=this.conversionMotivo.trim(),ref=this.usuarioModalRef;
    if(!ref||!id||!e||!m||m.length>250||!this.puede('ConfiguracionPlataforma','Editar'))return;
    void this.mutar('UsuariosPlataforma','AsignarRol','guardar','Conversión de usuario','Se revocarán todos sus permisos globales y sesiones anteriores; el usuario pasará a administrar únicamente la empresa seleccionada.',()=>this.usuariosSvc.convertirEmpresa(id,e,m),()=>ref.close(true),()=>this.usuarioModalRef===ref&&this.puede('ConfiguracionPlataforma','Editar')&&id===this.conversionUsuarioId&&e===this.conversionEmpresaId&&m===this.conversionMotivo.trim());
  }
  toggleRespaldoPlan(activo:boolean):void{if(!this.puede('ConfiguracionPlataforma','GestionarRespaldos')||this.ocupado())return;this.planForm.respaldos=activo?{habilitado:true,retencionSemanas:this.planForm.respaldos?.retencionSemanas??2,maxMiB:this.planForm.respaldos?.maxMiB??250}:{habilitado:false,retencionSemanas:null,maxMiB:null};}
  respaldoPlanValido():boolean{const r=this.planForm.respaldos;return !r?.habilitado||this.planForm.modulos.includes('CONFIGURACION')&&typeof r.retencionSemanas==='number'&&Number.isInteger(r.retencionSemanas)&&r.retencionSemanas>=1&&r.retencionSemanas<=12&&typeof r.maxMiB==='number'&&Number.isInteger(r.maxMiB)&&r.maxMiB>=1&&r.maxMiB<=8192;}
  toggleModulo(m:string,activo:boolean):void{this.planForm.modulos=activo?[...new Set([...this.planForm.modulos,m])]:this.planForm.modulos.filter(x=>x!==m);}
  async nuevoPlan():Promise<void>{
    if(!this.puede('ConfiguracionPlataforma','Crear')||this.operacionRef||this.ocupado()||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('ConfiguracionPlataforma','Crear')){
      this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[],respaldos:{habilitado:false,retencionSemanas:null,maxMiB:null}};this.abrirOperacion(this.planGlobalModal,'Nuevo plan de módulos','xl','ConfiguracionPlataforma','Crear');
    }}finally{this.ocupado.set(false);}
  }
  verPlan(p:PlanModulosPlataforma):void{if(this.operacionRef||!this.puede('ConfiguracionPlataforma','Ver'))return;this.planDetalle=p;this.abrirOperacion(this.planDetalleModal,'Detalle de plan de módulos','l','ConfiguracionPlataforma','Ver');}
  eliminarPlan(p:PlanModulosPlataforma):void{
    if(p.asignado!==false||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','EliminarLogico')||!this.planes.includes(p))return;
    void this.mutar('ConfiguracionPlataforma','EliminarLogico','eliminar','Plan '+p.nombre,
      'El plan se retirará del directorio de planes disponibles. No se borrarán registros históricos ni asignaciones; el servidor vuelve a comprobar que no tenga una asignación vigente.',
      ()=>this.planesSvc.eliminarPlanPlataforma(p.id),()=>{this.planes=this.planes.filter(x=>x.id!==p.id);},()=>this.planes.includes(p)&&p.asignado===false,['planes']);
  }
  estadoEmpresa(e:EmpresaResumen,event:MatSlideToggleChange):void{
    event.source.checked=e.activa;
    if(this.ocupado()||this.loading()||this.requiereRecarga()||!this.empresas.includes(e))return;
    const activa=!e.activa,permiso=activa?'Activar':'Desactivar';
    void this.mutar('ConfiguracionPlataforma',permiso,activa?'activar':'desactivar','Empresa '+e.nombre,
      activa?'Se habilitará la empresa según su configuración.':'La empresa quedará inactiva; sus registros se conservarán.',
      ()=>this.empresasSvc.estadoPlataforma(e.id,activa),r=>{this.empresas=this.empresas.map(x=>x.id===e.id?r:x);},()=>this.empresas.includes(e)&&e.activa!==activa,['empresas']);
  }
  cerrarAccesosEmpresa(e:EmpresaResumen):void{
    if(e.activa||!this.empresas.includes(e)||!this.puede('UsuariosPlataforma','AsignarRol'))return;
    void this.mutar('ConfiguracionPlataforma','Desactivar','desactivar','Accesos de '+e.nombre,'Se desactivarán exclusivamente las membresías de esta empresa. No se modifican usuarios, sus contraseñas ni accesos a otras empresas.',
      ()=>this.empresasSvc.cerrarAccesosPlataforma(e.id),()=>{},()=>this.empresas.includes(e)&&!e.activa&&this.puede('UsuariosPlataforma','AsignarRol'),['empresas']);
  }
  cerrarSuscripcionEmpresa(e:EmpresaResumen):void{
    if(e.activa||!this.empresas.includes(e)||!this.puede('ConfiguracionPlataforma','EliminarLogico'))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Suscripción de '+e.nombre,'Se cerrará la suscripción interna vigente de esta empresa inactiva, sin cobro ni borrado de historial.',
      ()=>this.empresasSvc.cerrarSuscripcionPlataforma(e.id),()=>{},()=>this.empresas.includes(e)&&!e.activa&&this.puede('ConfiguracionPlataforma','EliminarLogico'),['planes']);
  }
  eliminarEmpresa(e:EmpresaResumen):void{
    if(e.activa||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','EliminarLogico')||!this.empresas.includes(e))return;
    void this.mutar('ConfiguracionPlataforma','EliminarLogico','eliminar','Empresa '+e.nombre,
      'La empresa inactiva se archivará y no podrá reactivarse. Las identidades, documentos, asignaciones históricas y auditoría se conservarán; no se cancelará una suscripción vigente.',
      ()=>this.empresasSvc.eliminarPlataforma(e.id),()=>{this.empresas=this.empresas.filter(x=>x.id!==e.id);},()=>this.empresas.includes(e)&&!e.activa,['empresas']);
  }
  async editarPlan(p:PlanModulosPlataforma):Promise<void>{if(!this.puede('ConfiguracionPlataforma','Editar')||this.operacionRef||this.ocupado()||this.requiereRecarga())return;const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('ConfiguracionPlataforma','Editar')){this.planForm=structuredClone(p);this.planForm.respaldos??={habilitado:false,retencionSemanas:null,maxMiB:null};this.abrirOperacion(this.planGlobalModal,'Editar plan de módulos','xl','ConfiguracionPlataforma','Editar');}}finally{this.ocupado.set(false);}}
  async cancelarPlan():Promise<void>{await this.cancelarOperacionEditor('Plan global');}
  guardarPlan():void{
    const p=structuredClone(this.planForm),ref=this.operacionRef;if(!ref||!this.operacionModificada()||!p.codigo.trim()||!p.nombre.trim()||!['USUARIOS','ROLES','PERMISOS'].every(m=>p.modulos.includes(m))||!this.respaldoPlanValido())return;
    void this.mutar('ConfiguracionPlataforma',p.id?'Editar':'Crear',p.id?'guardar':'crear','Plan global','Solo se incluirán los módulos elegidos; no implica contratar ni cobrar dinero.',()=>this.planesSvc.guardarPlanPlataforma(p),()=>ref.close(true),()=>this.operacionRef===ref&&JSON.stringify(p)===JSON.stringify(this.planForm),['planes']);
  }
  async abrirPublicacionEmpresa(e:EmpresaResumen):Promise<void>{
    if(!e.activa||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','Ver'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      const r=await firstValueFrom(this.empresasSvc.publicacionPlataforma(e.id));
      if(!this.vigente(gen)||!this.puede('ConfiguracionPlataforma','Ver')||this.operacionRef||!this.empresas.some(x=>x.id===e.id&&x.activa))return;
      if(r?.success!==true||!r.data)throw new Error('Consulta no confirmada');
      this.empresaPublicacionId=e.id;this.cargarPublicacion(r.data);
      this.abrirOperacion(this.publicacionEmpresaModal,'Modalidad de publicación de '+e.nombre,'l','ConfiguracionPlataforma',this.puede('ConfiguracionPlataforma','Editar')?'Editar':'Ver');
    }catch{if(this.vigente(gen))await this.notificar('error','Consulta no confirmada','No fue posible confirmar las modalidades autorizadas.',gen);}
    finally{this.ocupado.set(false);}
  }
  private cargarPublicacion(r:PublicacionEmpresaVista):void{
    this.publicacionActual=r;
    this.vinculacionDominio=null;
    this.publicacionForm={slug:r.slug,publicada:r.publicada,slugAutorizado:r.slugAutorizado,subdominioAutorizado:r.subdominioAutorizado,dominioPropioAutorizado:r.dominioPropioAutorizado,slugHabilitado:r.slugHabilitado,subdominioHabilitado:r.subdominioHabilitado,
      dominioPropioHabilitado:r.dominioPropioHabilitado,slugPrivadoHabilitado:r.slugPrivadoHabilitado,subdominioPrivadoHabilitado:r.subdominioPrivadoHabilitado,dominioPropioPrivadoHabilitado:r.dominioPropioPrivadoHabilitado,dominioPropio:r.dominioPropio,principal:r.principalConfigurada,version:r.version};
    if(this.operacionRef)this.operacionInicial=this.firmaOperacion();
  }
  principalAutorizada(m:ModalidadPublicacion):boolean{
    const r=this.publicacionForm;
    return m==='slug'?r.slugHabilitado:m==='subdominio'?r.subdominioHabilitado:m==='dominio'?r.dominioPropioHabilitado:!r.slugHabilitado&&!r.subdominioHabilitado&&!r.dominioPropioHabilitado;
  }
  cambiarModalidadPublicacion():void{
    const r=this.publicacionForm;
    if(!r.slugAutorizado){r.slugHabilitado=false;r.slugPrivadoHabilitado=false;}
    if(!r.subdominioAutorizado){r.subdominioHabilitado=false;r.subdominioPrivadoHabilitado=false;}
    if(!r.dominioPropioAutorizado){r.dominioPropioHabilitado=false;r.dominioPropioPrivadoHabilitado=false;}
    if(!this.principalAutorizada(r.principal))r.principal=r.slugHabilitado?'slug':r.subdominioHabilitado?'subdominio':r.dominioPropioHabilitado?'dominio':'ninguna';
    if(r.principal==='ninguna'||r.principal==='dominio'&&(this.publicacionActual?.estadoDominio!=='verificado'||r.dominioPropio!==this.publicacionActual?.dominioPropio))r.publicada=false;
  }
  guardarPublicacionEmpresa():void{
    const ref=this.operacionRef,id=this.empresaPublicacionId,v={...this.publicacionForm,slug:this.publicacionForm.slug.trim(),dominioPropio:this.publicacionForm.dominioPropio?.trim()||null};
    const firma=JSON.stringify(this.publicacionForm);
    if(!ref||!id||!this.operacionModificada()||!this.puede('ConfiguracionPlataforma','Editar')||!this.principalAutorizada(v.principal))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Modalidad de publicación','Se actualizarán únicamente las modalidades autorizadas de esta empresa. No se cambiará DNS ni se realizará un cobro.',
      ()=>this.empresasSvc.guardarPublicacionPlataforma(id,v),r=>this.cargarPublicacion(r),()=>this.operacionRef===ref&&id===this.empresaPublicacionId&&firma===JSON.stringify(this.publicacionForm),[]);
  }
  vincularPublicacionEmpresa():void{
    const ref=this.operacionRef,id=this.empresaPublicacionId,r=this.publicacionActual;
    if(!ref||!id||!r?.dominioPropioAutorizado||!r.dominioPropio||!r.version||this.operacionModificada()||!this.puede('ConfiguracionPlataforma','Editar'))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Vincular dominio guardado','Se acreditará la titularidad TXT y se vinculará únicamente al proveedor del proyecto autorizado. No se comprará el dominio ni se modificarán DNS.',
      ()=>from((async()=>{const respuesta=await firstValueFrom(this.empresasSvc.vincularDominioPlataforma(id,r.version));if(!respuesta.success||!respuesta.data)throw new Error('Vinculación no confirmada');const fresh=await firstValueFrom(this.empresasSvc.publicacionPlataforma(id));if(!fresh.success||!fresh.data)throw new Error('Lectura posterior no confirmada');return {...fresh,data:{publicacion:fresh.data,vinculacion:respuesta.data}};})()),d=>{if(this.operacionRef===ref&&id===this.empresaPublicacionId){this.cargarPublicacion(d.publicacion);this.vinculacionDominio=d.vinculacion;}},()=>this.operacionRef===ref&&id===this.empresaPublicacionId&&this.publicacionActual===r&&!this.operacionModificada(),[]);
  }
  verificarPublicacionEmpresa():void{
    const ref=this.operacionRef,id=this.empresaPublicacionId,r=this.publicacionActual;
    if(!ref||!id||!r?.dominioPropioAutorizado||!r.dominioPropio||!r.version||this.operacionModificada()||!this.puede('ConfiguracionPlataforma','Editar'))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Verificar dominio','Se consultará titularidad, DNS y HTTPS del dominio guardado, sin modificar registros DNS.',
      ()=>this.empresasSvc.verificarPublicacionPlataforma(id,r.version),d=>this.cargarPublicacion(d),()=>this.operacionRef===ref&&id===this.empresaPublicacionId&&this.publicacionActual===r&&!this.operacionModificada(),[]);
  }
  async abrirAsignacionPlan(e:EmpresaResumen):Promise<void>{
    if(!e.activa||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','Editar'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      const respuesta=await firstValueFrom(this.planesSvc.planActualEmpresaPlataforma(e.id));
      if(!this.vigente(gen)||!this.puede('ConfiguracionPlataforma','Editar')||this.operacionRef||!this.empresas.some(x=>x.id===e.id&&x.activa))return;
      const actual=respuesta?.data;
      if(respuesta?.success!==true||!actual||actual.empresaId!==e.id||
        (actual.planId!==null&&(!Number.isSafeInteger(actual.planId)||actual.planId<=0||!actual.planNombre?.trim()||typeof actual.planActivo!=='boolean'||!Number.isSafeInteger(actual.suscripcionId)||actual.suscripcionId! <= 0))||(actual.planId===null&&actual.suscripcionId!==null)){
        await this.notificar('error','Consulta no confirmada','No se pudo confirmar el plan actual. Actualiza antes de asignar otro.',gen);return;
      }
      this.empresaPlanId=e.id;this.planAsignarId=actual.planId??0;this.planActualId=this.planAsignarId;this.planActualNombre=actual.planNombre??'';this.suscripcionActualId=actual.suscripcionId;
      this.abrirOperacion(this.asignacionPlanModal,'Asignar módulos a empresa','l','ConfiguracionPlataforma','Editar');
    }catch{if(this.vigente(gen))await this.notificar('error','Consulta no confirmada','No se pudo consultar el plan actual. Reintenta antes de asignar otro.',gen);}
    finally{this.ocupado.set(false);}
  }
  planActualEnCatalogo():boolean{return this.planes.some(p=>p.id===this.planActualId);}
  asignarPlan():void{
    const e=this.empresaPlanId,p=this.planAsignarId,actual=this.planActualId,suscripcion=this.suscripcionActualId,ref=this.operacionRef;
    if(!ref||!e||!p||p===actual||!this.planes.some(x=>x.id===p&&x.activo))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Asignar plan a empresa','Se aplicarán exclusivamente los módulos del plan seleccionado y se conservará el historial anterior. No se realizará un cobro.',
      ()=>this.planesSvc.asignarPlanPlataforma(e,p,suscripcion),()=>ref.close(true),()=>this.operacionRef===ref&&e===this.empresaPlanId&&p===this.planAsignarId&&actual===this.planActualId&&suscripcion===this.suscripcionActualId&&this.planes.some(x=>x.id===p&&x.activo),['planes']);
  }
  async abrirAdminEmpresa(e:EmpresaResumen):Promise<void>{
    if(!e.activa||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','Editar')||!this.puede('UsuariosPlataforma','Crear')||!this.puede('UsuariosPlataforma','AsignarRol'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('ConfiguracionPlataforma','Editar')&&this.puede('UsuariosPlataforma','Crear')&&this.puede('UsuariosPlataforma','AsignarRol')){
      this.empresaAdminId=e.id;this.adminForm={nombreUsuario:'',nombreCompleto:'',password:''};this.abrirOperacion(this.administradorEmpresaModal,'Crear administrador empresarial','l','ConfiguracionPlataforma','Editar');
    }}finally{this.ocupado.set(false);}
  }
  nombreEmpresaSeleccionada(id:number):string{return this.empresas.find(e=>e.id===id)?.nombre??'';}
  crearAdminEmpresa():void{
    const e=this.empresaAdminId,v={...this.adminForm},ref=this.operacionRef;
    if(!ref||!e||!v.nombreUsuario.trim()||!v.nombreCompleto.trim()||!v.password||new TextEncoder().encode(v.password).length>72||!this.puede('UsuariosPlataforma','Crear')||!this.puede('UsuariosPlataforma','AsignarRol'))return;
    void this.mutar('ConfiguracionPlataforma','Editar','crear','Administrador empresarial','Se creará una identidad nueva y exclusiva de la empresa, con los permisos del rol institucional limitados a los módulos asignados.',()=>this.empresasSvc.crearAdministradorPlataforma(e,{...v,rol:''}),()=>ref.close(true),()=>this.operacionRef===ref&&this.puede('UsuariosPlataforma','Crear')&&this.puede('UsuariosPlataforma','AsignarRol')&&e===this.empresaAdminId&&Object.entries(v).every(([k,val])=>this.adminForm[k as keyof typeof v]===val),[]);
  }

  async exportarAuditoria():Promise<void>{
    if(this.ocupado()||!this.puede('AuditoriaPlataforma','Exportar'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      if(!await this.alerts.confirmar(datosConfirmacionInstitucional('guardar','Exportación privada de auditoría','Se descargará un resumen de las últimas 100 acciones globales autorizadas, sin cargas documentales ni secretos.'))||!this.vigente(gen)||!this.puede('AuditoriaPlataforma','Exportar'))return;
      const blob=await firstValueFrom(this.auditoriaSvc.exportarPlataforma());if(!this.vigente(gen)||!this.puede('AuditoriaPlataforma','Exportar'))return;
      const url=URL.createObjectURL(blob);try{const a=document.createElement('a');a.href=url;a.download='auditoria-plataforma-resumen.csv';a.click();}finally{URL.revokeObjectURL(url);}
    }catch{if(this.vigente(gen))await this.notificar('error','Descarga no realizada','No pudo confirmarse la descarga de auditoría.',gen);}
    finally{this.ocupado.set(false);}
  }
}
