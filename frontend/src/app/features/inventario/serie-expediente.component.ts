import { Component, ChangeDetectionStrategy, DestroyRef, computed, effect, inject, input, signal, OnInit, OnDestroy, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FechaRegionalPipe } from '../../shared/localizacion/formato-regional.pipes';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { SerieExpedienteService, EventoSerie, EvidenciaSerie, archivoEvidenciaValido, expedienteValido, expedienteIdValido, tiposEvidencia, etapasEvidencia } from '../../services/serie-expediente.service';

@Component({
  selector:'app-serie-expediente',standalone:true,
  imports:[FormsModule,MatButtonModule,MatIconModule,MatTooltipModule,MatFormFieldModule,MatSelectModule,MatInputModule,FechaRegionalPipe],
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
  <section class="expediente" aria-label="Expediente privado de unidad serializada" [attr.aria-busy]="busy()">
    <h4>Expediente privado de unidad serializada</h4>
    @if(puedeVer()&&serieVisible()){<p class="origen">Serie {{serieVisible()}} · {{estadoSerieTexto[estadoSerie()]}}</p>}
    <p>Adjunta únicamente evidencia de hechos de esta unidad. No incluyas datos de clientes, personas, tarjetas ni contraseñas. Las evidencias no modifican existencias ni Kardex.</p>
    @if (!puedeVer()) { <p role="status">No tienes permiso para consultar este expediente.</p> }
    @else {
      @if(error()){<p role="alert" class="feedback">{{error()}}</p>}
      @if(mensaje()){<p role="status" class="feedback">{{mensaje()}}</p>}
      <button mat-icon-button type="button" aria-label="Actualizar expediente" matTooltip="Actualizar expediente" [disabled]="busy()" (click)="recargar()"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      @if (loading()) { <p role="status">Consultando eventos acreditados…</p> }
      @if (consultaConfirmada()&&!loading()&&eventos().length===0) { <p role="status">No hay eventos de custodia acreditados para esta unidad en esta página. No se crean eventos ni se infieren por fecha.</p> }
      @if(eventos().length>0){
        <p class="campo-etiqueta">Evento documentado</p>
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-select [ngModel]="evento()" (ngModelChange)="seleccionarEvento($event)" [disabled]="busy()" aria-label="Evento documentado">
            @for(e of eventos();track e.eventoId){<mat-option [value]="e.eventoId">{{etapas[e.etapa]}} · #{{e.eventoId}} · {{e.numeroRecepcion}} · {{e.fechaEventoUtc|fechaRegional:'yyyy-MM-dd'}}</mat-option>}
          </mat-select>
        </mat-form-field>
      }
      @if(siguiente()!==null){<button mat-icon-button type="button" aria-label="Siguiente página de eventos" matTooltip="Siguiente página de eventos" (click)="masEventos()" [disabled]="busy()"><mat-icon aria-hidden="true">navigate_next</mat-icon></button>}
      @if (evento()!==null && !loading() && consultaConfirmada()){
        @if (seleccionado();as e) {
          <p class="origen">Partida #{{e.partidaId}} · {{e.loteId===null?'Sin lote':'Lote #'+e.loteId}} · Recepción {{e.numeroRecepcion}} · Detalle #{{e.recepcionDetalleId}} · Evento #{{e.eventoId}} @if(e.transferenciaId){ · Transferencia #{{e.transferenciaId}} · Kardex #{{e.movimientoId}} } · {{e.fechaEventoUtc|fechaRegional:'yyyy-MM-dd'}}</p>
        }
        @if (puedeAnexar()){
          <form class="form" (ngSubmit)="anexar()">
            <div class="campo"><span class="campo-etiqueta">Tipo de evidencia</span>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-select name="tipo" aria-label="Tipo de evidencia" [(ngModel)]="tipo" [disabled]="busy()||!!reintento()">
                @for(t of tipos;track $index){@if($index>0){<mat-option [value]="$index">{{t}}</mat-option>}}
              </mat-select>
            </mat-form-field></div>
            <div class="campo"><span class="campo-etiqueta">Retención mínima (días)</span>
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <input matInput aria-label="Retención mínima (días)" type="number" name="dias" [(ngModel)]="dias" min="0" max="3650" step="1" [disabled]="busy()||!!reintento()">
              <mat-hint>0 = sin plazo mínimo; el retiro requiere autorización.</mat-hint>
            </mat-form-field></div>
            <div class="archivo"><span class="campo-etiqueta">Archivo JPG, PNG, WebP o PDF (hasta 10 MB)</span>
              <input #archivoInput class="archivo-nativo" type="file" tabindex="-1" accept=".jpg,.jpeg,.png,.webp,.pdf" aria-label="Archivo de evidencia" [disabled]="busy()" (change)="elegir($event)">
              <button mat-stroked-button type="button" [disabled]="busy()" (click)="archivoInput.click()" aria-label="Seleccionar archivo de evidencia"><mat-icon aria-hidden="true">attach_file</mat-icon>Seleccionar archivo</button>
              @if(!archivo()){<span class="estado-archivo">Sin archivo seleccionado</span>}
            </div>
            @if(archivo()){<p>Archivo seleccionado: {{archivo()!.size}} bytes.</p>}
            @if(reintento()){<p role="status">Reintento del mismo anexo; selecciona el archivo original.</p>}
            <div class="acciones">
              <button mat-icon-button type="submit" aria-label="Registrar evidencia" matTooltip="Registrar evidencia" [disabled]="!formValido()||busy()"><mat-icon aria-hidden="true">save</mat-icon></button>
              <button mat-icon-button type="button" aria-label="Descartar borrador de evidencia" matTooltip="Descartar borrador de evidencia" (click)="descartar()" [disabled]="busy()||!tieneBorrador()"><mat-icon aria-hidden="true">close</mat-icon></button>
            </div>
          </form>
        }
        @if(evidencias().length===0){<p role="status">No hay evidencias registradas para este evento.</p>}
        <div class="registros">
          @for(e of evidencias();track e.id){
            <article>
              <strong>{{tipos[e.tipo]}} · {{estados[e.estado]}}</strong>
              <p>Recepción {{e.numeroRecepcion}} · Evento #{{e.eventoId}} · Documento de origen #{{e.detalleOrigenId}}</p>
              <p>Fecha de evento {{e.fechaEventoUtc|fechaRegional:'yyyy-MM-dd'}} · Registro {{e.fechaRegistroUtc|fechaRegional:'yyyy-MM-dd'}} · Responsable #{{e.responsableUsuarioId}}</p>
              <p>Retención hasta {{e.retenerHastaUtc|fechaRegional:'yyyy-MM-dd'}} · {{e.bytes}} bytes</p>
              @if(e.retiradoUtc){<p>Retirado {{e.retiradoUtc|fechaRegional:'yyyy-MM-dd'}}; historial conservado.</p>}
              <div class="acciones">
                @if(e.estado===1){
                  @if(e.mime!=='application/pdf'){<button mat-icon-button type="button" [disabled]="busy()" aria-label="Ver fotografía privada" matTooltip="Ver fotografía privada" (click)="ver(e)"><mat-icon aria-hidden="true">visibility</mat-icon></button>}
                  <button mat-icon-button type="button" [disabled]="busy()" aria-label="Descargar evidencia" matTooltip="Descargar evidencia" (click)="descargar(e)"><mat-icon aria-hidden="true">download</mat-icon></button>
                }
                @if(e.estado===0&&puedeAnexar()){<button mat-icon-button type="button" [disabled]="busy()" aria-label="Reintentar carga de evidencia" matTooltip="Reintentar carga de evidencia" (click)="prepararReintento(e)"><mat-icon aria-hidden="true">refresh</mat-icon></button>}
                @if(retirable(e)){<button mat-icon-button type="button" [disabled]="busy()" [attr.aria-label]="e.estado===2?'Reintentar retiro':'Retirar evidencia'" [matTooltip]="e.estado===2?'Reintentar retiro':'Retirar evidencia'" (click)="retirar(e)"><mat-icon aria-hidden="true">{{e.estado===2?'refresh':'delete_outline'}}</mat-icon></button>}
              </div>
            </article>
          }
        </div>
        @if(preview()){
          <div class="preview"><button mat-icon-button type="button" aria-label="Cerrar fotografía" matTooltip="Cerrar fotografía" (click)="cerrarPreview()"><mat-icon aria-hidden="true">close</mat-icon></button><img [src]="preview()" alt="Fotografía privada de evidencia"></div>
        }
      }
    }
  </section>`,
  styles:[`:host{display:block;min-width:0}.expediente{border:1px solid var(--color-border);border-radius:12px;padding:12px;margin-top:8px;min-width:0;overflow-wrap:anywhere}h4{margin:0}p{font-size:.875rem;margin:8px 0}.feedback,.origen{border:1px solid var(--color-border);padding:10px;border-radius:8px}.form{display:grid;gap:12px;min-width:0}.campo,.archivo{display:grid;gap:6px;min-width:0}.campo-etiqueta{display:block;font-size:.875rem;font-weight:600;line-height:1.3;overflow-wrap:anywhere;margin:0}.archivo{font-size:.875rem;position:relative}.archivo-nativo{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}.archivo button{width:100%;white-space:normal;height:auto;min-height:44px;line-height:1.25;padding:6px}.estado-archivo{font-size:.8rem;line-height:1.3}.campo mat-hint{line-height:1.4;overflow-wrap:anywhere}.registros{display:grid;gap:8px}.registros article{border:1px solid var(--color-border);padding:10px;border-radius:8px;min-width:0}.registros article p{margin:5px 0;font-size:.8rem}.acciones{display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-end}.preview img{max-width:100%;height:auto;display:block;object-fit:contain}.preview{padding:8px}mat-form-field{width:100%;min-width:0}`]
})
export class SerieExpedienteComponent implements OnInit,OnDestroy {
  readonly varianteId=input.required<number>();readonly serieId=input.required<number>();
  private readonly tenant=inject(TenantContextService);private readonly permisos=inject(PermisosRuntimeService);
  private readonly api=inject(SerieExpedienteService);private readonly destroy=inject(DestroyRef);private readonly alerts=inject(AppAlertService);
  private readonly contexto=this.tenant.contextoVerificado();private readonly ventasInicial=this.permisos.puede("Ventas","Ver");private gen=0;
  readonly serieVisible=signal('');readonly estadoSerie=signal(0);
  readonly estadoSerieTexto=['','Disponible','Reservada','En tránsito','Vendida','Baja','Devuelta al proveedor','En cuarentena'];
  readonly eventos=signal<EventoSerie[]>([]);readonly evidencias=signal<EvidenciaSerie[]>([]);
  readonly evento=signal<number|null>(null);readonly siguiente=signal<number|null>(null);
  readonly consultaConfirmada=signal(false);readonly loading=signal(false);readonly ocupado=signal(false);readonly error=signal('');readonly mensaje=signal('');
  readonly archivo=signal<File|null>(null);readonly reintento=signal<string|null>(null);readonly preview=signal<string|null>(null);
  private readonly anexo=signal(false);private readonly retiroPermitido=signal(false);private desde=0;
  tipo:number|null=null;dias:number|null=null;readonly tipos=tiposEvidencia;readonly etapas=etapasEvidencia;
  readonly estados=['Carga pendiente','Disponible','Retiro pendiente','Retirado'];
  readonly puedeVer=computed(()=>!this.destroy.destroyed&&!!this.contexto&&this.contexto===this.tenant.contextoVerificado()&&
    this.permisos.puede('MovimientosInventario','Ver')&&this.permisos.puede('Compras','Ver'));
  readonly puedeAnexar=computed(()=>this.puedeVer()&&this.anexo()&&this.permisos.puede('MovimientosInventario','Crear'));
  readonly puedeRetirar=computed(()=>this.puedeVer()&&this.retiroPermitido()&&this.permisos.puede('MovimientosInventario','Anular'));
  readonly busy=computed(()=>this.loading()||this.ocupado());
  readonly seleccionado=computed(()=>this.eventos().find(e=>e.eventoId===this.evento())??null);
  constructor(){effect(()=>{const autorizado=this.puedeVer(),ventas=this.permisos.puede("Ventas","Ver");
    if(!autorizado||ventas!==this.ventasInicial)untracked(()=>this.invalidar());
    else if(!this.puedeAnexar())untracked(()=>this.limpiarBorrador());
  });}
  ngOnInit(){void this.cargar(0,null);}
  ngOnDestroy(){this.invalidar();}
  tieneBorrador(){return !!this.archivo()||this.tipo!==null||this.dias!==null||!!this.reintento();}
  formularioValido(){return this.formValido();}
  formValido(){return this.puedeAnexar()&&this.evento()!==null&&!!this.archivo()&&
    this.tipo!==null&&Number.isInteger(this.tipo)&&this.tipo>=1&&this.tipo<=6&&this.dias!==null&&Number.isInteger(this.dias)&&this.dias>=0&&this.dias<=3650;}
  private vigente(g:number,v:number,l:number){return this.puedeVer()&&g===this.gen&&v===this.varianteId()&&l===this.serieId();}
  private invalidar(){this.gen++;this.consultaConfirmada.set(false);this.loading.set(false);this.ocupado.set(false);this.serieVisible.set('');this.estadoSerie.set(0);this.eventos.set([]);this.evidencias.set([]);this.evento.set(null);this.siguiente.set(null);this.anexo.set(false);this.retiroPermitido.set(false);this.limpiarBorrador();this.cerrarPreview();this.error.set('');this.mensaje.set('');}
  private limpiarBorrador(){this.archivo.set(null);this.reintento.set(null);this.tipo=null;this.dias=null;}
  cerrarPreview(){const url=this.preview();if(url)URL.revokeObjectURL(url);this.preview.set(null);}
  async confirmarDescarte():Promise<boolean>{
    if(this.busy())return false;
    if(!this.tieneBorrador()||!this.puedeVer())return true;
    const g=this.gen, v=this.varianteId(),l=this.serieId();
    this.ocupado.set(true);
    try{const ok=await this.alerts.confirmar({titulo:'Descartar borrador de evidencia',mensaje:'Se descartan sólo los cambios sin enviar. Las cargas pendientes siguen en el historial.',tipo:'confirm',confirmarTexto:'Descartar borrador'});
      return ok===true&&this.vigente(g,v,l);}
    finally{this.ocupado.set(false);}
  }
  async descartar(){if(await this.confirmarDescarte())this.limpiarBorrador();}
  async recargar(){if(await this.confirmarDescarte()){this.limpiarBorrador();await this.cargar(this.desde,this.evento());}}
  async seleccionarEvento(id:number){if(!this.eventos().some(e=>e.eventoId===id)||!await this.confirmarDescarte())return;this.limpiarBorrador();await this.cargar(this.desde,id);}
  async masEventos(){const n=this.siguiente();if(n===null||!await this.confirmarDescarte())return;this.limpiarBorrador();await this.cargar(n,null);}
  private async cargar(desde:number,evento:number|null) {
    const v=this.varianteId(),l=this.serieId(),empresa=this.contexto?.empresaId,g=++this.gen;
    this.serieVisible.set('');this.estadoSerie.set(0);this.eventos.set([]);this.evidencias.set([]);this.siguiente.set(null);this.consultaConfirmada.set(false);this.evento.set(evento);this.anexo.set(false);this.retiroPermitido.set(false);this.cerrarPreview();this.error.set('');
    if(!empresa||!this.vigente(g,v,l)||![v,l].every(expedienteIdValido))return;
    this.loading.set(true);
    try{
      const r=await firstValueFrom(this.api.consultar(empresa,v,l,desde,evento).pipe(takeUntilDestroyed(this.destroy)));
      if(!this.vigente(g,v,l))return;
      if(!r?.success||!expedienteValido(r.data,empresa,v,l,evento))throw new Error();
      this.desde=desde;this.serieVisible.set(r.data.serieVisible);this.estadoSerie.set(r.data.estado);this.eventos.set(r.data.eventos);this.evidencias.set(r.data.evidencias);this.siguiente.set(r.data.siguienteDesdeEvento);
      this.anexo.set(r.data.puedeAnexar);this.retiroPermitido.set(r.data.puedeRetirar);this.consultaConfirmada.set(true);
    }catch{if(this.vigente(g,v,l))this.error.set('No se pudo consultar el expediente. Revisa el acceso y reintenta.');}
    finally{if(g===this.gen)this.loading.set(false);}
  }
  elegir(e:Event){const i=e.target as HTMLInputElement,f=i.files?.[0];i.value='';if(!f||!this.puedeAnexar()||this.busy())return;
    if(!archivoEvidenciaValido(f)){this.error.set('Formato o tamaño de archivo no permitido.');return;}
    this.archivo.set(f);this.error.set('');
  }
  async prepararReintento(e:EvidenciaSerie){if(!this.puedeAnexar()||e.estado!==0||!await this.confirmarDescarte())return;
    this.limpiarBorrador();this.reintento.set(e.id);this.tipo=e.tipo;this.dias=e.retencionDias;
  }
  async anexar(){
    const v=this.varianteId(),l=this.serieId(),empresa=this.contexto?.empresaId,g=this.gen,e=this.evento(),
      f=this.archivo(),tipo=this.tipo,dias=this.dias;
    if(!empresa||e===null||!f||tipo===null||dias===null||this.busy()||!this.formValido())return;
    this.ocupado.set(true);
    try{
      const ok=await this.alerts.confirmar({titulo:'Registrar evidencia privada',mensaje:'Se conservará el evento, responsable, fecha y plazo de retención. No cambia el inventario.',tipo:'confirm',confirmarTexto:'Confirmar evidencia'});
      if(ok!==true||!this.vigente(g,v,l)||!this.puedeAnexar()||this.evento()!==e||this.archivo()!==f||this.tipo!==tipo||this.dias!==dias)return;
      const id=this.reintento()??crypto.randomUUID().replace(/-/g,'');this.reintento.set(id);
      const r=await firstValueFrom(this.api.anexar(empresa,v,l,e,id,tipo,dias,f).pipe(takeUntilDestroyed(this.destroy)));
      if(!this.vigente(g,v,l))return;
      if(!r?.success||r.data.id!==id||r.data.eventoId!==e||r.data.estado!==1)throw new Error();
      this.limpiarBorrador();this.mensaje.set('Evidencia registrada.');await this.cargar(this.desde,e);
    }catch{if(this.vigente(g,v,l))this.error.set('No se confirmó el registro. Reintenta el mismo archivo o consulta el historial antes de repetirlo.');}
    finally{this.ocupado.set(false);}
  }
  retirable(e:EvidenciaSerie){return this.puedeRetirar()&&(e.estado===0||e.estado===2||e.estado===1&&Date.parse(e.retenerHastaUtc)<=Date.now());}
  async retirar(e:EvidenciaSerie){
    const empresa=this.contexto?.empresaId,v=this.varianteId(),l=this.serieId(),g=this.gen,ev=this.evento();
    if(!empresa||ev===null||ev!==e.eventoId||this.busy()||!this.retirable(e))return;
    this.ocupado.set(true);
    try{
      const ok=await this.alerts.confirmar({titulo:'Retirar evidencia privada',mensaje:'Se retirará el archivo respetando la retención. El historial documental se conserva.',tipo:'confirm',confirmarTexto:'Confirmar retiro'});
      if(ok!==true||!this.vigente(g,v,l)||!this.retirable(e)||this.evento()!==ev)return;
      const r=await firstValueFrom(this.api.retirar(empresa,v,l,ev,e.id).pipe(takeUntilDestroyed(this.destroy)));
      if(!this.vigente(g,v,l))return;
      if(!r?.success||r.data.id!==e.id||r.data.estado!==3)throw new Error();
      this.cerrarPreview();if(this.reintento()===e.id)this.limpiarBorrador();this.mensaje.set('Retiro registrado; historial conservado.');await this.cargar(this.desde,ev);
    }catch{if(this.vigente(g,v,l))this.error.set('El retiro no se confirmó. Consulta el estado y reintenta.');}
    finally{this.ocupado.set(false);}
  }
  async ver(e:EvidenciaSerie){if(e.mime==='application/pdf')return;await this.leer(e,true);}
  async descargar(e:EvidenciaSerie){await this.leer(e,false);}
  private async leer(e:EvidenciaSerie,ver:boolean){
    const empresa=this.contexto?.empresaId,v=this.varianteId(),l=this.serieId(),g=this.gen,ev=this.evento();
    if(!empresa||ev===null||ev!==e.eventoId||this.busy()||!this.puedeVer()||e.estado!==1)return;
    this.ocupado.set(true);
    try{
      const b=await firstValueFrom(this.api.archivo(empresa,v,l,ev,e.id).pipe(takeUntilDestroyed(this.destroy)));
      if(!this.vigente(g,v,l)||this.evento()!==ev)return;
      if(b.type!==e.mime||b.size!==e.bytes)throw new Error();
      const url=URL.createObjectURL(b);
      if(ver){this.cerrarPreview();this.preview.set(url);}
      else{const ext:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
        const a=document.createElement('a');a.href=url;a.download='evidencia-serie-'+e.id+'.'+ext[e.mime];a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
    }catch{if(this.vigente(g,v,l))this.error.set('No se pudo verificar el archivo privado.');}
    finally{this.ocupado.set(false);}
  }
}
