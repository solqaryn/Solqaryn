import { ChangeDetectionStrategy, Component, DestroyRef, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatDialog } from '@angular/material/dialog';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { RegistroHistorialComercial, registroHistorialValido } from '../../services/historial-comercial.service';
import { modalInstitucional } from '../modal-institucional/modal-institucional';

@Component({
  selector: 'app-historial-comercial-button',
  standalone: true,
  imports: [MatButtonModule, MatIconModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button mat-stroked-button type="button" [disabled]="!tenant.tieneContextoVerificado()" (click)="abrir()">
      <mat-icon aria-hidden="true">history</mat-icon> Historial comercial
    </button>
  `
})
export class HistorialComercialButtonComponent {
  readonly registro = input.required<RegistroHistorialComercial>();
  readonly titulo = input.required<string>();
  readonly abrirEvidencia = input<(id:string)=>void>();
  readonly puedeAbrirEvidencia = input<(id:string)=>boolean>();
  protected readonly tenant = inject(TenantContextService);
  private readonly dialog = inject(MatDialog);
  private readonly destroyRef = inject(DestroyRef);
  private abriendo = false;

  async abrir(): Promise<void> {
    const contexto = this.tenant.contextoVerificado();
    const registro = { ...this.registro() };
    const titulo = this.titulo();
    if (!contexto || !registroHistorialValido(registro) || this.abriendo) return;
    this.abriendo = true;
    try {
      const { HistorialComercialDialogComponent } = await import('./historial-comercial-dialog.component');
      if (this.destroyRef.destroyed || this.tenant.contextoVerificado() !== contexto) return;
      this.dialog.open(HistorialComercialDialogComponent, modalInstitucional('l', {
        data: { registro, titulo, contexto, abrirEvidencia: this.abrirEvidencia(), puedeAbrirEvidencia: this.puedeAbrirEvidencia() }, autoFocus: 'dialog'
      }));
    } finally { this.abriendo = false; }
  }
}
