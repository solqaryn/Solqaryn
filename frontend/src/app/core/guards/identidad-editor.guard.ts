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
  const parametro=actual.routeConfig?.data?.['parametroIdentidad']==='varianteId'?'varianteId':'id';
  if(!destino||destino.paramMap.get(parametro)===actual.paramMap.get(parametro))return true;
  const id=destino.paramMap.get(parametro)??'';
  if(!/^\d+$/.test(id)||!Number.isSafeInteger(Number(id))||Number(id)<=0||Number(id)>2147483647)return false;
  return !!editor && editor.confirmarCambioIdentidad();
};

/** La solicitud de compra usa el modo y el detalle en query params dentro de
 * un único shell; protege el cambio entre formularios, no la salida ya confirmada. */
export const cambioIdentidadSolicitudGuard: CanDeactivateFn<EditorConIdentidad> = (editor,actual,_estado,siguiente)=>{
  const destino=buscarRuta(siguiente.root,actual);
  if(!destino)return true;
  const origenModo=actual.queryParamMap.get('modo'),modo=destino.queryParamMap.get('modo');
  if(!['nueva','editar'].includes(origenModo??'')||!['nueva','editar'].includes(modo??''))return true;
  const origenId=actual.queryParamMap.get('detalle'),id=destino.queryParamMap.get('detalle');
  if(origenModo===modo&&origenId===id)return true;
  if(modo==='editar'&&(!/^\d+$/.test(id??'')||!Number.isSafeInteger(Number(id))||Number(id)<=0||Number(id)>2147483647))return false;
  return !!editor&&editor.confirmarCambioIdentidad();
};
