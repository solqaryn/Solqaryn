import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule } from '@angular/material/dialog';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, OnInit, signal, computed, effect, ChangeDetectionStrategy } from '@angular/core';
import { Subscription, take, defaultIfEmpty } from 'rxjs';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { UsuarioService } from '../../services/usuario.service';
import { UsuarioDetalle } from '../../core/models/usuario.model';

@Component({
  selector: 'app-usuario-detail',
  standalone: true,
  imports: [FechaRegionalPipe, MatSlideToggleModule, MatTooltipModule, MatDialogModule,CommonModule, RouterLink, MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  templateUrl: './usuario-detail.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './usuario-detail.component.scss'
})
export class UsuarioDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('Usuarios');
  private readonly registro = signal<UsuarioDetalle | null>(null);
  readonly usuario = computed(() => this.editor.valido('Ver') ? this.registro() : null);
  readonly loading = signal(true);
  readonly notFound = signal(false);
  readonly errorConsulta = signal(false);
  private idActual = 0;
  private consulta = 0;
  private lectura?: Subscription;

  constructor(private usuarioService: UsuarioService, private route: ActivatedRoute) {
    effect(() => {
      if (!this.editor.valido('Ver') && this.editor.ref) this.editor.cerrar(false);
    });
  }

  ngOnInit(): void {
    if (this.editor.ref) {
      this.cargar(this.editor.id);
    } else {
      this.route.paramMap.pipe(takeUntilDestroyed(this.editor.destroyRef)).subscribe(params =>
        this.cargar(params.get('id')));
    }
  }

  reintentar(): void { this.cargar(this.idActual); }

  private cargar(valor: string | number | null | undefined): void {
    const consulta = ++this.consulta;
    this.lectura?.unsubscribe();
    this.registro.set(null);
    this.loading.set(false);
    this.notFound.set(false);
    this.errorConsulta.set(false);
    const texto = String(valor ?? '');
    const id = /^[1-9][0-9]*$/.test(texto) ? Number(texto) : 0;
    this.idActual = id;
    if (!this.editor.valido('Ver')) {
      if (this.editor.ref) this.editor.cerrar(false);
      return;
    }
    if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) {
      this.notFound.set(true);
      return;
    }
    this.loading.set(true);
    const vigente = () => consulta === this.consulta && this.editor.valido('Ver');
    const fallo = () => {
      if (!vigente()) return;
      this.loading.set(false);
      this.errorConsulta.set(true);
    };
    this.lectura = this.usuarioService.getById(id).pipe(take(1), defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef)).subscribe({
      next: res => {
        if (!vigente()) return;
        const u = res?.data;
        if (res?.success !== true || !u || u.id !== id ||
            typeof u.nombreUsuario !== 'string' || !u.nombreUsuario.trim() ||
            typeof u.nombreCompleto !== 'string' || typeof u.rol !== 'string' ||
            typeof u.activo !== 'boolean' || typeof u.bloqueado !== 'boolean' ||
            typeof u.fechaCreacion !== 'string' || !Number.isFinite(Date.parse(u.fechaCreacion))) {
          fallo(); return;
        }
        this.registro.set(u);
        this.loading.set(false);
      },
      error: err => {
        if (!vigente()) return;
        if (err?.status === 404) { this.notFound.set(true); this.loading.set(false); }
        else fallo();
      }
    });
  }
}
