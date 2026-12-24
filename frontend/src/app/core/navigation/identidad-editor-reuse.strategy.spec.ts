import { ActivatedRouteSnapshot, RouterStateSnapshot, convertToParamMap, Route } from '@angular/router';
import { IdentidadEditorReuseStrategy } from './identidad-editor-reuse.strategy';
import { cambioIdentidadEditorGuard, cambioIdentidadSolicitudGuard } from '../guards/identidad-editor.guard';

const rutaMarcada:Route={path:'compras/:id/editar',data:{recrearPorIdentidad:true}};
function snapshot(config:Route,id:string|null,children:ActivatedRouteSnapshot[]=[]):ActivatedRouteSnapshot {
  return {routeConfig:config,paramMap:convertToParamMap(id===null?{}:{id}),children} as unknown as ActivatedRouteSnapshot;
}
describe('Identidad de rutas de edición',()=>{
  it('recrea sólo rutas marcadas cuando cambia id; conserva navegación ordinaria',()=>{
    const strategy=new IdentidadEditorReuseStrategy(),normal:Route={path:'consulta/:id'};
    expect(strategy.shouldReuseRoute(snapshot(rutaMarcada,'8'),snapshot(rutaMarcada,'7'))).toBe(false);
    expect(strategy.shouldReuseRoute(snapshot(rutaMarcada,'7'),snapshot(rutaMarcada,'7'))).toBe(true);
    expect(strategy.shouldReuseRoute(snapshot(normal,'8'),snapshot(normal,'7'))).toBe(true);
    expect(strategy.shouldReuseRoute(snapshot(normal,'7'),snapshot(rutaMarcada,'7'))).toBe(false);
  });
  it('pregunta únicamente para otro ID válido de la misma ruta',async()=>{
    const actual=snapshot(rutaMarcada,'7'),estado={root:actual} as RouterStateSnapshot;
    const confirmarCambioIdentidad=vi.fn().mockResolvedValue(false),editor={confirmarCambioIdentidad};
    const destino=(id:string)=>({root:snapshot({},null,[snapshot(rutaMarcada,id)])} as RouterStateSnapshot);
    expect(await cambioIdentidadEditorGuard(editor,actual,estado,destino('8'))).toBe(false);
    expect(confirmarCambioIdentidad).toHaveBeenCalledTimes(1);confirmarCambioIdentidad.mockResolvedValueOnce(true);
    expect(await cambioIdentidadEditorGuard(editor,actual,estado,destino('8'))).toBe(true);
    expect(await cambioIdentidadEditorGuard(editor,actual,estado,destino('7'))).toBe(true);
    expect(await cambioIdentidadEditorGuard(editor,actual,estado,destino('2147483648'))).toBe(false);
    expect(await cambioIdentidadEditorGuard(editor,actual,estado,{root:snapshot({},null)} as RouterStateSnapshot)).toBe(true);
    expect(confirmarCambioIdentidad).toHaveBeenCalledTimes(2);
  });
});

describe('Identidad de solicitud mediante query',()=>{
  const ruta:Route={path:'solicitudes-compra'};
  function consulta(modo:string|null,detalle:string|null):ActivatedRouteSnapshot{
    return {routeConfig:ruta,queryParamMap:convertToParamMap({...(modo?{modo}:{}),...(detalle?{detalle}:{})}),children:[]} as unknown as ActivatedRouteSnapshot;
  }
  it('protege el cambio de borrador, deja la consulta y rechaza identificadores no válidos',async()=>{
    const actual=consulta('editar','7'),estado={root:actual} as RouterStateSnapshot;
    const confirmarCambioIdentidad=vi.fn().mockResolvedValue(false),editor={confirmarCambioIdentidad};
    const destino=(modo:string|null,detalle:string|null)=>({root:consulta(modo,detalle)} as RouterStateSnapshot);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino('editar','8'))).toBe(false);
    confirmarCambioIdentidad.mockResolvedValueOnce(true);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino('editar','8'))).toBe(true);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino('editar','7'))).toBe(true);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino('editar','2147483648'))).toBe(false);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino(null,'7'))).toBe(true);
    expect(await cambioIdentidadSolicitudGuard(editor,actual,estado,destino(null,null))).toBe(true);
    expect(confirmarCambioIdentidad).toHaveBeenCalledTimes(2);
  });
});

describe('Variante de trazabilidad como identidad explícita',()=>{
 it('no reutiliza al cambiar variante y exige el descarte antes del cambio',async()=>{
  const ruta:Route={path:'inventario/trazabilidad/:varianteId',data:{recrearPorIdentidad:true,parametroIdentidad:'varianteId'}};
  const x=(id:string)=>({routeConfig:ruta,paramMap:convertToParamMap({varianteId:id}),children:[]} as unknown as ActivatedRouteSnapshot);
  const a=x('7'),b=x('8'),state={root:a} as RouterStateSnapshot,confirmarCambioIdentidad=vi.fn().mockResolvedValue(false);
  expect(new IdentidadEditorReuseStrategy().shouldReuseRoute(b,a)).toBe(false);
  expect(await cambioIdentidadEditorGuard({confirmarCambioIdentidad},a,state,{root:b} as RouterStateSnapshot)).toBe(false);
  expect(confirmarCambioIdentidad).toHaveBeenCalledTimes(1);
 });
});
