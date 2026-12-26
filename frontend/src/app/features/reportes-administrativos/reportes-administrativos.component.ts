import {NumeroRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { CommonModule } from '@angular/common';
import { Component, OnInit, OnDestroy, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { forkJoin, Subscription } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatTabsModule } from '@angular/material/tabs';
import { MatTooltipModule } from '@angular/material/tooltip';
import {
  AuditoriaResumen,
  ResumenAdministrativo,
  RolPermisosReporte,
  UsuarioAccesoReporte
} from '../../core/models/reporte-administrativo.model';
import { ReporteAdministrativoService } from '../../services/reporte-administrativo.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';

@Component({
  selector: 'app-reportes-administrativos',
  standalone: true,
  imports: [NumeroRegionalPipe,
    CommonModule,
    FormsModule,
    MatButtonModule,
    MatChipsModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatTableModule,
    MatTabsModule,
    MatTooltipModule
  ],
  templateUrl: './reportes-administrativos.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './reportes-administrativos.component.scss'
})
export class ReportesAdministrativosComponent implements OnInit, OnDestroy {
  private readonly service = inject(ReporteAdministrativoService);
  private readonly tenant = inject(TenantContextService);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private rangoCargado: { desde: string; hasta: string } | null = null;
  private contextoVigente(): boolean {
    return !this.destruido && !!this.contextoInicial?.esAdministrador && this.tenant.contextoVerificado() === this.contextoInicial;
  }
  private latestLoadId = 0;
  private consulta?: Subscription;
  private descarga?: Subscription;
  private destruido = false;

  private readonly _loading = signal(true);
  readonly loading = computed(() => this.contextoVigente() ? this._loading() : false);
  private readonly _exporting = signal<string | null>(null);
  readonly exporting = computed(() => this.contextoVigente() ? this._exporting() : null);
  private readonly _error = signal<string | null>(null);
  readonly error = computed(() => this.contextoVigente() ? this._error() : 'El contexto administrativo cambió. Vuelve a abrir la sección.');
  private readonly _resumen = signal<ResumenAdministrativo | null>(null);
  readonly resumen = computed(() => this.contextoVigente() ? this._resumen() : null);
  private readonly _usuarios = signal<UsuarioAccesoReporte[]>([]);
  readonly usuarios = computed(() => this.contextoVigente() ? this._usuarios() : []);
  private readonly _roles = signal<RolPermisosReporte[]>([]);
  readonly roles = computed(() => this.contextoVigente() ? this._roles() : []);
  private readonly _auditoria = signal<AuditoriaResumen | null>(null);
  readonly auditoria = computed(() => this.contextoVigente() ? this._auditoria() : null);
  private readonly _rolExpandido = signal<number | null>(null);
  readonly rolExpandido = computed(() => this.contextoVigente() ? this._rolExpandido() : null);

  desde = this.fechaInput(new Date(Date.now() - 29 * 24 * 60 * 60 * 1000));
  hasta = this.fechaInput(new Date());
  filtroUsuarios = '';
  filtroRoles = '';

  readonly columnasUsuarios = ['usuario', 'rol', 'estado', 'permisos', 'sensibles'];
  readonly columnasRoles = ['rol', 'usuarios', 'permisos', 'cobertura', 'privilegio', 'estado', 'detalle'];
  readonly columnasActividad = ['modulo', 'total', 'exitosos', 'rechazados', 'errores'];

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.destruido = true;
    ++this.latestLoadId;
    this.consulta?.unsubscribe();
    this.descarga?.unsubscribe();
  }

  private limpiarDatos(): void {
    this.rangoCargado = null;
    this._resumen.set(null);
    this._usuarios.set([]);
    this._roles.set([]);
    this._auditoria.set(null);
    this._rolExpandido.set(null);
  }

  cargar(): void {
    if (!this.contextoVigente() || this.exporting() !== null) return;
    const loadId = ++this.latestLoadId;
    this.consulta?.unsubscribe();
    this.limpiarDatos();
    this._loading.set(false);
    this._error.set(null);
    if (!this.periodoValido()) return;
    const requestedDesde = this.desde;
    const requestedHasta = this.hasta;

    this._loading.set(true);
    this._error.set(null);

    this.consulta = forkJoin({
      resumen: this.service.getResumen(requestedDesde, requestedHasta),
      usuarios: this.service.getUsuariosAccesos(),
      roles: this.service.getRolesPermisos(),
      auditoria: this.service.getAuditoriaResumen(requestedDesde, requestedHasta)
    }).subscribe({
      next: ({ resumen, usuarios, roles, auditoria }) => {
        if (loadId !== this.latestLoadId || !this.contextoVigente()) return;
        if (requestedDesde !== this.desde || requestedHasta !== this.hasta) {
          this.cargar();
          return;
        }

        if (resumen?.success !== true || usuarios?.success !== true || roles?.success !== true || auditoria?.success !== true ||
            !resumen.data || !Array.isArray(resumen.data.alertas) || !Array.isArray(resumen.data.actividadPorModulo) ||
            !Array.isArray(usuarios.data) || !usuarios.data.every(u => u && Number.isSafeInteger(u.usuarioId) &&
              [u.nombreUsuario, u.nombreCompleto, u.rol, u.estadoAcceso].every(v => typeof v === 'string')) ||
            !Array.isArray(roles.data) || !roles.data.every(r => r && Number.isSafeInteger(r.rolId) &&
              [r.rol, r.nivelPrivilegio, r.estadoConfiguracion].every(v => typeof v === 'string') &&
              Array.isArray(r.permisos) && r.permisos.every(v => typeof v === 'string')) ||
            !auditoria.data || !Array.isArray(auditoria.data.porModulo) || !Array.isArray(auditoria.data.porAccion)) {
          this._error.set('No se pudo verificar la respuesta de los reportes administrativos. Actualiza para reintentar.');
          this._loading.set(false);
          return;
        }
        this.rangoCargado = { desde: requestedDesde, hasta: requestedHasta };
        this._resumen.set(resumen.data);
        this._usuarios.set(usuarios.data);
        this._roles.set(roles.data);
        this._auditoria.set(auditoria.data);
        this._loading.set(false);
      },
      error: (err) => {
        if (loadId !== this.latestLoadId || !this.contextoVigente()) return;
        if (requestedDesde !== this.desde || requestedHasta !== this.hasta) {
          this.cargar();
          return;
        }

        this._error.set(err?.error?.message ?? 'No fue posible cargar los reportes administrativos.');
        this._loading.set(false);
      }
    });
  }

  usuariosFiltrados(): UsuarioAccesoReporte[] {
    const termino = this.filtroUsuarios.trim().toLocaleLowerCase();
    if (!termino) return this.usuarios();
    return this.usuarios().filter(item =>
      item.nombreUsuario.toLocaleLowerCase().includes(termino) ||
      item.nombreCompleto.toLocaleLowerCase().includes(termino) ||
      item.rol.toLocaleLowerCase().includes(termino) ||
      item.estadoAcceso.toLocaleLowerCase().includes(termino)
    );
  }

  rolesFiltrados(): RolPermisosReporte[] {
    const termino = this.filtroRoles.trim().toLocaleLowerCase();
    if (!termino) return this.roles();
    return this.roles().filter(item =>
      item.rol.toLocaleLowerCase().includes(termino) ||
      item.nivelPrivilegio.toLocaleLowerCase().includes(termino) ||
      item.estadoConfiguracion.toLocaleLowerCase().includes(termino)
    );
  }

  toggleRol(id: number): void {
    if (this.roles().some(r => r.rolId === id)) this._rolExpandido.set(this.rolExpandido() === id ? null : id);
  }

  exportar(tipo: 'usuarios' | 'roles' | 'auditoria', formato: 'csv' | 'xlsx' | 'pdf'): void {
    if (!this.contextoVigente() || this.loading() || this.exporting() !== null || !this.resumen() || !this.periodoValido()) return;
    const desde = this.desde, hasta = this.hasta;
    if (!this.rangoCargado || this.rangoCargado.desde !== desde || this.rangoCargado.hasta !== hasta) {
      this._error.set('Actualiza los reportes para exportar el período seleccionado.');
      return;
    }
    const clave = `${tipo}-${formato}`;
    this._exporting.set(clave);
    this._error.set(null);

    this.descarga = this.service.exportar(tipo, formato, desde, hasta).subscribe({
      next: response => {
        if (!this.contextoVigente() || desde !== this.desde || hasta !== this.hasta) {
          this._exporting.set(null);
          if (this.contextoVigente()) this._error.set('El período cambió durante la exportación. Actualiza los reportes.');
          return;
        }
        const blob = response.body;
        const mime = response.headers.get('Content-Type') || blob?.type || '';
        const esperado = formato === 'csv' ? 'text/csv' : formato === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
        if (!response.ok || !blob || blob.size === 0 || !mime.toLowerCase().includes(esperado)) {
          this._error.set('No se recibió un archivo válido en la exportación.');
          this._exporting.set(null);
          return;
        }

        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;

        let filename = `${tipo}-${desde}-${hasta}.${formato}`;
        const contentDisposition = response.headers.get('Content-Disposition');
        if (contentDisposition) {
          const match = contentDisposition.match(/filename="([^"]+)"|filename=([^;]+)/i);
          if (match) {
            filename = (match[1] || match[2]).trim();
          }
        }

        enlace.download = filename;
        enlace.click();
        URL.revokeObjectURL(url);
        this._exporting.set(null);
      },
      error: (err) => {
        if (this.contextoVigente()) this._error.set(err?.error?.message ?? 'No fue posible exportar el reporte.');
        this._exporting.set(null);
      }
    });
  }

  porcentaje(valor: number, total: number): number {
    if (total <= 0) return 0;
    return Math.round(valor * 100 / total);
  }

  claseEstado(valor: string): string {
    const normalizado = valor.toLocaleLowerCase();
    if (['habilitado', 'configurado', 'bajo'].includes(normalizado)) return 'estado-ok';
    if (['medio', 'media', 'sin usuarios', 'informativa'].includes(normalizado)) return 'estado-warn';
    return 'estado-danger';
  }

  private periodoValido(): boolean {
    if (!this.desde || !this.hasta) {
      this._error.set('Debes seleccionar las fechas desde y hasta.');
      return false;
    }
    if (this.desde > this.hasta) {
      this._error.set('La fecha desde no puede ser posterior a la fecha hasta.');
      return false;
    }
    return true;
  }

  private fechaInput(fecha: Date): string {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}
