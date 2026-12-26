const valido=(locale:string|null|undefined)=>{try{return locale&&Intl.NumberFormat.supportedLocalesOf([locale]).length?locale:null;}catch{return null;}};
const partes=(digits?:string)=>{const m=/^(\d+)\.(\d+)-(\d+)$/.exec(digits??'1.0-3');return m?{minimumIntegerDigits:Number(m[1]),minimumFractionDigits:Number(m[2]),maximumFractionDigits:Number(m[3])}:{minimumFractionDigits:0,maximumFractionDigits:3};};
export function numeroRegional(valor:unknown,locale?:string|null,digits?:string):string|null{
 if(valor===null||valor===undefined||valor==='')return null;const n=Number(valor);if(!Number.isFinite(n))return null;
 const x=partes(digits),l=valido(locale);
 if(!l){const s=n.toFixed(x.maximumFractionDigits);const [a,b='']=s.split('.');const t=b.replace(/0+$/,'').padEnd(x.minimumFractionDigits,'0');return a+(t?'.'+t:'');}
 return new Intl.NumberFormat(l,x).format(n);
}
export function monedaRegional(valor:unknown,codigo:string|null|undefined,locale?:string|null,precision?:number|null):string|null{
 if(valor===null||valor===undefined||valor==='')return null;const n=Number(valor);if(!Number.isFinite(n)||!codigo||!/^[A-Z]{3}$/.test(codigo))return null;
 let d=precision;
 if(d===null||d===undefined)d=2; // Sin especificación verificada, conservar precisión histórica del libro.
 if(!Number.isInteger(d)||d<0||d>4)return null;
 const texto=numeroRegional(n,locale,`1.${d}-${d}`);return texto===null?null:`${texto} ${codigo}`;
}
export function fechaRegional(valor:unknown,locale?:string|null,zona?:string|null,formato?:string,timezone?:string):string|null{
 if(valor===null||valor===undefined||valor==='')return null;
 const civil=typeof valor==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(valor);
 const s=typeof valor==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(valor)?valor+'Z':valor;
 const d=valor instanceof Date?valor:new Date(s as string|number);
 if(!Number.isFinite(d.getTime()))return null;
 const z=civil||timezone==='UTC'?'UTC':zona||'UTC';let tz:string;
 try{new Intl.DateTimeFormat('en',{timeZone:z});tz=z;}catch{tz='UTC';}
 const l=valido(locale);
 if(formato==='yyyy-MM-dd'||!l){const p=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hourCycle:'h23',...(formato?.includes('HH')||formato==='short'||formato==='medium'?{hour:'2-digit',minute:'2-digit'}:{})}).formatToParts(d);
  const get=(t:string)=>p.find(v=>v.type===t)?.value??'';return `${get('year')}-${get('month')}-${get('day')}${get('hour')?' '+get('hour')+':'+get('minute'):''}`;}
 let opt:Intl.DateTimeFormatOptions={timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit'};
 if(formato==='HH:mm:ss')opt={timeZone:tz,hour:'2-digit',minute:'2-digit',second:'2-digit'};
 else if(formato==='short'||formato==='medium')opt={timeZone:tz,dateStyle:formato,timeStyle:formato==='short'?'short':'medium'};
 else if(formato==='mediumDate')opt={timeZone:tz,dateStyle:'medium'};
 else if(formato==='dd/MM'||formato==='dd/MM HH:mm'){delete opt.year;if(formato.includes('HH')){opt.hour='2-digit';opt.minute='2-digit';}}
 else if(formato?.includes('HH')){opt.hour='2-digit';opt.minute='2-digit';}
 return new Intl.DateTimeFormat(l,opt).format(d);
}

/** Los inputs datetime-local de instantes técnicos se rotulan UTC: no dependen del navegador. */
export function instanteCampoUtc(value:string):Date{
 const v=value.trim();return new Date(/(?:Z|[+-]\d{2}:\d{2})$/i.test(v)?v:v+'Z');
}
export function campoInstanteUtc(value:string|null|undefined):string|null{
 if(!value)return null;const d=instanteCampoUtc(value);return Number.isFinite(d.getTime())?d.toISOString().slice(0,16):null;
}
