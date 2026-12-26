import {FormatoRegionalService} from "../localizacion/formato-regional.service";
import {fechaRegional} from "../localizacion/formato-regional";
import { Component, Directive, DestroyRef, Injector, TemplateRef, ChangeDetectionStrategy, effect, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RegistroHistorialComercial } from '../../services/historial-comercial.service';
import { HistorialComercialButtonComponent } from '../historial-comercial/historial-comercial-button.component';
import { GaleriaLecturaComponent } from '../galeria-lectura/galeria-lectura.component';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { CategoriaService } from '../../services/categoria.service';
import { CategoriaImagen } from '../../core/models/categoria.model';
import { modalInstitucional } from '../modal-institucional/modal-institucional';

export type ValorConsulta = string | number | boolean | null | undefined | readonly (string | number)[];
export interface ConsultaRegistro {
  titulo: string;
  campos: Readonly<Record<string, ValorConsulta>>;
  categoriaId?: number;
  galeriaPrivada?: TemplateRef<unknown>;
  historial?: RegistroHistorialComercial;
}

/** Sólo los campos binarios de activación declarados como booleanos son interruptores.
 * Los estados comerciales, inventario, fechas y demás booleanos siguen siendo datos de consulta. */
export function estadoBinarioConsulta(campo:readonly [string,ValorConsulta]):boolean|null {
  const [nombre,valor]=campo;
  return /^(Estado|Activo|Activa)$/i.test(nombre.trim())&&typeof valor==='boolean' ? valor : null;
}

export function mostrarValorConsulta(valor: ValorConsulta,locale?:string|null,zona?:string|null): string {
  if (valor == null || valor === '') return '—';
  if (typeof valor === 'boolean') return valor ? 'Sí' : 'No';
  if (typeof valor === 'object') return valor.length ? valor.join(', ') : 'Ninguno';
  if (typeof valor === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(valor)) {
    const fecha = new Date(valor);
    if (!Number.isNaN(fecha.getTime())) return fechaRegional(valor,locale,zona,'short')??String(valor);
  }
  return String(valor);
}

@Component({
  selector: 'app-consulta-registro-dialog',
  standalone: true,
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatSlideToggleModule, MatProgressSpinnerModule, NgTemplateOutlet, GaleriaLecturaComponent, HistorialComercialButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 mat-dialog-title>{{ data.titulo }}</h2>
    <mat-dialog-content>
      <p class="consulta-nota"><mat-icon aria-hidden="true">visibility</mat-icon> Información de solo lectura</p>
      <div class="consulta-overview" [class.con-galeria]="!!data.categoriaId || !!data.galeriaPrivada">
        @if (data.galeriaPrivada; as galeria) {
          <ng-container [ngTemplateOutlet]="galeria"></ng-container>
        } @else if (data.categoriaId) {
          <section class="consulta-galeria" aria-label="Imágenes de la categoría">
            <h3>Imágenes de la categoría</h3>
            @if (cargando()) {
              <div role="status"><mat-spinner diameter="24"></mat-spinner> Cargando imágenes…</div>
            } @else if (errorGaleria()) {
              <p role="alert">No fue posible consultar las imágenes. Cierra y vuelve a abrir el detalle para reintentar.</p>
            } @else {
              <app-galeria-lectura [imagenes]="imagenes()"></app-galeria-lectura>
            }
          </section>
        }
      <dl class="consulta-campos">
        @for (campo of campos; track campo[0]) {
          <div><dt>{{ campo[0] }}</dt><dd>@if(estadoBinario(campo)!==null){<mat-slide-toggle class="status-toggle" [checked]="estadoBinario(campo)===true" [disabled]="true" [aria-label]="estadoBinario(campo)?'Activo':'Inactivo'" title="Estado de solo lectura"></mat-slide-toggle>}@else{ {{ mostrar(campo[1]) }} }</dd></div>
        }
      </dl>
      </div>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (data.historial; as registro) {
        <app-historial-comercial-button [registro]="registro" [titulo]="data.titulo"></app-historial-comercial-button>
      }
      <button mat-button type="button" mat-dialog-close>Cerrar</button>
    </mat-dialog-actions>
  `,
  styles: [`
    .consulta-nota{display:flex;align-items:center;gap:8px;margin:0 0 16px;color:var(--color-text-secondary,inherit)}
    .consulta-nota mat-icon{color:var(--color-primary);flex:none}
    .consulta-campos{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 20px;margin:0}
    .consulta-campos div{min-width:0;padding:12px 0;border-bottom:1px solid var(--color-border,rgba(127,127,127,.25))}
    dt{font-size:.8rem;font-weight:500;color:var(--color-text-secondary,inherit);margin:0 0 5px}
    dd{margin:0;font-weight:600;overflow-wrap:anywhere;white-space:pre-wrap}
    .consulta-overview.con-galeria{display:grid;grid-template-columns:minmax(0,320px) minmax(0,1fr);gap:clamp(16px,3vw,32px);align-items:start}
    .consulta-overview > *{min-width:0}
    .consulta-galeria h3{font-size:1rem;margin:0 0 12px}
    @media(max-width:760px){.consulta-overview.con-galeria{grid-template-columns:minmax(0,1fr)}}
    @media(max-width:480px){.consulta-campos{grid-template-columns:1fr}}
  `]
})
export class ConsultaRegistroDialog {
  readonly data = inject<ConsultaRegistro>(MAT_DIALOG_DATA);
  readonly campos = Object.entries(this.data.campos);
  private readonly regional=inject(FormatoRegionalService);
  readonly mostrar=(v:ValorConsulta)=>mostrarValorConsulta(v,this.regional.estado().locale,this.regional.estado().zona);
  readonly estadoBinario=estadoBinarioConsulta;
  readonly imagenes = signal<CategoriaImagen[]>([]);
  readonly cargando = signal(false);
  readonly errorGaleria = signal(false);
  private readonly dialogRef = inject(MatDialogRef<ConsultaRegistroDialog>);
  private readonly tenant = inject(TenantContextService);
  private readonly categoria = inject(CategoriaService);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    const contexto = this.tenant.contextoVerificado();
    effect(() => {
      const actual = this.tenant.contextoVerificado();
      if (!actual || actual.empresaId !== contexto?.empresaId || actual.usuarioId !== contexto?.usuarioId || actual.rolId !== contexto?.rolId) this.dialogRef.close();
    });
    if (this.data.categoriaId) {
      this.cargando.set(true);
      this.categoria.obtenerGaleria(this.data.categoriaId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: res => {
          if (res.success && res.data) this.imagenes.set(res.data.imagenes);
          else this.errorGaleria.set(true);
          this.cargando.set(false);
        },
        error: () => { this.errorGaleria.set(true); this.cargando.set(false); }
      });
    }
  }
}

@Directive({
  selector: 'button[appConsultaRegistro]',
  standalone: true,
  host: { '(click)': 'abrir()' }
})
export class ConsultaRegistroDirective {
  readonly appConsultaRegistro = input.required<ConsultaRegistro>();
  private readonly injector = inject(Injector);

  abrir(): void {
    const tenant = this.injector.get(TenantContextService);
    if (!tenant.tieneContextoVerificado()) return;
    const registro = this.appConsultaRegistro();
    this.injector.get(MatDialog).open(ConsultaRegistroDialog, modalInstitucional(registro.categoriaId || registro.galeriaPrivada ? 'l' : 'm', {
      data: { ...registro, campos: { ...registro.campos } },
      autoFocus: 'dialog'
    }));
  }
}
