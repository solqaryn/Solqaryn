import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatSlideToggleChange } from '@angular/material/slide-toggle';
import { of } from 'rxjs';
import { PlataformaComponent } from './plataforma.component';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { RolService } from '../../services/rol.service';
import { UsuarioService } from '../../services/usuario.service';
import { PermisoService } from '../../services/permiso.service';
import { EmpresaService, EmpresaResumen, PublicacionEmpresaVista } from '../../services/empresa.service';
import { AuditoriaService } from '../../services/auditoria.service';
import { SuscripcionSaaSService } from '../../services/suscripcion-saas.service';
import { Rol } from '../../core/models/rol.model';
import { Usuario } from '../../core/models/usuario.model';
import { PlanModulosPlataforma } from '../../core/models/suscripcion-saas.model';
import { EnlaceNavegacion } from '../../shared/navigation/app-navigation-menu.config';

const ok = <T>(data:T)=>of({success:true,data,message:'QA'});
const tick = async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
const fecha='2026-12-25T00:00:00Z';
function harness(){
  const permiso=signal(true),gen=signal(1),revision=signal(false);
  let resolver:(v:boolean)=>void=()=>{throw new Error('No se abrió confirmación');};
  const confirmar=vi.fn(()=>new Promise<boolean>(r=>resolver=r));
  const llamadas:{metodo:string;args:unknown[]}[]=[];
  const peticion=(metodo:string,data:unknown=true)=>vi.fn((...args:unknown[])=>{llamadas.push({metodo,args});return ok(data);});
  const empresa:EmpresaResumen={id:9,nombre:'Empresa QA',activa:false,fechaCreacion:fecha,fechaActualizacion:fecha};
  const rol:Rol={id:2,nombre:'Rol QA',esSistema:false,esAdministrador:false,activo:true,cantidadUsuarios:0,cantidadPermisos:0,fechaCreacion:fecha};
  const usuario:Usuario={id:3,nombreUsuario:'qa.usuario',nombreCompleto:'Usuario QA',rol:'Rol QA',rolId:2,activo:true,bloqueado:false,fechaCreacion:fecha};
  const plan:PlanModulosPlataforma={id:4,codigo:'QA',nombre:'Plan QA',activo:true,asignado:false,modulos:['USUARIOS','ROLES','PERMISOS']};
  const publicacion:PublicacionEmpresaVista={slug:'empresa-qa',publicada:false,slugAutorizado:true,subdominioAutorizado:false,dominioPropioAutorizado:true,slugHabilitado:true,subdominioHabilitado:false,dominioPropioHabilitado:false,slugPrivadoHabilitado:false,subdominioPrivadoHabilitado:false,dominioPropioPrivadoHabilitado:false,dominioPropio:'qa.example.test',estadoDominio:'pendiente',principal:'slug',principalConfigurada:'slug',desafioNombre:null,desafioValor:null,dominioVerificadoUtc:null,dominioValidoHastaUtc:null,version:'v1'};
  const auth={generacionSesion:gen,sesionPlataforma:()=>true,isAuthenticated:()=>true,puedePlataforma:()=>permiso(),nombreUsuario:()=> 'maestro.qa',
    abrirRevision:vi.fn((...args:unknown[])=>{llamadas.push({metodo:'abrirRevision',args});revision.set(true);return ok(true);}),
    esRevisionPlataforma:revision,empresaEntradaId:()=>9,finalizarCambioAmbito:vi.fn()};
  const navigate=vi.fn(async()=>true);
  const servicios=[
    {provide:AuthService,useValue:auth},
    {provide:TenantContextService,useValue:{limpiar:vi.fn(),seleccionarEmpresa:vi.fn(()=>ok(true))}},
    {provide:PermisosRuntimeService,useValue:{limpiar:vi.fn(),cargar:vi.fn(()=>of(true)),puede:()=>true}},
    {provide:Router,useValue:{navigate}},
    {provide:AppAlertService,useValue:{confirmar,notificar:vi.fn(async()=>undefined)}},
    {provide:RolService,useValue:{estadoPlataforma:peticion('estadoRol'),crearPlataforma:peticion('crearRol'),editarPlataforma:peticion('editarRol')}},
    {provide:UsuarioService,useValue:{estadoPlataforma:peticion('estadoUsuario'),crearPlataforma:peticion('crearUsuario'),editarPlataforma:peticion('editarUsuario'),convertirEmpresa:peticion('convertir')}},
    {provide:PermisoService,useValue:{guardarMatrizPlataforma:peticion('guardarMatriz')}},
    {provide:EmpresaService,useValue:{estadoPlataforma:peticion('estadoEmpresa',{...empresa,activa:true}),cerrarAccesosPlataforma:peticion('cerrarAccesos'),cerrarSuscripcionPlataforma:peticion('cerrarSuscripcion'),eliminarPlataforma:peticion('eliminarEmpresa'),crearAdministradorPlataforma:peticion('crearAdmin'),guardarPublicacionPlataforma:peticion('guardarPublicacion',publicacion),vincularDominioPlataforma:peticion('vincularDominio',{estado:'pendiente',desafios:[]}),verificarPublicacionPlataforma:peticion('verificarDominio',publicacion),publicacionPlataforma:()=>ok(publicacion)}},
    {provide:SuscripcionSaaSService,useValue:{eliminarPlanPlataforma:peticion('eliminarPlan'),guardarPlanPlataforma:peticion('guardarPlan'),asignarPlanPlataforma:peticion('asignarPlan')}},
    {provide:AuditoriaService,useValue:{exportarPlataforma:vi.fn(()=>{llamadas.push({metodo:'exportarAuditoria',args:[]});return of(new Blob(['QA']));})}},
    {provide:MatDialog,useValue:{}}
  ];
  TestBed.configureTestingModule({providers:servicios});
  const c=TestBed.runInInjectionContext(()=>new PlataformaComponent());
  const internals=c as unknown as {operacionRef?:{close:ReturnType<typeof vi.fn>};operacionInicial:string|null;firmaOperacion:()=>string;cargarPublicacion:(p:PublicacionEmpresaVista)=>void;usuarioModalRef?:{close:ReturnType<typeof vi.fn>};usuarioInicial:string|null;firmaUsuario:()=>string;usuarioModalGen:{set:(n:number)=>void};usuarioModalModo:{set:(m:string)=>void};actualizarSeccion:()=>Promise<boolean>};
  internals.actualizarSeccion=vi.fn(async()=>true); // Readback and notifications are separate existing contracts.
  c.roles=[rol];c.usuarios=[usuario];c.empresas=[empresa];c.planes=[plan];
  const operacion=()=>{internals.operacionRef={close:vi.fn()};internals.operacionInicial=internals.firmaOperacion();};
  const usuarioModal=(modo:'Crear'|'Editar'|'Conversion')=>{internals.usuarioModalRef={close:vi.fn()};internals.usuarioModalGen.set(1);internals.usuarioModalModo.set(modo);internals.usuarioInicial=internals.firmaUsuario();};
  const editarPublicacion=()=>{c.empresaPublicacionId=9;internals.cargarPublicacion(publicacion);operacion();};
  return {c,internals,empresa,rol,usuario,plan,publicacion,llamadas,confirmar,permiso,gen,aceptar:(x:boolean)=>resolver(x),operacion,usuarioModal,editarPublicacion,navigate};
}
type H=ReturnType<typeof harness>;
const toggle=()=>({source:{checked:false}} as MatSlideToggleChange);
type Caso={nombre:string;metodo:string;preparar?:(h:H)=>void;accion:(h:H)=>unknown;args?:unknown[]};
const casos:Caso[]=[
  {nombre:'abrir revisión',metodo:'abrirRevision',preparar:({c})=>{c.empresaRevisionId=9;c.motivoRevision='Control QA';},accion:({c})=>c.abrirRevision({ruta:'/dashboard',nombre:'Dashboard',icono:'dashboard',permisos:[{modulo:'Dashboard',accion:'Ver'}]} as EnlaceNavegacion),args:[9,'Control QA']},
  {nombre:'desactivar rol',metodo:'estadoRol',accion:({c,rol})=>c.cambiarEstadoRolToggle(rol,toggle()),args:[2,false]},
  {nombre:'desactivar usuario',metodo:'estadoUsuario',accion:({c,usuario})=>c.cambiarEstadoUsuarioToggle(usuario,toggle()),args:[3,false]},
  {nombre:'activar empresa',metodo:'estadoEmpresa',accion:({c,empresa})=>c.estadoEmpresa(empresa,toggle()),args:[9,true]},
  {nombre:'cerrar accesos',metodo:'cerrarAccesos',accion:({c,empresa})=>c.cerrarAccesosEmpresa(empresa),args:[9]},
  {nombre:'cerrar suscripción interna',metodo:'cerrarSuscripcion',accion:({c,empresa})=>c.cerrarSuscripcionEmpresa(empresa),args:[9]},
  {nombre:'archivar empresa',metodo:'eliminarEmpresa',accion:({c,empresa})=>c.eliminarEmpresa(empresa),args:[9]},
  {nombre:'archivar plan',metodo:'eliminarPlan',accion:({c,plan})=>c.eliminarPlan(plan),args:[4]},
  {nombre:'crear rol',metodo:'crearRol',preparar:h=>{h.operacion();h.c.rolForm.nombre='Rol nuevo QA';},accion:({c})=>c.guardarRol()},
  {nombre:'editar rol',metodo:'editarRol',preparar:h=>{h.c.rolForm={id:2,nombre:'Rol QA',descripcion:''};h.operacion();h.c.rolForm.nombre='Rol modificado QA';},accion:({c})=>c.guardarRol()},
  {nombre:'guardar matriz global',metodo:'guardarMatriz',preparar:h=>{h.c.rolMatrizId=2;h.c.matriz={globales:[],revision:[],protegida:false};h.operacion();h.c.matriz.globales=[{rol:'QA',modulo:'Dashboard',accion:'Ver',permitido:true}];},accion:({c})=>c.guardarMatriz()},
  {nombre:'guardar plan',metodo:'guardarPlan',preparar:h=>{h.operacion();h.c.planForm={...h.plan,nombre:'Plan modificado QA'};},accion:({c})=>c.guardarPlan()},
  {nombre:'guardar modalidades',metodo:'guardarPublicacion',preparar:h=>{h.editarPublicacion();h.c.publicacionForm.slugPrivadoHabilitado=true;},accion:({c})=>c.guardarPublicacionEmpresa()},
  {nombre:'vincular dominio simulado',metodo:'vincularDominio',preparar:h=>h.editarPublicacion(),accion:({c})=>c.vincularPublicacionEmpresa(),args:[9,'v1']},
  {nombre:'verificar dominio simulado',metodo:'verificarDominio',preparar:h=>h.editarPublicacion(),accion:({c})=>c.verificarPublicacionEmpresa(),args:[9,'v1']},
  {nombre:'asignar plan',metodo:'asignarPlan',preparar:h=>{h.operacion();h.c.empresaPlanId=9;h.c.planAsignarId=4;h.c.suscripcionActualId=31;},accion:({c})=>c.asignarPlan(),args:[9,4,31]},
  {nombre:'crear admin empresa',metodo:'crearAdmin',preparar:h=>{h.operacion();h.c.empresaAdminId=9;h.c.adminForm={nombreUsuario:'admin.qa',nombreCompleto:'Admin QA',password:'SinteticaQa123!'};},accion:({c})=>c.crearAdminEmpresa()},
  {nombre:'crear usuario global',metodo:'crearUsuario',preparar:h=>{h.usuarioModal('Crear');h.c.usuarioForm={id:0,nombreUsuario:'otro.qa',nombreCompleto:'Otro QA',password:'SinteticaQa123!',rolId:2};},accion:({c})=>c.guardarUsuario()},
  {nombre:'editar usuario global',metodo:'editarUsuario',preparar:h=>{h.c.usuarioDetalle=h.usuario;h.c.usuarioForm={id:3,nombreUsuario:h.usuario.nombreUsuario,nombreCompleto:h.usuario.nombreCompleto,password:'',rolId:2};h.usuarioModal('Editar');h.c.usuarioForm.nombreCompleto='Editado QA';},accion:({c})=>c.guardarUsuario()},
  {nombre:'convertir usuario',metodo:'convertir',preparar:h=>{h.usuarioModal('Conversion');h.c.conversionUsuarioId=3;h.c.conversionEmpresaId=9;h.c.conversionMotivo='Ensayo de conversión';},accion:({c})=>c.convertir(),args:[3,9,'Ensayo de conversión']}
];
describe('UX-06 contratos reales de acción del componente Plataforma',()=>{
  for(const caso of casos){
    it(caso.nombre+' permite una solicitud sólo tras aceptar y ninguna al cancelar o revocar',async()=>{
      const h=harness();caso.preparar?.(h);
      void caso.accion(h);expect(h.confirmar).toHaveBeenCalledTimes(1);expect(h.llamadas).toEqual([]);
      h.aceptar(false);await tick();expect(h.llamadas).toEqual([]);
      void caso.accion(h);expect(h.confirmar).toHaveBeenCalledTimes(2);h.permiso.set(false);
      h.aceptar(true);await tick();expect(h.llamadas).toEqual([]);h.permiso.set(true);
      void caso.accion(h);expect(h.confirmar).toHaveBeenCalledTimes(3);
      void caso.accion(h);expect(h.confirmar).toHaveBeenCalledTimes(3);expect(h.llamadas).toEqual([]);
      h.aceptar(true);await tick();expect(h.llamadas.map(x=>x.metodo)).toEqual([caso.metodo]);
      if(caso.args)expect(h.llamadas[0].args).toEqual(caso.args);
    });
  }
  it('exportación privada exige aceptación y permiso vigente; revoca la URL local',async()=>{
    const h=harness();
    const crear=vi.spyOn(URL,'createObjectURL').mockReturnValue('blob:qa-fixture');
    const revocar=vi.spyOn(URL,'revokeObjectURL').mockImplementation(()=>undefined);
    const click=vi.spyOn(HTMLAnchorElement.prototype,'click').mockImplementation(()=>undefined);
    try{
      let espera=h.c.exportarAuditoria();expect(h.llamadas).toEqual([]);h.aceptar(false);await espera;
      expect(h.llamadas).toEqual([]);
      espera=h.c.exportarAuditoria();h.permiso.set(false);h.aceptar(true);await espera;expect(h.llamadas).toEqual([]);h.permiso.set(true);
      espera=h.c.exportarAuditoria();h.aceptar(true);await espera;expect(h.llamadas.map(x=>x.metodo)).toEqual(['exportarAuditoria']);
      expect(crear).toHaveBeenCalledTimes(1);expect(click).toHaveBeenCalledTimes(1);expect(revocar).toHaveBeenCalledWith('blob:qa-fixture');
    }finally{crear.mockRestore();revocar.mockRestore();click.mockRestore();}
  });
  it('no cambia estado de un rol reemplazado mientras espera confirmación',async()=>{
    const h=harness();h.c.estadoRol(h.rol);h.c.roles=[{...h.rol,activo:false}];h.aceptar(true);await tick();expect(h.llamadas).toEqual([]);
  });
  it('no cambia estado de usuario que pasó a rol maestro mientras espera confirmación',async()=>{
    const h=harness();h.c.estadoUsuario(h.usuario);h.rol.esAdministrador=true;h.aceptar(true);await tick();expect(h.llamadas).toEqual([]);
  });
  it('no usa otra suscripción tras cambiar el vínculo durante la confirmación',async()=>{
    const h=harness();h.operacion();h.c.empresaPlanId=9;h.c.planAsignarId=4;h.c.suscripcionActualId=31;h.c.asignarPlan();h.c.suscripcionActualId=32;h.aceptar(true);await tick();expect(h.llamadas).toEqual([]);
  });
});
