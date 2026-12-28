import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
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
export const PALETAS_VISUALES = [
  {nombre:'Institucional',tema:{...BASE}},
  {nombre:'Elegante',tema:plantilla('#0b2d62','#0f766e','#e9dec7','#f5f6f7','#0b203c')},
  {nombre:'Natural',tema:plantilla('#14532d','#3f7850','#d8c7a6','#f8f5ed','#143c29')},
  {nombre:'Festiva',tema:plantilla('#991b1b','#166534','#eab308','#fffaf0','#451a1a')},
  {nombre:'Moderna',tema:plantilla('#1d4ed8','#087b92','#a78bfa','#f5f7fb','#172554')}
] as const;
export function colorHexVisual(valor: string | null | undefined): string | null {
  if (typeof valor !== 'string' || !/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(valor.trim())) return null;
  const hex=valor.trim().toLowerCase();
  return hex.length===4 ? '#'+[...hex.slice(1)].map(c=>c+c).join('') : hex;
}

@Component({
  selector:'app-identidad-visual-editor',
  standalone:true,
  imports:[CommonModule,MatIconModule],
  changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./identidad-visual-editor.component.html',
  styleUrl:'./identidad-visual-editor.component.scss'
})
export class IdentidadVisualEditorComponent {
  readonly ambito=input.required<'empresa'|'plataforma'>();
  readonly contexto=input.required<string>();
  readonly tema=input.required<Partial<TemaVisual>>();
  readonly editable=input(false);
  readonly ocupado=input(false);
  readonly modificado=input(false);
  readonly paletaSeleccionada=output<TemaVisual>();
  readonly paletas=PALETAS_VISUALES;
  readonly superficie=signal<'erp'|'publica'>('erp');
  readonly dispositivo=signal<'escritorio'|'movil'>('escritorio');
  readonly paletaActiva=computed(()=>this.paletas.find(p=>CAMPOS_TEMA.every(c=>colorHexVisual(p.tema[c.clave])===colorHexVisual(this.tema()[c.clave])))?.nombre??'Personalizada');
  readonly colores=computed(()=>{
    const estilos:Record<string,string>={};
    for(const campo of CAMPOS_TEMA){
      const fallback=BASE[campo.clave as CampoTema];
      estilos[campo.variableCss.replace('--color-','--preview-')]=colorHexVisual(this.tema()[campo.clave])??`var(${campo.variableCss}, ${fallback})`;
    }
    return estilos;
  });
  muestras(tema:TemaVisual):string[]{return [tema.colorPrimario,tema.colorSecundario,tema.colorAcento,tema.fondoPrincipal,tema.fondoTarjetas];}
  aplicarPaleta(tema:TemaVisual):void{
    if (!this.editable() || this.ocupado()) return;
    this.paletaSeleccionada.emit({...tema});
  }
}
