import type { WritableSignal } from '@angular/core';
import type { AppAlertService } from '../alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from './confirmacion-institucional';

/** El botón de salida de un editor de ruta no ejecuta escrituras. Si el contexto
 * se revocó, permite salir sin pedir una autorización que ya no existe. */
export async function descartarRutaInstitucional(
  ocupado: WritableSignal<boolean>, vigente: () => boolean, snapshot: () => string,
  alerts: AppAlertService, salir: () => Promise<unknown>, hayCambios: () => boolean = () => true
): Promise<void> {
  if (ocupado()) return;
  if (!vigente()) { await salir(); return; }
  if (!hayCambios()) { ocupado.set(true); try { if(vigente()) await salir(); } finally { ocupado.set(false); } return; }
  const antes = snapshot();
  await ejecutarConfirmacionInstitucional({
    ocupado, autoridad: () => vigente() ? true : null, permisoVigente: vigente,
    datosVigentes: () => antes === snapshot(),
    solicitar: () => alerts.confirmar(datosConfirmacionInstitucional('cancelar','Formulario del registro',
      'Se descartarán los cambios sin guardar. Si el resultado de un envío es incierto, consulta el registro antes de repetirlo.')),
    aceptar: respuesta => respuesta === true,
    ejecutar: async () => salir()
  });
}

/** Para cambio de ID dentro de la misma ruta de edición. A diferencia del
 * descarte hacia un listado, una empresa revocada no autoriza otro registro. */
export async function confirmarCambioIdentidadRuta(
  ocupado: WritableSignal<boolean>, vigente: () => boolean, snapshot: () => string, alerts: AppAlertService, hayCambios: () => boolean = () => true
): Promise<boolean> {
  if(ocupado()||!vigente())return false;
  if(!hayCambios())return vigente();
  const antes=snapshot();
  const resultado=await ejecutarConfirmacionInstitucional({
    ocupado,autoridad:()=>vigente()?true:null,permisoVigente:vigente,datosVigentes:()=>antes===snapshot(),
    solicitar:()=>alerts.confirmar(datosConfirmacionInstitucional('cancelar','Formulario del registro',
      'Se descartarán sólo los cambios sin guardar. Si el resultado de un envío es incierto, consulta el registro antes de repetirlo.')),
    aceptar:respuesta=>respuesta===true,ejecutar:async()=>true
  });
  return resultado.estado==='ejecutada'&&resultado.resultado===true;
}
