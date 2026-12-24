import { Injectable } from '@angular/core';
import { ActivatedRouteSnapshot, BaseRouteReuseStrategy } from '@angular/router';

/** Conserva el comportamiento Angular salvo los editores explícitamente
 * marcados: otra identidad - otra instancia, incluidas sus suscripciones. */
@Injectable()
export class IdentidadEditorReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
    const parametro=future.routeConfig?.data?.['parametroIdentidad']==='varianteId'?'varianteId':'id';
    return super.shouldReuseRoute(future,curr) &&
      (!future.routeConfig?.data?.['recrearPorIdentidad'] ||
       future.paramMap.get(parametro)===curr.paramMap.get(parametro));
  }
}
