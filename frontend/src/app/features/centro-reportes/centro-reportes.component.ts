import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Component, OnInit, inject, ChangeDetectionStrategy, DestroyRef, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink, RouterLinkActive, RouterOutlet, type Data } from '@angular/router';
import { defaultIfEmpty, type Subscription } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';

@Component({
  selector: 'app-centro-reportes',
  standalone: true,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './centro-reportes.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './centro-reportes.component.scss'
})
export class CentroReportesComponent implements OnInit {
  readonly permisosRuntime = inject(PermisosRuntimeService);
  private readonly tenant = inject(TenantContextService);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly contextoInicial = this.tenant.contextoVerificado();
  private consulta: Subscription | null = null;
  readonly estado = signal<'cargando' | 'listo' | 'error'>('cargando');

  ngOnInit(): void {
    // cargado() also describes a failed permission request. On the parent
    // route there is no permission guard, so explicitly verify the result.
    // A guarded child can reuse its verified, still-authorized navigation.
    const hija = this.ruta.snapshot.firstChild;
    if (hija && this.contextoVigente && this.permisosRuntime.cargado() &&
        this.permiteHija(hija.data)) this.estado.set('listo');
    else this.recargar();
  }

  get contextoVigente(): boolean {
    return !this.destroyRef.destroyed && !!this.contextoInicial &&
      this.contextoInicial === this.tenant.contextoVerificado();
  }

  get permisosListos(): boolean {
    return this.contextoVigente && this.estado() === 'listo' && this.permisosRuntime.cargado();
  }

  get rutaActivaPermitida(): boolean {
    if (!this.permisosListos) return false;
    const hija = this.ruta.snapshot.firstChild;
    return !hija || this.permiteHija(hija.data);
  }

  private permiteHija(data: Data): boolean {
    const modulo = data['modulo'];
    const accion = data['accion'];
    return typeof modulo === 'string' && typeof accion === 'string' &&
      this.permisosRuntime.puede(modulo, accion) &&
      (data['soloAdministrador'] !== true || this.permisosRuntime.esAdministrador());
  }

  recargar(): void {
    this.consulta?.unsubscribe();
    this.estado.set('cargando');
    if (!this.contextoVigente) return;
    this.consulta = this.permisosRuntime.cargar().pipe(
      defaultIfEmpty(false), takeUntilDestroyed(this.destroyRef)
    ).subscribe({
      next: ok => this.estado.set(ok === true && this.contextoVigente &&
        this.permisosRuntime.cargado() ? 'listo' : 'error'),
      error: () => this.estado.set('error')
    });
  }

  puedeVerFinancieros(): boolean {
    return this.permisosListos && this.permisosRuntime.puede('Finanzas', 'Ver');
  }

  puedeVerAdministrativos(): boolean {
    return this.permisosListos && this.permisosRuntime.esAdministrador() &&
      this.permisosRuntime.puede('ReportesAdministrativos', 'Ver');
  }

  puedeVerInventario(): boolean {
    return this.permisosListos && this.permisosRuntime.puede('Inventario', 'Ver');
  }

  puedeVerKardex(): boolean {
    return this.permisosListos && this.permisosRuntime.puede('MovimientosInventario', 'ConsultarHistorial');
  }

  puedeVerVentas(): boolean {
    return this.permisosListos && this.permisosRuntime.puede('Ventas', 'Ver');
  }

  puedeVerCompras(): boolean {
    return this.permisosListos && this.permisosRuntime.puede('Compras', 'Ver');
  }

  tieneReportesDisponibles(): boolean {
    return this.puedeVerFinancieros() || this.puedeVerAdministrativos() ||
      this.puedeVerInventario() || this.puedeVerKardex() ||
      this.puedeVerVentas() || this.puedeVerCompras();
  }
}
