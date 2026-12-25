import { Injectable, Component, Inject, ChangeDetectionStrategy, HostListener } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DOCUMENT } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { firstValueFrom } from 'rxjs';
import { restaurarFocoInstitucional } from '../modal-institucional/foco-institucional';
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
  soloAceptar?: boolean;
  entrada?: { etiqueta: string; valor?: string; requerida?: boolean };
}

@Component({
  selector: 'app-alert-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatTooltipModule, MatFormFieldModule, MatInputModule],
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
        @if(!data.soloAceptar){<button class="app-alert__cancel" mat-icon-button type="button" (click)="cancelar()"
          [attr.aria-label]="etiquetaCancelar" [matTooltip]="etiquetaCancelar" [title]="etiquetaCancelar">
          <mat-icon aria-hidden="true">{{ iconoCancelar }}</mat-icon>
        </button>}
        <button
          class="app-alert__confirm"
          [class.app-alert__confirm--danger]="tipoNormalizado === 'error'"
          mat-icon-button
          type="button"
          [attr.aria-label]="etiquetaConfirmar" [matTooltip]="etiquetaConfirmar" [title]="etiquetaConfirmar"
          [disabled]="!!data.entrada?.requerida && !valor.trim()"
          (click)="confirmar()">
          <mat-icon aria-hidden="true">{{ iconoConfirmar }}</mat-icon>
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
      flex: 0 0 auto;
      width: 44px;
      height: 44px;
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
        flex-direction: row;
        flex-wrap: wrap;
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

  get etiquetaCancelar(): string { return this.data.cancelarTexto || 'Cancelar'; }
  get etiquetaConfirmar(): string { return this.data.confirmarTexto || 'Confirmar'; }

  get iconoCancelar(): string {
    const etiqueta = this.etiquetaCancelar.toLocaleLowerCase('es');
    return etiqueta.startsWith('volver') ? 'arrow_back' :
      etiqueta.startsWith('continuar editando') ? 'edit' : 'close';
  }

  get iconoConfirmar(): string {
    const palabra = this.etiquetaConfirmar.toLocaleLowerCase('es').trim().split(/\s+/)[0];
    const iconos: Readonly<Record<string, string>> = {
      abrir: 'open_in_new', crear: 'add', editar: 'edit', guardar: 'save',
      salvar: 'save', eliminar: 'delete_outline', borrar: 'delete_outline',
      descartar: 'delete_outline', cerrar: 'close', volver: 'arrow_back',
      cancelar: 'cancel', restaurar: 'restore', activar: 'check_circle',
      desactivar: 'block', bloquear: 'lock', desbloquear: 'lock_open',
      asignar: 'assignment_turned_in', anular: 'cancel', exportar: 'download',
      descargar: 'download', publicar: 'publish', enviar: 'send',
      aplicar: 'check', confirmar: 'check', aceptar: 'check'
    };
    return iconos[palabra] ?? 'check';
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
      autoFocus: data.entrada ? 'first-tabbable' : data.soloAceptar ? '.app-alert__confirm' : '.app-alert__cancel'
    })).afterClosed(), { defaultValue: null });
    // Material restores focus as the overlay closes. A caller may still have
    // its opener disabled until the awaited rejection releases its busy state.
    // Retry focus only on rejection, only on the same surviving surface,
    // and never steal focus after a new user interaction.
    if (resultado !== true && !(typeof resultado === 'string' && resultado.trim()) && origen instanceof HTMLElement) {
      restaurarFocoInstitucional(this.document, origen, contenedor);
    }
    return resultado;
  }

  async confirmar(data: AppAlertData): Promise<boolean> {
    const result = await this.abrir(data);
    return result === true;
  }

  /** Resultado de una operación, no una segunda decisión de escritura. */
  async notificar(data: AppAlertData): Promise<void> {
    await this.abrir({ ...data, entrada: undefined, soloAceptar: true, confirmarTexto: 'Aceptar', tipo: data.tipo ?? 'info' });
  }

  async solicitarTexto(data: AppAlertData): Promise<string | null> {
    const result = await this.abrir(data);
    return typeof result === 'string' && result.trim() ? result.trim() : null;
  }
}
