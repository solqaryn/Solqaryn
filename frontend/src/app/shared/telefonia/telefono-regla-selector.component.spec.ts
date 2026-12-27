import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TelefonoReglaSelectorComponent } from './telefono-regla-selector.component';
import { ReglaTelefonica } from './telefono-reglas';

const regla=(id:number,pais:string,prefijo:string):ReglaTelefonica=>({id,paisId:id,pais,isoAlfa2:'ZZ',prefijoId:id,prefijo,version:1,revision:2,rangos:[]});

describe('Búsqueda automática de reglas telefónicas en QA',()=>{
  beforeEach(()=>{
    vi.useFakeTimers();
    TestBed.configureTestingModule({imports:[TelefonoReglaSelectorComponent],providers:[provideHttpClient(),provideHttpClientTesting()]});
  });
  afterEach(()=>{vi.useRealTimers();});
  it('busca al escribir, consolida pulsaciones y no acepta respuestas obsoletas',()=>{
    const fixture=TestBed.createComponent(TelefonoReglaSelectorComponent);
    fixture.detectChanges();
    const http=TestBed.inject(HttpTestingController),component=fixture.componentInstance;
    const inicial=http.expectOne(r=>r.url.endsWith('/geografia/telefonia/vigentes')&&r.params.get('pagina')==='1');
    const input=fixture.nativeElement.querySelector('input[type=search]') as HTMLInputElement;
    expect(input).not.toBeNull();
    expect(fixture.nativeElement.querySelector('button[aria-label="Buscar"]')).toBeNull();
    input.value='Ho';input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(200);
    input.value='Honduras';input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(299);
    http.expectNone(r=>r.params.get('buscar')!==null);
    inicial.flush({success:true,data:{items:[regla(1,'Obsoleta','1')],total:1}});
    expect(component.reglas()).toEqual([]);
    vi.advanceTimersByTime(1);
    const vigente=http.expectOne(r=>r.params.get('buscar')==='Honduras'&&r.params.get('pagina')==='1');
    vigente.flush({success:true,data:{items:[regla(2,'Honduras','504')],total:1}});
    expect(component.reglas().map(x=>x.pais)).toEqual(['Honduras']);
    expect(component.cargando()).toBe(false);
    http.verify();fixture.destroy();
  });
  it('permite buscar con Enter sin duplicar solicitud y cancela espera al destruir',()=>{
    const fixture=TestBed.createComponent(TelefonoReglaSelectorComponent);
    fixture.detectChanges();
    const http=TestBed.inject(HttpTestingController),component=fixture.componentInstance;
    http.expectOne(r=>r.url.endsWith('/geografia/telefonia/vigentes')).flush({success:true,data:{items:[],total:0}});
    component.actualizarBusqueda('504');component.buscarAhora();
    http.expectOne(r=>r.params.get('buscar')==='504').flush({success:true,data:{items:[regla(2,'Honduras','504')],total:1}});
    vi.advanceTimersByTime(350);http.expectNone(r=>r.params.get('buscar')==='504');
    component.actualizarBusqueda('otra');fixture.destroy();vi.advanceTimersByTime(350);
    http.expectNone(r=>r.params.get('buscar')==='otra');http.verify();
  });
});
