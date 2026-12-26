import {FechaRegionalPipe, NumeroRegionalPipe} from "../../../shared/localizacion/formato-regional.pipes";
import { AperturaRutaInstitucionalDirective } from '../../../shared/modal-institucional/apertura-ruta-institucional.directive';
import { descartarRutaInstitucional } from '../../../shared/modal-institucional/descarte-ruta-institucional';
import { AppAlertService } from '../../../shared/alerts/app-alert.service';
import { NotaCreditoSolicitud } from './nota-credito-solicitud';
import { TenantContextService } from '../../../core/auth/tenant-context.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, OnInit, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, catchError, map, of, startWith, switchMap } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { PermisosRuntimeService } from '../../../core/auth/permisos-runtime.service';
import { NotaCreditoClienteService } from './nota-credito-cliente.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { CreateNotaCreditoCliente, NotaCreditoCliente } from './nota-credito-cliente.model';

function idValido(id: unknown): id is number {
  return typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= 2_147_483_647;
}

function montoValido(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 &&
    Number.isSafeInteger(Math.round(value * 10_000)) && /^\d+(?:\.\d{1,4})?$/.test(String(value));
}

const PANEL_STYLES = `
  :host{display:block}.page{max-width:980px;margin:0 auto;padding:24px}.hero{display:flex;gap:16px;align-items:flex-start;justify-content:space-between;margin-bottom:20px}.hero h1{margin:0 0 6px}.muted{color:var(--text-secondary,#667085)}.card{background:var(--surface,#fff);border:1px solid rgba(127,127,127,.22);border-radius:16px;padding:20px;box-shadow:0 10px 30px rgba(15,23,42,.06)}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.field{display:flex;flex-direction:column;gap:6px}.field.full{grid-column:1/-1}label{font-weight:600}input,textarea{border:1px solid rgba(127,127,127,.35);border-radius:10px;padding:11px 12px;font:inherit;background:transparent;color:inherit}textarea{min-height:96px;resize:vertical}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}.btn{display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:10px;padding:10px 14px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}.btn.primary{background:#2563eb;color:#fff}.btn.secondary{background:rgba(127,127,127,.12);color:inherit}.btn:disabled{opacity:.55;cursor:not-allowed}.alert{margin-top:14px;padding:12px 14px;border-radius:10px;background:#fff1f2;color:#9f1239}.facts{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.fact{padding:12px;border-radius:10px;background:rgba(127,127,127,.08)}.fact strong{display:block;font-size:.82rem;color:var(--text-secondary,#667085);margin-bottom:4px}@media(max-width:720px){.page{padding:16px}.hero{flex-direction:column}.grid,.facts{grid-template-columns:1fr}.field.full{grid-column:auto}}
`;

@Component({
  selector: 'app-notas-credito-cliente-home',
  standalone: true,
  imports: [FormsModule, AperturaRutaInstitucionalDirective],
  template: `
    <section class="page">
      <div class="hero">
        <div>
          <h1>Notas de crédito de cliente</h1>
          <p class="muted">Consulta una nota existente por su identificador o registra una nueva contra una factura autorizada.</p>
        </div>
        @if (permisos.puede('Ventas','Crear')) {
          <button type="button" class="btn primary" appAperturaRutaInstitucional="/notas-credito-cliente/nueva" moduloApertura="Ventas" accionApertura="Crear">Nueva nota</button>
        }
      </div>
      <div class="card">
        <form (ngSubmit)="consultar()" class="grid">
          <div class="field full">
            <label for="nota-id">Identificador de la nota</label>
            <input id="nota-id" name="notaId" type="number" min="1" max="2147483647" step="1" required [(ngModel)]="notaId" autocomplete="off">
          </div>
          <div class="actions field full">
            <button class="btn primary" type="submit" [disabled]="!consultaValida">Consultar</button>
          </div>
        </form>
      </div>
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotasCreditoClienteHomeComponent {
  notaId?: number;
  constructor(private readonly router: Router, public readonly permisos: PermisosRuntimeService) {}
  get consultaValida(): boolean { return idValido(this.notaId); }
  consultar(): void {
    if (idValido(this.notaId)) void this.router.navigate(['/notas-credito-cliente', this.notaId]);
  }
}

@Component({
  selector: 'app-nota-credito-cliente-detail',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, FormsModule, RouterLink],
  template: `
    @if(!contextoVigente()){<p role="alert">La empresa cambió. Vuelve a abrir el documento.</p>}@else{
    <section class="page">
      <div class="hero">
        <div><h1>Detalle de nota de crédito</h1><p class="muted">Información registrada en la nota.</p></div>
        <a class="btn secondary" routerLink="/notas-credito-cliente">Volver</a>
      </div>
      @if (cargando) { <div class="card" role="status">Cargando nota…</div> }
      @if (error) { <div class="alert" role="alert">{{ error }} @if (reintentable) { <button class="btn secondary" type="button" (click)="reintentar()">Reintentar consulta</button> }</div> }
      @if (solicitudPendiente) { <p class="alert" role="status">Hay una aplicación pendiente de conciliación. Vuelve a utilizar la misma factura e importe; no registres una segunda aplicación.</p> }
      @if (nota; as n) {
        <article class="card facts" aria-label="Detalle de la nota de crédito">
          <div class="fact"><strong>ID</strong>{{ n.id }}</div>
          <div class="fact"><strong>Factura</strong>{{ n.facturaId }}</div>
          <div class="fact"><strong>Venta</strong>{{ n.ventaId }}</div>
          <div class="fact"><strong>Moneda</strong>{{ n.moneda }}</div>
          <div class="fact"><strong>Monto crédito</strong>{{ n.montoCredito | numeroRegional:'1.2-4' }}</div>
          <div class="fact"><strong>Creada</strong>{{ n.fechaCreacion | fechaRegional:'medium' }}</div>
          <div class="fact full"><strong>Motivo</strong>{{ n.motivo }}</div>
          @if (n.observaciones) { <div class="fact full"><strong>Observaciones</strong>{{ n.observaciones }}</div> }
          @if (n.creadoPorNombreUsuario) { <div class="fact full"><strong>Creada por</strong>{{ n.creadoPorNombreUsuario }}</div> }
        </article>
        @if (n.estado) {
          <section class="card" aria-label="Saldo y operaciones de la nota">
            <h2>Emisión interna y saldo</h2>
            <p>Una nota de crédito no registra un cobro ni devuelve dinero.</p>
            <dl class="facts">
              <div class="fact"><dt>Estado</dt><dd data-testid="estado-nota">{{ n.estado }}</dd></div>
              <div class="fact"><dt>Emitido</dt><dd>{{ n.importeEmitido == null ? 'Sin emitir' : (n.importeEmitido | numeroRegional:'1.2-2') }}</dd></div>
              <div class="fact"><dt>Aplicado</dt><dd>{{ (n.importeAplicado ?? 0) | numeroRegional:'1.2-2' }}</dd></div>
              <div class="fact"><dt>Saldo a favor</dt><dd data-testid="saldo-nota">{{ (n.saldoAFavor ?? 0) | numeroRegional:'1.2-2' }}</dd></div>
            </dl>
            @if (n.devolucionClienteId) {
              <a [routerLink]="['/devoluciones-clientes', n.devolucionClienteId]">Ver devolución vinculada</a>
            }
            @if (resultado) { <p role="status">{{ resultado }}</p> }
            @if (errorOperacion) { <p class="alert" role="alert">{{ errorOperacion }}</p> }
            @if (repetirOperacion) {
              <button class="btn secondary" type="button" [disabled]="guardandoOperacion" (click)="reintentarOperacion()">Reintentar esta operación</button>
            }
            @if (n.estado === 'Borrador' && permisos.puede('Ventas','Confirmar')) {
              <div class="field">
                <label for="retorno-nota">Devolución confirmada (opcional)</label>
                <input id="retorno-nota" type="number" min="1" step="1" [(ngModel)]="devolucionId" [disabled]="ocupada">
              </div>
              <div class="actions">
                <button type="button" class="btn primary" (click)="emitir()" [disabled]="ocupada || solicitudPendiente || (devolucionId != null && !esId(devolucionId))" data-testid="emitir-nota">Emitir nota interna</button>
              </div>
            }
            @if (n.estado === 'Emitida' && permisos.puede('Facturacion','Aplicar') && (n.saldoAFavor ?? 0) > 0) {
              <div class="grid">
                <div class="field">
                  <label for="factura-credito-destino">Factura a la que se aplica</label>
                  <input id="factura-credito-destino" type="number" min="1" step="1" [(ngModel)]="facturaDestino" [disabled]="ocupada">
                </div>
                <div class="field">
                  <label for="importe-credito-destino">Importe a aplicar</label>
                  <input id="importe-credito-destino" type="number" min="0.01" step="0.01" [(ngModel)]="importeDestino" [disabled]="ocupada">
                </div>
              </div>
              <div class="actions">
                <button type="button" class="btn primary" [disabled]="ocupada || !aplicacionValida" (click)="aplicar()" data-testid="aplicar-nota">Aplicar a la factura</button>
              </div>
            }
            @if ((n.aplicaciones?.length ?? 0) > 0) {
              <h3>Aplicaciones</h3>
              <ul>
                @for (a of n.aplicaciones ?? []; track a.id) {
                  <li>Factura #{{ a.facturaId }} · {{ n.moneda }} {{ a.importe | numeroRegional:'1.2-2' }} · {{ a.revertidaUtc ? 'Revertida' : 'Vigente' }}
                    @if (a.motivoReversion) { <span> · {{ a.motivoReversion }}</span> }
                    @if (!a.revertidaUtc && n.estado === 'Emitida' && permisos.puede('Facturacion','Anular')) {
                      <div class="field">
                        <label [for]="'motivo-reversion-' + a.id">Motivo para revertir aplicación {{ a.id }}</label>
                        <input [id]="'motivo-reversion-' + a.id" maxlength="500" [(ngModel)]="motivosReversion[a.id]" [disabled]="ocupada">
                      </div>
                      <button type="button" class="btn secondary" [disabled]="ocupada || solicitudPendiente || !motivosReversion[a.id]?.trim()" (click)="revertir(a.id)">Revertir aplicación</button>
                    }
                  </li>
                }
              </ul>
            }
            @if (n.estado === 'Emitida' && permisos.puede('Ventas','Anular') && (n.importeAplicado ?? 0) === 0) {
              <div class="field">
                <label for="motivo-anula-nota">Motivo de anulación</label>
                <input id="motivo-anula-nota" maxlength="500" [(ngModel)]="motivoAnulacion" [disabled]="ocupada">
              </div>
              <button type="button" class="btn secondary" [disabled]="ocupada || solicitudPendiente || !motivoAnulacion.trim()" (click)="anular()" data-testid="anular-nota">Anular nota</button>
            }
          </section>
        }
      }
    </section>}
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotaCreditoClienteDetailComponent implements OnInit {
  nota?: NotaCreditoCliente;
  cargando = true;
  error = '';
  reintentable = false;
  private readonly destroyRef = inject(DestroyRef);
  private readonly alerts = inject(AppAlertService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private epoch = 0;
  solicitudPendiente = false;
  contextoVigente():boolean {
    return !this.destroyRef.destroyed && this.contextoInicial !== null && this.contextoInicial === this.tenant.contextoVerificado();
  }
  private async autorizar(nota:NotaCreditoCliente,titulo:string,mensaje:string,accion:string,vigente:()=>boolean):Promise<boolean>{
    if(this.ocupada||!this.contextoVigente()||this.nota!==nota||!vigente())return false;
    const version=this.epoch;
    this.guardandoOperacion=true;
    let aceptada=false;
    try{aceptada=await this.alerts.confirmar({titulo,mensaje,tipo:'advertencia',confirmarTexto:accion,cancelarTexto:'Volver'})===true;}
    catch{aceptada=false;}
    if(this.epoch!==version||this.destroyRef.destroyed)return false;
    this.guardandoOperacion=false;
    return aceptada&&this.contextoVigente()&&this.nota===nota&&vigente();
  }
  private readonly recargar = new Subject<void>();
  readonly permisos = inject(PermisosRuntimeService);
  readonly esId = idValido;
  devolucionId?: number | null;
  facturaDestino?: number | null;
  importeDestino?: number | null;
  motivoAnulacion = '';
  motivosReversion: Record<number, string> = {};
  guardandoOperacion = false;
  errorOperacion = '';
  resultado = '';
  repetirOperacion?: () => void;
  get ocupada(): boolean { return this.guardandoOperacion || !!this.repetirOperacion; }
  get aplicacionValida(): boolean {
    return idValido(this.facturaDestino) && montoValido(this.importeDestino) &&
      /^\d+(?:\.\d{1,2})?$/.test(String(this.importeDestino)) && this.importeDestino <= (this.nota?.saldoAFavor ?? 0);
  }
  constructor(private readonly route: ActivatedRoute, private readonly service: NotaCreditoClienteService) {}
  ngOnInit(): void {
    this.route.paramMap.pipe(
      switchMap(params => {
        this.epoch++;
        this.solicitudPendiente = false;
        this.guardandoOperacion = false;
        this.errorOperacion = '';
        this.resultado = '';
        this.repetirOperacion = undefined;
        this.devolucionId = this.facturaDestino = this.importeDestino = undefined;
        this.motivosReversion = {};
        this.motivoAnulacion = '';
        const valor = params.get('id') ?? '';
        const id = /^[0-9]+$/.test(valor) ? Number(valor) : NaN;
        if (!this.contextoVigente() || !idValido(id)) return of({ cargando: false, error: 'Identificador de nota inválido.', reintento: false });
        return this.recargar.pipe(startWith(undefined), switchMap(() => this.service.getById(id).pipe(
          map(r => r?.success === true && r.data?.id === id && idValido(r.data.facturaId) && idValido(r.data.ventaId)
            ? { cargando: false, nota: r.data, error: '', reintento: false }
            : { cargando: false, error: 'No fue posible verificar la nota de crédito.', reintento: true }),
          catchError((e: unknown) => {
            const status = e instanceof HttpErrorResponse ? e.status : 0;
            if (status === 404) return of({ cargando: false, error: 'Nota de crédito no encontrada.', reintento: false });
            if (status === 401 || status === 403) return of({ cargando: false, error: 'No tienes acceso a esta nota de crédito.', reintento: false });
            return of({ cargando: false, error: 'No fue posible cargar la nota de crédito.', reintento: true });
          }),
          startWith({ cargando: true, error: '', reintento: false })
        )));
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(estado => {
      this.nota = this.contextoVigente() && 'nota' in estado ? estado.nota as NotaCreditoCliente : undefined;
      if (this.nota && !this.facturaDestino) this.facturaDestino = this.nota.facturaId;
      if(this.nota)this.conciliarSolicitud(this.nota);
      this.cargando = estado.cargando;
      this.error = estado.error;
      this.reintentable = estado.reintento;
    });
  }
  private conciliarSolicitud(nota:NotaCreditoCliente):void{
    if(!this.contextoInicial||!this.contextoVigente())return;
    try{
      const pendiente=NotaCreditoSolicitud.leer(this.contextoInicial,nota.id);
      this.solicitudPendiente=!!pendiente;
      const aplicada=pendiente?nota.aplicaciones?.find(a=>a.claveOperacion===pendiente.clave):undefined;
      if(pendiente&&aplicada){
        // Identidad exacta emitida por el servidor para el mismo actor y empresa.
        NotaCreditoSolicitud.cerrar(this.contextoInicial,nota.id,pendiente.clave);
        this.solicitudPendiente=false;
        this.resultado=aplicada.revertidaUtc?'Solicitud conciliada: la aplicación anterior ya fue revertida.':'Solicitud conciliada: la aplicación anterior ya estaba registrada.';
      }
    }catch{this.solicitudPendiente=true;this.errorOperacion='No es posible verificar la solicitud pendiente. No reenvíes otra operación.';}
  }
  reintentar(): void { if (this.reintentable) this.recargar.next(); }
  async emitir():Promise<void>{
    const nota=this.nota,id=nota?.id,devolucion=this.devolucionId??null;
    const permitido=()=>this.permisos.puede('Ventas','Confirmar');
    if(this.solicitudPendiente||!nota||!idValido(id)||nota.estado!=='Borrador'||!permitido()||(devolucion!==null&&!idValido(devolucion)))return;
    if(!await this.autorizar(nota,'Emitir nota de crédito de cliente','Se emitirá esta nota de crédito.','Emitir',()=>permitido()&&this.nota?.estado==='Borrador'&&(this.devolucionId??null)===devolucion))return;
    this.operar(id,()=>this.service.emitir(id,devolucion),'Nota emitida.',permitido);
  }
  async aplicar():Promise<void>{
    const nota=this.nota,id=nota?.id,factura=this.facturaDestino,importe=this.importeDestino;
    const permitido=()=>this.permisos.puede('Facturacion','Aplicar');
    if(!nota||!idValido(id)||!idValido(factura)||!montoValido(importe)||!this.aplicacionValida||nota.estado!=='Emitida'||!permitido()||this.ocupada)return;
    if(!await this.autorizar(nota,'Aplicar nota de crédito','Se aplicará el importe indicado a la factura seleccionada.','Aplicar',()=>permitido()&&this.nota?.estado==='Emitida'&&this.facturaDestino===factura&&this.importeDestino===importe&&this.aplicacionValida))return;
    if(!this.contextoInicial)return;
    this.guardandoOperacion=true;
    let clave:string;
    const version=this.epoch;
    try{
      const anterior=NotaCreditoSolicitud.leer(this.contextoInicial,id);
      const huella=await NotaCreditoSolicitud.huella(factura,importe);
      if(!this.contextoVigente()||this.epoch!==version||this.nota!==nota||!permitido()||this.facturaDestino!==factura||this.importeDestino!==importe||!this.aplicacionValida){if(this.epoch===version)this.guardandoOperacion=false;return;}
      if(anterior&&anterior.huella!==huella){this.errorOperacion='Existe una solicitud pendiente: usa exactamente la misma factura e importe.';this.guardandoOperacion=false;return;}
      clave=anterior?.clave??crypto.randomUUID();
      NotaCreditoSolicitud.guardar(this.contextoInicial,id,{clave,huella},anterior);
      this.solicitudPendiente=true;
    }catch{if(this.epoch===version){this.guardandoOperacion=false;this.errorOperacion='No fue posible conservar la identidad de la aplicación. No se envió.';}return;}
    this.guardandoOperacion=false;
    this.operar(id,()=>this.service.aplicar(id,factura,importe,clave),'Crédito aplicado a la factura.',permitido,clave);

  }
  async revertir(aplicacionId:number):Promise<void>{
    const nota=this.nota,id=nota?.id,motivo=this.motivosReversion[aplicacionId]?.trim()??'';
    const permitido=()=>this.permisos.puede('Facturacion','Anular');
    if(this.solicitudPendiente||!nota||!idValido(id)||!idValido(aplicacionId)||!motivo||motivo.length>500||!permitido()||nota.estado!=='Emitida')return;
    if(!await this.autorizar(nota,'Revertir aplicación de crédito','Se revertirá la aplicación seleccionada con el motivo indicado.','Revertir',()=>permitido()&&this.nota?.estado==='Emitida'&&this.motivosReversion[aplicacionId]?.trim()===motivo))return;
    this.operar(id,()=>this.service.revertir(id,aplicacionId,motivo),'Aplicación revertida.',permitido);
  }
  async anular():Promise<void>{
    const nota=this.nota,id=nota?.id,motivo=this.motivoAnulacion.trim();
    const permitido=()=>this.permisos.puede('Ventas','Anular');
    if(this.solicitudPendiente||!nota||!idValido(id)||!motivo||motivo.length>500||nota.estado!=='Emitida'||(nota.importeAplicado??0)!==0||!permitido())return;
    if(!await this.autorizar(nota,'Anular nota de crédito de cliente','Se solicitará la anulación con el motivo indicado.','Anular',()=>permitido()&&this.nota?.estado==='Emitida'&&(this.nota?.importeAplicado??0)===0&&this.motivoAnulacion.trim()===motivo))return;
    this.operar(id,()=>this.service.anular(id,motivo),'Nota anulada.',permitido);
  }
  async reintentarOperacion():Promise<void>{
    if(this.guardandoOperacion||!this.repetirOperacion||!this.contextoVigente())return;
    const repeticion=this.repetirOperacion,nota=this.nota,version=this.epoch;
    if(!nota)return;
    this.guardandoOperacion=true;
    let aceptada=false;
    try{aceptada=await this.alerts.confirmar({titulo:'Reintentar operación de crédito',mensaje:'Se reenviará exactamente la misma solicitud anterior, no los datos editados.',tipo:'advertencia',confirmarTexto:'Reintentar',cancelarTexto:'Volver'})===true;}
    catch{aceptada=false;}
    if(this.destroyRef.destroyed||this.epoch!==version)return;
    this.guardandoOperacion=false;
    if(!aceptada||!this.contextoVigente()||this.nota!==nota||this.repetirOperacion!==repeticion)return;
    this.repetirOperacion=undefined;repeticion();
  }
  private operar(id:number,run:()=>Observable<ApiResponse<NotaCreditoCliente>>,mensaje:string,permiso:()=>boolean,clave?:string):void {
    if(!this.contextoVigente()||!permiso()||this.nota?.id!==id)return;
    const version=this.epoch;
    if (this.ocupada) return;
    this.guardandoOperacion = true;
    this.resultado = ''; this.errorOperacion = '';
    const mismaNota = () => this.contextoVigente() && this.epoch===version && this.nota?.id === id;
    const incertidumbre = () => {
      if (!mismaNota()) return;
      this.guardandoOperacion = false;
      this.errorOperacion = 'No se pudo confirmar el resultado. Podés reintentar exactamente la misma operación.';
      this.repetirOperacion = () => {if(permiso()&&mismaNota())this.operar(id,run,mensaje,permiso,clave);else{this.errorOperacion='El permiso o contexto dejó de estar vigente.';}};
    };
    let recibida = false;
    run().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: respuesta => {
        recibida = true;
        if (!mismaNota()) return;
        if (!respuesta?.success || respuesta.data?.id !== id || (clave&&!respuesta.data.aplicaciones?.some(a=>a.claveOperacion===clave))) { incertidumbre(); return; }
        if(clave){this.conciliarSolicitud(respuesta.data);if(this.solicitudPendiente){incertidumbre();return;}}
        this.guardandoOperacion = false;
        this.repetirOperacion = undefined;
        this.nota = respuesta.data;
        this.resultado = clave&&respuesta.data.aplicaciones?.some(a=>a.claveOperacion===clave&&!!a.revertidaUtc)
          ? 'Solicitud conciliada: la aplicación anterior ya fue revertida.' : mensaje;
      },
      error: (e: unknown) => {
        recibida = true;
        if (!mismaNota()) return;
        if (e instanceof HttpErrorResponse && [400, 401, 403, 404, 409, 422].includes(e.status)) {
          this.guardandoOperacion = false;
          // Un rechazo definitivo no acredita inexistencia de una solicitud anterior.
          // La lectura/reintento con la misma clave sigue siendo exigible.
          this.errorOperacion = e.status === 403 ? 'No tenés permiso para esta operación.' :
            'No se pudo realizar la operación. Revisá el estado, la factura y los montos.';
        } else incertidumbre();
      },
      complete: () => { if (!recibida) incertidumbre(); }
    });
  }
}

@Component({
  selector: 'app-nota-credito-cliente-form',
  standalone: true,
  imports: [FormsModule],
  template: `@if (!contextoVigente()) { <p role="alert">La empresa o los permisos cambiaron. Vuelve a abrir el formulario.</p> } @else {
    <section class="page">
      <div class="hero">
        <div>
          <h1>Nueva nota de crédito de cliente</h1>
          <p class="muted">Registra únicamente los campos autorizados por el API. La moneda y la venta se derivan de la factura origen.</p>
        </div>
        <button class="btn secondary" type="button" [disabled]="guardando || descarteEnCurso()" (click)="cancelar()">Cancelar</button>
      </div>
      <form class="card grid" (ngSubmit)="guardar()" #form="ngForm">
        <div class="field">
          <label for="factura-id">Factura</label>
          <input id="factura-id" name="facturaId" type="number" min="1" max="2147483647" step="1" required [(ngModel)]="dto.facturaId" [disabled]="guardando || incierto">
        </div>
        <div class="field">
          <label for="monto">Monto de crédito</label>
          <input id="monto" name="montoCredito" type="number" min="0.0001" step="0.0001" required [(ngModel)]="dto.montoCredito" [disabled]="guardando || incierto">
        </div>
        <div class="field full">
          <label for="motivo">Motivo</label>
          <input id="motivo" name="motivo" maxlength="500" required [(ngModel)]="dto.motivo" [disabled]="guardando || incierto">
        </div>
        <div class="field full">
          <label for="observaciones">Observaciones <span class="muted">(opcional)</span></label>
          <textarea id="observaciones" name="observaciones" maxlength="1000" [(ngModel)]="dto.observaciones" [disabled]="guardando || incierto"></textarea>
        </div>
        @if (error) { <div class="alert field full" role="alert">{{ error }}</div> }
        <div class="actions field full">
          <button class="btn primary" type="submit" [disabled]="guardando || descarteEnCurso() || incierto || form.invalid">{{ guardando ? 'Guardando…' : 'Crear nota' }}</button>
        </div>
      </form>
    </section>
  }`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [PANEL_STYLES]
})
export class NotaCreditoClienteFormComponent {
  readonly descarteEnCurso=signal(false);
  dto: CreateNotaCreditoCliente = { facturaId: 0, montoCredito: 0, motivo: '', observaciones: '' };
  guardando = false;
  incierto = false;
  error = '';
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant=inject(TenantContextService);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly alerts=inject(AppAlertService);
  private readonly contextoInicial=this.tenant.contextoVerificado();
  contextoVigente():boolean {
    return !this.destroyRef.destroyed&&!!this.contextoInicial&&this.contextoInicial===this.tenant.contextoVerificado()&&
      this.permisos.puede('Ventas','Crear');
  }
  constructor(private readonly service: NotaCreditoClienteService, private readonly router: Router) {}
  async cancelar():Promise<void> {
    if(this.guardando)return;
    await descartarRutaInstitucional(this.descarteEnCurso,()=>this.contextoVigente(),
      ()=>JSON.stringify([this.incierto,this.dto]),this.alerts,()=>this.router.navigate(['/notas-credito-cliente']));
  }
  async guardar():Promise<void> {
    if(!this.contextoVigente()||this.descarteEnCurso())return;
    if (this.guardando || this.incierto) return;
    const payload: CreateNotaCreditoCliente = {
      facturaId: this.dto.facturaId,
      montoCredito: this.dto.montoCredito,
      motivo: this.dto.motivo?.trim() ?? '',
      observaciones: this.dto.observaciones?.trim() || null
    };
    if (!idValido(payload.facturaId) || !montoValido(payload.montoCredito) ||
        !payload.motivo || payload.motivo.length > 500 || (payload.observaciones?.length ?? 0) > 1000) {
      this.error = 'Completa factura, motivo y monto válido de hasta cuatro decimales.';
      return;
    }
    const previo=JSON.stringify(this.dto);
    this.guardando = true;
    const confirmado=await this.alerts.confirmar({titulo:'Confirmar creación',
      mensaje:'¿Deseas guardar el borrador de nota de crédito de cliente?',
      detalle:'No se emitirá ni se aplicará el crédito al saldo de la cuenta en esta acción.',confirmarTexto:'Guardar'}).catch(()=>false);
    if(confirmado!==true||!this.contextoVigente()||this.incierto||previo!==JSON.stringify(this.dto)){this.guardando=false;return;}
    this.error = '';
    this.service.create(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: r => {
        if(!this.contextoVigente())return;
        if (r?.success === true && idValido(r.data?.id) && r.data.facturaId === payload.facturaId &&
            r.data.montoCredito === payload.montoCredito && idValido(r.data.ventaId)) {
          const id = r.data.id;
          void this.router.navigate(['/notas-credito-cliente', id]).then(
            ok => { if (!ok) this.mostrarGuardado(id); },
            () => this.mostrarGuardado(id)
          );
        } else this.bloquearReenvio();
      },
      error: (e: unknown) => {
        if(!this.contextoVigente())return;
        if (e instanceof HttpErrorResponse && [400, 401, 403, 404, 422].includes(e.status)) {
          this.guardando = false;
          this.error = 'No fue posible crear la nota de crédito. Revisa la factura y los datos ingresados.';
        } else this.bloquearReenvio();
      }
    });
  }
  private mostrarGuardado(id: number): void {
    this.guardando = false;
    this.incierto = true;
    this.error = 'Nota creada con ID ' + id + '. Consúltala con ese identificador.';
  }
  private bloquearReenvio(): void {
    this.guardando = false;
    this.incierto = true;
    this.error = 'No se pudo confirmar si la nota fue creada. Verifica el resultado antes de volver a enviarla.';
  }
}
