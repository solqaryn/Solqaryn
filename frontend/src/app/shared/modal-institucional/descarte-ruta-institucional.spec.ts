import { signal } from '@angular/core';
import type { AppAlertService } from '../alerts/app-alert.service';
import { descartarRutaInstitucional, confirmarCambioIdentidadRuta } from './descarte-ruta-institucional';
describe('Descarte de rutas institucionales',()=>{
  const ocupado=signal(false);
  let contexto=true,datos='borrador';
  const confirmar=vi.fn(async()=>true),salir=vi.fn(async()=>true);
  const descartar=()=>descartarRutaInstitucional(ocupado,()=>contexto,()=>datos,
    {confirmar} as unknown as AppAlertService,salir);
  beforeEach(()=>{vi.resetAllMocks();ocupado.set(false);contexto=true;datos='borrador';confirmar.mockResolvedValue(true);salir.mockResolvedValue(true);});
  it('rechaza sin navegación, y acepta una sola vez',async()=>{
    confirmar.mockResolvedValueOnce(false);await descartar();expect(salir).not.toHaveBeenCalled();
    let aceptar!:(v:boolean)=>void;confirmar.mockReturnValueOnce(new Promise<boolean>(r=>aceptar=r));
    const op=descartar();await descartar();expect(salir).not.toHaveBeenCalled();
    aceptar(true);await op;expect(salir).toHaveBeenCalledTimes(1);expect(ocupado()).toBe(false);
  });
  it('no aplica aceptación tardía con datos o autoridad cambiada',async()=>{
    confirmar.mockImplementationOnce(async()=>{datos='otro';return true;});await descartar();expect(salir).not.toHaveBeenCalled();
    confirmar.mockImplementationOnce(async()=>{contexto=false;return true;});await descartar();expect(salir).not.toHaveBeenCalled();
    expect(ocupado()).toBe(false);
  });
  it('permite salir ante revocación sin intentar escribir ni solicitar confirmación inválida',async()=>{
    contexto=false;await descartar();expect(confirmar).not.toHaveBeenCalled();expect(salir).toHaveBeenCalledTimes(1);
  });
  it('cambio de identidad no navega ni permite autoridad revocada u otro borrador',async()=>{
    const confirmarCambio=()=>confirmarCambioIdentidadRuta(ocupado,()=>contexto,()=>datos,{confirmar} as unknown as AppAlertService);
    contexto=false;expect(await confirmarCambio()).toBe(false);expect(confirmar).not.toHaveBeenCalled();contexto=true;
    confirmar.mockResolvedValueOnce(false);expect(await confirmarCambio()).toBe(false);
    confirmar.mockImplementationOnce(async()=>{datos='nuevo';return true;});expect(await confirmarCambio()).toBe(false);
    expect(await confirmarCambio()).toBe(true);expect(salir).not.toHaveBeenCalled();expect(ocupado()).toBe(false);
  });

});
