import type { crearEditorInstitucional } from './acciones-institucionales';
/** Comparte la decisión de salida entre editores de registros, sin navegar ni mutar.
 * El Router conserva la URL actual hasta que se confirma y el siguiente guard autoriza. */
export async function confirmarCambioIdentidadEditor(
  editor:ReturnType<typeof crearEditorInstitucional>, disponible:()=>boolean, snapshot:()=>unknown, hayCambios:()=>boolean=()=>true
):Promise<boolean> {
  if(editor.ref||editor.pendiente()||!editor.valido('Editar')||!disponible())return false;
  if(!hayCambios())return editor.valido('Editar')&&disponible();
  const previo=snapshot();
  const aceptado=await editor.confirmar('Editar',{titulo:'Descartar cambios',mensaje:'¿Abrir otro registro?',
    detalle:'Se descartarán sólo los cambios sin guardar. Los registros ya guardados se conservan.',
    confirmarTexto:'Descartar cambios',cancelarTexto:'Continuar editando'});
  return aceptado&&editor.valido('Editar')&&disponible()&&previo===snapshot();
}
