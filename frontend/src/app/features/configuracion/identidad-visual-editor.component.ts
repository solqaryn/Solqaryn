import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { TemaCalendarioComponent } from './tema-calendario.component';
import { ColorContrastService } from '../../services/color-contrast.service';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';

type CampoTema = Exclude<keyof TemaVisual, 'fechaActualizacion'>;
type GrupoVisual = { titulo: string; icono: string; claves: readonly CampoTema[] };
const GRUPOS: readonly GrupoVisual[] = [
  {titulo:'Marca',icono:'palette',claves:['colorPrimario','colorSecundario','colorAcento']},
  {titulo:'Superficies',icono:'layers',claves:['fondoPrincipal','fondoTarjetas']},
  {titulo:'Navegación',icono:'menu',claves:['menuLateral','barraSuperior','encabezados','botonesPrincipales']},
  {titulo:'Texto',icono:'text_fields',claves:['textoPrincipal','textoSecundario']},
  {titulo:'Estados',icono:'check_circle',claves:['colorExito','colorAdvertencia','colorError','colorInformacion']}
];
export const GRUPOS_VISUALES = GRUPOS.map(grupo => ({
  titulo:grupo.titulo,icono:grupo.icono,campos:CAMPOS_TEMA.filter(campo => grupo.claves.includes(campo.clave as CampoTema))
}));
const BASE: TemaVisual = {
  colorPrimario:'#0369a1',colorSecundario:'#075985',colorAcento:'#f97316',
  fondoPrincipal:'#f3f7fb',fondoTarjetas:'#ffffff',menuLateral:'#08131f',
  barraSuperior:'#ffffff',encabezados:'#0f172a',botonesPrincipales:'#0369a1',
  textoPrincipal:'#111827',textoSecundario:'#5b6472',colorExito:'#059669',
  colorAdvertencia:'#d97706',colorError:'#dc2626',colorInformacion:'#2563eb'
};
const plantilla = (primario:string,secundario:string,acento:string,fondo:string,menu:string):TemaVisual =>
  ({...BASE,colorPrimario:primario,colorSecundario:secundario,colorAcento:acento,fondoPrincipal:fondo,menuLateral:menu,botonesPrincipales:primario});
export const CATALOGO_PALETAS_VERSION = 'VIS02.1' as const;
export type FamiliaPaleta = 'Institucional'|'Elegante'|'Natural'|'Festiva'|'Moderna';
type PaletaVisual = { nombre:string; familia:FamiliaPaleta; destacada:boolean; tema:TemaVisual };
export const PALETAS_VISUALES: readonly PaletaVisual[] = [
  {nombre:'Institucional',familia:'Institucional',destacada:true,tema:{...BASE}},
  {nombre:'Elegante',familia:'Elegante',destacada:true,tema:plantilla('#0b2d62','#0f766e','#e9dec7','#f5f6f7','#0b203c')},
  {nombre:'Natural',familia:'Natural',destacada:true,tema:plantilla('#14532d','#3f7850','#d8c7a6','#f8f5ed','#143c29')},
  {nombre:'Festiva',familia:'Festiva',destacada:true,tema:plantilla('#991b1b','#166534','#eab308','#fffaf0','#451a1a')},
  {nombre:'Moderna',familia:'Moderna',destacada:true,tema:plantilla('#1d4ed8','#087b92','#a78bfa','#f5f7fb','#172554')},
  {nombre:'Borgoña',familia:'Elegante',destacada:false,tema:plantilla('#731b37','#5c243b','#d9b8c3','#fcf5f7','#401525')},
  {nombre:'Esmeralda',familia:'Elegante',destacada:false,tema:plantilla('#065f46','#047857','#c9e4d6','#f2faf5','#12372a')},
  {nombre:'Zafiro',familia:'Elegante',destacada:false,tema:plantilla('#1e3a8a','#075985','#bdd5fa','#f2f6fc','#14294d')},
  {nombre:'Ciruela',familia:'Elegante',destacada:false,tema:plantilla('#581c87','#6b215b','#e1c5e7','#faf5fc','#371544')},
  {nombre:'Tierra',familia:'Natural',destacada:false,tema:plantilla('#78350f','#6a4423','#d4a373','#faf6ef','#3f2a1d')},
  {nombre:'Champagne',familia:'Natural',destacada:false,tema:plantilla('#625025','#715d35','#f3e2bf','#fffaf1','#3c3426')},
  {nombre:'Salvia',familia:'Natural',destacada:false,tema:plantilla('#3f5e45','#4f694d','#c6d7bf','#f3f7f1','#293e30')},
  {nombre:'Turquesa',familia:'Natural',destacada:false,tema:plantilla('#115e59','#0e6670','#a9e4dc','#f0faf9','#163d43')},
  {nombre:'Rojo',familia:'Festiva',destacada:false,tema:plantilla('#991b1b','#7f1d1d','#fecaca','#fff5f5','#481616')},
  {nombre:'Verde',familia:'Festiva',destacada:false,tema:plantilla('#166534','#14532d','#bbf7d0','#f2faf3','#183b26')},
  {nombre:'Dorado',familia:'Festiva',destacada:false,tema:plantilla('#854d0e','#713f12','#facc15','#fffae8','#422d12')},
  {nombre:'Blanco',familia:'Festiva',destacada:false,tema:plantilla('#334155','#475569','#ffffff','#f8fafc','#1e293b')},
  {nombre:'Plata',familia:'Festiva',destacada:false,tema:plantilla('#3f4f66','#475569','#cbd5e1','#f1f5f9','#263343')},
  {nombre:'Azul',familia:'Festiva',destacada:false,tema:plantilla('#1e40af','#075985','#bfdbfe','#eff6ff','#172554')}
];
type FiltroPaleta = 'Destacadas'|'Todas'|FamiliaPaleta;
export function colorHexVisual(valor: string | null | undefined): string | null {
  if (typeof valor !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(valor.trim())) return null;
  const hex=valor.trim().toLowerCase();
  return hex.length===4 ? '#'+[...hex.slice(1)].map(c=>c+c).join('') : hex;
}

type TextoTema = 'textoPrincipal'|'textoSecundario'|'encabezados';
const TEXTOS:readonly TextoTema[]=['textoPrincipal','textoSecundario','encabezados'];
const FONDOS=['fondoPrincipal','fondoTarjetas'] as const;
const etiqueta=(campo:keyof TemaVisual)=>CAMPOS_TEMA.find(c=>c.clave===campo)?.etiqueta??campo;
function valorContraste(tema:Partial<TemaVisual>,heredado:Partial<TemaVisual>|null,campo:keyof TemaVisual):string|null{
  const propio=tema[campo];
  return propio?colorHexVisual(propio):colorHexVisual(heredado?.[campo]);
}
export function temaContrasteSeguro(tema:Partial<TemaVisual>,heredado:Partial<TemaVisual>|null,contraste:ColorContrastService):boolean{
  return TEXTOS.every(t=>FONDOS.every(f=>{
    const frente=valorContraste(tema,heredado,t),fondo=valorContraste(tema,heredado,f);
    return !!frente&&!!fondo&&(contraste.contrastBetween(frente,fondo)??0)>=4.5;
  }));
}
const DERIVADOS=[
  ['Marca','colorPrimario','--preview-on-brand'],['Secundario','colorSecundario','--preview-on-secondary'],
  ['Acento','colorAcento','--preview-on-accent'],['Menú','menuLateral','--preview-on-sidebar'],
  ['Cabecera','barraSuperior','--preview-on-topbar'],['Botón','botonesPrincipales','--preview-on-button'],
  ['Éxito','colorExito','--preview-on-success'],['Advertencia','colorAdvertencia','--preview-on-warning'],
  ['Error','colorError','--preview-on-danger'],['Información','colorInformacion','--preview-on-info']
] as const;

@Component({
  selector:'app-identidad-visual-editor',
  standalone:true,
  imports:[MatIconModule,TemaCalendarioComponent],
  changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./identidad-visual-editor.component.html',
  styleUrl:'./identidad-visual-editor.component.scss'
})
export class IdentidadVisualEditorComponent {
  readonly ambito=input.required<'empresa'|'plataforma'>();
  readonly contexto=input.required<string>();
  readonly tema=input.required<Partial<TemaVisual>>();
  readonly temaGuardado=input<Partial<TemaVisual>>({});
  readonly temaHeredado=input<Partial<TemaVisual>|null>(null);
  readonly contextoClave=input('');
  readonly revisionBorrador=input(0);
  readonly editable=input(false);
  readonly ocupado=input(false);
  readonly modificado=input(false);
  readonly paletaSeleccionada=output<TemaVisual>();
  readonly sugerenciaSeleccionada=output<{campo:TextoTema;valor:string}>();
  private readonly contrasteServicio=inject(ColorContrastService);
  readonly paletas=PALETAS_VISUALES;
  readonly version=CATALOGO_PALETAS_VERSION;
  readonly filtros:readonly FiltroPaleta[]=['Destacadas','Todas','Institucional','Elegante','Natural','Festiva','Moderna'];
  readonly filtro=signal<FiltroPaleta>('Destacadas');
  readonly paletasVisibles=computed(()=>this.paletas.filter(p=>this.filtro()==='Todas'||(this.filtro()==='Destacadas'?p.destacada:p.familia===this.filtro())));
  readonly comparacion=signal<'borrador'|'guardado'>('borrador');
  private readonly claveContexto=computed(()=>this.ambito()+':'+(this.contextoClave()||this.contexto()));
  private readonly personalizada=signal<{clave:string;tema:TemaVisual}|null>(null);
  readonly personalizadaDisponible=computed(()=>this.personalizada()?.clave===this.claveContexto());
  constructor(){effect(()=>{this.claveContexto();this.revisionBorrador();this.temaGuardado();this.personalizada.set(null);this.comparacion.set('borrador');this.filtro.set('Destacadas');});}
  readonly superficie=signal<'erp'|'publica'>('erp');
  readonly dispositivo=signal<'escritorio'|'movil'>('escritorio');
  readonly paletaActiva=computed(()=>this.paletas.find(p=>CAMPOS_TEMA.every(c=>colorHexVisual(p.tema[c.clave])===colorHexVisual(this.tema()[c.clave])))?.nombre??'Personalizada');
  valorEfectivo(campo:keyof TemaVisual, fuente:Partial<TemaVisual>=this.tema()):string{
    return colorHexVisual(fuente[campo]) ?? (this.ambito()==='empresa' ? colorHexVisual(this.temaHeredado()?.[campo]) : colorHexVisual(this.temaGuardado()[campo])) ?? BASE[campo as CampoTema];
  }
  valorVisible(campo:keyof TemaVisual):string{
    if(this.ambito()==='empresa'&&!colorHexVisual(this.tema()[campo])&&!colorHexVisual(this.temaHeredado()?.[campo]))return 'No confirmado';
    return this.valorEfectivo(campo);
  }
  origenCampo(campo:keyof TemaVisual):string{
    const valor=this.tema()[campo];
    if(valor && !colorHexVisual(valor)) return 'HEX inválido';
    if(this.ambito()==='empresa' && !valor) return this.temaHeredado() ? 'Heredado de plataforma' : 'Herencia sin confirmar';
    return valor===this.temaGuardado()[campo] ? 'Guardado' : 'Borrador propio';
  }
  readonly calendarioAbierto=signal(false);
  readonly borradorTemporada=computed(()=>{
    const tema=this.tema(),heredado=this.ambito()==='empresa'?this.temaHeredado():null;
    if(!this.contrasteGuardar()||!CAMPOS_TEMA.every(c=>valorContraste(tema,heredado,c.clave)!==null))return null;
    return Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,valorContraste(tema,heredado,c.clave)])) as unknown as TemaVisual;
  });
  readonly contrasteGuardar=computed(()=>temaContrasteSeguro(this.tema(),this.ambito()==='empresa'?this.temaHeredado():null,this.contrasteServicio));
  readonly medicionesContraste=computed(()=>{
    const tema=this.tema(),heredado=this.ambito()==='empresa'?this.temaHeredado():null;
    const valor=(c:keyof TemaVisual)=>valorContraste(tema,heredado,c);
    const filas:{nombre:string;ratio:number|null;minimo:number;derivado?:string}[]=[];
    for(const t of TEXTOS)for(const f of FONDOS){
      const a=valor(t),b=valor(f);filas.push({nombre:etiqueta(t)+' / '+etiqueta(f),ratio:a&&b?this.contrasteServicio.contrastBetween(a,b):null,minimo:4.5});
    }
    for(const [nombre,c] of DERIVADOS){
      const fondo=valor(c),fg=fondo?this.contrasteServicio.foregroundFor(fondo):undefined;
      filas.push({nombre:nombre+' / texto derivado',ratio:fondo&&fg?this.contrasteServicio.contrastBetween(fg,fondo):null,minimo:4.5,derivado:fg});
    }
    const superficie=valor('fondoTarjetas'),primario=valor('colorPrimario');
    const foco=superficie&&primario?this.contrasteServicio.ensureReadable(primario,[superficie]):undefined;
    filas.push({nombre:'Foco derivado / tarjeta',ratio:foco&&superficie?this.contrasteServicio.contrastBetween(foco,superficie):null,minimo:3,derivado:foco});
    return filas;
  });
  readonly sugerenciasContraste=computed(()=>{
    const tema=this.tema(),heredado=this.ambito()==='empresa'?this.temaHeredado():null;
    const fondos=FONDOS.map(c=>valorContraste(tema,heredado,c));
    if(fondos.some(c=>!c))return [];
    const backgrounds=fondos as string[];
    return TEXTOS.flatMap(c=>{
      const actual=valorContraste(tema,heredado,c);
      if(!actual||backgrounds.every(b=>(this.contrasteServicio.contrastBetween(actual,b)??0)>=4.5))return [];
      const sugerido=this.contrasteServicio.ensureReadable(actual,backgrounds);
      return [{campo:c,etiqueta:etiqueta(c),valor:backgrounds.every(b=>(this.contrasteServicio.contrastBetween(sugerido,b)??0)>=4.5)?sugerido:null}];
    });
  });
  ratioVisible(ratio:number):string{return (Math.floor(ratio*100)/100).toFixed(2);}
  aplicarSugerencia(campo:TextoTema,valor:string|null):void{
    if(!valor||!this.editable()||this.ocupado()||!this.sugerenciasContraste().some(s=>s.campo===campo&&s.valor===valor))return;
    this.comparacion.set('borrador');this.sugerenciaSeleccionada.emit({campo,valor});
  }
  readonly colores=computed(()=>{
    const estilos:Record<string,string>={};
    const fuente=this.comparacion()==='guardado'?this.temaGuardado():this.tema();
    for(const campo of CAMPOS_TEMA){
      estilos[campo.variableCss.replace('--color-','--preview-')]=this.valorEfectivo(campo.clave,fuente);
    }
    for(const [,campo,variable] of DERIVADOS)estilos[variable]=this.contrasteServicio.foregroundFor(this.valorEfectivo(campo,fuente));
    estilos['--preview-focus']=this.contrasteServicio.ensureReadable(this.valorEfectivo('colorPrimario',fuente),[this.valorEfectivo('fondoTarjetas',fuente)]);
    return estilos;
  });
  muestrasBorrador():string[]{return ['colorPrimario','colorSecundario','colorAcento','fondoPrincipal','fondoTarjetas'].map(k=>this.valorEfectivo(k as CampoTema));}
  muestras(tema:TemaVisual):string[]{return [tema.colorPrimario,tema.colorSecundario,tema.colorAcento,tema.fondoPrincipal,tema.fondoTarjetas];}
  aplicarPaleta(tema:TemaVisual):void{
    if (!this.editable() || this.ocupado()) return;
    if(this.paletaActiva()==='Personalizada'){
      const copia=Object.fromEntries(CAMPOS_TEMA.map(c=>[c.clave,this.tema()[c.clave]??''])) as unknown as TemaVisual;
      this.personalizada.set({clave:this.claveContexto(),tema:copia});
    }
    this.comparacion.set('borrador');
    this.paletaSeleccionada.emit({...tema});
  }
  recuperarPersonalizada():void{
    const draft=this.personalizada();
    if(!this.editable()||this.ocupado()||!draft||draft.clave!==this.claveContexto())return;
    this.comparacion.set('borrador');this.paletaSeleccionada.emit({...draft.tema});
  }
}
