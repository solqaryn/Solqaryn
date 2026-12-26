import {Pipe,PipeTransform,inject} from '@angular/core';
import {FormatoRegionalService} from './formato-regional.service';
import {fechaRegional,monedaRegional,numeroRegional} from './formato-regional';
@Pipe({name:'fechaRegional',standalone:true,pure:false})
export class FechaRegionalPipe implements PipeTransform{
 private f=inject(FormatoRegionalService);
 transform(v:unknown,formato?:string,zona?:string):string|null{const c=this.f.estado();return fechaRegional(v,c.locale,c.zona,formato,zona);}
}
@Pipe({name:'numeroRegional',standalone:true,pure:false})
export class NumeroRegionalPipe implements PipeTransform{
 private f=inject(FormatoRegionalService);
 transform(v:unknown,digits?:string,_legacy?:string):string|null{return numeroRegional(v,this.f.estado().locale,digits);}
}
@Pipe({name:'monedaRegional',standalone:true,pure:false})
export class MonedaRegionalPipe implements PipeTransform{
 private f=inject(FormatoRegionalService);
 transform(v:unknown,codigo?:string|null,_display?:string,_digits?:string,_locale?:string):string|null{
   const c=this.f.estado(),moneda=codigo??c.moneda;return monedaRegional(v,moneda,c.locale,moneda===c.moneda?c.precision:null);
 }
}
