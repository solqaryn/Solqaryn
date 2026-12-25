import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Component, Inject, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

export interface AnularDialogData {
  title: string;
  message: string;
}

@Component({
  selector: 'app-anular-dialog',
  standalone: true,
  imports: [MatIconModule, MatTooltipModule, FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p>{{ data.message }}</p>
      <mat-form-field appearance="outline" style="width: 100%">
        <mat-label>Motivo de anulación</mat-label>
        <textarea matInput [(ngModel)]="motivo" rows="2"></textarea>
      </mat-form-field>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-icon-button [mat-dialog-close]="undefined" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">close</mat-icon></button>
      <button mat-icon-button color="warn" [mat-dialog-close]="motivo" [disabled]="!motivo.trim()" aria-label="Anular" title="Anular" matTooltip="Anular"><mat-icon aria-hidden="true">cancel</mat-icon></button>
    </mat-dialog-actions>
  `
})
export class AnularDialogComponent {
  motivo = '';
  constructor(@Inject(MAT_DIALOG_DATA) public data: AnularDialogData, public ref: MatDialogRef<AnularDialogComponent>) {}
}
