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
import { firstValueFrom, Observable } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { GRUPOS_NAVEGACION, EnlaceNavegacion, GrupoNavegacion } from '../../shared/navigation/app-navigation-menu.config';
import { RolService } from '../../services/rol.service';
import { UsuarioService } from '../../services/usuario.service';
import { PermisoService } from '../../services/permiso.service';
import { EmpresaService, EmpresaResumen } from '../../services/empresa.service';
import { AuditoriaService } from '../../services/auditoria.service';
import { AuditoriaListComponent } from '../auditoria/auditoria-list.component';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { Rol } from '../../core/models/rol.model';
import { Usuario } from '../../core/models/usuario.model';
import { MatrizPlataforma } from '../../core/models/permiso.model';
import { PlanModulosPlataforma } from '../../core/models/suscripcion-saas.model';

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
  roles:Rol[]=[];usuarios:Usuario[]=[];empresas:EmpresaResumen[]=[];planes:PlanModulosPlataforma[]=[];modulos:string[]=[];
  revisionEmpresas:{id:number;nombre:string}[]=[];
  private revisionPermisos=new Set<string>();
  empresaRevisionId=0;motivoRevision='';
  empresaPlanId=0;planAsignarId=0;planActualId=0;planActualNombre='';suscripcionActualId:number|null=null;
  empresaAdminId=0;adminForm={nombreUsuario:'',nombreCompleto:'',password:''};
  rolForm={id:0,nombre:'',descripcion:''};
  usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0};
  planForm:PlanModulosPlataforma={id:0,codigo:'',nombre:'',activo:true,modulos:[]};
  rolMatrizId=0;matriz:MatrizPlataforma|null=null;
  conversionUsuarioId=0;conversionEmpresaId=0;conversionMotivo='';
  tab:'revision'|'roles'|'usuarios'|'planes'|'auditoria'='revision';

  puede(modulo:string,accion:string):boolean{return this.auth.puedePlataforma(modulo,accion);}
  private vigente(gen:number):boolean{return this.auth.isAuthenticated()&&this.auth.sesionPlataforma()&&this.auth.generacionSesion()===gen;}
  ngOnInit():void{void this.recargar();}
  async recargar():Promise<void>{
    if(this.loading()||!this.auth.sesionPlataforma())return;
    const gen=this.auth.generacionSesion();this.loading.set(true);this.error.set('');this.requiereRecarga.set(false);
    try{
      await firstValueFrom(this.auth.capacidadesPlataforma());
      if(!this.vigente(gen))return;
      const tareas:Promise<void>[]=[];
      const leer=<T>(peticion:Observable<ApiResponse<T>>,aplicar:(d:T)=>void)=>firstValueFrom(peticion).then(r=>{
        if(!this.vigente(gen))return;
        if(r?.success!==true||r.data==null)throw new Error('Lectura no confirmada.');
        aplicar(r.data);
      });
      this.roles=[];this.usuarios=[];this.empresas=[];this.planes=[];this.modulos=[];this.revisionEmpresas=[];this.revisionPermisos.clear();
      if(this.puede('RolesPlataforma','Ver'))tareas.push(leer(this.rolesSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Roles inválidos');this.roles=d;}));
      if(this.puede('UsuariosPlataforma','Ver'))tareas.push(leer(this.usuariosSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Usuarios inválidos');this.usuarios=d;}));
      if(this.puede('ConfiguracionPlataforma','Ver')){
        tareas.push(leer(this.empresasSvc.getAllPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Empresas inválidas');this.empresas=d;}));
        tareas.push(leer(this.planesSvc.planesPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Planes inválidos');this.planes=d;}));
        tareas.push(leer(this.planesSvc.catalogoModulosPlataforma(),d=>{if(!Array.isArray(d)||!d.every(x=>typeof x==='string'))throw new Error('Módulos inválidos');this.modulos=d;}));
      }
      if(this.puede('RevisionPlataforma','Ver'))tareas.push(leer(this.auth.catalogoRevision(),d=>{
        if(!Array.isArray(d.empresas)||!Array.isArray(d.permisos))throw new Error('Revisión inválida');
        this.revisionEmpresas=d.empresas;this.revisionPermisos=new Set(d.permisos);
      }));
      const resultados=await Promise.allSettled(tareas);
      if(this.vigente(gen)&&resultados.some(r=>r.status==='rejected')){this.error.set('No se pudo confirmar toda la información. Reintenta la consulta antes de guardar.');this.requiereRecarga.set(true);}
      if(this.vigente(gen)&&!this.tabDisponible(this.tab))this.tab=(['revision','roles','usuarios','planes','auditoria'] as const).find(tab=>this.tabDisponible(tab))??'revision';
    }catch{if(this.vigente(gen)){this.error.set('No fue posible confirmar la autoridad vigente de plataforma.');this.requiereRecarga.set(true);}}
    finally{this.loading.set(false);}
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
    this.tab=tab;const ref=this.dialog.open(this.seccionPlataformaModal,modalInstitucional('xl',{ariaLabel:this.tituloSeccion()}));
    this.seccionRef=ref;this.seccionGen.set(this.auth.generacionSesion());
    ref.afterClosed().subscribe(()=>{if(this.seccionRef!==ref)return;this.seccionRef=undefined;this.seccionGen.set(null);this.empresaRevisionId=0;this.motivoRevision='';this.usuarioModalRef?.close(false);this.operacionRef?.close(false);});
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
      this.empresaPlanId,this.planAsignarId,this.empresaAdminId,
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
    ref.afterClosed().subscribe(()=>{if(this.operacionRef!==ref)return;this.operacionRef=undefined;this.operacionInicial=null;this.operacionGen.set(null);this.operacionAutoridad.set(null);this.rolDetalle=null;this.rolForm={id:0,nombre:'',descripcion:''};this.matriz=null;this.rolMatrizId=0;this.planDetalle=null;this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[]};this.empresaPlanId=0;this.planAsignarId=0;this.planActualId=0;this.planActualNombre='';this.suscripcionActualId=null;this.empresaAdminId=0;this.adminForm={nombreUsuario:'',nombreCompleto:'',password:''};});
    return ref;
  }
  cerrarConsultaOperacion():void{this.operacionRef?.close(false);}
  capacidadesEmpresas(){return {ver:this.puede('ConfiguracionPlataforma','Ver'),crear:this.puede('ConfiguracionPlataforma','Crear'),editar:this.puede('ConfiguracionPlataforma','Editar'),activar:this.puede('ConfiguracionPlataforma','Activar'),desactivar:this.puede('ConfiguracionPlataforma','Desactivar'),eliminar:this.puede('ConfiguracionPlataforma','EliminarLogico')};}
  gestionarEmpresas():void{if(this.ocupado()||this.operacionRef||!this.puede('ConfiguracionPlataforma','Ver'))return;const ref=this.abrirOperacion(this.empresasGestionModal,'Gestionar empresas','xl','ConfiguracionPlataforma','Ver');ref?.afterClosed().subscribe(()=>{if(this.auth.sesionPlataforma())void this.recargar();});}
  async cancelarOperacionEditor(titulo:string):Promise<void>{
    const ref=this.operacionRef,gen=this.auth.generacionSesion();if(!ref||this.ocupado())return;
    if(!this.operacionModificada()){if(this.vigente(gen)&&this.operacionRef===ref)ref.close(false);return;}
    const previo=JSON.stringify([this.rolForm,this.matriz,this.planForm,this.empresaPlanId,this.planAsignarId,this.empresaAdminId,this.adminForm]);this.ocupado.set(true);
    try{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar',titulo,'Se descartarán los datos no guardados.'))&&this.vigente(gen)&&this.operacionRef===ref&&previo===JSON.stringify([this.rolForm,this.matriz,this.planForm,this.empresaPlanId,this.planAsignarId,this.empresaAdminId,this.adminForm]))ref.close(false);}finally{this.ocupado.set(false);}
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
    const actual=()=>this.vigente(gen)&&this.empresaRevisionId===empresa&&this.motivoRevision.trim()===motivo;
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
      if(this.auth.sesionPlataforma()){this.error.set('No se abrió el módulo: verifica el plan y el permiso de la empresa seleccionada.');void this.recargar();}
    }finally{this.auth.finalizarCambioAmbito();this.ocupado.set(false);}
  }
  private async mutar<T>(modulo:string,permiso:string,accion:AccionConfirmacion,titulo:string,detalle:string,
    peticion:()=>Observable<ApiResponse<T>>,aplicar:(d:T)=>void,datosVigentes:()=>boolean=()=>true):Promise<void>{
    if(this.requiereRecarga()||this.loading())return;
    const gen=this.auth.generacionSesion();
    const resultado=await ejecutarConfirmacionInstitucional({
      ocupado:this.ocupado,autoridad:()=>this.auth.sesionPlataforma()?this.auth.generacionSesion():null,
      permisoVigente:()=>this.puede(modulo,permiso),datosVigentes,
      solicitar:()=>this.alerts.confirmar(datosConfirmacionInstitucional(accion,titulo,detalle)),aceptar:r=>r===true,
      ejecutar:async()=>{const r=await firstValueFrom(peticion());if(r?.success!==true||r.data==null)throw new Error('Resultado no confirmado');return r.data;}
    });
    if(!this.vigente(gen))return;
    if(resultado.estado==='ejecutada'){aplicar(resultado.resultado);this.mensaje.set('Cambio confirmado.');await this.recargar();}
    else if(resultado.estado==='resultado-incierto'){this.error.set('No se pudo confirmar el resultado. Consulta de nuevo antes de realizar otra operación.');this.requiereRecarga.set(true);}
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
  estadoRol(r:Rol):void{if(r.esSistema||r.esAdministrador)return;void this.mutar('RolesPlataforma',r.activo?'Desactivar':'Activar',r.activo?'desactivar':'activar','Rol global','Se modificará la disponibilidad del rol y su autoridad efectiva.',()=>this.rolesSvc.estadoPlataforma(r.id,!r.activo),()=>{});}
  async cargarMatriz(r:Rol):Promise<void>{
    if(this.ocupado()||this.operacionRef||!this.puede('RolesPlataforma','Ver'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);this.rolMatrizId=r.id;this.matriz=null;
    try{const res=await firstValueFrom(this.permisosSvc.getMatrizPlataforma(r.id));if(this.vigente(gen)&&this.rolMatrizId===r.id&&res.success&&res.data&&Array.isArray(res.data.globales)&&Array.isArray(res.data.revision)){
      this.matriz=res.data;this.rolDetalle=r;this.abrirOperacion(this.rolMatrizModal,'Permisos del rol global','xl','RolesPlataforma','Ver');
    }else if(this.vigente(gen))this.error.set('No se pudo confirmar la matriz.');}
    catch{if(this.vigente(gen))this.error.set('No se pudo consultar la matriz.');}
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
  estadoUsuario(u:Usuario):void{if(this.esMaestro(u))return;void this.mutar('UsuariosPlataforma',u.activo?'Desactivar':'Activar',u.activo?'desactivar':'activar','Usuario global','Se actualizará el estado de acceso de la identidad seleccionada.',()=>this.usuariosSvc.estadoPlataforma(u.id,!u.activo),()=>{});}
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
  toggleModulo(m:string,activo:boolean):void{this.planForm.modulos=activo?[...new Set([...this.planForm.modulos,m])]:this.planForm.modulos.filter(x=>x!==m);}
  async nuevoPlan():Promise<void>{
    if(!this.puede('ConfiguracionPlataforma','Crear')||this.operacionRef||this.ocupado()||this.requiereRecarga())return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('ConfiguracionPlataforma','Crear')){
      this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[]};this.abrirOperacion(this.planGlobalModal,'Nuevo plan de módulos','xl','ConfiguracionPlataforma','Crear');
    }}finally{this.ocupado.set(false);}
  }
  verPlan(p:PlanModulosPlataforma):void{if(this.operacionRef||!this.puede('ConfiguracionPlataforma','Ver'))return;this.planDetalle=p;this.abrirOperacion(this.planDetalleModal,'Detalle de plan de módulos','l','ConfiguracionPlataforma','Ver');}
  eliminarPlan(p:PlanModulosPlataforma):void{
    if(p.asignado!==false||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','EliminarLogico')||!this.planes.includes(p))return;
    void this.mutar('ConfiguracionPlataforma','EliminarLogico','eliminar','Plan '+p.nombre,
      'El plan se retirará del directorio de planes disponibles. No se borrarán registros históricos ni asignaciones; el servidor vuelve a comprobar que no tenga una asignación vigente.',
      ()=>this.planesSvc.eliminarPlanPlataforma(p.id),()=>{},()=>this.planes.includes(p)&&p.asignado===false);
  }
  eliminarEmpresa(e:EmpresaResumen):void{
    if(e.activa||this.operacionRef||this.ocupado()||this.requiereRecarga()||!this.puede('ConfiguracionPlataforma','EliminarLogico')||!this.empresas.includes(e))return;
    void this.mutar('ConfiguracionPlataforma','EliminarLogico','eliminar','Empresa '+e.nombre,
      'La empresa inactiva se archivará y no podrá reactivarse. Las identidades, documentos, asignaciones históricas y auditoría se conservarán; no se cancelará una suscripción vigente.',
      ()=>this.empresasSvc.eliminarPlataforma(e.id),()=>{},()=>this.empresas.includes(e)&&!e.activa);
  }
  async editarPlan(p:PlanModulosPlataforma):Promise<void>{if(!this.puede('ConfiguracionPlataforma','Editar')||this.operacionRef||this.ocupado()||this.requiereRecarga())return;const gen=this.auth.generacionSesion();this.ocupado.set(true);try{if(this.vigente(gen)&&this.puede('ConfiguracionPlataforma','Editar')){this.planForm=structuredClone(p);this.abrirOperacion(this.planGlobalModal,'Editar plan de módulos','xl','ConfiguracionPlataforma','Editar');}}finally{this.ocupado.set(false);}}
  async cancelarPlan():Promise<void>{await this.cancelarOperacionEditor('Plan global');}
  guardarPlan():void{
    const p=structuredClone(this.planForm),ref=this.operacionRef;if(!ref||!this.operacionModificada()||!p.codigo.trim()||!p.nombre.trim()||!['USUARIOS','ROLES','PERMISOS'].every(m=>p.modulos.includes(m)))return;
    void this.mutar('ConfiguracionPlataforma',p.id?'Editar':'Crear',p.id?'guardar':'crear','Plan global','Solo se incluirán los módulos elegidos; no implica contratar ni cobrar dinero.',()=>this.planesSvc.guardarPlanPlataforma(p),()=>ref.close(true),()=>this.operacionRef===ref&&JSON.stringify(p)===JSON.stringify(this.planForm));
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
        this.error.set('No se pudo confirmar el plan actual de la empresa. Actualiza antes de asignar otro.');return;
      }
      this.empresaPlanId=e.id;this.planAsignarId=actual.planId??0;this.planActualId=this.planAsignarId;this.planActualNombre=actual.planNombre??'';this.suscripcionActualId=actual.suscripcionId;
      this.abrirOperacion(this.asignacionPlanModal,'Asignar módulos a empresa','l','ConfiguracionPlataforma','Editar');
    }catch{if(this.vigente(gen))this.error.set('No se pudo consultar el plan actual. Reintenta antes de asignar otro.');}
    finally{this.ocupado.set(false);}
  }
  planActualEnCatalogo():boolean{return this.planes.some(p=>p.id===this.planActualId);}
  asignarPlan():void{
    const e=this.empresaPlanId,p=this.planAsignarId,ref=this.operacionRef;if(!ref||!e||!p||p===this.planActualId||!this.planes.some(x=>x.id===p&&x.activo))return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Asignar plan a empresa','Se aplicarán exclusivamente los módulos del plan seleccionado y se conservará el historial anterior. No se realizará un cobro.',()=>this.planesSvc.asignarPlanPlataforma(e,p,this.suscripcionActualId),()=>ref.close(true),()=>this.operacionRef===ref&&e===this.empresaPlanId&&p===this.planAsignarId);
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
    void this.mutar('ConfiguracionPlataforma','Editar','crear','Administrador empresarial','Se creará una identidad nueva y exclusiva de la empresa, con los permisos del rol institucional limitados a los módulos asignados.',()=>this.empresasSvc.crearAdministradorPlataforma(e,{...v,rol:''}),()=>ref.close(true),()=>this.operacionRef===ref&&this.puede('UsuariosPlataforma','Crear')&&this.puede('UsuariosPlataforma','AsignarRol')&&e===this.empresaAdminId&&Object.entries(v).every(([k,val])=>this.adminForm[k as keyof typeof v]===val));
  }

  async exportarAuditoria():Promise<void>{
    if(this.ocupado()||!this.puede('AuditoriaPlataforma','Exportar'))return;
    const gen=this.auth.generacionSesion();this.ocupado.set(true);
    try{
      if(!await this.alerts.confirmar(datosConfirmacionInstitucional('guardar','Exportación privada de auditoría','Se descargará un resumen de las últimas 100 acciones globales autorizadas, sin cargas documentales ni secretos.'))||!this.vigente(gen)||!this.puede('AuditoriaPlataforma','Exportar'))return;
      const blob=await firstValueFrom(this.auditoriaSvc.exportarPlataforma());if(!this.vigente(gen)||!this.puede('AuditoriaPlataforma','Exportar'))return;
      const url=URL.createObjectURL(blob);try{const a=document.createElement('a');a.href=url;a.download='auditoria-plataforma-resumen.csv';a.click();}finally{URL.revokeObjectURL(url);}
    }catch{if(this.vigente(gen))this.error.set('No pudo confirmarse la descarga de auditoría.');}
    finally{this.ocupado.set(false);}
  }
}
