import { TestBed } from '@angular/core/testing';
import { IdentidadVisualEditorComponent, GRUPOS_VISUALES, PALETAS_VISUALES, CATALOGO_PALETAS_VERSION, colorHexVisual, temaContrasteSeguro } from './identidad-visual-editor.component';
import { ColorContrastService } from '../../services/color-contrast.service';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';

describe('VIS-01 editor de identidad visual', () => {
  it('preserva exactamente los quince campos y cinco grupos sin duplicarlos', () => {
    const keys=GRUPOS_VISUALES.flatMap(g=>g.campos.map(c=>c.clave));
    expect(GRUPOS_VISUALES.map(g=>g.titulo)).toEqual(['Marca','Superficies','Navegación','Texto','Estados']);
    expect(keys).toHaveLength(15);
    expect(new Set(keys)).toEqual(new Set(CAMPOS_TEMA.map(c=>c.clave)));
    for(const paleta of PALETAS_VISUALES) expect(CAMPOS_TEMA.every(c=>!!colorHexVisual(paleta.tema[c.clave]))).toBe(true);
    expect(colorHexVisual('url(https://example.invalid)')).toBeNull();
    expect(colorHexVisual('#abc')).toBe('#aabbcc');
  });
  it('muestra solo el ámbito autorizado, permite consulta y no emite cambios para lector', () => {
    const f=TestBed.createComponent(IdentidadVisualEditorComponent);
    f.componentRef.setInput('ambito','empresa'); f.componentRef.setInput('contexto','Empresa QA A');
    f.componentRef.setInput('tema',{...PALETAS_VISUALES[0].tema}); f.componentRef.setInput('editable',false);
    const cambios:unknown[]=[]; f.componentInstance.paletaSeleccionada.subscribe(t=>cambios.push(t));
    f.detectChanges();
    const tabs=Array.from(f.nativeElement.querySelectorAll('[role=tab]')) as HTMLButtonElement[];
    expect(tabs[0].getAttribute('aria-selected')).toBe('true'); expect(tabs[1].disabled).toBe(true);
    expect(f.nativeElement.textContent).toContain('Solo lectura');
    f.componentInstance.aplicarPaleta(PALETAS_VISUALES[1].tema); expect(cambios).toEqual([]);
  });
  it('selección local, superficie y dispositivo no alteran estado global ni comparten borrador entre contextos', () => {
    const f=TestBed.createComponent(IdentidadVisualEditorComponent);
    const original={...PALETAS_VISUALES[0].tema};
    f.componentRef.setInput('ambito','plataforma'); f.componentRef.setInput('contexto','Plataforma QA');
    f.componentRef.setInput('tema',original); f.componentRef.setInput('editable',true);
    const cambios:unknown[]=[]; f.componentInstance.paletaSeleccionada.subscribe(t=>cambios.push(t)); f.detectChanges();
    const root=document.documentElement.getAttribute('style');
    f.componentInstance.aplicarPaleta(PALETAS_VISUALES[1].tema);
    expect(cambios).toEqual([PALETAS_VISUALES[1].tema]); expect(original).toEqual(PALETAS_VISUALES[0].tema);
    f.componentRef.setInput('tema',{...PALETAS_VISUALES[1].tema}); f.componentRef.setInput('modificado',true);
    f.componentInstance.superficie.set('publica'); f.componentInstance.dispositivo.set('movil'); f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Cambios sin guardar');
    expect(f.nativeElement.querySelector('.preview-frame.mobile .sample-public')).not.toBeNull();
    const preview=f.nativeElement.querySelector('.preview-frame') as HTMLElement;
    for(const campo of CAMPOS_TEMA) expect(preview.style.getPropertyValue(campo.variableCss.replace('--color-','--preview-'))).toBe(PALETAS_VISUALES[1].tema[campo.clave]);
    expect(document.documentElement.getAttribute('style')).toBe(root);
    f.componentRef.setInput('ambito','empresa'); f.componentRef.setInput('contexto','Empresa QA B');
    f.componentRef.setInput('tema',{});f.componentRef.setInput('modificado',false);f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Empresa QA B');
    expect(f.nativeElement.textContent).not.toContain('Plataforma QA');
    expect(f.nativeElement.textContent).toContain('Sin cambios pendientes');
  });

  it('VIS02 versiona los cinco estilos y catorce variantes explícitas, con contraste básico semántico',()=>{
    expect(CATALOGO_PALETAS_VERSION).toBe('VIS02.1');
    expect(PALETAS_VISUALES.map(p=>p.nombre)).toEqual(['Institucional','Elegante','Natural','Festiva','Moderna','Borgoña','Esmeralda','Zafiro','Ciruela','Tierra','Champagne','Salvia','Turquesa','Rojo','Verde','Dorado','Blanco','Plata','Azul']);
    const luminancia=(h:string)=>{const [r,g,b]=(h.slice(1).match(/../g)??[]).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
    const contraste=(a:string,b:string)=>(Math.max(luminancia(a),luminancia(b))+.05)/(Math.min(luminancia(a),luminancia(b))+.05);
    for(const p of PALETAS_VISUALES){
      for(const c of CAMPOS_TEMA)expect(colorHexVisual(p.tema[c.clave])).toBeTruthy();
      for(const pair of [[p.tema.textoPrincipal,p.tema.fondoPrincipal],[p.tema.textoSecundario,p.tema.fondoTarjetas],['#ffffff',p.tema.botonesPrincipales],['#ffffff',p.tema.menuLateral],['#ffffff',p.tema.colorSecundario],[p.tema.encabezados,p.tema.colorAcento]])expect(contraste(pair[0],pair[1])).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('compara guardado y borrador sin emitir; conserva la personalización sólo en su contexto',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent), draft={...PALETAS_VISUALES[0].tema,colorPrimario:'#223344',colorSecundario:'#445566'};
    const original={...PALETAS_VISUALES[0].tema};
    f.componentRef.setInput('ambito','empresa');f.componentRef.setInput('contexto','QA Empresa A');f.componentRef.setInput('contextoClave','empresa:1');
    f.componentRef.setInput('tema',draft);f.componentRef.setInput('temaGuardado',original);f.componentRef.setInput('editable',true);
    const emitted:TemaVisual[]=[];f.componentInstance.paletaSeleccionada.subscribe(v=>emitted.push(v));f.detectChanges();
    f.componentInstance.comparacion.set('guardado');f.detectChanges();
    expect(f.componentInstance.colores()['--preview-primary']).toBe(original.colorPrimario);expect(emitted).toHaveLength(0);
    f.componentInstance.comparacion.set('borrador');f.detectChanges();expect(f.componentInstance.colores()['--preview-primary-dark']).toBe('#445566');
    const alt=PALETAS_VISUALES.find(p=>p.nombre==='Borgoña')!;
    f.componentInstance.aplicarPaleta(alt.tema);expect(f.componentInstance.personalizadaDisponible()).toBe(true);expect(emitted[0]).toEqual(alt.tema);
    f.componentRef.setInput('tema',alt.tema);f.detectChanges();f.componentInstance.recuperarPersonalizada();expect(emitted[1]).toEqual(draft);
    f.componentRef.setInput('contexto','QA Empresa B');f.componentRef.setInput('contextoClave','empresa:2');f.componentRef.setInput('tema',original);f.componentRef.setInput('temaGuardado',original);f.detectChanges();
    expect(f.componentInstance.personalizadaDisponible()).toBe(false);f.componentInstance.recuperarPersonalizada();expect(emitted).toHaveLength(2);
    f.componentRef.setInput('ambito','plataforma');f.componentRef.setInput('contextoClave','plataforma');f.detectChanges();expect(f.componentInstance.personalizadaDisponible()).toBe(false);
  });
  it('no recupera borrador después de un descarte explícito y no concede edición al lector',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent);
    const draft={...PALETAS_VISUALES[0].tema,colorPrimario:'#223344'};
    f.componentRef.setInput('ambito','empresa');f.componentRef.setInput('contexto','QA Empresa A');f.componentRef.setInput('tema',draft);f.componentRef.setInput('editable',true);f.detectChanges();
    f.componentInstance.aplicarPaleta(PALETAS_VISUALES[2].tema);expect(f.componentInstance.personalizadaDisponible()).toBe(true);
    f.componentRef.setInput('revisionBorrador',1);f.detectChanges();expect(f.componentInstance.personalizadaDisponible()).toBe(false);
    f.componentRef.setInput('editable',false);f.detectChanges();
    const emitted:unknown[]=[];f.componentInstance.paletaSeleccionada.subscribe(v=>emitted.push(v));f.componentInstance.aplicarPaleta(PALETAS_VISUALES[3].tema);expect(emitted).toEqual([]);
    f.componentInstance.filtro.set('Festiva');f.detectChanges();expect(f.componentInstance.paletasVisibles().length).toBe(7);
  });
  it('VIS03 usa el tema global real por campo, permite distinguir origen y no filtra el tema anterior',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent),global={...PALETAS_VISUALES[2].tema};
    f.componentRef.setInput('ambito','empresa');f.componentRef.setInput('contexto','QA A');f.componentRef.setInput('contextoClave','1');
    f.componentRef.setInput('temaHeredado',global);f.componentRef.setInput('tema',{colorPrimario:'#123',colorSecundario:''});
    f.componentRef.setInput('temaGuardado',{colorPrimario:'#111111',colorSecundario:''});f.detectChanges();
    const c=f.componentInstance;
    expect(c.valorEfectivo('colorPrimario')).toBe('#112233');expect(c.origenCampo('colorPrimario')).toBe('Borrador propio');
    expect(c.valorEfectivo('colorSecundario')).toBe(global.colorSecundario);expect(c.origenCampo('colorSecundario')).toBe('Heredado de plataforma');
    for(const campo of CAMPOS_TEMA.filter(k=>k.clave!=='colorPrimario'))expect(c.valorEfectivo(campo.clave)).toBe(global[campo.clave]);
    f.componentRef.setInput('tema',{colorPrimario:'invalid'});f.detectChanges();expect(c.origenCampo('colorPrimario')).toBe('HEX inválido');
    f.componentRef.setInput('contextoClave','2');f.componentRef.setInput('tema',{});f.componentRef.setInput('temaHeredado',null);f.detectChanges();
    expect(c.valorVisible('colorPrimario')).toBe('No confirmado');expect(c.origenCampo('colorPrimario')).toBe('Herencia sin confirmar');
    f.componentRef.setInput('temaHeredado',PALETAS_VISUALES[1].tema);f.detectChanges();expect(c.valorEfectivo('colorPrimario')).toBe(PALETAS_VISUALES[1].tema.colorPrimario);
  });
  it('VIS04 ofrece únicamente ejemplos locales ERP y web sin navegación externa ni formulario de escritura',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent);
    f.componentRef.setInput('ambito','empresa');f.componentRef.setInput('contexto','QA A');f.componentRef.setInput('tema',PALETAS_VISUALES[2].tema);f.detectChanges();
    const frame=()=>f.nativeElement.querySelector('.preview-frame') as HTMLElement;
    expect(frame().querySelector('.sample-menu .sample-brand')).not.toBeNull();
    expect(frame().querySelector('.sample-form input[readonly]')).not.toBeNull();
    expect(frame().querySelectorAll('.sample-states span')).toHaveLength(4);
    expect(frame().querySelector('a,form,button[type=submit]')).toBeNull();
    f.componentInstance.superficie.set('publica');f.componentInstance.dispositivo.set('movil');f.detectChanges();
    expect(frame().classList.contains('mobile')).toBe(true);
    expect(frame().querySelector('.sample-search input[readonly]')).not.toBeNull();
    expect(frame().querySelectorAll('.sample-categories span')).toHaveLength(3);
    expect(frame().querySelector('.sample-product')).not.toBeNull();
    expect(frame().querySelector('a,form,button[type=submit]')).toBeNull();
    expect(frame().textContent).toContain('Producto de ejemplo');
  });
  it('VIS05 mide los seis pares sin redondear y acepta paletas claras, oscuras, mixtas y festivas',()=>{
    const c=new ColorContrastService(),base=PALETAS_VISUALES[0].tema;
    for(const p of PALETAS_VISUALES)expect(temaContrasteSeguro(p.tema,null,c)).toBe(true);
    expect(temaContrasteSeguro({...base,fondoPrincipal:'#121212',fondoTarjetas:'#1d1d1d',textoPrincipal:'#fff',textoSecundario:'#d1d5db',encabezados:'#f8fafc'},null,c)).toBe(true);
    expect(temaContrasteSeguro({...base,fondoPrincipal:'#fff',fondoTarjetas:'#000',textoPrincipal:'#757575',textoSecundario:'#757575',encabezados:'#757575'},null,c)).toBe(true);
    expect(temaContrasteSeguro({...base,textoSecundario:'#6b7280'},null,c)).toBe(false);
    expect(temaContrasteSeguro({textoPrincipal:'#fff'},base,c)).toBe(false);
    expect(temaContrasteSeguro({},base,c)).toBe(true);
    expect(temaContrasteSeguro({},null,c)).toBe(false);
  });
  it('VIS05 bloquea el blanco sobre blanco y no sustituye el borrador hasta acción explícita',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent),base={...PALETAS_VISUALES[0].tema},draft={...base,textoPrincipal:'#ffffff'};
    f.componentRef.setInput('ambito','plataforma');f.componentRef.setInput('contexto','QA plataforma');f.componentRef.setInput('tema',draft);f.componentRef.setInput('editable',true);f.detectChanges();
    const c=f.componentInstance,changes:unknown[]=[];c.sugerenciaSeleccionada.subscribe(x=>changes.push(x));
    expect(c.contrasteGuardar()).toBe(false);expect(c.medicionesContraste()).toHaveLength(17);
    const s=c.sugerenciasContraste().find(s=>s.campo==='textoPrincipal')!;expect(s.valor).toBeTruthy();
    expect(draft.textoPrincipal).toBe('#ffffff');expect(changes).toEqual([]);
    c.aplicarSugerencia('textoPrincipal',s.valor);expect(changes).toEqual([{campo:'textoPrincipal',valor:s.valor}]);
    f.componentRef.setInput('tema',{...draft,textoPrincipal:s.valor});f.detectChanges();expect(c.contrasteGuardar()).toBe(true);
    f.componentRef.setInput('tema',draft);f.componentRef.setInput('editable',false);f.detectChanges();c.aplicarSugerencia('textoPrincipal',s.valor);expect(changes).toHaveLength(1);
  });
  it('VIS05 muestra los colores derivados y ratios sin afirmar conformidad universal',()=>{
    const f=TestBed.createComponent(IdentidadVisualEditorComponent),tema={...PALETAS_VISUALES[3].tema};
    f.componentRef.setInput('ambito','empresa');f.componentRef.setInput('contexto','QA empresa');f.componentRef.setInput('tema',tema);f.detectChanges();
    const c=f.componentInstance;expect(c.contrasteGuardar()).toBe(true);
    expect(c.medicionesContraste().filter(r=>r.derivado).length).toBe(11);
    for(const r of c.medicionesContraste())expect(r.ratio!).toBeGreaterThanOrEqual(r.minimo);
    expect(f.nativeElement.textContent).toContain('La medición cubre estos pares, no toda la aplicación');
    const frame=f.nativeElement.querySelector('.preview-frame') as HTMLElement;
    expect(frame.style.getPropertyValue('--preview-on-warning')).toBeTruthy();
    expect(frame.querySelector('.sample-skeleton')).not.toBeNull();
  });
});
