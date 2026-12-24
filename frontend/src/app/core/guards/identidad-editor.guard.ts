import { ActivatedRouteSnapshot, CanDeactivateFn } from '@angular/router';

/** Sólo distingue la transición entre dos identificadores de una misma ruta de edición.
 * No intercepta consulta, salida explícita ya confirmada, guardado ni cierre de sesión. */
export interface EditorConIdentidad {
  confirmarCambioIdentidad(): Promise<boolean>;
}

function buscarRuta(actual: ActivatedRouteSnapshot, referencia: ActivatedRouteSnapshot): ActivatedRouteSnapshot | null {
  if (actual.routeConfig === referencia.routeConfig) return actual;
  for (const hijo of actual.children) {
    const destino=buscarRuta(hijo,referencia);
    if(destino)return destino;
  }
  return null;
}

export const cambioIdentidadEditorGuard: CanDeactivateFn<EditorConIdentidad> = (editor,actual,_estado,siguiente)=>{
  const destino=buscarRuta(siguiente.root,actual);
  if(!destino||destino.paramMap.get('id')===actual.paramMap.get('id'))return true;
  const id=destino.paramMap.get('id')??'';
  if(!/^\d+$/.test(id)||!Number.isSafeInteger(Number(id))||Number(id)<=0||Number(id)>2147483647)return false;
  return !!editor && editor.confirmarCambioIdentidad();
};
