import type { PagedResult } from '../../core/models/api-response.model';

export const TIPOS = ['Oferta', 'Descuento', 'Promoción', 'Temporada', 'Liquidación', 'Más vendido'] as const;
export const ESTADOS = ['Borrador', 'Publicada', 'Pausada'] as const;
export const MODOS = ['Manual', 'Automático'] as const;
export type ClaseOpcion = 'productos' | 'categorias';
export interface CampanaEntrada {
  version: number; tipo: number; estado: number; modo: number; titulo: string;
  prioridad: number; limite: number; inicio: string | null; fin: string | null;
  productos: number[]; categorias: number[];
  rankingDias?: number | null; rankingCanal?: number | null; rankingCriterio?: number | null;
}
export interface Campana extends CampanaEntrada { id: number; vigente: boolean; }
export interface Opcion { id: number; nombre: string; activa: boolean; stockDisponible: number | null; }
export interface Opciones { pagina: PagedResult<Opcion>; seleccionadas: Opcion[]; }
export const nuevaCampana = (): CampanaEntrada => ({
  version: 0, tipo: 1, estado: 1, modo: 1, titulo: '', prioridad: 1, limite: 10,
  inicio: null, fin: null, productos: [], categorias: []
});
export function copiar(c: CampanaEntrada): CampanaEntrada {
  const { version,tipo,estado,modo,titulo,prioridad,limite,inicio,fin,productos,categorias } = c;
  const copia={ version,tipo,estado,modo,titulo,prioridad,limite,inicio,fin,productos:[...productos],categorias:[...categorias] };
  return tipo===6?{...copia,rankingDias:c.rankingDias??null,rankingCanal:c.rankingCanal??null,rankingCriterio:c.rankingCriterio??null}:copia;
}
const numero = (v: number,min: number,max: number) => Number.isSafeInteger(v) && v>=min && v<=max;
export const esId = (v: number) => numero(v,1,2147483647);
function ids(v: number[]) { return Array.isArray(v) && v.length<=100 && v.every(esId) && new Set(v).size===v.length; }
export function campoUtc(v: string | null): string { return v && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString().slice(0,16) : ''; }
export function desdeCampoUtc(v: string): string | null {
  if (!v) return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return 'invalida';
  const d=new Date(v+':00Z');
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0,16)===v ? d.toISOString() : 'invalida';
}
export function errores(c: CampanaEntrada, lecturaLegada=false): string[] {
  const e: string[]=[];
  if (typeof c.titulo!=='string' || !c.titulo.trim() || c.titulo.trim().length>80 || /[\u0000-\u001f\u007f]/.test(c.titulo)) e.push('Indica un título de 1 a 80 caracteres.');
  if (!numero(c.tipo,1,6)||!numero(c.estado,1,3)||!numero(c.modo,1,2)) e.push('Tipo, estado o modo inválido.');
  if(c.tipo===6 && !(lecturaLegada&&c.rankingDias==null&&c.rankingCanal==null&&c.rankingCriterio==null) &&
      (c.modo!==2||!numero(c.rankingDias??0,1,365)||!numero(c.rankingCanal??0,1,3)||!numero(c.rankingCriterio??0,1,2)))
    e.push('Más vendido: elige modo automático, período, canal y criterio válidos.');
  if (!numero(c.prioridad,1,100)||!numero(c.limite,1,50)) e.push('Prioridad: 1–100; cantidad máxima: 1–50.');
  if ((c.inicio!==null&&(typeof c.inicio!=='string'||!Number.isFinite(Date.parse(c.inicio))))||(c.fin!==null&&(typeof c.fin!=='string'||!Number.isFinite(Date.parse(c.fin))))||(c.inicio&&c.fin&&Date.parse(c.inicio)>=Date.parse(c.fin))) e.push('El final debe ser posterior al inicio.');
  if (!ids(c.productos)||!ids(c.categorias)) e.push('Máximo 100 referencias únicas por clase.');
  if (c.estado===2&&c.modo===1&&(!Array.isArray(c.productos)||!c.productos.length)&&(!Array.isArray(c.categorias)||!c.categorias.length)) e.push('La publicación manual requiere productos o categorías.');
  return e;
}
export function vigente(c: CampanaEntrada, ahora: number): boolean {
  return c.estado===2 && (!c.inicio || Date.parse(c.inicio)<=ahora) && (!c.fin || ahora<Date.parse(c.fin));
}
export function opcionValida(x: Opcion): boolean {
  return !!x && esId(x.id) && typeof x.nombre==='string' && !!x.nombre.trim() && typeof x.activa==='boolean' &&
    (x.stockDisponible===null || numero(x.stockDisponible,0,2147483647));
}
export function campanaValida(x: Campana): boolean {
  return !!x && esId(x.id) && numero(x.version,1,Number.MAX_SAFE_INTEGER) && typeof x.vigente==='boolean' &&
    typeof x.titulo==='string' && errores(x,true).length===0;
}
export function paginaValida<T>(x: PagedResult<T>, pagina: number, tamano: number, validar: (v:T)=>boolean): boolean {
  return !!x && x.page===pagina && x.pageSize===tamano && numero(x.totalCount,0,2147483647) &&
    x.totalPages===Math.ceil(x.totalCount/tamano) && Array.isArray(x.items) && x.items.length<=tamano && x.items.every(validar) &&
    x.items.length===Math.min(tamano,Math.max(0,x.totalCount-(pagina-1)*tamano));
}

export interface EstadoOpciones { pagina:number;total:number;termino:string;items:Opcion[];cargando:boolean;error:string; }
export function opcionesVacias():Record<ClaseOpcion,EstadoOpciones>{const v=():EstadoOpciones=>({pagina:1,total:0,termino:'',items:[],cargando:false,error:''});return{productos:v(),categorias:v()};}

export function coincideGuardado(c: Campana,d:CampanaEntrada,id:number|null):boolean{
  if(!campanaValida(c)||c.version!==d.version+1||(id!==null&&c.id!==id))return false;
  const fecha=(x:string|null)=>x===null?null:Date.parse(x);
  const lista=(x:number[])=>[...x].sort((a,b)=>a-b).join(',');
  return c.tipo===d.tipo&&c.estado===d.estado&&c.modo===d.modo&&c.titulo===d.titulo.trim()&&
    c.prioridad===d.prioridad&&c.limite===d.limite&&fecha(c.inicio)===fecha(d.inicio)&&fecha(c.fin)===fecha(d.fin)&&
    lista(c.productos)===lista(d.productos)&&lista(c.categorias)===lista(d.categorias)&&
    (d.tipo!==6||c.rankingDias===d.rankingDias&&c.rankingCanal===d.rankingCanal&&c.rankingCriterio===d.rankingCriterio);
}
