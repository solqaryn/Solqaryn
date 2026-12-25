import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { take, defaultIfEmpty, finalize, defer } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { environment } from '../../../environments/environment';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { ApiResponse } from '../../core/models/api-response.model';

type Principal = 'slug' | 'subdominio' | 'dominio';
interface Publicacion {
  slug: string;
  publicada: boolean;
  subdominioHabilitado: boolean;
  dominioPropio: string | null;
  estadoDominio: 'sin-dominio' | 'pendiente' | 'verificado';
  principal: Principal;
  desafioNombre: string | null;
  desafioValor: string | null;
  version: string | null;
}

@Component({
  selector: 'app-tienda-publicacion-card',
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (tenant.contextoVerificado() && puedeVer()) {
      <section class="card" aria-labelledby="registro-tienda-titulo" [attr.aria-busy]="bloqueado()">
        <h2 id="registro-tienda-titulo">Publicación de la tienda</h2>
        @if (error()) {
          <p role="alert">{{ error() }}</p>
          @if (!registro()) { <button type="button" (click)="recargar()" [disabled]="bloqueado()" mat-icon-button aria-label="Recargar" title="Recargar" matTooltip="Recargar"><mat-icon aria-hidden="true">refresh</mat-icon></button> }
        }
        @if (mensaje()) { <p role="status">{{ mensaje() }}</p> }
        @if (registro(); as r) {
          <form (ngSubmit)="guardar()" [class.bloqueado]="bloqueado()">
            <label>Identificador de la tienda
              <input name="slug" [(ngModel)]="slug" autocomplete="off" minlength="3" maxlength="63" required
                [disabled]="bloqueado() || soloLectura()">
            </label>
            <label class="opcion"><input type="checkbox" name="publicada" [(ngModel)]="publicada"
                [disabled]="bloqueado() || soloLectura()"> Publicar tienda</label>
            <label class="opcion"><input type="checkbox" name="subdominio" [(ngModel)]="subdominio"
                [disabled]="bloqueado() || soloLectura()"> Habilitar subdominio</label>
            <label>Dominio propio
              <input name="dominio" [(ngModel)]="dominio" autocomplete="off" autocapitalize="none"
                spellcheck="false" maxlength="254" placeholder="ejemplo.com" [disabled]="bloqueado() || soloLectura()">
            </label>
            <label>Dirección principal
              <select name="principal" [(ngModel)]="principal" [disabled]="bloqueado() || soloLectura()">
                <option value="slug">Identificador en SOLQARYN</option>
                <option value="subdominio" [disabled]="!subdominio">Subdominio</option>
                <option value="dominio" [disabled]="r.estadoDominio !== 'verificado' || dominio.trim() !== r.dominioPropio">Dominio propio</option>
              </select>
            </label>
            <div class="acciones">
              @if (!soloLectura()) { <button type="submit" [disabled]="bloqueado()" mat-icon-button aria-label="Guardar registro" title="Guardar registro" matTooltip="Guardar registro"><mat-icon aria-hidden="true">save</mat-icon></button> }
              @if (r.dominioPropio && !soloLectura()) {
                <button type="button" (click)="verificar()" [disabled]="bloqueado() || dominio.trim() !== r.dominioPropio" mat-icon-button aria-label="Verificar dominio guardado" title="Verificar dominio guardado" matTooltip="Verificar dominio guardado"><mat-icon aria-hidden="true">verified</mat-icon></button>
              }
            </div>
          </form>
          @if (r.dominioPropio) {
            <p>Dominio guardado: <strong>{{ r.dominioPropio }}</strong>.
              {{ r.estadoDominio === 'verificado' ? 'Verificado' : 'Pendiente de verificar titularidad, DNS y HTTPS' }}.</p>
            @if (r.estadoDominio === 'pendiente') {
              <p>Configura este registro TXT y vincula el dominio al alojamiento autorizado:</p>
              <dl><dt>Nombre</dt><dd><code>{{ r.desafioNombre }}</code></dd>
                <dt>Valor</dt><dd><code>{{ r.desafioValor }}</code></dd></dl>
            }
          }
        } @else if (bloqueado()) { <p role="status">Cargando registro…</p> }
      </section>
    }
  `,
  styles: [`
    :host{display:block;min-width:0}.card{margin-block:1rem;padding:clamp(12px,3vw,24px);border:1px solid var(--color-border);border-radius:12px}
    h2{margin:0 0 12px;font-size:1.15rem}form,label{display:grid;gap:8px}form{max-width:540px}
    form label{min-width:0}.opcion{display:flex;align-items:center;gap:8px;min-height:36px}
    input:not([type=checkbox]),select{width:100%;box-sizing:border-box;min-height:44px;padding:8px}
    .acciones{display:flex;flex-wrap:wrap;gap:8px}button{min-height:44px;max-width:100%;white-space:normal}
    dd,code,p,strong{overflow-wrap:anywhere}
  `]
})
export class TiendaPublicacionCardComponent {
  readonly tenant = inject(TenantContextService);
  private readonly http = inject(HttpClient);
  private readonly destroy = inject(DestroyRef);
  readonly registro = signal<Publicacion | null>(null);
  readonly ocupado = signal(false);
  readonly confirmando = signal(false);
  readonly bloqueado = computed(() => this.ocupado() || this.confirmando());
  private readonly alerts = inject(AppAlertService);
  readonly error = signal('');
  readonly mensaje = signal('');
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly edicionDenegada = signal(false);
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly soloLectura = computed(() => this.edicionDenegada()
    || !this.permisos.puede('Configuracion', 'Editar'));
  slug = '';
  publicada = false;
  subdominio = false;
  dominio = '';
  principal: Principal = 'slug';
  private secuencia = 0;

  constructor() {
    effect(onCleanup => {
      const ctx = this.tenant.contextoVerificado();
      const intento = ++this.secuencia;
      this.registro.set(null);
      this.ocupado.set(false);
      this.error.set('');
      this.mensaje.set('');
      this.edicionDenegada.set(false);
      if (!ctx || !this.puedeVer()) return;
      this.ocupado.set(true);
      const sub = this.http.get<ApiResponse<Publicacion>>(this.url(ctx.empresaId))
        .pipe(takeUntilDestroyed(this.destroy)).subscribe({
          next: resp => {
            if (this.vigente(intento, ctx)) this.aceptar(resp);
          },
          error: () => {
            if (this.vigente(intento, ctx)) this.fallo('No se pudo consultar el registro o tu rol no tiene acceso.');
          }
        });
      // El efecto revalida identidad al cambiar la empresa; no reutiliza el estado anterior.
      onCleanup(() => sub.unsubscribe());
    });
  }

  recargar(): void { if (!this.confirmando()) void this.operar('GET'); }
  guardar(): Promise<void> { return this.confirmarOperacion('PUT'); }
  verificar(): Promise<void> { return this.confirmarOperacion('POST'); }

  private async confirmarOperacion(metodo: 'PUT' | 'POST'): Promise<void> {
    const ctx = this.tenant.contextoVerificado(), r = this.registro();
    const intento = this.secuencia;
    if (!ctx || !r || this.bloqueado() || this.soloLectura()) return;
    const borrador = () => JSON.stringify([this.slug, this.publicada, this.subdominio, this.dominio, this.principal]);
    const inicial = borrador();
    if (metodo === 'POST' && (!r.dominioPropio || this.dominio.trim() !== r.dominioPropio)) return;
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(intento, ctx) ? ctx : null,
      permisoVigente: () => this.puedeVer() && !this.soloLectura(),
      datosVigentes: () => !this.ocupado() && this.registro() === r && inicial === borrador(),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('guardar', 'Publicación web de la empresa activa',
        metodo === 'POST' ? 'El servidor verificará la titularidad, DNS y HTTPS del dominio guardado. No cambiará los registros DNS.'
        : 'Se guardará la dirección principal y el estado de publicación seleccionado para esta empresa.')),
      aceptar: valor => valor === true,
      ejecutar: () => this.operar(metodo)
    });
    if (resultado.estado === 'error-confirmacion' && this.vigente(intento, ctx))
      this.error.set('No se pudo abrir la confirmación. No se enviaron cambios.');
  }

  private operar(metodo: 'GET' | 'PUT' | 'POST'): Promise<void> {
    const ctx = this.tenant.contextoVerificado();
    const r = this.registro();
    if (!ctx || !this.puedeVer() || this.ocupado() || (metodo !== 'GET' && (!r || this.soloLectura()))) return Promise.resolve();
    if (metodo === 'POST' && (!r?.dominioPropio || this.dominio.trim() !== r.dominioPropio)) return Promise.resolve();
    const intento = ++this.secuencia;
    this.ocupado.set(true);
    this.error.set('');
    this.mensaje.set('');
    const url = this.url(ctx.empresaId);
    const req = () => metodo === 'GET' ? this.http.get<ApiResponse<Publicacion>>(url)
      : metodo === 'POST' ? this.http.post<ApiResponse<Publicacion>>(url + '/verificar', { version: r?.version })
      : this.http.put<ApiResponse<Publicacion>>(url, { slug: this.slug, publicada: this.publicada,
          subdominioHabilitado: this.subdominio, dominioPropio: this.dominio.trim() || null,
          principal: this.principal, version: r?.version });
    return new Promise<void>(resolve => defer(req).pipe(take(1), defaultIfEmpty(null), takeUntilDestroyed(this.destroy), finalize(resolve)).subscribe({
      next: resp => {
        if (!this.vigente(intento, ctx)) return;
        if (!resp || !this.aceptar(resp)) {
          if (metodo !== 'GET') this.registro.set(null);
          this.fallo('No se pudo confirmar el resultado. Recarga antes de volver a operar.');
          return;
        }
        this.mensaje.set(metodo === 'PUT' ? 'Registro guardado.' : metodo === 'POST'
          ? resp.data?.estadoDominio === 'verificado' ? 'Dominio verificado.' : 'El dominio sigue pendiente de verificación.'
          : '');
      },
      error: err => {
        if (!this.vigente(intento, ctx)) return;
        if (err.status === 403) this.edicionDenegada.set(true);
        if (err.status === 409 || metodo !== 'GET' && (err.status === 0 || err.status >= 500)) {
          this.registro.set(null);
          this.fallo('No se confirmó el estado del registro. Recarga antes de guardar.');
        } else this.fallo(err.status === 403 ? 'Tu rol no puede modificar la publicación.'
          : err.error?.message || 'No se pudo completar la operación.');
      }
    }));
  }

  private url(empresa: number): string { return `${environment.apiUrl}/empresa-configuracion/tenant/${empresa}/tienda-publicada`; }
  private vigente(intento: number, ctx: ReturnType<TenantContextService['contextoVerificado']>): boolean {
    return !this.destroy.destroyed && intento === this.secuencia && this.tenant.contextoVerificado() === ctx && this.puedeVer();
  }
  private aceptar(resp: ApiResponse<Publicacion>): boolean {
    const r = resp.data;
    if (!resp.success || !r || typeof r.slug !== 'string') {
      this.fallo('El registro devuelto no es válido.'); return false;
    }
    this.registro.set(r);
    this.slug = r.slug;
    this.publicada = r.publicada;
    this.subdominio = r.subdominioHabilitado;
    this.dominio = r.dominioPropio ?? '';
    this.principal = r.principal;
    this.ocupado.set(false);
    return true;
  }
  private fallo(texto: string): void { this.error.set(texto); this.ocupado.set(false); }
}
