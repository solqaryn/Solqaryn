import { TestBed } from '@angular/core/testing';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import { signal } from '@angular/core';
import { Subject } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../alerts/app-alert.service';
import { crearAccionesInstitucionales, crearEditorInstitucional } from './acciones-institucionales';

describe('Acciones institucionales', () => {
  let contexto: object | null;
  let autorizado: boolean;
  let confirmar: ReturnType<typeof vi.fn>;
  let resultadoModal: Subject<boolean>;
  let abrirModal: ReturnType<typeof vi.fn>;
  class EditorPrueba {}
  beforeEach(() => {
    contexto = { empresaId: 1, usuarioId: 2, rolId: 3 };
    autorizado = true;
    confirmar = vi.fn(async () => true);
    resultadoModal = new Subject<boolean>();
    abrirModal = vi.fn(() => ({ afterClosed: () => resultadoModal }));
    TestBed.configureTestingModule({ providers: [
      { provide: TenantContextService, useValue: { contextoVerificado: () => contexto } },
      { provide: PermisosRuntimeService, useValue: { puede: () => autorizado } },
      { provide: AppAlertService, useValue: { confirmar } },
      { provide: MatDialog, useValue: { open: abrirModal } }
    ] });
  });
  const control = () => TestBed.runInInjectionContext(() => crearAccionesInstitucionales('Clientes'));
  const datos = { titulo: 'Guardar', mensaje: 'Confirmar cambios' };
  it('solo confirma una aceptación explícita', async () => {
    const c = control();
    confirmar.mockResolvedValue(false);
    expect(await c.confirmar('Editar', datos)).toBe(false);
    confirmar.mockResolvedValue(true);
    expect(await c.confirmar('Editar', datos)).toBe(true);
  });
  it('no abre alerta sin contexto o autorización', async () => {
    const c = control();
    autorizado = false;
    expect(await c.confirmar('Editar', datos)).toBe(false);
    autorizado = true;
    contexto = null;
    expect(await c.confirmar('Editar', datos)).toBe(false);
    expect(confirmar).not.toHaveBeenCalled();
  });
  it('rechaza cambio de empresa y revocación de permiso mientras se confirma', async () => {
    const c = control();
    confirmar.mockImplementationOnce(async () => { contexto = { empresaId: 9 }; return true; });
    expect(await c.confirmar('Editar', datos)).toBe(false);
    confirmar.mockImplementationOnce(async () => { autorizado = false; return true; });
    expect(await c.confirmar('Editar', datos)).toBe(false);
  });
  it('revalida el permiso después de cerrar el modal y libera el bloqueo', async () => {
    const c = control();
    const pendiente = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    await vi.waitFor(() => expect(abrirModal).toHaveBeenCalledTimes(1));
    expect(abrirModal).toHaveBeenCalledTimes(1);
    expect(c.pendiente()).toBe(true);
    autorizado = false;
    resultadoModal.next(true);
    expect(await pendiente).toBe(false);
    expect(c.pendiente()).toBe(false);
  });
  it('acepta cierre exitoso solo con contexto y permiso vigentes y evita doble apertura', async () => {
    const c = control();
    const pendiente = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    expect(await c.abrir(async () => EditorPrueba, 'm', 'Editar', 1)).toBe(false);
    await vi.waitFor(() => expect(abrirModal).toHaveBeenCalledTimes(1));
    resultadoModal.next(true);
    expect(await pendiente).toBe(true);
    const posterior = c.abrir(async () => EditorPrueba, 'm', 'Editar', 1);
    await vi.waitFor(() => expect(abrirModal).toHaveBeenCalledTimes(2));
    contexto = { empresaId: 9 };
    resultadoModal.next(true);
    expect(await posterior).toBe(false);
  });
  it('no consulta confirmación al abrir una vista de solo lectura',async()=>{
    const c=control(), cargar=vi.fn(async()=>EditorPrueba);
    const op=c.abrir(cargar,'m','Ver',1);
    await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(1));
    expect(confirmar).not.toHaveBeenCalled();
    expect(cargar).toHaveBeenCalledTimes(1);
    resultadoModal.next(false);await op;
  });
  it('alta y edición abren directamente, sin alerta ni doble carga',async()=>{
    const c=control(), cargar=vi.fn(async()=>EditorPrueba);
    const alta=c.abrir(cargar,'m','Crear');
    await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(1));
    expect(confirmar).not.toHaveBeenCalled();expect(await c.abrir(cargar,'m','Crear')).toBe(false);
    resultadoModal.next(false);expect(await alta).toBe(false);
    const edicion=c.abrir(cargar,'m','Editar',1);
    await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(2));
    resultadoModal.next(false);expect(await edicion).toBe(false);
    expect(confirmar).not.toHaveBeenCalled();expect(c.pendiente()).toBe(false);
  });
  it('bloquea alta/edición sin permiso ni contexto antes de cargar',async()=>{
    const c=control(), cargar=vi.fn(async()=>EditorPrueba);
    autorizado=false;expect(await c.abrir(cargar,'m','Editar',1)).toBe(false);
    autorizado=true;contexto=null;expect(await c.abrir(cargar,'m','Crear')).toBe(false);
    expect(cargar).not.toHaveBeenCalled();expect(abrirModal).not.toHaveBeenCalled();expect(confirmar).not.toHaveBeenCalled();
  });
  it('mantiene bloqueo durante la carga diferida y la sesión del editor',async()=>{
    const c=control();let resolver!:(v:typeof EditorPrueba)=>void;
    const cargar=vi.fn(()=>new Promise<typeof EditorPrueba>(r=>resolver=r));
    const op=c.abrir(cargar,'m','Crear');expect(c.pendiente()).toBe(true);
    expect(await c.abrir(cargar,'m','Crear')).toBe(false);expect(cargar).toHaveBeenCalledTimes(1);
    resolver(EditorPrueba);await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(1));
    expect(c.pendiente()).toBe(true);resultadoModal.next(true);expect(await op).toBe(true);expect(c.pendiente()).toBe(false);
    expect(confirmar).not.toHaveBeenCalled();
  });
  it('no abre un editor si la empresa cambia durante la carga del componente',async()=>{
    const c=control();let resolver!:(v:typeof EditorPrueba)=>void;
    const cargar=vi.fn(()=>new Promise<typeof EditorPrueba>(r=>resolver=r));
    const op=c.abrir(cargar,'m','Crear');await vi.waitFor(()=>expect(cargar).toHaveBeenCalledTimes(1));
    contexto={empresaId:9};resolver(EditorPrueba);expect(await op).toBe(false);expect(abrirModal).not.toHaveBeenCalled();
  });

  it('restaura al cerrar sin guardar cuando el botón se reactiva tras liberar el bloqueo',async()=>{
    const c=control();
    const boton=document.createElement('button');document.body.append(boton);boton.focus();
    abrirModal.mockImplementationOnce(()=>{boton.disabled=true;return{afterClosed:()=>resultadoModal}});
    const op=c.abrir(async()=>EditorPrueba,'m','Crear');
    await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(1));
    resultadoModal.next(false);await op;boton.disabled=false;
    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    expect(document.activeElement).toBe(boton);boton.remove();
  });
  it('no restaura el foco de un editor de la empresa anterior tras el cierre',async()=>{
    const c=control();
    const boton=document.createElement('button'),otro=document.createElement('button');document.body.append(boton,otro);boton.focus();
    abrirModal.mockImplementationOnce(()=>{boton.disabled=true;return{afterClosed:()=>resultadoModal}});
    const op=c.abrir(async()=>EditorPrueba,'m','Crear');
    await vi.waitFor(()=>expect(abrirModal).toHaveBeenCalledTimes(1));
    resultadoModal.next(false);await op;contexto={empresaId:9};boton.disabled=false;otro.focus();
    await new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
    expect(document.activeElement).toBe(otro);boton.remove();otro.remove();
  });

  it('la ruta directa sólo navega después de aceptar y conserva el contexto y el borrador', async () => {
    const c=TestBed.runInInjectionContext(()=>crearEditorInstitucional('Clientes'));
    const salir=vi.fn(async()=>true);
    confirmar.mockResolvedValueOnce(false);
    await c.descartar('Crear',()=>true,salir);
    expect(salir).not.toHaveBeenCalled();
    let aceptar!: (v:boolean)=>void;
    confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const pendiente=c.descartar('Crear',()=>true,salir);
    await c.descartar('Crear',()=>true,salir);
    aceptar(true);await pendiente;
    expect(salir).toHaveBeenCalledTimes(1);
    confirmar.mockImplementationOnce(async()=>{contexto={empresaId:2};return true;});
    await c.descartar('Crear',()=>true,salir);
    expect(salir).toHaveBeenCalledTimes(1);
  });

});

describe('Descarte de editores institucionales',()=>{
  const contexto=signal<object|null>(null), permiso=signal(true);
  const alerta={confirmar:vi.fn()};
  const cerrar=vi.fn();
  beforeEach(()=>{
    vi.resetAllMocks();contexto.set({empresaId:1,usuarioId:2});permiso.set(true);
    alerta.confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({providers:[
      {provide:TenantContextService,useValue:{contextoVerificado:contexto}},
      {provide:PermisosRuntimeService,useValue:{puede:permiso}},
      {provide:AppAlertService,useValue:alerta},
      {provide:MatDialogRef,useValue:{close:cerrar}}
    ]});
  });
  const editor=()=>TestBed.runInInjectionContext(()=>crearEditorInstitucional('Clientes'));
  it('cierre sin cambios no muestra confirmación ni declara guardado',async()=>{
    const c=editor();
    await c.descartar('Editar',()=>true,undefined,()=>false);
    expect(alerta.confirmar).not.toHaveBeenCalled();expect(cerrar).toHaveBeenCalledExactlyOnceWith(false);
  });
  it('conserva editor y borrador al rechazar',async()=>{
    const c=editor();alerta.confirmar.mockResolvedValue(false);
    await c.descartar('Editar',()=>true);
    expect(cerrar).not.toHaveBeenCalled();expect(c.pendiente()).toBe(false);
    expect(alerta.confirmar.mock.calls[0][0]).toMatchObject({confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
  });
  it('solo cierra una vez después de aceptar el descarte',async()=>{
    const c=editor();let aceptar!:(v:boolean)=>void;
    alerta.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=c.descartar('Crear',()=>true);await c.descartar('Crear',()=>true);
    expect(cerrar).not.toHaveBeenCalled();aceptar(true);await op;
    expect(cerrar).toHaveBeenCalledExactlyOnceWith(false);
  });
  it('un borrador cambiado durante la confirmación no se descarta',async()=>{
    const c=editor();let vigente=true;
    alerta.confirmar.mockImplementationOnce(async()=>{vigente=false;return true});
    await c.descartar('Editar',()=>vigente);expect(cerrar).not.toHaveBeenCalled();
  });
  it('la revocación de sesión fuerza cierre privado sin declarar guardado ni pedir otra confirmación',async()=>{
    const c=editor();permiso.set(false);
    await c.descartar('Editar',()=>true);
    expect(alerta.confirmar).not.toHaveBeenCalled();expect(cerrar).toHaveBeenCalledExactlyOnceWith(false);
  });
});
