import {HttpClient} from "@angular/common/http";
import {environment} from "../../../environments/environment";
import {Injectable,computed,signal,inject} from '@angular/core';
import type {LocalizacionResumen} from './localizacion.model';
@Injectable({providedIn:'root'})
export class FormatoRegionalService{
 private readonly base=signal<{ambito:string;locale:string|null;zona:string|null;moneda:string|null;precision:number|null}>({ambito:'',locale:null,zona:null,moneda:null,precision:null});
 private readonly preferencia=signal<LocalizacionResumen|null>(null);
 private http=inject(HttpClient,{optional:true});private revision=0;private firma="";
 cargarPreferencia(generacion:number){
  const ambito=this.base().ambito,clave=ambito+":"+generacion;
  if(!this.http||!ambito||ambito.startsWith("publico:")||clave===this.firma)return;
  this.firma=clave;const r=++this.revision;this.preferencia.set(null);
  this.http.get<{success:boolean;data?:LocalizacionResumen}>(environment.apiUrl+"/perfil/localizacion").subscribe({next:v=>{if(r===this.revision&&this.base().ambito===ambito&&v.success)this.preferencia.set(v.data??null);},error:()=>{if(r===this.revision)this.firma="";}});
 }
 limpiarPreferencia(){this.firma="";this.revision++;this.preferencia.set(null);}

 readonly estado=computed(()=>{const b=this.base(),p=this.preferencia();return {...b,locale:p?.locale??b.locale,zona:p?.zonaHoraria??b.zona};});
 activar(ambito:string,locale?:string|null,zona?:string|null,moneda?:string|null,precision?:number|null){if(this.base().ambito!==ambito)this.limpiarPreferencia();this.base.set({ambito,locale:locale??null,zona:zona??null,moneda:moneda??null,precision:precision??null});}
 limpiar(){this.activar('');}
 aplicarPreferencia(ambito:string,p:LocalizacionResumen|null){if(ambito===this.base().ambito&&!ambito.startsWith('publico:'))this.preferencia.set(p);}
}
