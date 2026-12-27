import { ChangeDetectionStrategy, Component, DestroyRef, Input, Output, EventEmitter, OnInit, inject, signal } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Observable, finalize, take } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EnlaceRecuperacion } from './recuperacion-fragmento';

export type OperacionRecuperacion = 'canales'|'solicitar'|'confirmar'|'restablecer';
export interface RespuestaRecuperacion {success:boolean; data?: {referencia?:string; tokenRecuperacion?:string; expiraUtc?:string; restablecida?:boolean; canales?:number[]};}
export type TransporteRecuperacion = (op:OperacionRecuperacion,body:unknown)=>Observable<RespuestaRecuperacion>;

/** El token de capacidad no es una sesión de usuario. Permanece sólo en esta instancia. */
@Component({selector:'app-recuperar-password',standalone:true,imports:[ReactiveFormsModule],changeDetection:ChangeDetectionStrategy.OnPush,
  templateUrl:'./recuperar-password.component.html',styleUrl:'./recuperar-password.component.scss'})
export class RecuperarPasswordComponent implements OnInit {
  @Input({required:true}) enviar!: TransporteRecuperacion;
  @Input() enlace:EnlaceRecuperacion|null=null;
  @Output() cerrar=new EventEmitter<boolean>();
  private readonly destroyRef=inject(DestroyRef);
  readonly estado=signal<'solicitar'|'confirmar'|'restablecer'>('solicitar');
  readonly ocupado=signal(false);
  readonly aviso=signal('');
  readonly identificador=new FormControl('',{nonNullable:true,validators:[Validators.required,Validators.maxLength(150)]});
  readonly opciones=signal<number[]>([]);
  readonly canal=new FormControl(0,{nonNullable:true});
  etiquetaCanal(c:number):string{return c===1?'Correo electrónico':c===2?'SMS':'WhatsApp';}
  private cargarCanales():void {
    this.opciones.set([]);this.canal.setValue(0);
    this.operar('canales',{},r=>{
      const opciones=r.data?.canales;if(!Array.isArray(opciones)||opciones.some(c=>![1,2,3].includes(c))||new Set(opciones).size!==opciones.length)throw Error();
      this.opciones.set(opciones);this.canal.setValue(opciones[0]??0);
      if(!opciones.length)this.aviso.set('No hay canales de recuperación disponibles en esta dirección.');
    });
  }
  readonly codigo=new FormControl('',{nonNullable:true});
  readonly password=new FormControl('',{nonNullable:true,validators:[Validators.required,Validators.minLength(10),Validators.maxLength(128)]});
  readonly repetir=new FormControl('',{nonNullable:true});
  private referencia=''; private token=''; private expiracion=0;
  private nonce='';
  private readonly rechazo='No fue posible completar la recuperación. Comprueba los datos o vuelve a comenzar.';
  constructor(){this.destroyRef.onDestroy(()=>this.limpiar());}
  ngOnInit():void {
    const e=this.enlace;this.enlace=null;
    if(e){this.referencia=e.referencia;this.estado.set('confirmar');this.confirmar(e.comprobante);}else this.cargarCanales();
  }
  solicitar():void {
    if(this.ocupado()||this.identificador.invalid||!this.opciones().includes(this.canal.value))return;
    this.nonce ||= crypto.randomUUID();
    this.operar('solicitar',{identificador:this.identificador.value.trim(),canal:this.canal.value,nonce:this.nonce},r=>{
      const id=r.data?.referencia;
      if(!id||!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id))throw Error();
      this.referencia=id;this.identificador.reset();this.nonce='';this.estado.set('confirmar');
      this.aviso.set('Si el acceso y el canal son válidos, recibirás instrucciones.');
    });
  }
  confirmar(comprobante=this.codigo.value):void {
    if(this.ocupado()||!this.referencia||!(/^[0-9]{6}$/.test(comprobante)||/^[a-f0-9]{64}$/.test(comprobante)))return;
    this.codigo.reset();
    this.operar('confirmar',{referencia:this.referencia,comprobante},r=>{
      const token=r.data?.tokenRecuperacion,expira=Date.parse(r.data?.expiraUtc??'');
      if(!token||!/^[a-f0-9]{32}\.[a-f0-9]{64}$/.test(token)||!Number.isFinite(expira)||expira<=Date.now())throw Error();
      this.token=token;this.expiracion=expira;this.referencia='';this.estado.set('restablecer');
    });
  }
  restablecer():void {
    if(this.ocupado()||this.password.invalid||this.password.value!==this.repetir.value)return;
    if(!this.token||Date.now()>=this.expiracion){this.limpiar();this.estado.set('solicitar');this.cargarCanales();this.aviso.set('La recuperación venció. Vuelve a comenzar.');return;}
    const body={tokenRecuperacion:this.token,nuevaPassword:this.password.value};
    this.password.reset();this.repetir.reset();
    this.operar('restablecer',body,r=>{
      if(r.data?.restablecida!==true)throw Error();
      this.limpiar();this.cerrar.emit(true);
    },()=>{this.limpiar();this.estado.set('solicitar');});
  }
  private operar(op:OperacionRecuperacion,datos:unknown,ok:(r:RespuestaRecuperacion)=>void,fallo:()=>void=()=>{}):void{
    this.ocupado.set(true);this.aviso.set('');
    const error=()=>{fallo();this.aviso.set(this.rechazo);};
    try{this.enviar(op,datos).pipe(take(1),takeUntilDestroyed(this.destroyRef),finalize(()=>this.ocupado.set(false))).subscribe({
      next:r=>{try{if(!r.success)throw Error();ok(r);}catch{error();}},error});}
    catch{this.ocupado.set(false);error();}
  }
  cancelar():void{if(this.ocupado())return;this.limpiar();this.cerrar.emit(false);}
  reiniciar():void{if(this.ocupado())return;this.limpiar();this.estado.set('solicitar');this.aviso.set('');this.cargarCanales();}
  private limpiar():void{this.token='';this.referencia='';this.nonce='';this.expiracion=0;this.codigo.reset();this.password.reset();this.repetir.reset();this.identificador.reset();}
}
