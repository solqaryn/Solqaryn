import { Component, OnInit, signal, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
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
import { AuditoriaService,AuditoriaPlataformaResumen } from '../../services/auditoria.service';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { Rol } from '../../core/models/rol.model';
import { Usuario } from '../../core/models/usuario.model';
import { MatrizPlataforma } from '../../core/models/permiso.model';
import { PlanModulosPlataforma } from '../../core/models/suscripcion-saas.model';

@Component({
  selector:'app-plataforma',standalone:true,
  imports:[FormsModule,RouterLink,MatButtonModule,MatIconModule],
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
  auditoria:AuditoriaPlataformaResumen[]=[];
  readonly ocupado=signal(false);
  readonly loading=signal(false);
  readonly error=signal('');
  readonly mensaje=signal('');
  readonly requiereRecarga=signal(false);
  roles:Rol[]=[];usuarios:Usuario[]=[];empresas:EmpresaResumen[]=[];planes:PlanModulosPlataforma[]=[];modulos:string[]=[];
  revisionEmpresas:{id:number;nombre:string}[]=[];
  private revisionPermisos=new Set<string>();
  empresaRevisionId=0;motivoRevision='';
  empresaPlanId=0;planAsignarId=0;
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
      this.roles=[];this.usuarios=[];this.empresas=[];this.planes=[];this.modulos=[];this.revisionEmpresas=[];this.revisionPermisos.clear();this.auditoria=[];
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
      if(this.puede('AuditoriaPlataforma','Ver'))tareas.push(leer(this.auditoriaSvc.getPlataforma(),d=>{if(!Array.isArray(d))throw new Error('Auditoría inválida');this.auditoria=d;}));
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
  async editarRol(r:Rol):Promise<void>{
    if(r.esSistema||r.esAdministrador||!this.puede('RolesPlataforma','Editar')||this.ocupado())return;
    const gen=this.auth.generacionSesion();if(await this.alerts.confirmar(datosConfirmacionInstitucional('editar','Rol global','Se abrirá el formulario, sin modificar datos todavía.'))&&this.vigente(gen))
      this.rolForm={id:r.id,nombre:r.nombre,descripcion:r.descripcion??''};
  }
  async cancelarRol():Promise<void>{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Rol global','Se descartarán los cambios no guardados.')))this.rolForm={id:0,nombre:'',descripcion:''};}
  guardarRol():void{
    const v={...this.rolForm};if(v.nombre.trim().length<3||v.nombre.length>80)return;
    void this.mutar('RolesPlataforma',v.id?'Editar':'Crear',v.id?'editar':'crear','Rol global','Se guardará el rol global. No se concederán permisos automáticamente.',
      ()=>v.id?this.rolesSvc.editarPlataforma(v.id,{nombre:v.nombre,descripcion:v.descripcion}):this.rolesSvc.crearPlataforma({nombre:v.nombre,descripcion:v.descripcion,esAdministrador:false}),
      ()=>this.rolForm={id:0,nombre:'',descripcion:''},()=>JSON.stringify(v)===JSON.stringify(this.rolForm));
  }
  estadoRol(r:Rol):void{if(r.esSistema||r.esAdministrador)return;void this.mutar('RolesPlataforma',r.activo?'Desactivar':'Activar',r.activo?'desactivar':'activar','Rol global','Se modificará la disponibilidad del rol y su autoridad efectiva.',()=>this.rolesSvc.estadoPlataforma(r.id,!r.activo),()=>{});}
  async cargarMatriz(r:Rol):Promise<void>{
    if(this.ocupado()||!this.puede('RolesPlataforma','Ver'))return;
    if(this.matriz&&this.rolMatrizId!==r.id&&!await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Matriz de permisos','Se descartarán las selecciones no guardadas.')))return;
    const gen=this.auth.generacionSesion();this.rolMatrizId=r.id;this.matriz=null;
    try{const res=await firstValueFrom(this.permisosSvc.getMatrizPlataforma(r.id));if(this.vigente(gen)&&this.rolMatrizId===r.id&&res.success&&res.data&&Array.isArray(res.data.globales)&&Array.isArray(res.data.revision))this.matriz=res.data;else if(this.vigente(gen))this.error.set('No se pudo confirmar la matriz.');}
    catch{if(this.vigente(gen))this.error.set('No se pudo consultar la matriz.');}
  }
  guardarMatriz():void{
    if(!this.matriz||this.matriz.protegida||!this.rolMatrizId)return;
    const id=this.rolMatrizId,m=structuredClone(this.matriz),comprobar=()=>this.rolMatrizId===id&&JSON.stringify(this.matriz)===JSON.stringify(m);
    void this.mutar('RolesPlataforma','Administrar','guardar','Permisos globales','Solo se asignarán los permisos explícitamente seleccionados y autorizados.',()=>this.permisosSvc.guardarMatrizPlataforma(id,m),
      d=>{this.matriz=d;},comprobar);
  }
  async editarUsuario(u:Usuario):Promise<void>{
    if(this.esMaestro(u)||!this.puede('UsuariosPlataforma','Editar')||this.ocupado())return;
    const gen=this.auth.generacionSesion();if(await this.alerts.confirmar(datosConfirmacionInstitucional('editar','Usuario global','Se abrirá el formulario sin modificar la identidad.'))&&this.vigente(gen))
      this.usuarioForm={id:u.id,nombreUsuario:u.nombreUsuario,nombreCompleto:u.nombreCompleto,rolId:u.rolId??0,password:''};
  }
  async cancelarUsuario():Promise<void>{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Usuario global','Se descartarán los datos no guardados.')))this.usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0};}
  guardarUsuario():void{
    const v={...this.usuarioForm};if(!v.rolId||!v.nombreUsuario.trim()||!v.nombreCompleto.trim()||(!v.id&&!v.password)||(v.password&&new TextEncoder().encode(v.password).length>72))return;
    void this.mutar('UsuariosPlataforma',v.id?'Editar':'Crear',v.id?'editar':'crear','Usuario global','El rol se asignará explícitamente y no se añadirá ninguna empresa.',
      ()=>v.id?this.usuariosSvc.editarPlataforma(v.id,{nombreUsuario:v.nombreUsuario,nombreCompleto:v.nombreCompleto,rol:'',rolId:v.rolId,nuevaPassword:v.password||undefined}):
        this.usuariosSvc.crearPlataforma({nombreUsuario:v.nombreUsuario,nombreCompleto:v.nombreCompleto,password:v.password,rol:'',rolId:v.rolId}),
      ()=>this.usuarioForm={id:0,nombreUsuario:'',nombreCompleto:'',password:'',rolId:0},()=>Object.entries(v).every(([k,val])=>this.usuarioForm[k as keyof typeof v]===val));
  }
  estadoUsuario(u:Usuario):void{if(this.esMaestro(u))return;void this.mutar('UsuariosPlataforma',u.activo?'Desactivar':'Activar',u.activo?'desactivar':'activar','Usuario global','Se actualizará el estado de acceso de la identidad seleccionada.',()=>this.usuariosSvc.estadoPlataforma(u.id,!u.activo),()=>{});}
  async prepararConversion(u:Usuario):Promise<void>{
    if(this.esMaestro(u)||!this.puede('UsuariosPlataforma','AsignarRol')||!this.puede('ConfiguracionPlataforma','Editar'))return;
    const gen=this.auth.generacionSesion();if(await this.alerts.confirmar(datosConfirmacionInstitucional('editar','Conversión de identidad','Se preparará una conversión expresa sin escribir todavía.'))&&this.vigente(gen)){this.conversionUsuarioId=u.id;this.conversionEmpresaId=0;this.conversionMotivo='';}
  }
  convertir():void{
    const id=this.conversionUsuarioId,e=this.conversionEmpresaId,m=this.conversionMotivo.trim();
    if(!id||!e||!m||m.length>250)return;
    void this.mutar('UsuariosPlataforma','AsignarRol','guardar','Conversión de usuario','Se revocarán todos sus permisos globales y sesiones anteriores; el usuario pasará a administrar únicamente la empresa seleccionada.',()=>this.usuariosSvc.convertirEmpresa(id,e,m),()=>{this.conversionUsuarioId=0;this.conversionMotivo='';},()=>id===this.conversionUsuarioId&&e===this.conversionEmpresaId&&m===this.conversionMotivo.trim());
  }
  toggleModulo(m:string,activo:boolean):void{this.planForm.modulos=activo?[...new Set([...this.planForm.modulos,m])]:this.planForm.modulos.filter(x=>x!==m);}
  async editarPlan(p:PlanModulosPlataforma):Promise<void>{const gen=this.auth.generacionSesion();if(this.puede('ConfiguracionPlataforma','Editar')&&await this.alerts.confirmar(datosConfirmacionInstitucional('editar','Plan global','Se abrirá un plan. Si ya tiene historial, se deberá crear una versión nueva.'))&&this.vigente(gen))this.planForm=structuredClone(p);}
  async cancelarPlan():Promise<void>{if(await this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Plan global','Se descartarán los módulos no guardados.')))this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[]};}
  guardarPlan():void{
    const p=structuredClone(this.planForm);if(!p.codigo.trim()||!p.nombre.trim()||!['USUARIOS','ROLES','PERMISOS'].every(m=>p.modulos.includes(m)))return;
    void this.mutar('ConfiguracionPlataforma',p.id?'Editar':'Crear',p.id?'editar':'crear','Plan global','Solo se incluirán los módulos elegidos; no implica contratar ni cobrar dinero.',()=>this.planesSvc.guardarPlanPlataforma(p),()=>this.planForm={id:0,codigo:'',nombre:'',activo:true,modulos:[]},()=>JSON.stringify(p)===JSON.stringify(this.planForm));
  }
  asignarPlan():void{
    const e=this.empresaPlanId,p=this.planAsignarId;if(!e||!p)return;
    void this.mutar('ConfiguracionPlataforma','Editar','guardar','Asignar plan a empresa','Se aplicarán exclusivamente los módulos del plan seleccionado y se conservará el historial anterior. No se realizará un cobro.',()=>this.planesSvc.asignarPlanPlataforma(e,p),()=>{},()=>e===this.empresaPlanId&&p===this.planAsignarId);
  }
  crearAdminEmpresa():void{
    const e=this.empresaAdminId,v={...this.adminForm};
    if(!e||!v.nombreUsuario.trim()||!v.nombreCompleto.trim()||!v.password||new TextEncoder().encode(v.password).length>72)return;
    void this.mutar('ConfiguracionPlataforma','Editar','crear','Administrador empresarial','Se creará una identidad nueva y exclusiva de la empresa, con los permisos del rol institucional limitados a los módulos asignados.',()=>this.empresasSvc.crearAdministradorPlataforma(e,{...v,rol:''}),()=>this.adminForm={nombreUsuario:'',nombreCompleto:'',password:''},()=>e===this.empresaAdminId&&Object.entries(v).every(([k,val])=>this.adminForm[k as keyof typeof v]===val));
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
