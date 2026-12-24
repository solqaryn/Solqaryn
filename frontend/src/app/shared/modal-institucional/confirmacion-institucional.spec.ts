import { signal } from '@angular/core';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from './confirmacion-institucional';

describe('Contrato institucional de confirmación', () => {
  const A = Object.freeze({ empresaId: 1, usuarioId: 2, rolId: 3 });
  const B = Object.freeze({ empresaId: 9, usuarioId: 2, rolId: 4 });
  function caso() {
    let actual: typeof A | typeof B | null = A, permiso = true, datos = true;
    const ocupado = signal(false);
    let responder!: (value: unknown) => void;
    const solicitar = vi.fn(() => new Promise<unknown>(resolve => responder = resolve));
    const ejecutar = vi.fn(async (_: unknown, vigente: () => boolean) => { expect(vigente()).toBe(true); return { id: 1 }; });
    const op = { ocupado, autoridad: () => actual, permisoVigente: () => permiso,
      datosVigentes: () => datos, solicitar, aceptar: (r: unknown) => r === true, ejecutar };
    return { op, solicitar, ejecutar, ocupado, responde: (v: unknown) => responder(v),
      cambiar: () => { actual = B; }, cerrar: () => { actual = null; },
      revocar: () => { permiso = false; }, cambiarDatos: () => { datos = false; } };
  }
  it.each([false,null,undefined,'true',1])('rechazo %s no ejecuta callback ni escritura',async valor=>{
    const c=caso(); const p=ejecutarConfirmacionInstitucional(c.op);
    expect(c.ocupado()).toBe(true);expect(c.ejecutar).not.toHaveBeenCalled();
    c.responde(valor);expect(await p).toEqual({estado:'rechazada'});
    expect(c.ejecutar).not.toHaveBeenCalled();expect(c.ocupado()).toBe(false);
  });
  it.each(['empresa','permiso','datos','sesion'])('rechaza cambio de %s durante diálogo',async cambio=>{
    const c=caso();const p=ejecutarConfirmacionInstitucional(c.op);
    if(cambio==='empresa') c.cambiar();if(cambio==='permiso') c.revocar();
    if(cambio==='datos') c.cambiarDatos();if(cambio==='sesion') c.cerrar();
    c.responde(true);expect(await p).toEqual({estado:'contexto-cambiado'});
    expect(c.ejecutar).not.toHaveBeenCalled();expect(c.ocupado()).toBe(false);
  });
  it('no abre diálogo ni ejecuta sin permiso y autoridad actual',async()=>{
    const c=caso();c.revocar();expect(await ejecutarConfirmacionInstitucional(c.op)).toEqual({estado:'bloqueada'});
    expect(c.solicitar).not.toHaveBeenCalled();expect(c.ejecutar).not.toHaveBeenCalled();
  });
  it('bloquea segunda confirmación o escritura hasta resolución única',async()=>{
    const c=caso();let resolver!: (r:{id:number})=>void;
    c.ejecutar.mockImplementationOnce(()=>new Promise(r=>resolver=r));
    const p=ejecutarConfirmacionInstitucional(c.op);
    expect(await ejecutarConfirmacionInstitucional(c.op)).toEqual({estado:'bloqueada'});
    c.responde(true);await Promise.resolve();
    expect(c.ejecutar).toHaveBeenCalledTimes(1);
    expect(await ejecutarConfirmacionInstitucional(c.op)).toEqual({estado:'bloqueada'});
    resolver({id:4});expect(await p).toEqual({estado:'ejecutada',resultado:{id:4}});
    expect(c.solicitar).toHaveBeenCalledTimes(1);expect(c.ocupado()).toBe(false);
  });
  it('resultado posterior a cambio de sesión no se aplica ni se reintenta',async()=>{
    const c=caso();let resolver!: (r:{id:number})=>void;
    c.ejecutar.mockImplementationOnce(()=>new Promise(r=>resolver=r));
    const p=ejecutarConfirmacionInstitucional(c.op);c.responde(true);await Promise.resolve();c.cambiar();
    resolver({id:1});expect(await p).toEqual({estado:'resultado-desactualizado'});
    expect(c.ejecutar).toHaveBeenCalledTimes(1);
  });
  it('error de diálogo no escribe, error de operación no se reintenta',async()=>{
    const c=caso();const error=new Error('fallo controlado');
    c.solicitar.mockRejectedValueOnce(error);
    expect(await ejecutarConfirmacionInstitucional(c.op)).toEqual({estado:'error-confirmacion',error});
    expect(c.ejecutar).not.toHaveBeenCalled();expect(c.ocupado()).toBe(false);
    c.ejecutar.mockRejectedValueOnce(error);
    const p=ejecutarConfirmacionInstitucional(c.op);c.responde(true);
    expect(await p).toEqual({estado:'resultado-incierto',error});
    expect(c.ejecutar).toHaveBeenCalledTimes(1);expect(c.ocupado()).toBe(false);
  });
  it('descartar localmente es distinto de anular, con foco en conservar borrador',()=>{
    const descartar=datosConfirmacionInstitucional('cancelar','Formulario de prueba','No se guardará el borrador.');
    const anular=datosConfirmacionInstitucional('anular','Documento de prueba','La operación revertirá el movimiento.');
    expect(descartar.confirmarTexto).toBe('Descartar cambios');
    expect(descartar.cancelarTexto).toBe('Continuar editando');
    expect(anular.confirmarTexto).toBe('Anular');expect(anular.tipo).toBe('peligro');
    expect(()=>datosConfirmacionInstitucional('guardar',' ','')).toThrow();
  });
});
