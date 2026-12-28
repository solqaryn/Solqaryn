import { TestBed } from '@angular/core/testing';
import { IdentidadVisualEditorComponent, GRUPOS_VISUALES, PALETAS_VISUALES, colorHexVisual } from './identidad-visual-editor.component';
import { CAMPOS_TEMA } from '../../core/models/tema-visual.model';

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
});
