import { Injectable, Component, Inject, ChangeDetectionStrategy, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DOCUMENT } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { modalInstitucional } from '../modal-institucional/modal-institucional';

export type AppAlertKind = 'info' | 'success' | 'warning' | 'error' | 'confirm';
type LegacyAlertKind = 'advertencia' | 'peligro';

export interface AppAlertData {
  titulo: string;
  mensaje: string;
  detalle?: string;
  tipo?: AppAlertKind | LegacyAlertKind;
  confirmarTexto?: string;
  cancelarTexto?: string;
  entrada?: { etiqueta: string; valor?: string; requerida?: boolean };
}

@Component({
  selector: 'app-alert-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ data.titulo }}</h2>
    <mat-dialog-content class="app-alert" [class]="'app-alert app-alert--' + tipoNormalizado">
      <header>
        <span class="app-alert__icon" aria-hidden="true"><mat-icon>{{ icono }}</mat-icon></span>
        <p [id]="ref.id + '-mensaje'">{{ data.mensaje }}</p>
      </header>

      @if (data.detalle) {
        <div class="app-alert__detail" [id]="ref.id + '-detalle'">{{ data.detalle }}</div>
      }

      @if (data.entrada) {
        <mat-form-field appearance="outline">
          <mat-label>{{ data.entrada.etiqueta }}</mat-label>
          <input
            matInput
            [(ngModel)]="valor"
            [required]="!!data.entrada.requerida"
            maxlength="300"
            autocomplete="off"
            autofocus>
          <mat-hint align="end">{{ valor.length }}/300</mat-hint>
        </mat-form-field>
      }

    </mat-dialog-content>
    <mat-dialog-actions align="end">
        <button class="app-alert__cancel" mat-button type="button" (click)="cancelar()">
          {{ data.cancelarTexto || 'Cancelar' }}
        </button>
        <button
          class="app-alert__confirm"
          [class.app-alert__confirm--danger]="tipoNormalizado === 'error'"
          mat-flat-button
          type="button"
          [disabled]="!!data.entrada?.requerida && !valor.trim()"
          (click)="confirmar()">
          {{ data.confirmarTexto || 'Confirmar' }}
        </button>
    </mat-dialog-actions>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host {
      display: block;
      background: var(--color-surface);
      color: var(--color-text);
    }

    .app-alert {
      width: 100%;
      padding: clamp(18px, 4vw, 26px);
      background: var(--color-surface);
      color: var(--color-text);
    }

    .app-alert header {
      display: flex;
      gap: 14px;
      align-items: flex-start;
    }

    .app-alert__icon {
      width: 42px;
      height: 42px;
      flex: 0 0 42px;
      display: grid;
      place-items: center;
      border-radius: 50%;
      background: color-mix(in srgb, var(--color-info) 14%, var(--color-surface));
      color: var(--color-info);
    }

    .app-alert__icon mat-icon {
      color: currentColor !important;
    }

    .app-alert--success .app-alert__icon {
      background: color-mix(in srgb, var(--color-success) 14%, var(--color-surface));
      color: var(--color-success);
    }

    .app-alert--warning .app-alert__icon,
    .app-alert--confirm .app-alert__icon {
      background: color-mix(in srgb, var(--color-warning) 16%, var(--color-surface));
      color: color-mix(in srgb, var(--color-warning) 78%, var(--color-text));
    }

    .app-alert--error .app-alert__icon {
      background: color-mix(in srgb, var(--color-danger) 14%, var(--color-surface));
      color: var(--color-danger);
    }

    .app-alert h2 {
      margin: 0 0 6px;
      color: var(--color-text);
      font-size: 20px;
      line-height: 1.2;
    }

    .app-alert p {
      margin: 0;
      color: var(--color-text-muted);
      line-height: 1.55;
      overflow-wrap: anywhere;
    }

    .app-alert__detail {
      margin: 18px 0 0;
      padding: 12px 14px;
      border: 1px solid var(--color-border);
      border-radius: 9px;
      background: var(--color-bg);
      color: var(--color-text);
      line-height: 1.5;
      overflow-wrap: anywhere;
    }

    mat-form-field {
      display: block;
      width: 100%;
      margin-top: 20px;
    }

    mat-dialog-actions {
      display: flex;
      justify-content: flex-end;
      gap: 10px;
      margin-top: 0;
    }

    mat-dialog-actions button {
      min-width: 104px;
      min-height: 42px;
      font-weight: 700;
    }

    .app-alert__cancel {
      --mdc-text-button-label-text-color: var(--color-text);
      color: var(--color-text) !important;
      border: 1px solid var(--color-border);
      background: var(--color-surface) !important;
    }

    .app-alert__confirm {
      --mdc-filled-button-container-color: var(--color-primary);
      --mdc-filled-button-label-text-color: var(--color-on-primary, #ffffff);
      background: var(--color-primary) !important;
      color: var(--color-on-primary, #ffffff) !important;
    }

    .app-alert__confirm--danger {
      --mdc-filled-button-container-color: var(--color-danger);
      --mdc-filled-button-label-text-color: var(--color-on-danger, #ffffff);
      background: var(--color-danger) !important;
      color: var(--color-on-danger, #ffffff) !important;
    }

    .app-alert__confirm:disabled {
      opacity: 0.62;
    }

    @media (max-width: 480px) {
      .app-alert header {
        gap: 10px;
      }

      .app-alert__icon {
        width: 36px;
        height: 36px;
        flex-basis: 36px;
      }

      .app-alert h2 {
        font-size: 18px;
      }

      mat-dialog-actions {
        flex-direction: column-reverse;
      }

      mat-dialog-actions button {
        width: 100%;
      }
    }
  `]
})
export class AppAlertDialogComponent {
  valor: string;
  private resuelto = false;

  constructor(
    @Inject(MAT_DIALOG_DATA) public data: AppAlertData,
    public ref: MatDialogRef<AppAlertDialogComponent>
  ) {
    this.valor = data.entrada?.valor ?? '';
  }

  get tipoNormalizado(): AppAlertKind {
    if (this.data.tipo === 'advertencia') return 'warning';
    if (this.data.tipo === 'peligro') return 'error';
    return this.data.tipo ?? 'info';
  }

  get icono(): string {
    switch (this.tipoNormalizado) {
      case 'success': return 'check_circle';
      case 'warning': return 'warning';
      case 'error': return 'error';
      case 'confirm': return 'help';
      default: return 'info';
    }
  }

  confirmar(): void {
    if (this.resuelto || (this.data.entrada?.requerida && !this.valor.trim())) return;
    this.resuelto = true;
    this.ref.close(this.data.entrada ? this.valor.trim() : true);
  }

  cancelar(): void {
    if (this.resuelto) return;
    this.resuelto = true;
    this.ref.close(null);
  }

  @HostListener('keydown.escape', ['$event'])
  rechazarConEscape(event: Event): void {
    event.preventDefault();
    event.stopPropagation();
    this.cancelar();
  }
}

@Injectable({ providedIn: 'root' })
export class AppAlertService {
  private secuencia = 0;
  constructor(private dialog: MatDialog, @Inject(DOCUMENT) private document: Document) {}

  private async abrir(data: AppAlertData) {
    const origen = this.document.activeElement;
    const contenedor = origen?.closest('mat-dialog-container') ?? null;
    const id = 'solqaryn-alerta-' + (++this.secuencia);
    const resultado = await firstValueFrom(this.dialog.open(AppAlertDialogComponent, modalInstitucional('s', {
      id, role: 'dialog',
      ariaDescribedBy: id + '-mensaje' + (data.detalle ? ' ' + id + '-detalle' : ''),
      data: { ...data, tipo: data.tipo ?? 'confirm' },
      autoFocus: data.entrada ? 'first-tabbable' : '.app-alert__cancel'
    })).afterClosed(), { defaultValue: null });
    // Material restores focus as the overlay closes. A caller may still have
    // its opener disabled until the awaited rejection releases its busy state.
    // Retry focus only on rejection, only on the same surviving surface,
    // and never steal focus after a new user interaction.
    if (resultado !== true && !(typeof resultado === 'string' && resultado.trim()) && origen instanceof HTMLElement) {
      this.restaurarFocoRechazado(origen, contenedor);
    }
    return resultado;
  }

  private restaurarFocoRechazado(origen: HTMLElement, contenedor: Element | null): void {
    const vista = this.document.defaultView;
    if (!vista || origen === this.document.body || origen === this.document.documentElement) return;
    let detenido = false;
    const terminar = () => {
      detenido = true;
      this.document.removeEventListener('pointerdown', terminar, true);
      this.document.removeEventListener('keydown', terminar, true);
    };
    this.document.addEventListener('pointerdown', terminar, true);
    this.document.addEventListener('keydown', terminar, true);
    const intentar = (intento: number) => {
      if (detenido) return;
      const modales = this.document.querySelectorAll('mat-dialog-container');
      const actual = modales.length ? modales[modales.length - 1] : null;
      if (!origen.isConnected || actual !== contenedor || origen.closest('[inert]') || intento >= 10) {
        terminar(); return;
      }
      if (origen.matches(':disabled,[aria-disabled="true"]')) {
        vista.requestAnimationFrame(() => intentar(intento + 1));
        return;
      }
      if (this.document.activeElement !== origen) origen.focus({ preventScroll: true });
      terminar();
    };
    // Two frames give the calling async continuation and Angular rendering a turn
    // to restore the button without introducing a long user-visible delay.
    vista.requestAnimationFrame(() => vista.requestAnimationFrame(() => intentar(0)));
  }

  async confirmar(data: AppAlertData): Promise<boolean> {
    const result = await this.abrir(data);
    return result === true;
  }

  async solicitarTexto(data: AppAlertData): Promise<string | null> {
    const result = await this.abrir(data);
    return typeof result === 'string' && result.trim() ? result.trim() : null;
  }
}
