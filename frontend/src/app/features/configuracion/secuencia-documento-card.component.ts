import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';

import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { Component, OnInit, computed, inject, signal, effect, untracked, DestroyRef, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { defaultIfEmpty } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { SecuenciaDocumentoConsulta } from '../../core/models/secuencia-documento.model';
import { SecuenciaDocumentoService } from '../../services/secuencia-documento.service';

@Component({
  selector: 'app-secuencia-documento-card',
  standalone: true,
  imports: [MatTooltipModule, MatSlideToggleModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule
],
  template: `
    <section class="card numeracion-card" aria-labelledby="numeracion-title">
      <div class="header-row">
        <div>
          <h2 id="numeracion-title">Numeraciones de documentos</h2>
          <p class="subtitle">Consulta y reserva secuencias independientes por empresa, sucursal y tipo documental.</p>
        </div>
        @if (tenantId() !== null) {
          <span class="tenant-chip">Empresa {{ tenantId() }}</span>
        }
      </div>

      @if (tenantId() === null) {
        <p class="notice error" role="alert">
          <mat-icon>lock</mat-icon>
          Selecciona y valida una empresa antes de administrar numeraciones.
        </p>
      } @else {
        <form [formGroup]="form" class="query-grid" (ngSubmit)="consultar()">
          <mat-form-field appearance="outline">
            <mat-label>Tipo de documento</mat-label>
            <input matInput formControlName="tipoDocumento" placeholder="FACTURA" autocomplete="off">
            @if (form.controls.tipoDocumento.hasError('required')) {
              <mat-error>El tipo documental es obligatorio.</mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Sucursal (opcional)</mat-label>
            <input matInput type="number" min="1" step="1" formControlName="sucursalId" placeholder="Todas / empresa">
            @if (form.controls.sucursalId.hasError('min')) {
              <mat-error>La sucursal debe ser mayor que cero.</mat-error>
            }
          </mat-form-field>

          <button mat-icon-button type="submit" [disabled]="!puedeVer() || form.invalid || loading() || reserving()" aria-label="Consultar" title="Consultar" matTooltip="Consultar">@if (loading()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon aria-hidden="true">search</mat-icon> }</button>
        </form>

        @if (errorMessage()) {
          <p class="notice error" role="alert">{{ errorMessage() }}</p>
        }

        @if (secuenciaVigente(); as item) {
          <div class="sequence-summary" aria-live="polite">
            <div><span>Tipo</span><strong>{{ item.tipoDocumento }}</strong></div>
            <div><span>Ámbito</span><strong>{{ item.sucursalId ? ('Sucursal ' + item.sucursalId) : 'Empresa' }}</strong></div>
            <div><span>Prefijo</span><strong>{{ item.prefijo || '—' }}</strong></div>
            <div><span>Último valor</span><strong>{{ item.ultimoValor }}</strong></div>
            <div><span>Último número</span><strong>{{ item.ultimoNumeroFormateado || 'Sin reservas' }}</strong></div>
            <div><span>Estado</span><mat-slide-toggle class="status-toggle" [checked]="item.activa" [disabled]="true" [aria-label]="item.activa ? 'Activa' : 'Inactiva'" title="Estado de solo lectura"></mat-slide-toggle></div>
          </div>

          @if (serieFiscalInterna()) {
            <p class="readonly-hint"><mat-icon aria-hidden="true">info</mat-icon> Esta serie interna solo se reserva al emitir la factura.</p>
          } @else if (puedeEditar()) {
            <div class="actions">
              <button mat-flat-button color="primary" type="button" (click)="reservarSiguiente()" [disabled]="reserving() || loading() || !item.activa || !puedeEditar()">
                @if (reserving()) { <mat-spinner diameter="18"></mat-spinner> } @else { <mat-icon>confirmation_number</mat-icon> }
                Reservar siguiente número
              </button>
            </div>
          } @else {
            <p class="readonly-hint"><mat-icon>info</mat-icon> Solo lectura: necesitas “Configuración: Editar” para reservar números.</p>
          }
        } @else if (!loading() && consulted() && !errorMessage()) {
          <p class="empty-state">No se encontró una secuencia para el ámbito solicitado.</p>
        }
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; min-width: 0; }
    .numeracion-card { margin-top: 1.5rem; padding: 1.25rem; min-width: 0; box-sizing: border-box; max-width: 100%; }
    .header-row { display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; flex-wrap:wrap; }
    .header-row h2 { margin:0; }
    .subtitle { margin:.35rem 0 0; opacity:.75; }
    .tenant-chip { padding:.35rem .7rem; border-radius:999px; background:rgba(0,0,0,.06); font-weight:600; }
    .query-grid { display:grid; grid-template-columns:minmax(0,2fr) minmax(0,1fr) auto; gap:1rem; align-items:center; margin-top:1rem; }
    .query-grid mat-form-field { min-width:0; width:100%; }
    .query-grid button { min-height:48px; max-width:100%; }
    .sequence-summary strong { min-width:0; overflow-wrap:anywhere; }
    .actions button { max-width:100%; white-space:normal; height:auto; min-height:40px; padding-block:.5rem; }
    .sequence-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.75rem; margin-top:1rem; }
    .sequence-summary div { padding:.85rem; border:1px solid rgba(0,0,0,.1); border-radius:8px; display:flex; flex-direction:column; gap:.25rem; }
    .sequence-summary span { font-size:.8rem; opacity:.7; }
    .notice, .readonly-hint, .empty-state { display:flex; align-items:center; gap:.5rem; margin-top:1rem; }
    .error { color:#b42318; }
    .actions { display:flex; justify-content:flex-end; margin-top:1rem; }
    @media (max-width: 760px) {
      .query-grid, .sequence-summary { grid-template-columns:minmax(0,1fr); }
      .query-grid button { width:100%; }
    }

    .numeracion-card{margin:0;padding:clamp(12px,2vw,20px);width:100%}.query-grid{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem}.query-grid mat-form-field{flex:1 1 12rem}.query-grid button{flex:0 0 auto;width:var(--target-min,44px)}.sequence-summary{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),1fr))}
`]
})
export class SecuenciaDocumentoCardComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly alerts=inject(AppAlertService);
  private readonly service = inject(SecuenciaDocumentoService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contexto = this.tenant.contextoVerificado;

  readonly loading = signal(false);
  readonly reserving = signal(false);
  readonly consulted = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly tenantId = computed(() => this.contexto()?.empresaId ?? null);
  readonly puedeVer = computed(() => !!this.contexto() && this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeEditar = computed(() => this.puedeVer() && this.permisos.puede('Configuracion', 'Editar'));
  private readonly resultado = signal<{ contexto: TenantContextoVerificado; data: SecuenciaDocumentoConsulta } | null>(null);
  readonly secuencia = computed(() => {
    const item = this.resultado();
    return item && item.contexto === this.contexto() && this.puedeVer() ? item.data : null;
  });
  readonly secuenciaVigente = this.secuencia;
  // Contrato fijo del servidor: la serie fiscal interna no admite reserva manual.
  readonly serieFiscalInterna = computed(() => this.secuenciaVigente()?.tipoDocumento === 'FISCAL_INTERNO_FACTURA');
  private contextoActual = this.contexto();
  private lecturaActual = this.puedeVer();
  private edicionActual = this.puedeEditar();
  private generacion = 0;
  private revisionConsulta = 0;
  private iniciado = false;

  readonly form = this.fb.group({
    tipoDocumento: ['FACTURA', [Validators.required, Validators.maxLength(80)]],
    sucursalId: [null as number | null, [Validators.min(1)]]
  });

  constructor() {
    effect(() => {
      const contexto = this.contexto(), ver = this.puedeVer(), editar = this.puedeEditar();
      if (this.iniciado && (contexto !== this.contextoActual || ver !== this.lecturaActual || editar !== this.edicionActual))
        untracked(() => this.sincronizarContexto());
    });
  }

  ngOnInit(): void {
    this.iniciado = true;
    this.sincronizarContexto();
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      ++this.revisionConsulta;
      this.resultado.set(null);
      this.consulted.set(false);
      this.loading.set(false);
      if (!this.reserving()) this.errorMessage.set(null);
    });
  }

  private sincronizarContexto(): void {
    const contexto = this.contexto(), ver = this.puedeVer(), editar = this.puedeEditar();
    if (contexto === this.contextoActual && ver === this.lecturaActual && editar === this.edicionActual) return;
    this.contextoActual = contexto; this.lecturaActual = ver; this.edicionActual = editar;
    ++this.generacion; ++this.revisionConsulta;
    this.loading.set(false); this.reserving.set(false); this.consulted.set(false);
    this.resultado.set(null); this.errorMessage.set(null);
    this.form.reset({ tipoDocumento: 'FACTURA', sucursalId: null }, { emitEvent: false });
    this.form.enable({ emitEvent: false });
  }

  private vigente(contexto: TenantContextoVerificado, generacion: number): boolean {
    return this.contexto() === contexto && this.generacion === generacion && this.puedeVer();
  }

  private ambito(): { tipoDocumento: string; sucursalId: number | null } | null {
    const raw = this.form.getRawValue(), tipo = raw.tipoDocumento?.trim().toUpperCase();
    const sucursalId = this.normalizarSucursal(raw.sucursalId);
    return this.form.invalid || !tipo || tipo.length > 80 ||
      (raw.sucursalId !== null && raw.sucursalId !== undefined && sucursalId === null)
      ? null : { tipoDocumento: tipo, sucursalId };
  }

  private coincide(item: { empresaId: number; sucursalId: number | null; tipoDocumento: string } | null | undefined,
    empresaId: number, ambito: { tipoDocumento: string; sucursalId: number | null }): boolean {
    return !!item && item.empresaId === empresaId && item.sucursalId === ambito.sucursalId &&
      typeof item.tipoDocumento === 'string' && item.tipoDocumento === ambito.tipoDocumento;
  }

  private valida(item: SecuenciaDocumentoConsulta | null | undefined, empresaId: number,
    ambito: { tipoDocumento: string; sucursalId: number | null }): item is SecuenciaDocumentoConsulta {
    return !!item && this.coincide(item, empresaId, ambito) && Number.isSafeInteger(item.ultimoValor) && item.ultimoValor >= 0 &&
      typeof item.prefijo === 'string' && Number.isInteger(item.longitudNumero) && item.longitudNumero >= 1 &&
      item.longitudNumero <= 18 && typeof item.activa === 'boolean' &&
      (item.ultimoValor === 0 ? item.ultimoNumeroFormateado === null :
        item.ultimoNumeroFormateado === item.prefijo + String(item.ultimoValor).padStart(item.longitudNumero, '0'));
  }

  consultar(): void {
    this.sincronizarContexto();
    if (this.reserving()) return;
    const revision = ++this.revisionConsulta;
    const contexto = this.contexto(), ambito = this.ambito(), generacion = this.generacion;
    this.resultado.set(null); this.errorMessage.set(null);
    if (!contexto || !this.puedeVer() || !ambito) {
      this.loading.set(false); this.consulted.set(false);
      return;
    }
    const vigente = () => this.vigente(contexto, generacion) && revision === this.revisionConsulta;
    this.loading.set(true); this.consulted.set(true);
    this.service.obtener(contexto.empresaId, ambito.sucursalId, ambito.tipoDocumento)
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          if (!vigente()) return;
          this.loading.set(false);
          if (response?.success !== true || !this.valida(response.data, contexto.empresaId, ambito)) {
            this.errorMessage.set(response?.message || 'No se pudo verificar la numeración del ámbito seleccionado.');
            return;
          }
          this.resultado.set({ contexto, data: response.data });
        },
        error: error => {
          if (!vigente()) return;
          this.loading.set(false);
          this.errorMessage.set(error.error?.message ?? 'No se pudo consultar la numeración.');
        }
      });
  }

  async reservarSiguiente(): Promise<void> {
    this.sincronizarContexto();
    const contexto = this.contexto(), ambito = this.ambito(), item = this.secuenciaVigente();
    if (!contexto || !ambito || !item || !item.activa || this.serieFiscalInterna() || !this.puedeEditar() || this.reserving() || this.loading() ||
        !this.coincide(item, contexto.empresaId, ambito) || item.ultimoValor >= Number.MAX_SAFE_INTEGER) return;
    const generacion=this.generacion, revisionInicial=this.revisionConsulta, formulario=JSON.stringify(this.form.getRawValue());
    this.reserving.set(true);
    const aceptado=await this.alerts.confirmar({titulo:'Confirmar reserva de número',mensaje:'Se reservará el siguiente número documental del ámbito seleccionado. Esta acción consume la secuencia.',tipo:'advertencia',confirmarTexto:'Reservar número',cancelarTexto:'Volver'}).catch(()=>false);
    if(this.destroyRef.destroyed||!this.vigente(contexto,generacion))return;
    if(aceptado!==true||!this.puedeEditar()||this.revisionConsulta!==revisionInicial||this.secuenciaVigente()!==item||JSON.stringify(this.form.getRawValue())!==formulario||!this.coincide(item,contexto.empresaId,ambito)||!item.activa||this.serieFiscalInterna()){this.reserving.set(false);return;}
    const revision=++this.revisionConsulta;
    this.errorMessage.set(null);this.resultado.set(null);this.consulted.set(false);
    this.form.disable({ emitEvent: false });
    const finalizar = () => {
      if (!this.vigente(contexto, generacion)) return false;
      this.reserving.set(false); this.form.enable({ emitEvent: false });
      return revision === this.revisionConsulta && this.puedeEditar();
    };
    const incierto = () => this.errorMessage.set('No se pudo acreditar la reserva. Consulta la numeración vigente antes de solicitar otro número.');
    this.service.reservarSiguiente({ empresaId: contexto.empresaId, sucursalId: item.sucursalId, tipoDocumento: item.tipoDocumento })
      .pipe(defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef)).subscribe({
        next: response => {
          if (!finalizar()) return;
          const data = response?.data;
          if (response?.success !== true || !data || !this.coincide(data, contexto.empresaId, ambito) ||
              !Number.isSafeInteger(data.valor) || data.valor <= item.ultimoValor ||
              data.numero !== item.prefijo + String(data.valor).padStart(item.longitudNumero, '0')) {
            incierto(); return;
          }
          this.snackBar.open(`Número reservado: ${data.numero}`, 'Cerrar', { duration: 5000 });
          this.consultar();
        },
        error: () => { if (finalizar()) incierto(); }
      });
  }

  private normalizarSucursal(value: number | null): number | null {
    if (value === null || value === undefined) return null;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
  }
}
