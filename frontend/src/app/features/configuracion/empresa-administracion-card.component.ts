import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { CommonModule } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, OnInit, Input, inject, signal, computed, effect, untracked, DestroyRef, ChangeDetectionStrategy, TemplateRef, ViewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { modalInstitucional } from '../../shared/modal-institucional/modal-institucional';
import { defaultIfEmpty, defer, finalize, take } from 'rxjs';
import { clasificarResultadoError, mensajeConfirmado, RechazoOperacion } from '../../shared/alerts/resultado-institucional';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../core/auth/auth.service';
import { environment } from '../../../environments/environment';
import { CapacidadesConfiguracionPlataforma } from '../../services/empresa-configuracion.service';
import { ApiResponse } from '../../core/models/api-response.model';

interface EmpresaRaiz {
  id: number;
  nombre: string;
  activa: boolean;
  razonSocial?:string|null; correoContacto?:string|null; rtn?:string|null; direccion?:string|null;
  fechaCreacion: string;
  fechaActualizacion: string;
}

type EstadoFiltro = 'todas' | 'activas' | 'inactivas';

@Component({
  selector: 'app-empresa-administracion-card',
  standalone: true,
  imports: [FechaRegionalPipe, DireccionSelectorComponent, DocumentoSelectorComponent, TelefonoReglaSelectorComponent,
    CommonModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MatTooltipModule,
    MatSlideToggleModule,
    MatDialogModule
  ],
  template: `
    <section class="card empresa-card" aria-labelledby="empresa-admin-title">
      <div class="header-row">
        <div>
          <h2 id="empresa-admin-title">Empresas</h2>
          <p class="hint">Paso 1: registra la identidad mínima de la empresa. Después, asigna plan, administrador y modalidades de acceso desde Empresas y módulos.</p>
        </div>
        @if (puedeCrear()) {
          <button mat-icon-button color="primary" type="button" (click)="nueva()" [disabled]="!directorioVerificado() || ocupada() || loading()" aria-label="Nueva empresa" matTooltip="Nueva empresa" title="Nueva empresa"><mat-icon aria-hidden="true">add_business</mat-icon></button>
        }
      </div>

      @if (puedeVer()) {
      <div class="toolbar">
        <mat-form-field appearance="outline" subscriptSizing="dynamic">
          <mat-label>Estado</mat-label>
          <mat-select [value]="estado()" (selectionChange)="cambiarEstado($event.value)" [disabled]="ocupada()">
            <mat-option value="todas">Todas</mat-option>
            <mat-option value="activas">Activas</mat-option>
            <mat-option value="inactivas">Inactivas</mat-option>
          </mat-select>
        </mat-form-field>
        <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading() || ocupada()" aria-label="Actualizar" matTooltip="Actualizar" title="Actualizar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </div>

      @if (error()) {
        <div class="state" role="status">
          <mat-icon>sync_problem</mat-icon>
          <span>Directorio pendiente de verificación.</span>
          <button mat-icon-button type="button" (click)="cargar()" [disabled]="ocupada()" aria-label="Reintentar" matTooltip="Reintentar" title="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      } @else if (loading()) {
        <div class="state" role="status" aria-live="polite"><mat-spinner diameter="32"></mat-spinner><span>Cargando empresas…</span></div>
      } @else if (empresas().length === 0) {
        <div class="state" role="status"><mat-icon>domain_disabled</mat-icon><span>No hay empresas para el filtro seleccionado.</span></div>
      } @else {
        <div class="app-table-shell" role="region" aria-label="Tabla de empresas" tabindex="0">
          <table class="app-data-table app-data-table--stacked" role="table">
            <thead role="rowgroup"><tr role="row"><th role="columnheader" scope="col">Nombre</th><th role="columnheader" scope="col">Estado</th><th role="columnheader" scope="col">Actualizada</th><th role="columnheader" scope="col" class="actions">Acciones</th></tr></thead>
            <tbody role="rowgroup">
              @for (empresa of empresas(); track empresa.id) {
                <tr role="row">
                  <td role="cell" data-label="Nombre"><strong>{{ empresa.nombre }}</strong></td>
                  <td role="cell" data-label="Estado"><mat-slide-toggle class="status-toggle" [checked]="empresa.activa" [disabled]="!directorioVerificado() || ocupada() || (empresa.activa ? !puedeDesactivar() : !puedeActivar())" (change)="cambiarEstadoSwitch(empresa,$event)" [aria-label]="empresa.activa ? 'Desactivar empresa' : 'Activar empresa'" [matTooltip]="empresa.activa ? 'Desactivar empresa' : 'Activar empresa'"></mat-slide-toggle></td>
                  <td role="cell" data-label="Actualizada">{{ empresa.fechaActualizacion | fechaRegional:'dd/MM/yyyy HH:mm' }}</td>
                  <td role="cell" data-label="Acciones" class="actions">
                    <button mat-icon-button type="button" (click)="ver(empresa.id)" [disabled]="ocupada()" aria-label="Ver empresa" matTooltip="Ver empresa"><mat-icon aria-hidden="true">visibility</mat-icon></button>
                    @if (puedeEditar()) {
                      <button mat-icon-button type="button" (click)="editar(empresa)" [disabled]="ocupada()" aria-label="Editar empresa" matTooltip="Editar empresa"><mat-icon aria-hidden="true">edit</mat-icon></button>
                    }
                    @if(puedeEliminar()){
                      <button mat-icon-button type="button" color="warn" (click)="eliminar(empresa)" [disabled]="empresa.activa||ocupada()" [attr.aria-label]="'Eliminar '+empresa.nombre" [title]="empresa.activa?'Desactive antes de eliminar':'Eliminar empresa'" [matTooltip]="empresa.activa?'Desactive antes de eliminar':'Eliminar empresa'"><mat-icon aria-hidden="true">delete_outline</mat-icon></button>
                    }


                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      }

      } @else {
        <p class="state" role="status">Se requiere autorización explícita de plataforma para consultar empresas.</p>
      }
    </section>
    <ng-template #detalleEmpresaModal>
      <div class="app-dialog-layout"><h2 mat-dialog-title>Detalle de empresa</h2>
        <mat-dialog-content class="app-dialog-layout__body">
          @if(detalle();as d){<div class="detail" role="region" aria-label="Detalle de empresa"><div><strong>{{d.nombre}}</strong><mat-slide-toggle class="status-toggle" [checked]="d.activa" [disabled]="true" [aria-label]="d.activa?'Activa':'Inactiva'" title="Estado de solo lectura"></mat-slide-toggle><span>Actualizada: {{d.fechaActualizacion | fechaRegional:'dd/MM/yyyy HH:mm'}}</span></div></div>}
        </mat-dialog-content><mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="cerrarDetalle()" aria-label="Cerrar" matTooltip="Cerrar" title="Cerrar"><mat-icon aria-hidden="true">close</mat-icon></button></mat-dialog-actions>
      </div>
    </ng-template>
    <ng-template #editorEmpresaModal>
      <form [formGroup]="form" (ngSubmit)="guardar()" class="app-dialog-layout editor" aria-label="Formulario de empresa">
        <h2 mat-dialog-title>{{ editingId() ? 'Editar empresa' : 'Nueva empresa' }}</h2>
        <mat-dialog-content class="app-dialog-layout__body">
          <mat-form-field appearance="outline">
            <mat-label>Nombre comercial</mat-label>
            <input matInput formControlName="nombre" maxlength="200" autocomplete="organization" />
            <mat-hint align="end">{{ form.controls.nombre.value?.length || 0 }}/200</mat-hint>
            @if (form.controls.nombre.hasError('required')) { <mat-error>El nombre es obligatorio.</mat-error> }
            @if (form.controls.nombre.hasError('whitespace')) { <mat-error>El nombre no puede contener solo espacios.</mat-error> }
          </mat-form-field>
          @if(!editingId()){
            <p class="hint">Datos básicos de alta. La empresa puede completar y actualizar su propia identidad desde Configuración.</p>
            <mat-form-field appearance="outline"><mat-label>Razón social (si aplica)</mat-label><input matInput formControlName="razonSocial" maxlength="250" autocomplete="organization"></mat-form-field>
            <app-documento-selector #selectorDocumento categoria="fiscal" [deshabilitado]="ocupada()"></app-documento-selector>
            <mat-form-field appearance="outline"><mat-label>Correo de contacto</mat-label><input matInput type="email" formControlName="correoContacto" maxlength="254" autocomplete="email"><mat-error>Correo no válido.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Dirección</mat-label><textarea matInput formControlName="direccion" rows="2" maxlength="500" autocomplete="street-address"></textarea></mat-form-field>
<app-direccion-selector [modo]="'plataforma'" [actual]="form.controls.direccionEntrada.value || null" [deshabilitado]="form.disabled" (cambio)="$event && form.controls.direccionEntrada.setValue($event)"></app-direccion-selector>
            <mat-form-field appearance="outline"><mat-label>Teléfono de contacto privado</mat-label><input matInput type="tel" formControlName="telefono"></mat-form-field>
            <app-telefono-regla-selector #selectorTelefono [valor]="form.controls.telefono.value"></app-telefono-regla-selector>
            <p class="hint">No solicites contraseña del proveedor de dominio, redes sociales, datos financieros ni credenciales empresariales aquí.</p>
          }

        </mat-dialog-content>
        <mat-dialog-actions align="end">
          <button mat-icon-button type="button" (click)="cancelarEdicion()" [disabled]="ocupada()" aria-label="Cancelar" matTooltip="Cancelar" title="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
          <button mat-icon-button color="primary" type="submit" [disabled]="form.invalid || ocupada() || !directorioVerificado() || !hayCambios()" [attr.aria-label]="editingId() ? 'Guardar cambios' : 'Crear empresa'" [matTooltip]="editingId() ? 'Guardar cambios' : 'Crear empresa'" [title]="editingId() ? 'Guardar cambios' : 'Crear empresa'">
            @if (saving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">save</mat-icon> }
          </button>
        </mat-dialog-actions>
      </form>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .empresa-card { margin-top: 1.25rem; padding: 1.25rem; }
    .header-row, .toolbar, .editor-actions, .detail { display:flex; align-items:center; gap:1rem; }
    .header-row { justify-content:space-between; flex-wrap:wrap; }
    h2, h3 { margin:0; }
    .hint { margin:.25rem 0 0; opacity:.75; }
    .toolbar { margin:1rem 0; flex-wrap:wrap; }
    .toolbar mat-form-field { min-width:180px; }
    .state { min-height:120px; display:flex; align-items:center; justify-content:center; gap:.75rem; text-align:center; }
    .state.error { color:var(--color-error, #b3261e); flex-wrap:wrap; }
    .table-wrap { overflow-x:auto; }
    table { width:100%; border-collapse:collapse; min-width:620px; }
    th, td { padding:.8rem .65rem; border-bottom:1px solid rgba(0,0,0,.12); text-align:left; }
    th.actions, td.actions { text-align:right; white-space:nowrap; }
    .status { display:inline-block; border-radius:999px; padding:.2rem .55rem; background:rgba(46,125,50,.12); }
    .status.inactive { background:rgba(0,0,0,.08); }
    .detail { justify-content:space-between; margin-top:1rem; padding:.75rem 1rem; border:1px solid rgba(0,0,0,.12); border-radius:8px; }
    .detail div { display:flex; gap:.75rem; flex-wrap:wrap; }
    .editor { margin-top:1rem; padding-top:1rem; border-top:1px solid rgba(0,0,0,.12); display:grid; gap:1rem; }
    .editor mat-form-field { width:min(100%, 520px); }
    @media (max-width: 640px) { .header-row > button { width:100%; } .toolbar { align-items:stretch; } .toolbar mat-form-field, .toolbar button { width:100%; } }
  `]
})
export class EmpresaAdministracionCardComponent implements OnInit {
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  @ViewChild("selectorTelefono") selectorTelefono?: TelefonoReglaSelectorComponent;
  private readonly dialog = inject(MatDialog);
  @ViewChild('detalleEmpresaModal') private detalleEmpresaModal?:TemplateRef<unknown>;
  @ViewChild('editorEmpresaModal') private editorEmpresaModal?:TemplateRef<unknown>;
  private detalleRef?:MatDialogRef<unknown>;
  private editorRef?:MatDialogRef<unknown>;
  private abrirEditor():void{
    if(!this.editorEmpresaModal||this.editorRef)return;
    const ref=this.dialog.open(this.editorEmpresaModal,modalInstitucional('l',{ariaLabel:this.editingId()?'Editar empresa':'Nueva empresa'}));
    this.editorRef=ref;
    ref.afterClosed().pipe(take(1),takeUntilDestroyed(this.destroyRef)).subscribe(()=>{if(this.editorRef===ref){this.editorRef=undefined;this.resetEditor();}});
  }
  private readonly http = inject(HttpClient);
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly snackBar = inject(MatSnackBar);
  private readonly apiUrl = `${environment.apiUrl}/empresas`;
  private readonly grants = signal<CapacidadesConfiguracionPlataforma>({ ver: false, editar: false, crear: false, activar: false, desactivar: false, eliminar:false });
  private readonly grantSesion = signal<number | null>(null);
  private revision = 0;
  private relecturaPendiente: number | null = null;
  private cargaRequestId = 0;
  private detalleRequestId = 0;
  private iniciado = false;

  @Input() set capacidades(value: CapacidadesConfiguracionPlataforma) {
    const sesion = this.auth.generacionSesion();
    const anterior = this.grants();
    const siguiente = {
      ver: value?.ver === true, editar: value?.editar === true, crear: value?.crear === true,
      activar: value?.activar === true, desactivar: value?.desactivar === true, eliminar:value?.eliminar===true
    };
    if (this.grantSesion() === sesion && anterior.ver === siguiente.ver && anterior.editar === siguiente.editar &&
        anterior.crear === siguiente.crear && anterior.activar === siguiente.activar && anterior.desactivar === siguiente.desactivar && anterior.eliminar===siguiente.eliminar) return;
    this.invalidar();
    this.grants.set(siguiente);
    this.grantSesion.set(sesion);
    if (this.iniciado && this.puedeVer()) this.cargar();
  }

  readonly puedeVer = computed(() => this.grantSesion() === this.auth.generacionSesion() && this.grants().ver);
  readonly puedeCrear = computed(() => this.puedeVer() && this.grants().crear);
  readonly puedeEditar = computed(() => this.puedeVer() && this.grants().editar);
  readonly puedeActivar = computed(() => this.puedeVer() && this.grants().activar);
  readonly puedeDesactivar = computed(() => this.puedeVer() && this.grants().desactivar);
  readonly puedeEliminar = computed(() => this.puedeVer() && this.grants().eliminar===true);
  private readonly filas = signal<EmpresaRaiz[]>([]);
  private readonly detalleActual = signal<EmpresaRaiz | null>(null);
  private readonly lecturaValida = signal(false);
  readonly empresas = computed(() => this.puedeVer() && this.lecturaValida() ? this.filas() : []);
  readonly detalle = computed(() => this.puedeVer() && this.lecturaValida() ? this.detalleActual() : null);
  readonly directorioVerificado = computed(() => this.puedeVer() && this.lecturaValida());
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly error = signal<string | null>(null);
  readonly estado = signal<EstadoFiltro>('todas');
  readonly editingId = signal<number | null>(null);
  readonly formVisible = signal(false);
  readonly operandoId = signal<number | null>(null);
  readonly ocupada = computed(() => this.confirmando() || this.saving() || this.operandoId() !== null);
  readonly form = this.fb.group({ nombre: ['', [Validators.required, Validators.maxLength(200), this.noWhitespaceValidator]], razonSocial:['',Validators.maxLength(250)], rtn:['',Validators.maxLength(50)], correoContacto:['',[Validators.email,Validators.maxLength(254)]], direccionEntrada:new DireccionFormControl<DireccionGeograficaEntrada|null>(null), direccion:['',Validators.maxLength(500)], telefono:['',Validators.maxLength(64)] });

  private readonly vigilarSesion = effect(() => {
    const sesion = this.auth.generacionSesion();
    const vinculada = this.grantSesion();
    if (vinculada !== null && vinculada !== sesion) untracked(() => {
      this.invalidar();
      this.grantSesion.set(null);
    });
  });

  ngOnInit(): void {
    this.iniciado = true;
    this.destroyRef.onDestroy(()=>{this.detalleRef?.close(false);this.editorRef?.close(false);});
    if (this.puedeVer()) this.cargar();
  }

  private invalidar(): void {
    ++this.revision; ++this.cargaRequestId; ++this.detalleRequestId; this.relecturaPendiente=null;
    this.lecturaValida.set(false); this.filas.set([]); this.cerrarDetalle();
    this.loading.set(false); this.saving.set(false); this.operandoId.set(null);
    this.error.set(null); this.resetEditor();
  }

  private vigente(revision: number): boolean {
    return !this.destroyRef.destroyed && revision === this.revision && this.puedeVer();
  }

  private valida(item: EmpresaRaiz | null | undefined): item is EmpresaRaiz {
    return !!item && Number.isSafeInteger(item.id) && item.id > 0 &&
      typeof item.nombre === 'string' && !!item.nombre.trim() && typeof item.activa === 'boolean' &&
      typeof item.fechaCreacion === 'string' && typeof item.fechaActualizacion === 'string';
  }

  private coincideFiltro(empresa: EmpresaRaiz): boolean {
    return this.estado() === 'todas' || empresa.activa === (this.estado() === 'activas');
  }

  cargar(): void {
    if (!this.puedeVer() || this.ocupada()) return;
    this.relecturaPendiente=null;
    const revision = this.revision, requestId = ++this.cargaRequestId;
    ++this.detalleRequestId; this.detalleActual.set(null);
    this.lecturaValida.set(false); this.filas.set([]); this.resetEditor();
    this.loading.set(true); this.error.set(null);
    let params = new HttpParams();
    if (this.estado() !== 'todas') params = params.set('activa', this.estado() === 'activas');
    const vigente = () => this.vigente(revision) && requestId === this.cargaRequestId;
    this.http.get<ApiResponse<EmpresaRaiz[]>>(`${this.apiUrl}/plataforma`, { params }).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (vigente()) this.loading.set(false); })
    ).subscribe({
      next: res => {
        if (!vigente()) return;
        const data = res?.data;
        if (res?.success !== true || !Array.isArray(data) ||
            !data.every(item => this.valida(item) && this.coincideFiltro(item)) ||
            new Set(data.map(item => item.id)).size !== data.length) {
          this.error.set('directorio'); void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:mensajeConfirmado(res?.message,'No se pudo verificar el directorio empresarial.'),tipo:'error'}); return;
        }
        this.filas.set(data); this.lecturaValida.set(true);
      },
      error: err => { if (vigente()) { this.error.set('directorio'); void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:clasificarResultadoError(err).mensaje,tipo:'error'}); } }
    });
  }

  cambiarEstado(value: EstadoFiltro): void {
    if (!this.puedeVer() || this.ocupada() || !['todas', 'activas', 'inactivas'].includes(value)) return;
    this.estado.set(value); this.cargar();
  }

  ver(id: number): void {
    if (!this.directorioVerificado() || this.ocupada() || !this.empresas().some(item => item.id === id)) return;
    const revision = this.revision, requestId = ++this.detalleRequestId;
    this.detalleActual.set(null); this.error.set(null);
    const vigente = () => this.vigente(revision) && requestId === this.detalleRequestId && this.directorioVerificado();
    this.http.get<ApiResponse<EmpresaRaiz>>(`${this.apiUrl}/plataforma/${id}`).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: res => {
        if (!vigente()) return;
        if (res?.success !== true || !this.valida(res.data) || res.data.id !== id) {
          void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:mensajeConfirmado(res?.message,'No se pudo verificar el detalle de la empresa.'),tipo:'error'}); return;
        }
        this.detalleActual.set(res.data);
        if(this.detalleEmpresaModal&&!this.detalleRef){const ref=this.dialog.open(this.detalleEmpresaModal,modalInstitucional('m',{ariaLabel:'Detalle de empresa'}));this.detalleRef=ref;ref.afterClosed().pipe(take(1),takeUntilDestroyed(this.destroyRef)).subscribe(()=>{if(this.detalleRef===ref){this.detalleRef=undefined;this.detalleActual.set(null);}});}
      },
      error: err => { if (vigente()) void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:clasificarResultadoError(err).mensaje,tipo:'error'}); }
    });
  }

  cerrarDetalle(): void { ++this.detalleRequestId; this.detalleActual.set(null);const ref=this.detalleRef;this.detalleRef=undefined;ref?.close(false); }

  private async confirmarEdicion(accion: AccionConfirmacion, detalle: string, permiso: () => boolean,
      ejecutar: () => Promise<void>, adicional: () => boolean = () => true): Promise<void> {
    const revision = this.revision, sesion = this.grantSesion(), id = this.editingId(), visible = this.formVisible();
    const borrador = JSON.stringify(this.form.getRawValue());
    const docFirma=JSON.stringify(this.selectorDocumento?.resultado());
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(revision) && sesion === this.grantSesion() ? sesion : null,
      permisoVigente: () => this.directorioVerificado() && permiso(),
      datosVigentes: () => !this.loading() && !this.saving() && this.operandoId() === null &&
        id === this.editingId() && visible === this.formVisible() && borrador === JSON.stringify(this.form.getRawValue()) && docFirma===JSON.stringify(this.selectorDocumento?.resultado()) && adicional(),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(accion, 'Administración de empresas de la plataforma', detalle)),
      aceptar: valor => valor === true,
      ejecutar
    });
    if (resultado.estado === 'error-confirmacion' && this.vigente(revision))
      void this.alerts.notificar({titulo:'Confirmación no abierta',mensaje:'No se enviaron cambios.',tipo:'error'});
    this.reanudarConsultaPendiente();
  }

  private nombreInicial = '';
  hayCambios():boolean{if(this.selectorDocumento?.modificado())return true;const v=this.form.getRawValue();return (v.nombre?.trim()??'')!==this.nombreInicial || (this.editingId()===null && (!!v.direccionEntrada || [v.razonSocial,v.rtn,v.correoContacto,v.direccion,v.telefono].some(x=>!!x?.trim())));}
  async nueva(): Promise<void> {
    if (!this.puedeCrear() || !this.directorioVerificado() || this.ocupada()) return;
    if(this.formVisible()){await this.cancelarEdicion();if(this.formVisible())return;}
    if(!this.puedeCrear()||!this.directorioVerificado()||this.ocupada())return;
    this.editingId.set(null); this.form.reset({ nombre: '' }); this.nombreInicial='';this.formVisible.set(true);this.abrirEditor();
  }

  async editar(empresa: EmpresaRaiz): Promise<void> {
    if (!this.puedeEditar() || !this.directorioVerificado() || this.ocupada()) return;
    if(this.formVisible()){await this.cancelarEdicion();if(this.formVisible())return;}
    if(!this.puedeEditar()||!this.directorioVerificado()||this.ocupada())return;
    const actual = this.empresas().find(item => item.id === empresa.id);
    if (!actual) return;
    this.editingId.set(actual.id); this.form.reset({ nombre: actual.nombre });this.nombreInicial=actual.nombre.trim();this.formVisible.set(true);this.abrirEditor();
  }

  private resetEditor(): void {
    const ref=this.editorRef;this.editorRef=undefined;ref?.close(false);
    this.formVisible.set(false); this.editingId.set(null);
    this.form.reset({ nombre: '' });this.nombreInicial=''; this.form.enable({ emitEvent: false });
  }

  cancelarEdicion(): Promise<void> | void {
    if (this.ocupada() || !this.formVisible()) return;
    if(!this.hayCambios()){this.resetEditor();return;}
    return this.confirmarEdicion('cancelar', 'Se descartará solo el borrador. No se eliminará ni desactivará ninguna empresa.',
      () => this.editingId() === null ? this.puedeCrear() : this.puedeEditar(), async () => this.resetEditor());
  }

  private recuperacion(error: unknown): void {
    const resultado = clasificarResultadoError(error);
    if (resultado.rechazado) {
      void this.alerts.notificar({titulo:'Operación no ejecutada',mensaje:resultado.mensaje,tipo:'error'});
      return;
    }
    this.lecturaValida.set(false); this.cerrarDetalle(); this.resetEditor();
    this.error.set('directorio');
    const revision=this.revision;
    void this.alerts.notificar({titulo:'Resultado no confirmado',mensaje:resultado.mensaje,tipo:'warning'}).catch(()=>undefined).then(()=>{
      if(!this.vigente(revision))return;
      this.relecturaPendiente=revision;this.reanudarConsultaPendiente();
    });
  }

  private reanudarConsultaPendiente():void{
    if(this.relecturaPendiente===null||!this.vigente(this.relecturaPendiente)||this.ocupada())return;
    this.relecturaPendiente=null;this.cargar();
  }

  async guardar(): Promise<void> {
    if(!this.hayCambios())return;
    const id = this.editingId();
    if (!this.directorioVerificado() || !this.formVisible() || this.ocupada() ||
        (id === null ? !this.puedeCrear() : !this.puedeEditar() || !this.empresas().some(item => item.id === id))) return;
    const data=this.form.getRawValue();const nombre = data.nombre?.trim() ?? '';
    const tel=id===null?(this.selectorTelefono?.resultado(data.telefono,"")??resolverEdicionTelefono(data.telefono,"",undefined)):{valido:true,entrada:undefined};
    if(!tel.valido){void this.alerts.notificar({titulo:"Teléfono no válido",mensaje:"Selecciona país y prefijo.",tipo:"error"});return;}
    const doc=id===null?this.selectorDocumento?.resultado():undefined;
    if(doc&&!doc.valido){void this.alerts.notificar({titulo:"Documento no válido",mensaje:doc.motivo,tipo:"error"});return;}
    const alta={nombre,...(data.direccionEntrada?{direccionEntrada:data.direccionEntrada}:{}),...(doc?.entrada?{documentoEntrada:doc.entrada}:{}),...(tel.entrada?{telefonoEntrada:tel.entrada}:{}),...(data.razonSocial?.trim()?{razonSocial:data.razonSocial.trim()}:{}),...(data.correoContacto?.trim()?{correoContacto:data.correoContacto.trim()}:{}),...(data.direccion?.trim()?{direccion:data.direccion.trim()}:{})};
    if (!nombre || this.form.invalid) { this.form.controls.nombre.markAsTouched(); return; }
    const revision = this.revision;
    const permiso = () => id === null ? this.puedeCrear() : this.puedeEditar();
    const autorizada = () => this.vigente(revision) && permiso();
    let guardado = false;
    await this.confirmarEdicion(id === null ? 'crear' : 'guardar',
      id === null ? 'Se creará una empresa raíz en la plataforma.' : 'Se guardará el nombre de la empresa seleccionada.',
      permiso, () => new Promise<void>(resolve => {
          this.saving.set(true); this.form.disable({ emitEvent: false }); this.error.set(null); this.cerrarDetalle();
          const request = () => id === null
            ? this.http.post<ApiResponse<EmpresaRaiz>>(this.apiUrl, alta)
            : this.http.put<ApiResponse<EmpresaRaiz>>(`${this.apiUrl}/${id}`, { nombre });
          defer(request).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
            finalize(() => { if (autorizada()) { this.saving.set(false); this.form.enable({ emitEvent: false }); } resolve(); })
          ).subscribe({
            next: res => {
              if (!autorizada()) return;
              if (res?.success !== true || !this.valida(res.data) || res.data.nombre !== nombre ||
                  (id !== null && res.data.id !== id) || (id === null && this.empresas().some(item => item.id === res.data.id))) {
                this.recuperacion(res?.success===false ? new RechazoOperacion(res.message || 'No se pudo guardar.') : new Error('Resultado no confirmado')); return;
              }
              this.saving.set(false); this.resetEditor();
              this.filas.update(items => [...items.filter(item=>item.id!==res.data.id),res.data].filter(item=>this.coincideFiltro(item)));
              void this.alerts.notificar({titulo:'Operación realizada',mensaje:id===null?'Empresa creada correctamente.':'Empresa actualizada correctamente.',tipo:'success'});
              guardado = true;
            },
            error: err => { if (autorizada()) this.recuperacion(err); }
          });
      }), () => this.form.valid && (id === null || this.empresas().some(item => item.id === id)));
    if (guardado && autorizada()) this.error.set(null);
  }

  async eliminar(empresa:EmpresaRaiz):Promise<void>{
    if(!this.puedeEliminar()||!this.directorioVerificado()||this.ocupada()||empresa.activa||!this.empresas().includes(empresa))return;
    const revision=this.revision,id=empresa.id;
    const autorizada=()=>this.vigente(revision)&&this.puedeEliminar();
    this.operandoId.set(id);
    const aceptar=await this.alerts.confirmar(datosConfirmacionInstitucional('eliminar','Empresa '+empresa.nombre,
      'La empresa inactiva quedará archivada de forma lógica; no se borrarán identidades, documentos ni historial y no se cancelarán suscripciones vigentes.')).catch(()=>false);
    if(this.destroyRef.destroyed)return;
    if(!autorizada()||aceptar!==true||!this.directorioVerificado()||this.operandoId()!==id||!this.empresas().includes(empresa)||empresa.activa){
      if(this.vigente(revision)&&this.operandoId()===id)this.operandoId.set(null);return;
    }
    this.error.set(null);++this.detalleRequestId;
    this.http.delete<ApiResponse<boolean>>(`${this.apiUrl}/plataforma/${id}`).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef),
      finalize(()=>{if(autorizada()){this.operandoId.set(null);this.reanudarConsultaPendiente();}})
    ).subscribe({
      next:res=>{
        if(!autorizada())return;
        if(res?.success!==true||res.data!==true){this.recuperacion(res?.success===false ? new RechazoOperacion(res.message || 'No se pudo eliminar.') : new Error('Resultado no confirmado'));return;}
        this.filas.update(items=>items.filter(item=>item.id!==id));
        if(this.detalleActual()?.id===id)this.cerrarDetalle();
        if(this.editingId()===id)this.resetEditor();
        void this.alerts.notificar({titulo:'Eliminación confirmada',mensaje:'La empresa se archivó correctamente.',tipo:'success'});
      },
      error:err=>{if(autorizada())this.recuperacion(err);}
    });
  }

  cambiarEstadoSwitch(empresa: EmpresaRaiz, event: MatSlideToggleChange): void {
    event.source.checked = empresa.activa;
    void this.cambiarActivo(empresa, !empresa.activa);
  }

  async cambiarActivo(empresa: EmpresaRaiz, activa: boolean): Promise<void> {
    if (!this.directorioVerificado() || this.ocupada() || typeof activa !== 'boolean' ||
        !(activa ? this.puedeActivar() : this.puedeDesactivar())) return;
    const actual = this.empresas().find(item => item.id === empresa.id);
    if (!actual || actual.activa === activa) return;
    const revision = this.revision, id = actual.id;
    const autorizada = () => this.vigente(revision) && (activa ? this.puedeActivar() : this.puedeDesactivar());
    this.operandoId.set(id);
    const accion = activa ? 'activar' : 'desactivar';
    const aceptado=await this.alerts.confirmar({titulo:activa?'Activar empresa':'Desactivar empresa',mensaje:activa?'Se habilitará la empresa seleccionada según su configuración.':'La empresa seleccionada dejará de estar activa.',tipo:'advertencia',confirmarTexto:activa?'Activar':'Desactivar',cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed)return;
    if(!autorizada()){if(this.vigente(revision)&&this.operandoId()===id)this.operandoId.set(null);return;}
    if(aceptado!==true||!this.directorioVerificado()||this.operandoId()!==id||!this.empresas().includes(actual)||actual.activa===activa){if(this.operandoId()===id)this.operandoId.set(null);return;}
    this.error.set(null);++this.detalleRequestId;
    this.http.patch<ApiResponse<EmpresaRaiz>>(`${this.apiUrl}/${id}/${accion}`, {}).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (autorizada()) {this.operandoId.set(null);this.reanudarConsultaPendiente();} })
    ).subscribe({
      next: res => {
        if (!autorizada()) return;
        if (res?.success !== true || !this.valida(res.data) || res.data.id !== id || res.data.activa !== activa) {
          this.recuperacion(res?.success===false ? new RechazoOperacion(res.message || 'No se pudo cambiar el estado.') : new Error('Resultado no confirmado')); return;
        }
        const data = res.data;
        this.filas.update(items => items.map(item => item.id === id ? data : item).filter(item => this.coincideFiltro(item)));
        this.detalleActual.update(value => value?.id === id ? data : value);
        if (this.editingId() === id) this.resetEditor();
        void this.alerts.notificar({titulo:'Estado actualizado',mensaje:activa?'Empresa activada correctamente.':'Empresa desactivada correctamente.',tipo:'success'});
      },
      error: err => { if (autorizada()) this.recuperacion(err); }
    });
  }

  private noWhitespaceValidator(control: { value: unknown }): null | { whitespace: true } {
    return typeof control.value === 'string' && control.value.length > 0 && control.value.trim().length === 0 ? { whitespace: true } : null;
  }
}
