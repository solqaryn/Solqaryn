import { Injectable, signal } from '@angular/core';

/** Only the server-resolved publication establishes a public storefront scope. */
@Injectable()
export class StorefrontVerifiedScope {
  private readonly value = signal<{slug:string;ambito:string;basePath:string;ruta:string}|null>(null);
  readonly current = this.value.asReadonly();
  bind(slug:string,ambito:string,basePath:string,ruta:string):void {
    if (!/^[0-9a-f]{64}$/.test(ambito) || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(slug) ||
        (basePath !== '' && basePath !== '/'+slug) ||
        !ruta.startsWith('/') || ruta.startsWith('//') ||
        (basePath!=='' && ruta!==basePath && !ruta.startsWith(basePath+'/')))
      throw new Error('Dirección pública no verificada.');
    this.value.set({slug,ambito,basePath,ruta});
  }
  clear():void { this.value.set(null); }
  require() {
    const value=this.value();
    if(!value) throw new Error('Empresa pública no verificada.');
    return value;
  }
  storageKey(key:string):string {return 'tenant:v4:'+this.require().ambito+':'+key;}
}
