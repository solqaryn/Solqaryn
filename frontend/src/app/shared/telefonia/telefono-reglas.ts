export interface RangoTelefonico { prefijoNacional:string; longitudMin:number; longitudMax:number; troncal?:string|null; }
export interface ReglaTelefonica { id:number; paisId:number; pais:string; isoAlfa2:string; prefijoId:number; prefijo:string; version:number; revision:number; rangos:RangoTelefonico[]; }
export interface TelefonoEntrada { reglaId:number; revision:number; valor:string|null; }
export interface TelefonoEdicion { valido:boolean; e164?:string; entrada?:TelefonoEntrada; }

/** Mirror only the bounded deterministic policy. Server revalidates the current rule. */
export function normalizarPorRegla(valor:string,regla:ReglaTelefonica):string {
  const raw=valor.trim();
  if(raw.length>64||!raw||!/^[+0-9 ()-]+$/.test(raw)||!(/^[1-9][0-9]{0,2}$/.test(regla.prefijo)))return '';
  const internacional=raw.startsWith('+');
  let digitos='',paren=false,parenDigitos=0;
  for(const c of raw.slice(internacional?1:0)){
    if(/[0-9]/.test(c)){digitos+=c;if(paren)parenDigitos++;}
    else if(c==='('&&!paren){paren=true;parenDigitos=0;}
    else if(c===')'&&paren&&parenDigitos>0){paren=false;}
    else if(c!==' '&&c!=='-')return '';
  }
  if(paren||!digitos||internacional&&(!digitos.startsWith(regla.prefijo)||digitos.length>15))return '';
  const nacional=internacional?digitos.slice(regla.prefijo.length):digitos;
  const posibles=new Set<string>();
  for(const rango of regla.rangos){
    const agregar=(n:string)=>{
      if(n.length>=rango.longitudMin&&n.length<=rango.longitudMax&&n.startsWith(rango.prefijoNacional)&&n.length+regla.prefijo.length<=15)
        posibles.add('+'+regla.prefijo+n);
    };
    agregar(nacional);
    if(!internacional&&rango.troncal&&nacional.startsWith(rango.troncal))agregar(nacional.slice(rango.troncal.length));
  }
  return posibles.size===1?[...posibles][0]:'';
}
/** No write for an unchanged legacy value; clearing is an explicit entry. */
export function resolverEdicionTelefono(valor:string|null|undefined,original:string|null|undefined,regla:ReglaTelefonica|undefined,requerido=false):TelefonoEdicion{
  const raw=(valor??'').trim(), prev=(original??'').trim();
  if(!requerido&&raw===prev&&!regla)return {valido:true};
  if(!raw)return requerido?{valido:false}:{valido:true,entrada:{reglaId:0,revision:0,valor:null}};
  if(!regla)return {valido:false};
  const e164=normalizarPorRegla(raw,regla);
  return e164?{valido:true,e164,entrada:{reglaId:regla.id,revision:regla.revision,valor:raw}}:{valido:false};
}
