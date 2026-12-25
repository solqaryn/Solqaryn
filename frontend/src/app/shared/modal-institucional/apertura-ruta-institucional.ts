import { DestroyRef, inject } from '@angular/core';
import { crearAccionesInstitucionales } from './acciones-institucionales';

/** Para editores abiertos mediante métodos de listas o detalles. No sustituye
 * la autorización de la ruta/API, ni modifica la navegación de consulta. */
export function crearAperturaRutaInstitucional(modulo: string) {
  const acciones=crearAccionesInstitucionales(modulo);
  const destroyRef=inject(DestroyRef);
  const inicial=acciones.contexto();
  return {
    pendiente:acciones.pendiente,
    abrir(accion:'Crear'|'Editar',vigente:()=>boolean,navegar:()=>Promise<unknown>, _consecuencia='Se abrirá el formulario de la empresa activa. Aún no se guardará ningún cambio.') {
      const datosVigentes=()=>!destroyRef.destroyed && acciones.vigente(inicial,accion) && vigente();
      return acciones.ejecutarApertura(accion, navegar, datosVigentes);
    }
  };
}
