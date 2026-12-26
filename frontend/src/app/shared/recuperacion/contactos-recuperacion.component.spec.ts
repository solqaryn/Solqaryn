import { TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { ContactosRecuperacionComponent } from './contactos-recuperacion.component';
import { ContactoRecuperacion, ContactosRecuperacionApi } from './contactos-recuperacion.model';
import { ApiResponse } from '../../core/models/api-response.model';
const registro=(verificado:boolean):ContactoRecuperacion=>({canal:1,proposito:1,verificado,disponible:false,entregaHabilitada:false,destinoEnmascarado:verificado?'x***@e***':null,verificadoUtc:null,consentimientoUtc:null});
const respuesta=(data:ContactoRecuperacion[]):ApiResponse<ContactoRecuperacion[]>=>({success:true,data,message:'',errors:[]});
describe('AUTH-01 contactos propios',()=>{
  it('no habilita un canal sin proveedor y descarta resultados de la identidad anterior',()=>{
    const a=new Subject<ApiResponse<ContactoRecuperacion[]>>(),b=new Subject<ApiResponse<ContactoRecuperacion[]>>();
    const api:ContactosRecuperacionApi={listar:vi.fn().mockReturnValueOnce(a).mockReturnValueOnce(b),solicitar:vi.fn(),confirmar:vi.fn(),revocar:vi.fn()};
    const f=TestBed.createComponent(ContactosRecuperacionComponent);f.componentRef.setInput('api',api);f.componentRef.setInput('identidad','A:1:1');f.detectChanges();
    f.componentRef.setInput('identidad','B:1:2');f.detectChanges();a.next(respuesta([registro(true)]));b.next(respuesta([registro(false)]));f.detectChanges();
    expect(f.componentInstance.contactos()).toEqual([registro(false)]);
    const boton=f.nativeElement.querySelector('[aria-label="Verificar Correo"]') as HTMLButtonElement;
    expect(boton.disabled).toBe(true);expect(f.nativeElement.textContent).not.toContain('x***@e***');
    expect(api.solicitar).not.toHaveBeenCalled();
  });
  it('limpia contraseña, código y destino al cambiar de sesión',()=>{
    const api:ContactosRecuperacionApi={listar:()=>of(respuesta([])),solicitar:vi.fn(),confirmar:vi.fn(),revocar:vi.fn()};
    const f=TestBed.createComponent(ContactosRecuperacionComponent);f.componentRef.setInput('api',api);f.componentRef.setInput('identidad','A');f.detectChanges();
    f.componentInstance.password='sintetica';f.componentInstance.codigo='123456';f.componentInstance.destino='qa@example.invalid';
    f.componentRef.setInput('identidad','');f.detectChanges();
    expect(f.componentInstance.password).toBe('');expect(f.componentInstance.codigo).toBe('');expect(f.componentInstance.destino).toBe('');expect(f.componentInstance.contactos()).toEqual([]);
  });
});
