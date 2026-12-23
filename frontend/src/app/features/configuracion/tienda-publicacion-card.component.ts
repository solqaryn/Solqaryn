import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (tenant.contextoVerificado() && puedeVer()) {
      <section class="card" aria-labelledby="registro-tienda-titulo" [attr.aria-busy]="ocupado()">
        <h2 id="registro-tienda-titulo">Publicación de la tienda</h2>
        @if (error()) {
          <p role="alert">{{ error() }}</p>
          @if (!registro()) { <button type="button" (click)="recargar()" [disabled]="ocupado()">Recargar</button> }
        }
        @if (mensaje()) { <p role="status">{{ mensaje() }}</p> }
        @if (registro(); as r) {
          <form (ngSubmit)="guardar()" [class.bloqueado]="ocupado()">
            <label>Identificador de la tienda
              <input name="slug" [(ngModel)]="slug" autocomplete="off" minlength="3" maxlength="63" required
                [disabled]="ocupado() || soloLectura()">
            </label>
            <label class="opcion"><input type="checkbox" name="publicada" [(ngModel)]="publicada"
                [disabled]="ocupado() || soloLectura()"> Publicar tienda</label>
            <label class="opcion"><input type="checkbox" name="subdominio" [(ngModel)]="subdominio"
                [disabled]="ocupado() || soloLectura()"> Habilitar subdominio</label>
            <label>Dominio propio
              <input name="dominio" [(ngModel)]="dominio" autocomplete="off" autocapitalize="none"
                spellcheck="false" maxlength="254" placeholder="ejemplo.com" [disabled]="ocupado() || soloLectura()">
            </label>
            <label>Dirección principal
              <select name="principal" [(ngModel)]="principal" [disabled]="ocupado() || soloLectura()">
                <option value="slug">Identificador en SOLQARYN</option>
                <option value="subdominio" [disabled]="!subdominio">Subdominio</option>
                <option value="dominio" [disabled]="r.estadoDominio !== 'verificado' || dominio.trim() !== r.dominioPropio">Dominio propio</option>
              </select>
            </label>
            <div class="acciones">
              @if (!soloLectura()) { <button type="submit" [disabled]="ocupado()">Guardar registro</button> }
              @if (r.dominioPropio && !soloLectura()) {
                <button type="button" (click)="verificar()" [disabled]="ocupado() || dominio.trim() !== r.dominioPropio">Verificar dominio guardado</button>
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
        } @else if (ocupado()) { <p role="status">Cargando registro…</p> }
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

  recargar(): void { this.operar('GET'); }
  guardar(): void { this.operar('PUT'); }
  verificar(): void { this.operar('POST'); }

  private operar(metodo: 'GET' | 'PUT' | 'POST'): void {
    const ctx = this.tenant.contextoVerificado();
    const r = this.registro();
    if (!ctx || this.ocupado() || (metodo !== 'GET' && (!r || this.soloLectura()))) return;
    if (metodo === 'POST' && (!r?.dominioPropio || this.dominio.trim() !== r.dominioPropio)) return;
    const intento = ++this.secuencia;
    this.ocupado.set(true);
    this.error.set('');
    this.mensaje.set('');
    const url = this.url(ctx.empresaId);
    const req = metodo === 'GET' ? this.http.get<ApiResponse<Publicacion>>(url)
      : metodo === 'POST' ? this.http.post<ApiResponse<Publicacion>>(url + '/verificar', { version: r?.version })
      : this.http.put<ApiResponse<Publicacion>>(url, { slug: this.slug, publicada: this.publicada,
          subdominioHabilitado: this.subdominio, dominioPropio: this.dominio.trim() || null,
          principal: this.principal, version: r?.version });
    req.pipe(takeUntilDestroyed(this.destroy)).subscribe({
      next: resp => {
        if (!this.vigente(intento, ctx) || !this.aceptar(resp)) return;
        this.mensaje.set(metodo === 'PUT' ? 'Registro guardado.' : metodo === 'POST'
          ? resp.data?.estadoDominio === 'verificado' ? 'Dominio verificado.' : 'El dominio sigue pendiente de verificación.'
          : '');
      },
      error: err => {
        if (!this.vigente(intento, ctx)) return;
        if (err.status === 403) this.edicionDenegada.set(true);
        if (err.status === 409) {
          this.registro.set(null);
          this.fallo('La dirección no está disponible o el registro cambió. Recarga antes de guardar.');
        } else this.fallo(err.status === 403 ? 'Tu rol no puede modificar la publicación.'
          : err.error?.message || 'No se pudo completar la operación.');
      }
    });
  }

  private url(empresa: number): string { return `${environment.apiUrl}/empresa-configuracion/tenant/${empresa}/tienda-publicada`; }
  private vigente(intento: number, ctx: ReturnType<TenantContextService['contextoVerificado']>): boolean {
    return intento === this.secuencia && this.tenant.contextoVerificado() === ctx;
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
