export interface LocalizacionEntrada {paisId:number;idiomaId:number;zonaHorariaId:number}
export interface LocalizacionResumen {paisId:number|null;idiomaId:number|null;zonaHorariaId:number|null;locale:string|null;zonaHoraria:string|null;paisNombre?:string|null;idiomaNombre?:string|null;legado:boolean}
export interface OpcionIdioma {id:number;nombre:string;locale:string}
export interface OpcionZona {id:number;codigo:string}
