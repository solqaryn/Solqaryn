import {FechaRegionalPipe, NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CommonModule } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy, DestroyRef, effect } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { defaultIfEmpty, defer, finalize, type Subscription } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import {
  EstadoFinanciero,
  EstadoFinancieroFiltro,
  TipoEstadoFinanciero,
} from '../../core/models/estado-financiero.model';
import { EstadoFinancieroService } from '../../services/estado-financiero.service';

@Component({
  selector: 'app-estados-financieros',
  standalone: true,
  imports: [FechaRegionalPipe, NumeroRegionalPipe, MatButtonModule, MatIconModule, MatTooltipModule, CommonModule, ReactiveFormsModule],
  templateUrl: './estados-financieros.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './estados-financieros.component.scss',
})
export class EstadosFinancierosComponent {
  private readonly fb = inject(FormBuilder);
  private readonly service = inject(EstadoFinancieroService);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private readonly genericGenerationError = 'No fue posible generar el estado financiero. Intente nuevamente.';
  private pendiente: Subscription | null = null;
  private generacion = 0;
  private cargando = false;
  private mensaje = '';
  private datos: EstadoFinanciero | null = null;

  readonly tipos = [
    [TipoEstadoFinanciero.BalanceGeneral, 'Balance general'],
    [TipoEstadoFinanciero.EstadoResultados, 'Estado de resultados'],
    [TipoEstadoFinanciero.BalanceComprobacion, 'Balance de comprobación'],
    [TipoEstadoFinanciero.LibroDiario, 'Libro diario'],
    [TipoEstadoFinanciero.LibroMayor, 'Libro mayor'],
    [TipoEstadoFinanciero.FlujoEfectivo, 'Flujo de efectivo'],
  ] as const;

  readonly form = this.fb.group({
    tipo: [TipoEstadoFinanciero.BalanceGeneral, Validators.required],
    modo: ['periodo' as 'periodo' | 'rango', Validators.required],
    periodoContableId: [null as number | null],
    fechaDesde: [''],
    fechaHasta: [''],
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.limpiar());
    effect(() => { if (!this.contextoVigente) this.limpiar(); });
  }

  get contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial &&
      this.contextoInicial === this.tenant.contextoVerificado() && this.permisos.puede('Finanzas', 'Ver');
  }
  get loading(): boolean { return this.contextoVigente && this.cargando; }
  get resultado(): EstadoFinanciero | null { return this.contextoVigente ? this.datos : null; }
  get error(): string {
    return this.contextoVigente ? this.mensaje : 'El contexto o permiso del reporte ya no está vigente.';
  }

  private limpiar(): void {
    ++this.generacion;
    this.pendiente?.unsubscribe();
    this.pendiente = null;
    this.cargando = false;
    this.mensaje = '';
    this.datos = null;
  }

  cambiarModo(): void {
    this.limpiar();
    if (this.form.controls.modo.value === 'periodo') {
      this.form.patchValue({ fechaDesde: '', fechaHasta: '' });
    } else {
      this.form.patchValue({ periodoContableId: null });
    }
  }

  generar(): void {
    if (this.loading) return;
    this.limpiar();
    if (!this.contextoVigente) return;
    const value = this.form.getRawValue();
    const tipo = value.tipo;
    if (tipo == null || !this.tipos.some(item => item[0] === tipo)) {
      this.mensaje = 'Seleccione un estado financiero válido.';
      return;
    }
    let filtro: EstadoFinancieroFiltro;
    if (value.modo === 'periodo') {
      const id = value.periodoContableId;
      if (id == null || !Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
        this.mensaje = 'Seleccione un período contable válido.';
        return;
      }
      filtro = { periodoContableId: id };
    } else if (value.modo === 'rango') {
      const desde = value.fechaDesde;
      const hasta = value.fechaHasta;
      if (!fechaValida(desde) || !fechaValida(hasta)) {
        this.mensaje = 'Indique el rango completo de fechas.';
        return;
      }
      if (desde > hasta) {
        this.mensaje = 'La fecha final no puede ser anterior a la inicial.';
        return;
      }
      // Las fechas del selector representan dias contables UTC completos.
      filtro = { fechaDesde: desde + 'T00:00:00Z', fechaHasta: hasta + 'T23:59:59.999999Z' };
    } else {
      this.mensaje = 'Seleccione un filtro válido.';
      return;
    }
    const generacion = this.generacion;
    const vigente = () => generacion === this.generacion && this.contextoVigente;
    this.cargando = true;
    this.pendiente = defer(() => this.service.generar(tipo, filtro)).pipe(
      defaultIfEmpty(null), takeUntilDestroyed(this.destroyRef),
      finalize(() => { if (generacion === this.generacion) this.cargando = false; }),
    ).subscribe({
      next: response => {
        if (!vigente()) return;
        if (response?.success !== true || !resultadoValido(response.data, filtro)) {
          this.mensaje = this.genericGenerationError;
          return;
        }
        this.datos = response.data;
      },
      error: () => { if (vigente()) this.mensaje = this.genericGenerationError; },
    });
  }
}

function fechaValida(valor: unknown): valor is string {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor) || valor.startsWith('0000')) return false;
  const fecha = new Date(valor + 'T00:00:00Z');
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

// DateTime puede serializar UTC sin sufijo o con Z/+00:00. Conservamos la precision decimal.
function normalizarLimiteUtc(valor: string): string {
  return valor.replace(/(?:Z|\+00:00)$/i, '').replace(/(\.\d*?[1-9])0+$/, '$1').replace(/\.0+$/, '');
}

function resultadoValido(r: EstadoFinanciero | null | undefined, filtro: EstadoFinancieroFiltro): r is EstadoFinanciero {
  if (!r || typeof r.nombre !== 'string' || !r.nombre.trim() ||
      typeof r.fechaInicio !== 'string' || typeof r.fechaFin !== 'string' ||
      !fechaValida(r.fechaInicio.slice(0, 10)) || !fechaValida(r.fechaFin.slice(0, 10)) ||
      !Number.isFinite(Date.parse(r.fechaInicio)) || !Number.isFinite(Date.parse(r.fechaFin)) ||
      Date.parse(r.fechaInicio) > Date.parse(r.fechaFin) ||
      (filtro.fechaDesde != null && normalizarLimiteUtc(r.fechaInicio) !== normalizarLimiteUtc(filtro.fechaDesde)) ||
      (filtro.fechaHasta != null && normalizarLimiteUtc(r.fechaFin) !== normalizarLimiteUtc(filtro.fechaHasta))) return false;
  // The journal legitimately repeats account IDs; cash-flow rows use synthetic ID 0.
  return Array.isArray(r.lineas) && r.lineas.every(l => !!l &&
    Number.isSafeInteger(l.cuentaContableId) && l.cuentaContableId >= 0 &&
    (l.cuentaCodigo == null || typeof l.cuentaCodigo === 'string') &&
    (l.cuentaNombre == null || typeof l.cuentaNombre === 'string') &&
    typeof l.saldo === 'number' && Number.isFinite(l.saldo) && typeof l.esRaiz === 'boolean') &&
    Array.isArray(r.totales) && r.totales.every(t => !!t && typeof t.etiqueta === 'string' &&
      !!t.etiqueta.trim() && typeof t.valor === 'number' && Number.isFinite(t.valor));
}
