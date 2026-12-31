import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RecuperarPasswordComponent } from './recuperar-password.component';
import { interpretarFragmentoRecuperacion, tomarFragmentoRecuperacion } from './recuperacion-fragmento';

describe('AUTH07 recuperación de contraseña',()=>{
  beforeEach(()=>TestBed.configureTestingModule({imports:[RecuperarPasswordComponent]}));
  it('mantiene seis caracteres con cero inicial, capacidad en memoria y sólo confirma éxito después del reset',()=>{
    const fixture=TestBed.createComponent(RecuperarPasswordComponent);
    const referencia='12345678-abcd-1234-abcd-123456789abc';
    const token='a'.repeat(32)+'.'+'b'.repeat(64);
    const enviar=vi.fn((op:string,_body:unknown)=>of({success:true,data:op==='canales'?{canales:[3]}:op==='solicitar'?{referencia}:op==='confirmar'?{tokenRecuperacion:token,expiraUtc:new Date(Date.now()+60000).toISOString()}:{restablecida:true}}));
    fixture.componentRef.setInput('enviar',enviar);fixture.detectChanges();
    const c=fixture.componentInstance;const cierre=vi.fn();c.cerrar.subscribe(cierre);
    expect(c.opciones()).toEqual([3]);expect(c.canal.value).toBe(3);
    c.identificador.setValue('qa-personal');c.solicitar();fixture.detectChanges();
    const input:HTMLInputElement=fixture.nativeElement.querySelector('input[autocomplete="one-time-code"]');
    expect(input.type).toBe('text');input.value='012345';input.dispatchEvent(new Event('input'));fixture.detectChanges();
    c.confirmar();expect(enviar.mock.calls[2]).toEqual(['confirmar',{referencia,comprobante:'012345'}]);expect(c.estado()).toBe('restablecer');
    c.password.setValue('Qa-nueva-segura1!');c.repetir.setValue('Qa-nueva-segura1!');expect(cierre).not.toHaveBeenCalled();c.restablecer();
    expect(enviar.mock.calls[3]).toEqual(['restablecer',{tokenRecuperacion:token,nuevaPassword:'Qa-nueva-segura1!'}]);expect(cierre).toHaveBeenCalledWith(true);
    expect(c.password.value).toBe('');expect(c.codigo.value).toBe('');fixture.destroy();
  });
  it('no ofrece un canal deshabilitado ni consulta por identidad',()=>{
    const fixture=TestBed.createComponent(RecuperarPasswordComponent);
    const enviar=vi.fn(()=>of({success:true,data:{canales:[]}}));
    fixture.componentRef.setInput('enviar',enviar);fixture.detectChanges();
    const c=fixture.componentInstance;c.identificador.setValue('qa-personal');c.canal.setValue(2);fixture.detectChanges();
    const boton:HTMLButtonElement=fixture.nativeElement.querySelector('button[type="submit"]');expect(boton.disabled).toBe(true);
    expect(fixture.nativeElement.querySelectorAll('select option').length).toBe(0);
    c.solicitar();
    expect(enviar.mock.calls).toEqual([['canales',{}]]);expect(c.estado()).toBe('solicitar');fixture.destroy();
  });
  it('habilita el envío sólo con un canal informado por la ruta y un identificador válido',()=>{
    const fixture=TestBed.createComponent(RecuperarPasswordComponent);
    const enviar=vi.fn((op:string,_body:unknown)=>of({success:true,data:op==='canales'?{canales:[1]}:{referencia:'12345678-abcd-1234-abcd-123456789abc'}}));
    fixture.componentRef.setInput('enviar',enviar);fixture.detectChanges();
    const c=fixture.componentInstance;const boton:HTMLButtonElement=fixture.nativeElement.querySelector('button[type="submit"]');
    expect(boton.disabled).toBe(true);expect(c.canal.value).toBe(1);
    c.identificador.setValue('qa-operador');fixture.detectChanges();expect(boton.disabled).toBe(false);
    c.canal.setValue(3);fixture.detectChanges();expect(boton.disabled).toBe(true);c.solicitar();
    expect(enviar.mock.calls).toEqual([['canales',{}]]);
    c.canal.setValue(1);fixture.detectChanges();expect(boton.disabled).toBe(false);c.solicitar();
    expect(enviar.mock.calls[1][0]).toBe('solicitar');fixture.destroy();
  });
  it('consume fragmento estricto y lo retira sin propagación del secreto',()=>{
    const id='12345678abcd1234abcd123456789abc';const prueba='a'.repeat(64);
    const hash=`#recuperar=${id}&prueba=${prueba}`;
    expect(interpretarFragmentoRecuperacion(hash)).toEqual({referencia:'12345678-abcd-1234-abcd-123456789abc',comprobante:prueba});
    expect(interpretarFragmentoRecuperacion(hash+'&prueba='+prueba)).toBeNull();
    const replaceState=vi.fn();expect(tomarFragmentoRecuperacion({hash,pathname:'/login',search:''},{replaceState,state:null})?.comprobante).toBe(prueba);
    expect(replaceState).toHaveBeenCalledWith(null,'','/login');
  });
});
