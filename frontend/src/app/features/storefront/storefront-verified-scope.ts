import { Injectable, signal } from '@angular/core';

/** Only the server-resolved publication establishes a public storefront scope. */
@Injectable()
export class StorefrontVerifiedScope {
  private readonly value = signal<{slug:string;ambito:string;basePath:string;ruta:string;principal:string}|null>(null);
  readonly current = this.value.asReadonly();
  bind(slug:string,ambito:string,basePath:string,ruta:string,principal=`https://solqarynqa.cloud/${slug}`):void {
    if (!/^[0-9a-f]{64}$/.test(ambito) || !/^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(slug) ||
        (basePath !== '' && basePath !== '/'+slug) ||
        !ruta.startsWith('/') || ruta.startsWith('//') ||
        (basePath!=='' && ruta!==basePath && !ruta.startsWith(basePath+'/')))
      throw new Error('Dirección pública no verificada.');
    const url=new URL(principal);
    const raiz='solqarynqa.cloud';
    const host=url.hostname;
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.search||url.hash||
      ((host===raiz||host==='solqarynqapublica.vercel.app')?url.pathname!=='/'+slug:host===`${slug}.${raiz}`?url.pathname!=='/':
        url.pathname!=='/'||!host.includes('.')||host.endsWith('.'+raiz)||host.endsWith('.vercel.app')||host.endsWith('.onrender.com')))
      throw new Error('Dirección principal no verificada.');
    this.value.set({slug,ambito,basePath,ruta,principal:url.origin+(url.pathname==='/'?'':url.pathname)});
  }
  canonical(ruta:string):string|null {
    const {basePath,principal}=this.require();
    const path=ruta.split(/[?#]/,1)[0].replace(/\/+$/,'')||'/';
    if(basePath&&path!==basePath&&!path.startsWith(basePath+'/'))return null;
    const resto=path.slice(basePath.length)||'/';
    if(!/^\/(?:$|productos$|ofertas$|categorias$|categoria\/[a-z0-9-]+$|producto\/[a-z0-9-]+$)/i.test(resto))return null;
    return new URL(principal+(resto==='/'?'':resto)).href;
  }
  clear():void { this.value.set(null); }
  require() {
    const value=this.value();
    if(!value) throw new Error('Empresa pública no verificada.');
    return value;
  }
  storageKey(key:string):string {return 'tenant:v4:'+this.require().ambito+':'+key;}
}
