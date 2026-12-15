import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { finalize, forkJoin, Subject, takeUntil } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { DirectorioPlataforma } from '../../core/auth/plataforma-empresas.service';
import { PlataformaSesionService } from '../../core/auth/plataforma-sesion.service';
import {
  MembresiaEmpresaMvp, PlataformaGestionMvpService, RolEmpresaMvp,
  UsuarioIdentidadMvp
} from '../../core/auth/plataforma-gestion-mvp.service';

/**
 * MVP comercial: gestión básica y explícita de identidades/membresías.
 * La UI no autoriza: cada operación verifica el rol global en MySQL.
 * Nunca reutiliza RBAC ERP ni agrega X-Empresa-Id como autoridad.
 */
@Component({
  selector: 'app-plataforma-gestion-mvp',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, MatCardModule],
  template: `
    <mat-card class="gestion-card" aria-labelledby="gestion-title">
      <mat-card-header>
        <mat-card-title id="gestion-title">Operación básica de empresas y usuarios</mat-card-title>
        <mat-card-subtitle>Administración global SOLQARYN · versión comercial inicial</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        @if (revocada()) {
          <p role="alert">La sesión de plataforma ya no está autorizada. Inicia sesión nuevamente.</p>
        } @else {
        <p>Selecciona una empresa para administrar sus responsables. Sus datos comerciales permanecen aislados.</p>

        <div class="form-grid">
          <div class="field">
            <label for="empresa-gestion">Empresa</label>
            <select id="empresa-gestion" [value]="empresaId()" [disabled]="ocupado() || !directorioVigente()" (change)="seleccionarEmpresa($any($event.target).value)">
              <option value="0">Seleccionar empresa</option>
              @if (directorioVigente(); as datos) {
                @for (e of datos.items; track e.id) {
                  <option [value]="e.id">{{ e.nombre }} — {{ e.activa ? 'Activa' : 'Inactiva' }}</option>
                }
              }
            </select>
          </div>
          <div class="field">
            <label for="usuario-buscar">Buscar cuenta existente (nombre exacto)</label>
            <div class="inline-input">
              <input id="usuario-buscar" type="text" maxlength="50" autocomplete="off"
                [value]="busqueda()" (input)="cambiarBusqueda($any($event.target).value)" [disabled]="ocupado()" />
              <button mat-stroked-button type="button" (click)="buscar()" [disabled]="ocupado()">Buscar</button>
            </div>
          </div>
        </div>

        @if (error()) {
          <p class="error" role="alert">{{ error() }}</p>
        }
        @if (exito()) {
          <p class="success" role="status">{{ exito() }}</p>
        }
        @if (buscado(); as cuenta) {
          <div class="identity">
            <strong>{{ cuenta.nombreUsuario }}</strong> · {{ cuenta.nombreCompleto }}
            @if ((!cuenta.activo && !cuenta.pendienteAsignacion) || cuenta.bloqueado) {
              <span class="warning">Cuenta inactiva o bloqueada — no se puede asignar.</span>
            } @else {
              <span class="success-text">{{ cuenta.pendienteAsignacion ? 'Cuenta pendiente: se activará únicamente al asignarse a una empresa.' : 'Cuenta disponible para asignación.' }}</span>
            }
          </div>
        }

        <section class="subsection" aria-labelledby="crear-usuario">
          <h3 id="crear-usuario">Crear una cuenta empresarial</h3>
          <p>La cuenta nueva no recibe permisos globales ni acceso a empresas hasta asignar una membresía.</p>
          <div class="form-grid">
            <div class="field">
              <label for="nuevo-usuario">Nombre de usuario</label>
              <input id="nuevo-usuario" maxlength="50" autocomplete="off"
                [value]="usuarioNuevo()" (input)="usuarioNuevo.set($any($event.target).value)" />
            </div>
            <div class="field">
              <label for="nuevo-nombre">Nombre completo</label>
              <input id="nuevo-nombre" maxlength="150" autocomplete="name"
                [value]="nombreCompletoNuevo()" (input)="nombreCompletoNuevo.set($any($event.target).value)" />
            </div>
            <div class="field">
              <label for="nueva-clave">Contraseña inicial (10–128 caracteres, mayúscula, minúscula, cifra y símbolo)</label>
              <input id="nueva-clave" type="password" minlength="10" maxlength="128"
                autocomplete="new-password" [value]="claveNueva()" (input)="claveNueva.set($any($event.target).value)" />
            </div>
          </div>
          <button mat-stroked-button type="button" [disabled]="ocupado()"
            (click)="crearUsuario()">Crear cuenta sin privilegios</button>
        </section>

        <section class="subsection" aria-labelledby="alta-empresa">
          <h3 id="alta-empresa">Registrar una nueva empresa</h3>
          <p>Completa los datos en tres pasos. El servidor valida la autoridad global, el aislamiento empresarial y los controles de certificación antes de crear registros.</p>
          <ol class="alta-pasos" aria-label="Pasos para registrar una empresa">
            <li [attr.aria-current]="pasoAlta() === 1 ? 'step' : null">Empresa</li>
            <li [attr.aria-current]="pasoAlta() === 2 ? 'step' : null">Administrador</li>
            <li [attr.aria-current]="pasoAlta() === 3 ? 'step' : null">Revisar y confirmar</li>
          </ol>
          @if (pasoAlta() === 1) {
            <div class="field">
              <label for="empresa-nueva">Nombre de empresa (2–200 caracteres)</label>
              <input id="empresa-nueva" maxlength="200" autocomplete="organization"
                [value]="empresaNueva()" (input)="empresaNueva.set($any($event.target).value)"
                [attr.aria-invalid]="empresaNueva().length > 0 && !nombreAltaValido() ? 'true' : null" />
            </div>
            <div class="alta-acciones">
              <button mat-flat-button type="button" (click)="avanzarAlta()"
                [disabled]="ocupado() || !nombreAltaValido()">Continuar al administrador</button>
              <button mat-stroked-button type="button" (click)="crearBorrador()"
                [disabled]="ocupado() || !nombreAltaValido() || !directorioVigente()">Guardar borrador inactivo</button>
            </div>
          } @else if (pasoAlta() === 2) {
            <div class="field">
              <label for="modo-alta-empresa">Administrador inicial</label>
              <select id="modo-alta-empresa" [value]="modoAlta()"
                (change)="modoAlta.set($any($event.target).value === 'nuevo' ? 'nuevo' : 'existente')">
                <option value="existente">Usar cuenta existente verificada</option>
                <option value="nuevo">Crear nueva cuenta junto con la empresa</option>
              </select>
            </div>
            @if (modoAlta() === 'existente') {
              <div class="field">
                <label for="admin-empresa">Cuenta administradora verificada</label>
                <input id="admin-empresa" type="text" readonly
                  [value]="buscado()?.nombreUsuario ?? 'Sin seleccionar'"
                  aria-describedby="admin-empresa-aviso" />
                <small id="admin-empresa-aviso">Usa la búsqueda exacta de cuentas de este panel. Una cuenta inactiva o bloqueada no se puede asignar; no se admite un ID arbitrario.</small>
              </div>
            } @else {
              <div class="form-grid" role="group" aria-label="Datos del administrador nuevo">
                <div class="field">
                  <label for="admin-empresa-usuario">Usuario nuevo (3–50 caracteres)</label>
                  <input id="admin-empresa-usuario" type="text" maxlength="50" autocomplete="off"
                    [value]="adminEmpresaUsuarioNuevo()"
                    (input)="adminEmpresaUsuarioNuevo.set($any($event.target).value)" />
                </div>
                <div class="field">
                  <label for="admin-empresa-nombre">Nombre completo</label>
                  <input id="admin-empresa-nombre" type="text" maxlength="150" autocomplete="name"
                    [value]="adminEmpresaNombreNuevo()"
                    (input)="adminEmpresaNombreNuevo.set($any($event.target).value)" />
                </div>
                <div class="field">
                  <label for="admin-empresa-clave">Contraseña inicial (10–128, mayúscula, minúscula, número y símbolo)</label>
                  <input id="admin-empresa-clave" type="password" minlength="10" maxlength="128"
                    autocomplete="new-password" [value]="adminEmpresaClaveNueva()"
                    (input)="adminEmpresaClaveNueva.set($any($event.target).value)" />
                </div>
              </div>
              <p class="secondary">La cuenta nueva se crea únicamente si la transacción empresarial se confirma. No recibe privilegios globales.</p>
            }
            <div class="alta-acciones">
              <button mat-stroked-button type="button" (click)="retrocederAlta()" [disabled]="ocupado()">Volver a empresa</button>
              <button mat-flat-button type="button" (click)="avanzarAlta()"
                [disabled]="ocupado() || !administradorAltaValido()">Revisar alta</button>
            </div>
          } @else {
            <div class="alta-resumen" role="group" aria-label="Resumen previo a la confirmación">
              <dl>
                <dt>Empresa</dt><dd>{{ empresaNueva().trim() }}</dd>
                <dt>Administrador</dt>
                <dd>{{ modoAlta() === 'nuevo' ? adminEmpresaUsuarioNuevo().trim() : (buscado()?.nombreUsuario ?? 'Sin seleccionar') }}</dd>
                <dt>Configuración inicial</dt>
                <dd>El servidor crea la configuración de empresa y la membresía durante el alta; no se activan tiendas ni permisos globales desde este asistente.</dd>
              </dl>
            </div>
            <p class="secondary">La contraseña no se muestra en el resumen. La confirmación envía una sola solicitud y los permisos se comprueban nuevamente en el servidor.</p>
            <div class="alta-acciones">
              <button mat-stroked-button type="button" (click)="retrocederAlta()" [disabled]="ocupado()">Volver al administrador</button>
              <button mat-flat-button type="button" (click)="crearEmpresa()"
                [disabled]="ocupado() || !nombreAltaValido() || !administradorAltaValido() || directorioVigente()?.puedeCrear !== true">
                {{ ocupado() ? 'Procesando alta…' : 'Confirmar alta empresarial' }}
              </button>
            </div>
          }
          @if (!directorioVigente()) {
            <p class="warning" role="status">Espera una consulta autorizada del directorio antes de registrar una empresa o guardar un borrador.</p>
          } @else if (directorioVigente()?.puedeCrear !== true) {
            <p class="warning" role="status">La creación comercial activa está protegida. Puedes guardar un borrador inactivo desde el primer paso; no se publican tiendas automáticamente.</p>
          }
        </section>

        @if (empresaId() > 0) {
          <section class="subsection" aria-labelledby="public-store-registry-title">
            <h3 id="public-store-registry-title">Vinculación pública de la tienda</h3>
            <p>El registro se guarda en MySQL. Una empresa suspendida no puede publicar tiendas.
              Esta operación no habilita catálogo, carrito ni checkout secundarios.</p>
            <div class="field">
              <label for="public-store-key">Clave pública única (2–48 caracteres)</label>
              <input id="public-store-key" maxlength="48" autocomplete="off"
                [value]="nuevaStoreKey()" (input)="nuevaStoreKey.set($any($event.target).value)" />
              <small>Host público actual: {{ hostPublico() }}</small>
            </div>
            <button mat-stroked-button type="button" [disabled]="ocupado()"
              (click)="registrarTienda(false)">Guardar vinculación inactiva</button>
            @if (empresaActiva()) {
              <button mat-flat-button type="button" [disabled]="ocupado()"
                (click)="registrarTienda(true)">Publicar identidad de tienda</button>
            }
            @if (tiendasRegistradas().length) {
              <ul>
                @for (tienda of tiendasRegistradas(); track tienda.id) {
                  <li>{{ tienda.host }}/tiendas/{{ tienda.storeKey }} — {{ tienda.activa ? 'Vinculada' : 'Inactiva' }}</li>
                }
              </ul>
            }
          </section>

          <section class="subsection" aria-labelledby="identidad-empresa">
            <h3 id="identidad-empresa">Identidad y estado de la empresa seleccionada</h3>
            <div class="inline-input">
              <div class="field grow">
                <label for="renombrar-empresa">Nombre comercial</label>
                <input id="renombrar-empresa" maxlength="200" [value]="nombreEmpresa()"
                  (input)="nombreEmpresa.set($any($event.target).value)" />
              </div>
              <button mat-stroked-button type="button" [disabled]="ocupado()" (click)="renombrarEmpresa()">Guardar nombre</button>
            </div>
            @if (confirmarEstado() === null) {
              <button mat-stroked-button type="button" [disabled]="ocupado()"
                (click)="pedirConfirmacionEstado()">
                {{ empresaActiva() ? 'Suspender empresa' : 'Reactivar empresa' }}
              </button>
            } @else {
              <div class="confirm-box" role="group" aria-label="Confirmación de estado empresarial">
                <p>Confirma el cambio de estado operativo de <strong>{{ empresaSeleccionada()?.nombre }}</strong>. Puede afectar inmediatamente a sus usuarios y tienda. No realiza archivado ni baja lógica.</p>
                <button mat-flat-button type="button" (click)="actualizarEstadoEmpresa()" [disabled]="ocupado()">
                  Confirmar {{ confirmarEstado() ? 'reactivación' : 'suspensión' }}
                </button>
                <button mat-button type="button" (click)="confirmarEstado.set(null)">Cancelar</button>
              </div>
            }
          </section>

          <section class="subsection" aria-labelledby="asignacion-mvp">
            <h3 id="asignacion-mvp">Asignación de usuarios y administradores</h3>
            <p>Los roles enumerados pertenecen únicamente a esta empresa o son plantillas empresariales válidas. Nunca confieren autoridad de plataforma.</p>
            <div class="inline-input">
              <div class="field grow">
                <label for="rol-asignar">Rol empresarial</label>
                <select id="rol-asignar" [value]="rolAsignacion()" (change)="rolAsignacion.set(+$any($event.target).value)">
                  <option value="0">Seleccionar rol</option>
                  @for (rol of roles(); track rol.id) {
                    <option [value]="rol.id">{{ rol.nombre }}{{ rol.esAdministrador ? ' — Administrador' : '' }}</option>
                  }
                </select>
              </div>
              <button mat-flat-button type="button" [disabled]="ocupado() || (buscado()?.activo !== true && buscado()?.pendienteAsignacion !== true) || buscado()?.bloqueado === true || rolAsignacion() <= 0"
                (click)="asignarBuscado()">Asignar cuenta seleccionada</button>
            </div>

            @if (cargandoEmpresa()) {
              <p role="status">Validando roles y membresías contra el servidor…</p>
            } @else if (miembros().length === 0) {
              <p>No hay membresías registradas o todavía no se pudieron consultar.</p>
            } @else {
              <div class="table-scroll" role="region" aria-label="Desplazamiento de membresías" tabindex="0">
                <table aria-label="Membresías por empresa">
                  <thead><tr><th scope="col">Cuenta</th><th scope="col">Estado</th><th scope="col">Rol</th><th scope="col">Acciones</th></tr></thead>
                  <tbody>
                    @for (m of miembrosVisibles(); track m.usuarioId) {
                      <tr>
                        <td><strong>{{ m.nombreUsuario }}</strong><span class="secondary">{{ m.nombreCompleto }}</span></td>
                        <td>{{ m.activa && m.usuarioActivo ? 'Vigente' : 'Sin acceso' }}</td>
                        <td>
                          <label class="sr-only" [for]="'miembro-rol-' + m.usuarioId">Rol de {{ m.nombreUsuario }}</label>
                          <select [id]="'miembro-rol-' + m.usuarioId" [value]="rolEditado(m)"
                            (change)="cambiarRolBorrador(m.usuarioId, +$any($event.target).value)">
                            @for (rol of roles(); track rol.id) {
                              <option [value]="rol.id">{{ rol.nombre }}{{ rol.esAdministrador ? ' (Admin)' : '' }}</option>
                            }
                          </select>
                        </td>
                        <td>
                          <div class="table-actions">
                            <button mat-stroked-button type="button" [disabled]="ocupado() || rolEditado(m) === m.rolId"
                              (click)="guardarRol(m)">Guardar rol</button>
                            @if (confirmarMembresia() === m.usuarioId) {
                              <span class="warning">¿Retirar acceso a esta empresa?</span>
                              <button mat-flat-button type="button" [disabled]="ocupado()" (click)="cambiarEstadoMembresia(m)">Confirmar retiro</button>
                              <button mat-button type="button" (click)="confirmarMembresia.set(null)">Cancelar</button>
                            } @else {
                              <button mat-stroked-button type="button" [disabled]="ocupado()"
                                (click)="pedirCambioMembresia(m)">{{ m.activa ? 'Retirar acceso' : 'Reactivar acceso' }}</button>
                            }
                          </div>
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              @if (totalPaginasMembresias() > 1) {
                <div class="membership-pagination" role="group" aria-label="Paginación de membresías">
                  <span role="status">Página {{ paginaMembresiasActual() + 1 }} de {{ totalPaginasMembresias() }} · {{ miembros().length }} membresías</span>
                  <button mat-stroked-button type="button" [disabled]="ocupado() || confirmarMembresia() !== null || paginaMembresiasActual() === 0" (click)="cambiarPaginaMembresias(-1)">Anterior</button>
                  <button mat-stroked-button type="button" [disabled]="ocupado() || confirmarMembresia() !== null || paginaMembresiasActual() + 1 >= totalPaginasMembresias()" (click)="cambiarPaginaMembresias(1)">Siguiente</button>
                </div>
              }
            }
          </section>
        }
        }
      </mat-card-content>
    </mat-card>
  `,
  styles: [`
    :host { display: block; }
    .gestion-card { margin-top: 20px; }
    mat-card-content { padding: 20px 24px 28px; }
    h3 { margin: 0 0 12px; font-size: 1.15rem; }
    p { line-height: 1.5; }
    .subsection { margin-top: 28px; border-top: 1px solid #dce3ed; padding-top: 22px; }
    .form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin: 15px 0; }

    .alta-pasos { display: flex; gap: 24px; flex-wrap: wrap; padding: 0 0 0 22px; margin: 16px 0 20px; }
    .alta-pasos li { padding: 4px 2px; color: var(--color-text, #182435); }
    .alta-pasos li[aria-current="step"] { font-weight: 700; text-decoration: underline; text-underline-offset: 5px; }
    .alta-acciones { display: flex; gap: 12px; flex-wrap: wrap; margin-top: 16px; }
    .alta-resumen { background: var(--color-background, #fff); border: 1px solid #c7d2df; border-radius: 9px; padding: 12px 16px; }
    .alta-resumen dl { display: grid; grid-template-columns: minmax(110px, 1fr) 2fr; gap: 12px; margin: 0; }
    .alta-resumen dt { font-weight: 650; }
    .alta-resumen dd { margin: 0; overflow-wrap: anywhere; }
    .alta-acciones button { min-height: 44px; }

    .field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .field.grow { flex: 1; }
    .field label { font-size: .87rem; font-weight: 600; }
    .field input, .field select, table select { width: 100%; min-height: 44px; padding: 8px 10px; border-radius: 7px; border: 1px solid #8995a7; background: var(--color-background, #fff); color: var(--color-text, #182435); }
    .inline-input { display: flex; align-items: end; gap: 12px; flex-wrap: wrap; }
    .inline-input button { min-height: 44px; }
    .identity, .confirm-box { border: 1px solid #c7d2df; padding: 12px; border-radius: 9px; margin-top: 12px; }
    .error { color: #a8231d; }
    .success, .success-text { color: #256340; }
    .success { border-left: 3px solid #256340; padding-left: 12px; }
    .warning { color: #945500; }
    .membership-pagination { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-block-start: 8px; }
    .membership-pagination button { min-block-size: 44px; }
    .table-scroll { max-inline-size: 100%; min-inline-size: 0; max-block-size: min(28rem, 60vh); overflow: auto; }
    .table-scroll:focus-visible { outline: 2px solid var(--color-text, #182435); outline-offset: -2px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; border-bottom: 1px solid #dce3ed; padding: 11px 9px; vertical-align: middle; }
    .table-actions { display: flex; gap: 8px; flex-wrap: wrap; }
    .secondary { display: block; opacity: .74; font-size: .85rem; }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; }
    @media (max-width: 710px) { .form-grid { grid-template-columns: 1fr; } .inline-input { align-items: stretch; flex-direction: column; } .inline-input button { width: 100%; } }
  `]
})
export class PlataformaGestionMvpComponent {
  private readonly api = inject(PlataformaGestionMvpService);
  private readonly plataforma = inject(PlataformaSesionService);
  private readonly router = inject(Router);

  readonly directorio = input<DirectorioPlataforma | null>(null);
  readonly actualizarDirectorio = output<void>();
  readonly empresaId = signal(0);
  readonly empresaActiva = signal(false);
  private readonly directorioDescartado = signal<DirectorioPlataforma | null>(null);
  readonly directorioVigente = computed(() => {
    const datos = this.directorio();
    return datos === this.directorioDescartado() ? null : datos;
  });
  readonly empresaSeleccionada = computed(() => this.directorioVigente()?.items.find(e => e.id === this.empresaId()));
  private versionRoles = 0;
  private versionTiendas = 0;
  private readonly revocacion$ = new Subject<void>();
  readonly revocada = signal(false);
  readonly nombreEmpresa = signal('');
  readonly roles = signal<RolEmpresaMvp[]>([]);
  readonly miembros = signal<MembresiaEmpresaMvp[]>([]);
  private readonly tamanoPaginaMembresias = 20;
  private readonly paginaMembresias = signal(0);
  readonly totalPaginasMembresias = computed(() => Math.max(1, Math.ceil(this.miembros().length / this.tamanoPaginaMembresias)));
  readonly paginaMembresiasActual = computed(() => Math.min(this.paginaMembresias(), this.totalPaginasMembresias() - 1));
  readonly miembrosVisibles = computed(() => {
    const inicio = this.paginaMembresiasActual() * this.tamanoPaginaMembresias;
    return this.miembros().slice(inicio, inicio + this.tamanoPaginaMembresias);
  });

  cambiarPaginaMembresias(delta: -1 | 1): void {
    if (this.revocada() || this.cargandoEmpresa() || this.ocupado() || this.confirmarMembresia() !== null) return;
    const siguiente = this.paginaMembresiasActual() + delta;
    if (siguiente >= 0 && siguiente < this.totalPaginasMembresias()) {
      this.paginaMembresias.set(siguiente);
    }
  }
  readonly cambiosRoles = signal<Record<number, number>>({});
  readonly cargandoEmpresa = signal(false);
  readonly ocupado = signal(false);
  readonly error = signal<string | null>(null);
  readonly exito = signal<string | null>(null);
  readonly busqueda = signal('');
  readonly buscado = signal<UsuarioIdentidadMvp | null>(null);
  readonly rolAsignacion = signal(0);
  readonly usuarioNuevo = signal('');
  readonly nombreCompletoNuevo = signal('');
  readonly claveNueva = signal('');
  readonly empresaNueva = signal('');
  readonly modoAlta = signal<'existente' | 'nuevo'>('existente');
  readonly pasoAlta = signal<1 | 2 | 3>(1);
  readonly nombreAltaValido = computed(() => {
    const nombre = this.empresaNueva().trim();
    return nombre.length >= 2 && nombre.length <= 200;
  });
  readonly administradorAltaValido = computed(() => {
    if (this.modoAlta() === 'existente') {
      const cuenta = this.buscado();
      return !!cuenta && cuenta.id > 0 && !cuenta.bloqueado &&
        (cuenta.activo || cuenta.pendienteAsignacion);
    }
    const usuario = this.adminEmpresaUsuarioNuevo().trim();
    const nombre = this.adminEmpresaNombreNuevo().trim();
    const clave = this.adminEmpresaClaveNueva();
    return /^[a-zA-Z0-9._-]{3,50}$/.test(usuario) &&
      nombre.length >= 3 && nombre.length <= 150 &&
      clave.length >= 10 && clave.length <= 128 &&
      /[A-Z]/.test(clave) && /[a-z]/.test(clave) &&
      /[0-9]/.test(clave) && /[^a-zA-Z0-9]/.test(clave);
  });

  readonly adminEmpresaUsuarioNuevo = signal('');
  readonly adminEmpresaNombreNuevo = signal('');
  readonly adminEmpresaClaveNueva = signal('');
  readonly nuevaStoreKey = signal('');
  readonly tiendasRegistradas = signal<Array<{id: number; host: string; storeKey: string; activa: boolean}>>([]);
  readonly hostPublico = signal(typeof window !== 'undefined' ? window.location.hostname : '');

  readonly confirmarEstado = signal<boolean | null>(null);
  private contextoConfirmacionEstado: { id: number; nombre: string; activa: boolean } | null = null;
  readonly confirmarMembresia = signal<number | null>(null);

  private limpiarMensajes(): void {
    this.error.set(null);
    this.exito.set(null);
  }

  private fallar(accion: string, motivo?: unknown): void {
    // Backend es la única fuente de autoridad. Una revocación invalida
    // toda visualización previa de identidades, aunque siga abierto el panel.
    if (motivo instanceof HttpErrorResponse && (motivo.status === 401 || motivo.status === 403)) {
      if (this.revocada()) return;
      this.revocada.set(true);
      this.directorioDescartado.set(null);
      this.revocacion$.next();
      ++this.versionRoles;
      ++this.versionTiendas;
      this.empresaId.set(0);
      this.empresaActiva.set(false);
      this.nombreEmpresa.set('');
      this.cargandoEmpresa.set(false);
      this.confirmarEstado.set(null);
      this.contextoConfirmacionEstado = null;
      this.confirmarMembresia.set(null);
      this.roles.set([]);
      this.paginaMembresias.set(0);
      this.miembros.set([]);
      this.tiendasRegistradas.set([]);
      this.buscado.set(null);
      this.busqueda.set('');
      this.usuarioNuevo.set('');
      this.nombreCompletoNuevo.set('');
      this.claveNueva.set('');
      this.empresaNueva.set('');
      this.adminEmpresaUsuarioNuevo.set('');
      this.adminEmpresaNombreNuevo.set('');
      this.adminEmpresaClaveNueva.set('');
      this.nuevaStoreKey.set('');
      this.cambiosRoles.set({});
      this.rolAsignacion.set(0);
      this.limpiarMensajes();
      this.plataforma.limpiar();
      void this.router.navigate(['/login'], { queryParams: { plataforma: 'denegado' } });
      return;
    }
    this.error.set(accion + ' no se completó o dejó de estar autorizado. Verifica la sesión y los datos.');
  }

  private reiniciarContextoEmpresa(): void {
    ++this.versionRoles;
    ++this.versionTiendas;
    this.cargandoEmpresa.set(false);
    this.empresaId.set(0);
    this.empresaActiva.set(false);
    this.nombreEmpresa.set('');
    this.roles.set([]);
    this.paginaMembresias.set(0);
    this.miembros.set([]);
    this.cambiosRoles.set({});
    this.rolAsignacion.set(0);
    this.confirmarEstado.set(null);
    this.contextoConfirmacionEstado = null;
    this.confirmarMembresia.set(null);
    this.tiendasRegistradas.set([]);
    this.nuevaStoreKey.set('');
  }

  private recuperarEstadoIncierto(accion: string, motivo: unknown): void {
    if (this.denegacion(motivo)) {
      this.fallar(accion, motivo);
      return;
    }
    // Un PUT puede persistir aunque falle su respuesta. No repetirlo ni usar
    // el listado anterior: sólo un directorio nuevo autorizado permite elegir.
    this.directorioDescartado.set(this.directorio());
    this.reiniciarContextoEmpresa();
    this.exito.set(null);
    this.error.set(accion + ': no se pudo confirmar el resultado. Selecciona la empresa cuando se actualice el directorio.');
    this.actualizarDirectorio.emit();
  }

  seleccionarEmpresa(value: string): void {
    // Una mutación pendiente pertenece a la empresa que la confirmó.
    if (this.revocada() || this.ocupado() || !this.directorioVigente()) return;
    const id = Number(value);
    const empresa = this.directorioVigente()?.items.find(e => e.id === id);
    this.reiniciarContextoEmpresa();
    this.limpiarMensajes();
    if (empresa) {
      this.empresaId.set(empresa.id);
      this.empresaActiva.set(empresa.activa);
      this.nombreEmpresa.set(empresa.nombre);
      this.cargarEmpresa();
      this.cargarTiendas(empresa.id);
    }
  }

  private cargarEmpresa(): void {
    const id = this.empresaId();
    if (!id || this.revocada()) return;
    const version = ++this.versionRoles;
    const vigente = () => this.empresaId() === id && this.versionRoles === version;
    this.cargandoEmpresa.set(true);
    this.roles.set([]);
    this.paginaMembresias.set(0);
    this.miembros.set([]);
    forkJoin({ roles: this.api.roles(id), miembros: this.api.miembros(id) })
      .pipe(takeUntil(this.revocacion$), finalize(() => { if (vigente()) this.cargandoEmpresa.set(false); }))
      .subscribe({
        next: data => {
          if (!vigente()) return;
          this.roles.set(data.roles);
          this.miembros.set(data.miembros);
          this.cambiosRoles.set({});
          this.rolAsignacion.set(data.roles[0]?.id ?? 0);
        },
        error: err => {
          if (vigente() || this.denegacion(err)) this.fallar('La consulta de roles y membresías', err);
        }
      });
  }

  private denegacion(err: unknown): boolean {
    return err instanceof HttpErrorResponse && (err.status === 401 || err.status === 403);
  }

  private cargarTiendas(id: number): void {
    if (this.revocada()) return;
    const version = ++this.versionTiendas;
    const vigente = () => this.empresaId() === id && this.versionTiendas === version;
    this.api.tiendas(id).pipe(takeUntil(this.revocacion$)).subscribe({
      next: data => { if (vigente()) this.tiendasRegistradas.set(data); },
      error: err => {
        if (vigente() || this.denegacion(err)) this.fallar('La consulta de tiendas', err);
      }
    });
  }

  private ejecutar(accion: string, operacion: () => void): void {
    if (this.revocada() || this.ocupado()) return;
    this.ocupado.set(true);
    this.limpiarMensajes();
    operacion();
  }

  private invalidarCuentaBuscada(): void {
    this.buscado.set(null);
    this.limpiarMensajes();
    if (this.modoAlta() === 'existente' && this.pasoAlta() === 3) this.pasoAlta.set(2);
  }

  cambiarBusqueda(valor: string): void {
    if (this.revocada() || this.ocupado() || valor === this.busqueda()) return;
    this.busqueda.set(valor);
    this.invalidarCuentaBuscada();
  }

  buscar(): void {
    const nombre = this.busqueda().trim();
    if (this.revocada() || this.ocupado() || !nombre) return;
    this.invalidarCuentaBuscada();
    this.ejecutar('Buscar cuenta', () =>
      this.api.buscarUsuario(nombre).pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: cuenta => {
            this.buscado.set(cuenta);
            this.exito.set(cuenta ? 'Cuenta localizada.' : 'No existe esa cuenta.');
          },
          error: err => {
            this.buscado.set(null);
            this.fallar('La búsqueda', err);
          }
        })
    );
  }

  crearUsuario(): void {
    if (this.ocupado()) return;
    const nombre = this.usuarioNuevo().trim();
    const completo = this.nombreCompletoNuevo().trim();
    const clave = this.claveNueva();
    if (!nombre || !completo || clave.length < 10) {
      this.error.set('Completa nombre de usuario, nombre y contraseña fuerte.');
      return;
    }
    this.ejecutar('Crear cuenta', () =>
      this.api.crearUsuario(nombre, completo, clave)
        .pipe(takeUntil(this.revocacion$), finalize(() => { this.claveNueva.set(''); this.ocupado.set(false); }))
        .subscribe({
          next: data => {
            this.busqueda.set(data.nombreUsuario);
            this.usuarioNuevo.set('');
            this.nombreCompletoNuevo.set('');
            this.buscado.set({ id: data.id, nombreUsuario: data.nombreUsuario,
              nombreCompleto: completo, activo: false, bloqueado: false, pendienteAsignacion: true });
            this.exito.set('Cuenta creada INACTIVA. Se activará dentro de la primera asignación empresarial auditada.');
          },
          error: err => this.fallar('El alta de cuenta', err)
        })
    );
  }

  avanzarAlta(): void {
    if (this.ocupado()) return;
    if (this.pasoAlta() === 1 && this.nombreAltaValido()) {
      this.limpiarMensajes();
      this.pasoAlta.set(2);
    } else if (this.pasoAlta() === 2 && this.administradorAltaValido()) {
      this.limpiarMensajes();
      this.pasoAlta.set(3);
    }
  }

  retrocederAlta(): void {
    if (this.ocupado()) return;
    if (this.pasoAlta() === 3) this.pasoAlta.set(2);
    else if (this.pasoAlta() === 2) this.pasoAlta.set(1);
    this.limpiarMensajes();
  }

  private recuperarAltaIncierta(accion: string, motivo: unknown): void {
    if (motivo instanceof HttpErrorResponse && motivo.status >= 400 && motivo.status < 500 &&
        motivo.status !== 408 && motivo.status !== 409) {
      this.fallar(accion, motivo);
      return;
    }
    // Un POST puede haber confirmado su transacción aunque no llegue una respuesta válida.
    // No conservar una identidad/grant anterior ni volver a enviar la operación automáticamente.
    this.buscado.set(null);
    this.busqueda.set('');
    this.adminEmpresaClaveNueva.set('');
    this.pasoAlta.set(1);
    this.recuperarEstadoIncierto(accion, motivo);
    this.error.set(accion + ': no se pudo confirmar el resultado. Comprueba en el directorio si la empresa existe antes de iniciar otra solicitud.');
  }

  crearBorrador(): void {
    const nombre = this.empresaNueva().trim();
    if (this.revocada() || this.ocupado() || !this.directorioVigente() ||
        nombre.length < 2 || nombre.length > 200) return;
    this.ejecutar('Crear borrador', () =>
      this.api.crearBorradorEmpresa(nombre)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: data => {
            this.empresaNueva.set('');
            this.pasoAlta.set(1);
            this.directorioDescartado.set(this.directorio());
            this.reiniciarContextoEmpresa();
            this.exito.set('Borrador empresarial inactivo creado. ID: ' + data.empresaId +
              '. Asigna un administrador antes de solicitar su activación.');
            this.actualizarDirectorio.emit();
          },
          error: err => this.recuperarAltaIncierta('La creación del borrador empresarial', err)
        })
    );
  }

  registrarTienda(activa: boolean): void {
    const id = this.empresaId();
    const storeKey = this.nuevaStoreKey().trim();
    const host = this.hostPublico();
    if (this.ocupado() || id <= 0 || !/^[a-z][a-z0-9-]{0,46}[a-z0-9]$/.test(storeKey) ||
        !host.includes('.') || (activa && !this.empresaActiva())) {
      this.error.set('Selecciona empresa y clave pública válida.');
      return;
    }
    this.ejecutar('Registrar tienda', () =>
      this.api.vincularTienda(id, storeKey, host, activa)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            this.exito.set(activa ? 'Identidad pública vinculada.' : 'Vinculación guardada inactiva.');
            if (this.empresaId() === id) this.cargarTiendas(id);
          },
          error: err => this.fallar('La vinculación de tienda', err)
        })
    );
  }

  crearEmpresa(): void {
    const nombre = this.empresaNueva().trim();
    const crearNuevo = this.modoAlta() === 'nuevo';
    const cuenta = this.buscado();
    if (this.revocada() || this.ocupado() || this.directorioVigente()?.puedeCrear !== true) return;
    if (nombre.length < 2 || nombre.length > 200) {
      this.error.set('Indica un nombre válido para la empresa.');
      return;
    }
    if (!crearNuevo && (!cuenta || cuenta.bloqueado ||
        (!cuenta.activo && !cuenta.pendienteAsignacion))) {
      this.error.set('Selecciona un administrador existente verificado.');
      return;
    }

    const usuarioNuevo = this.adminEmpresaUsuarioNuevo().trim();
    const completoNuevo = this.adminEmpresaNombreNuevo().trim();
    const clave = this.adminEmpresaClaveNueva();
    if (crearNuevo && (!/^[a-zA-Z0-9._-]{3,50}$/.test(usuarioNuevo) ||
        completoNuevo.length < 3 || completoNuevo.length > 150 ||
        clave.length < 10 || clave.length > 128 ||
        !/[A-Z]/.test(clave) || !/[a-z]/.test(clave) ||
        !/[0-9]/.test(clave) || !/[^a-zA-Z0-9]/.test(clave))) {
      this.error.set('Completa una identidad nueva válida y contraseña fuerte.');
      return;
    }

    const solicitud = crearNuevo
      ? this.api.altaControladaConAdministradorNuevo(nombre, {
          nombreUsuario: usuarioNuevo, nombreCompleto: completoNuevo, password: clave
        })
      : this.api.altaControlada(nombre, cuenta!.id);
    this.ejecutar('Crear empresa', () =>
      solicitud.pipe(takeUntil(this.revocacion$), finalize(() => {
        if (crearNuevo) this.adminEmpresaClaveNueva.set('');
        this.ocupado.set(false);
      })).subscribe({
        next: data => {
          this.empresaNueva.set('');
          this.pasoAlta.set(1);
          if (crearNuevo) {
            this.adminEmpresaUsuarioNuevo.set('');
            this.adminEmpresaNombreNuevo.set('');
            this.busqueda.set(usuarioNuevo);
            this.buscado.set({
              id: data.administradorUsuarioId,
              nombreUsuario: usuarioNuevo,
              nombreCompleto: completoNuevo,
              activo: true, bloqueado: false, pendienteAsignacion: false
            });
          }
          // La respuesta confirma el alta, no la vigencia del listado ni de sus permisos.
          this.directorioDescartado.set(this.directorio());
          this.reiniciarContextoEmpresa();
          this.exito.set(crearNuevo
            ? 'Empresa y administrador nuevo creados de forma atómica. ID: ' + data.empresaId
            : 'Empresa creada con administrador existente. ID: ' + data.empresaId);
          this.actualizarDirectorio.emit();
        },
        error: err => this.recuperarAltaIncierta('El alta empresarial', err)
      })
    );
  }

  asignarBuscado(): void {
    const e = this.empresaId();
    const cuenta = this.buscado();
    const rol = this.rolAsignacion();
    if (!e || !cuenta || (!cuenta.activo && !cuenta.pendienteAsignacion) || cuenta.bloqueado || rol <= 0 ||
        !this.roles().some(r => r.id === rol)) return;
    this.ejecutar('Asignar membresía', () =>
      this.api.asignar(e, cuenta.id, rol).pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            this.exito.set('Membresía empresarial registrada.');
            this.buscado.set({ ...cuenta, activo: true, pendienteAsignacion: false });
            this.cargarEmpresa();
          },
          error: err => this.fallar('La asignación', err)
        })
    );
  }

  rolEditado(m: MembresiaEmpresaMvp): number {
    return this.cambiosRoles()[m.usuarioId] ?? m.rolId;
  }

  cambiarRolBorrador(usuarioId: number, rolId: number): void {
    this.cambiosRoles.update(actual => ({ ...actual, [usuarioId]: rolId }));
  }

  guardarRol(m: MembresiaEmpresaMvp): void {
    const empresaId = this.empresaId(), rolId = this.rolEditado(m);
    if (!empresaId || !this.roles().some(r => r.id === rolId) || rolId === m.rolId) return;
    this.ejecutar('Cambiar rol', () =>
      this.api.cambiarRol(empresaId, m.usuarioId, rolId)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            this.exito.set('Rol empresarial actualizado.');
            this.cargarEmpresa();
          },
          error: err => this.fallar('El cambio de rol', err)
        })
    );
  }

  pedirCambioMembresia(m: MembresiaEmpresaMvp): void {
    if (m.activa) {
      this.confirmarMembresia.set(m.usuarioId);
      return;
    }
    this.cambiarEstadoMembresia(m);
  }

  cambiarEstadoMembresia(m: MembresiaEmpresaMvp): void {
    const id = this.empresaId();
    if (!id) return;
    this.ejecutar('Cambiar estado de membresía', () =>
      this.api.cambiarMembresia(id, m.usuarioId, !m.activa)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            this.exito.set('Estado de membresía actualizado.');
            this.confirmarMembresia.set(null);
            this.cargarEmpresa();
          },
          error: err => this.recuperarEstadoIncierto('El cambio de membresía', err)
        })
    );
  }

  renombrarEmpresa(): void {
    const id = this.empresaId(), nombre = this.nombreEmpresa().trim();
    if (this.revocada() || this.ocupado() || !id || nombre.length < 2 || nombre.length > 200) return;
    const empresa = this.empresaSeleccionada();
    if (!empresa || empresa.activa !== this.empresaActiva()) {
      this.invalidarConfirmacionEstado();
      return;
    }
    if (nombre === empresa.nombre) return;
    this.ejecutar('Actualizar nombre', () =>
      this.api.cambiarNombreEmpresa(id, nombre)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            // La confirmación anterior quedó vinculada a la identidad previa.
            // Sólo una consulta autorizada nueva puede habilitar otra mutación.
            this.directorioDescartado.set(this.directorio());
            this.reiniciarContextoEmpresa();
            this.exito.set('Nombre empresarial actualizado.');
            this.actualizarDirectorio.emit();
          },
          error: err => this.recuperarEstadoIncierto('La edición empresarial', err)
        })
    );
  }

  private invalidarConfirmacionEstado(): void {
    this.reiniciarContextoEmpresa();
    this.exito.set(null);
    this.error.set('La empresa cambió en el directorio. Selecciónala de nuevo para confirmar su estado actual.');
  }

  pedirConfirmacionEstado(): void {
    if (this.revocada() || this.ocupado() || !this.empresaId()) return;
    const empresa = this.empresaSeleccionada();
    if (!empresa || empresa.activa !== this.empresaActiva()) {
      this.invalidarConfirmacionEstado();
      return;
    }
    this.contextoConfirmacionEstado = { id: empresa.id, nombre: empresa.nombre, activa: empresa.activa };
    this.confirmarEstado.set(!empresa.activa);
  }

  actualizarEstadoEmpresa(): void {
    if (this.revocada() || this.ocupado()) return;
    const id = this.empresaId(), activa = this.confirmarEstado();
    if (!id || activa === null) return;
    const empresa = this.empresaSeleccionada(), confirmada = this.contextoConfirmacionEstado;
    // Un readback concurrente puede cambiar o retirar la fila durante la confirmación.
    if (!empresa || !confirmada || empresa.id !== confirmada.id || empresa.nombre !== confirmada.nombre ||
        empresa.activa !== confirmada.activa || empresa.activa !== this.empresaActiva() || activa !== !empresa.activa) {
      this.invalidarConfirmacionEstado();
      return;
    }
    this.ejecutar('Cambiar estado empresarial', () =>
      this.api.cambiarEstadoEmpresa(id, activa)
        .pipe(takeUntil(this.revocacion$), finalize(() => this.ocupado.set(false)))
        .subscribe({
          next: () => {
            if (this.empresaId() !== id) return;
            // El PUT confirmó el estado, pero el directorio aún puede contener la versión anterior.
            // Descartarlo también en éxito evita repetir una transición con selección obsoleta.
            this.directorioDescartado.set(this.directorio());
            this.reiniciarContextoEmpresa();
            this.exito.set('Estado de empresa actualizado.');
            this.actualizarDirectorio.emit();
          },
          error: err => this.recuperarEstadoIncierto('El cambio de estado', err)
        })
    );
  }
}
