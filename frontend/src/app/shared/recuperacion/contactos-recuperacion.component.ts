import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, ViewChild, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, take } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TelefonoReglaSelectorComponent } from '../telefonia/telefono-regla-selector.component';
import { CanalContacto, ContactoRecuperacion, ContactosRecuperacionApi, DesafioContacto } from './contactos-recuperacion.model';

@Component({
  selector:'app-contactos-recuperacion',standalone:true,imports:[FormsModule,TelefonoReglaSelectorComponent],
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
    <section class="contactos" aria-label="Contactos de recuperación">
      <h2>Contactos de recuperación</h2>
      <p>Verifica cada destino de forma independiente. Tu correo de acceso y tus teléfonos de perfil o entrega no se consideran verificados.</p>
      @if (cargando()) { <p aria-live="polite">Consultando contactos…</p> }
      @for(c of contactos();track c.canal) {
        <article>
          <strong>{{nombre(c.canal)}}</strong>
          <p>{{c.verificado ? (c.destinoEnmascarado || 'Verificado') : 'Sin verificar'}} · {{c.disponible ? 'Disponible para recuperación' : 'No disponible'}}</p>
          <div class="acciones">
            <button type="button" [attr.aria-label]="'Verificar '+nombre(c.canal)" [title]="'Verificar '+nombre(c.canal)" [disabled]="!c.entregaHabilitada||cargando()||ocupado()" (click)="abrir(c.canal,'solicitar')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg>
            </button>
            @if(c.verificado){<button type="button" [attr.aria-label]="'Revocar '+nombre(c.canal)" [title]="'Revocar '+nombre(c.canal)" [disabled]="ocupado()" (click)="abrir(c.canal,'revocar')">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>}
          </div>
        </article>
      }
      <button type="button" aria-label="Actualizar contactos" title="Actualizar contactos" [disabled]="cargando()||ocupado()" (click)="cargar()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10a8 8 0 10-2 8M20 4v6h-6"/></svg>
      </button>
    </section>
    <dialog #formulario (cancel)="limpiarFormulario()" (close)="limpiarFormulario()" aria-label="Gestionar contacto de recuperación">
      <h3>{{modo()==='revocar'?'Revocar contacto':desafio()?'Confirmar contacto':'Verificar contacto'}} · {{nombre(canal())}}</h3>
      @if (desafio(); as d) {
        <p>Ingresa el código enviado al destino {{d.destinoEnmascarado}}.</p>
        <label>Código de verificación<input type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" [(ngModel)]="codigo"></label>
      } @else {
        @if(modo()==='solicitar') {
          @if(canal()===1){<label>Correo<input type="email" maxlength="160" autocomplete="off" [(ngModel)]="destino"></label>}
          @else{
            <label>Teléfono<input type="tel" maxlength="64" autocomplete="off" [(ngModel)]="destino"></label>
            <app-telefono-regla-selector [valor]="destino" [publico]="publico()" [requerido]="true" #telefono></app-telefono-regla-selector>
          }
          <label><input type="checkbox" [(ngModel)]="consentimiento"> Autorizo el uso de este destino para verificar y recuperar el acceso a mi cuenta.</label>
        } @else { <p>Este destino dejará de estar disponible para la recuperación de tu cuenta.</p> }
        <label>Contraseña actual<input type="password" autocomplete="current-password" maxlength="128" [(ngModel)]="password"></label>
      }
      <div class="acciones">
        <button type="button" aria-label="Cancelar" title="Cancelar" (click)="cerrar()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
        <button type="button" aria-label="Confirmar acción" title="Confirmar acción" [disabled]="ocupado()" (click)="ejecutar()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg></button>
      </div>
    </dialog>
    <dialog #notificacion aria-label="Resultado de contacto" (close)="mensaje.set('')">
      <h3>Contactos de recuperación</h3><p role="status">{{mensaje()}}</p>
      <button aria-label="Aceptar" title="Aceptar" type="button" (click)="notificacion.close()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l5 5L20 6"/></svg></button>
    </dialog>`,
  styles:[`
  :host{display:block;min-width:0}.contactos{padding:1rem;border:1px solid var(--color-border,currentColor);border-radius:12px;min-width:0}
  h2,h3,p{overflow-wrap:anywhere}article{padding:.65rem 0;border-bottom:1px solid var(--color-border,currentColor)}
  .acciones{display:flex;gap:.5rem;flex-wrap:wrap}button{min-width:44px;min-height:44px;display:inline-grid;place-items:center;border-radius:10px;border:1px solid currentColor;background:transparent;color:inherit}
  button:disabled{opacity:.5}button:focus-visible,input:focus-visible{outline:2px solid currentColor;outline-offset:2px}svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.3;stroke-linecap:round;stroke-linejoin:round}
  dialog{width:min(440px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;box-sizing:border-box;border-radius:14px;padding:1rem;background:var(--color-surface,Canvas);color:var(--color-text,CanvasText);border:1px solid var(--color-border,currentColor)}
  dialog::backdrop{background:rgba(0,0,0,.55)}label{display:grid;gap:.3rem;margin:.7rem 0}input:not([type=checkbox]){width:100%;min-width:0;box-sizing:border-box;padding:.65rem;color:inherit;background:transparent;border:1px solid currentColor;border-radius:8px}
  `]
})
export class ContactosRecuperacionComponent {
  readonly api=input.required<ContactosRecuperacionApi>();readonly identidad=input.required<string>();readonly publico=input(false);
  private readonly destroy=inject(DestroyRef);private consulta?:Subscription;private accion?:Subscription;private generacion=0;
  @ViewChild('formulario') formulario?:ElementRef<HTMLDialogElement>;
  @ViewChild('notificacion') notificacion?:ElementRef<HTMLDialogElement>;
  @ViewChild('telefono') telefono?:TelefonoReglaSelectorComponent;
  contactos=signal<ContactoRecuperacion[]>([]);cargando=signal(false);ocupado=signal(false);mensaje=signal('');
  canal=signal<CanalContacto>(1);modo=signal<'solicitar'|'revocar'>('solicitar');desafio=signal<DesafioContacto|null>(null);
  destino='';password='';codigo='';consentimiento=false;
  constructor(){
    effect(()=>{const identidad=this.identidad();this.api();untracked(()=>{++this.generacion;this.consulta?.unsubscribe();this.accion?.unsubscribe();this.contactos.set([]);this.ocupado.set(false);this.cerrar();if(this.notificacion?.nativeElement.open)this.notificacion.nativeElement.close();if(identidad)this.cargar();});});
    this.destroy.onDestroy(()=>{this.consulta?.unsubscribe();this.accion?.unsubscribe();this.limpiarFormulario();});
  }
  nombre(c:CanalContacto){return c===1?'Correo':c===2?'SMS':'WhatsApp';}
  cargar(){
    if(!this.identidad())return;this.consulta?.unsubscribe();const g=this.generacion;const i=this.identidad();this.cargando.set(true);
    this.consulta=this.api().listar().pipe(take(1),takeUntilDestroyed(this.destroy)).subscribe({
      next:r=>{if(!this.vigente(g,i))return;this.cargando.set(false);if(r.success&&Array.isArray(r.data))this.contactos.set(r.data);else this.notificar('No se pudieron consultar los contactos.');},
      error:()=>{if(this.vigente(g,i)){this.contactos.set([]);this.cargando.set(false);this.notificar('No se pudieron consultar los contactos.');}}
    });
  }
  abrir(c:CanalContacto,m:'solicitar'|'revocar'){if(!this.identidad()||this.ocupado())return;this.limpiarFormulario();this.canal.set(c);this.modo.set(m);this.formulario?.nativeElement.showModal();}
  limpiarFormulario(){this.destino='';this.password='';this.codigo='';this.consentimiento=false;this.desafio.set(null);this.telefono?.reset();}
  cerrar(){this.accion?.unsubscribe();this.ocupado.set(false);if(this.formulario?.nativeElement.open)this.formulario.nativeElement.close();this.limpiarFormulario();}
  private vigente(g:number,i:string){return this.generacion===g&&this.identidad()===i;}
  private notificar(texto:string){this.mensaje.set(texto);const dlg=this.notificacion?.nativeElement;if(dlg&&!dlg.open)dlg.showModal();}
  ejecutar(){
    if(this.ocupado()||!this.identidad())return;const g=this.generacion;const i=this.identidad();const c=this.canal();const d=this.desafio();
    const finalizar=(mensaje:string)=>{if(!this.vigente(g,i))return;this.cerrar();this.cargar();this.notificar(mensaje);};
    const fallo=()=>{if(!this.vigente(g,i))return;this.ocupado.set(false);this.password='';this.codigo='';this.notificar('No se confirmó la acción. Verifica los datos e inténtalo de nuevo.');};
    if(d){
      if(!/^\d{6}$/.test(this.codigo)){this.notificar('Escribe los seis dígitos del código.');return;}
      const comprobante=this.codigo;this.codigo='';this.ocupado.set(true);
      this.accion=this.api().confirmar({referencia:d.referencia,comprobante}).pipe(take(1),takeUntilDestroyed(this.destroy)).subscribe({next:r=>r.success?finalizar('Contacto verificado.'):fallo(),error:fallo});return;
    }
    if(!this.password){this.notificar('Ingresa tu contraseña actual.');return;}
    if(this.modo()==='revocar'){
      const passwordActual=this.password;this.password='';this.ocupado.set(true);
      this.accion=this.api().revocar({canal:c,passwordActual}).pipe(take(1),takeUntilDestroyed(this.destroy)).subscribe({next:r=>r.success?finalizar('Contacto revocado.'):fallo(),error:fallo});return;
    }
    const tel=c===1?null:this.telefono?.resultado(this.destino,'',true);
    if(!this.consentimiento||!this.destino.trim()||(c!==1&&!tel?.valido)){this.notificar('Completa el destino, el consentimiento y la regla telefónica correspondiente.');return;}
    const passwordActual=this.password;this.password='';this.ocupado.set(true);
    this.accion=this.api().solicitar({canal:c,correo:c===1?this.destino:null,telefono:tel?.entrada??null,consentimiento:true,consentimientoVersion:'recuperacion-contacto-v1',passwordActual})
      .pipe(take(1),takeUntilDestroyed(this.destroy)).subscribe({next:r=>{if(!this.vigente(g,i))return;this.ocupado.set(false);if(!r.success||!r.data){fallo();return;}this.destino='';this.consentimiento=false;this.desafio.set(r.data);},error:fallo});
  }
}
