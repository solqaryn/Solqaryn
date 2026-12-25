import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, computed, inject, ChangeDetectionStrategy } from '@angular/core';

import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTableModule } from '@angular/material/table';
import { MatChipsModule } from '@angular/material/chips';
import { ThreeWayMatchService } from '../../../services/three-way-match.service';
import { ThreeWayMatchResultDto, ThreeWayMatchStatus, ThreeWayMatchDiscrepancyType } from '../../../core/models/three-way-match.model';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, distinctUntilChanged, map, of, startWith, Subject, switchMap } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import { idComercial } from '../../../shared/detalle-documental/pagina-comercial';

type MatchView =
  | { kind: 'loading' | 'invalid' | 'missing' | 'denied' | 'error' }
  | { kind: 'result'; value: ThreeWayMatchResultDto; context: TenantContextoVerificado };

@Component({
  selector: 'app-three-way-match',
  standalone: true,
  imports: [MatTooltipModule,
    RouterModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatButtonModule,
    MatTableModule,
    MatChipsModule
],
  templateUrl: './three-way-match.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ['./three-way-match.component.scss']
})
export class ThreeWayMatchComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ThreeWayMatchService);
  private readonly tenant = inject(TenantContextService);
  private readonly retry = new Subject<void>();
  private readonly requestView = toSignal(combineLatest([
    this.route.paramMap.pipe(map(params => params.get('ordenCompraId')), distinctUntilChanged()),
    toObservable(this.tenant.contextoVerificado),
    this.retry.pipe(startWith(undefined))
  ]).pipe(switchMap(([rawId, context]) => {
    const id = rawId && /^[1-9]\d{0,9}$/.test(rawId) ? Number(rawId) : null;
    if (!idComercial(id)) return of<MatchView>({ kind: 'invalid' });
    if (!context) return of<MatchView>({ kind: 'denied' });
    return this.api.getThreeWayMatchResult(id).pipe(
      map(response => {
        if (context !== this.tenant.contextoVerificado()) return { kind: 'denied' } as MatchView;
        const value = response?.data;
        if (response?.success !== true || !value || value.ordenCompraId !== id ||
          ![ThreeWayMatchStatus.Pendiente, ThreeWayMatchStatus.Aprobado, ThreeWayMatchStatus.Discrepancia].includes(value.estado) ||
          !Array.isArray(value.discrepancias) ||
          (value.estado === ThreeWayMatchStatus.Discrepancia) !== (value.discrepancias.length > 0) ||
          !value.discrepancias.every(line => line && typeof line.mensaje === 'string' &&
            (idComercial(line.ordenCompraDetalleId) ||
              (line.ordenCompraDetalleId === 0 && line.tipo === ThreeWayMatchDiscrepancyType.Moneda)) &&
            [1, 2, 3, 4, 5].includes(line.tipo) &&
            [line.esperadoOrdenado, line.valorRecepcion, line.valorFacturado].every(Number.isFinite))) {
          return { kind: 'error' } as MatchView;
        }
        return { kind: 'result', value, context } as MatchView;
      }),
      catchError((error: { status?: number }) => of<MatchView>({
        kind: error?.status === 404 ? 'missing' : error?.status === 401 || error?.status === 403 ? 'denied' : 'error'
      })),
      startWith({ kind: 'loading' } as MatchView)
    );
  })), { initialValue: { kind: 'loading' } as MatchView });

  readonly view = computed<MatchView>(() => {
    const state = this.requestView();
    return state.kind === 'result' && state.context !== this.tenant.contextoVerificado()
      ? { kind: 'denied' } : state;
  });
  readonly displayedColumns = ['tipo', 'esperado', 'recibidoFacturado', 'mensaje'];
  readonly ThreeWayMatchStatus = ThreeWayMatchStatus;
  readonly ThreeWayMatchDiscrepancyType = ThreeWayMatchDiscrepancyType;

  loadMatchResult(): void {
    if (this.view().kind === 'error') this.retry.next();
  }

  getStatusClass(status: ThreeWayMatchStatus): string {
    switch (status) {
      case ThreeWayMatchStatus.Pendiente: return 'status-pendiente';
      case ThreeWayMatchStatus.Aprobado: return 'status-aprobado';
      case ThreeWayMatchStatus.Discrepancia: return 'status-discrepancia';
      default: return '';
    }
  }

  getStatusLabel(status: ThreeWayMatchStatus): string {
    switch (status) {
      case ThreeWayMatchStatus.Pendiente: return 'Pendiente';
      case ThreeWayMatchStatus.Aprobado: return 'Aprobado';
      case ThreeWayMatchStatus.Discrepancia: return 'Discrepancia';
      default: return 'Desconocido';
    }
  }

  getDiscrepancyTypeLabel(type: ThreeWayMatchDiscrepancyType): string {
    switch (type) {
      case ThreeWayMatchDiscrepancyType.Cantidad: return 'Cantidad';
      case ThreeWayMatchDiscrepancyType.Precio: return 'Precio';
      case ThreeWayMatchDiscrepancyType.Descuento: return 'Descuento';
      case ThreeWayMatchDiscrepancyType.Impuesto: return 'Impuesto';
      case ThreeWayMatchDiscrepancyType.Moneda: return 'Moneda';
      default: return 'Desconocido';
    }
  }
}
