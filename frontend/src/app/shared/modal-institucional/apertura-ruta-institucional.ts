import { DestroyRef, inject } from '@angular/core';
import { crearAccionesInstitucionales } from './acciones-institucionales';
import { datosConfirmacionInstitucional } from './confirmacion-institucional';

/** Para editores abiertos mediante métodos de listas o detalles. No sustituye
 * la autorización de la ruta/API, ni modifica la navegación de consulta. */
export function crearAperturaRutaInstitucional(modulo: string) {
  const acciones=crearAccionesInstitucionales(modulo);
  const destroyRef=inject(DestroyRef);
  const inicial=acciones.contexto();
  return {
    pendiente:acciones.pendiente,
    abrir(accion:'Crear'|'Editar',vigente:()=>boolean,navegar:()=>Promise<unknown>, consecuencia='Se abrirá el formulario de la empresa activa. Aún no se guardará ningún cambio.') {
      const datosVigentes=()=>!destroyRef.destroyed && acciones.vigente(inicial,accion) && vigente();
      return acciones.ejecutarConfirmada(accion,datosConfirmacionInstitucional(
        accion==='Crear'?'abrirAlta':'editar',accion==='Crear'?'Nuevo registro':'Registro seleccionado',
        consecuencia),
        async()=>navegar(),datosVigentes);
    }
  };
}
