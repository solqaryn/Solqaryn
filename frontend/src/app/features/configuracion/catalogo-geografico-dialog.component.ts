import { Component, DestroyRef, OnInit, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom, Observable } from 'rxjs';
import { ApiResponse } from '../../core/models/api-response.model';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import {
  CatalogoGeograficoService, GeoFuente, GeoFuenteGuardar, GeoPagina, GeoPais, GeoPaisGuardar,
  GeoPaisPlataforma, GeoReferencia, GeoReferenciaGuardar, GeoReferenciaPlataforma, GeoTipo
} from '../../services/catalogo-geografico.service';

type Seccion = 'paises' | 'referencias' | 'fuentes';
type Permiso = 'Ver' | 'Crear' | 'Editar' | 'Activar' | 'Desactivar';
type Grupo = 'prefijos' | 'idiomas' | 'monedas' | 'zonasHorarias';
type Editor = { tipo: 'pais'; id: number | null; payload: GeoPaisGuardar } |
  { tipo: 'referencia'; id: number | null; clase: GeoTipo; payload: GeoReferenciaGuardar } |
  { tipo: 'fuente'; id: null; payload: GeoFuenteGuardar };
const TIPOS: ReadonlyArray<{ id: GeoTipo; nombre: string }> = [
  { id: 'Region', nombre: 'Regiones' }, { id: 'Prefijo', nombre: 'Prefijos internacionales' },
  { id: 'Idioma', nombre: 'Idiomas' }, { id: 'Moneda', nombre: 'Monedas' }, { id: 'ZonaHoraria', nombre: 'Zonas horarias' }
];
const GRUPOS: ReadonlyArray<{ tipo: GeoTipo; campo: Grupo; titulo: string }> = [
  { tipo: 'Prefijo', campo: 'prefijos', titulo: 'Prefijos' }, { tipo: 'Idioma', campo: 'idiomas', titulo: 'Idiomas' },
  { tipo: 'Moneda', campo: 'monedas', titulo: 'Monedas' }, { tipo: 'ZonaHoraria', campo: 'zonasHorarias', titulo: 'Zonas horarias' }
];

@Component({
  selector: 'app-catalogo-geografico-dialog',
  standalone: true,
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatIconModule, MatTooltipModule],
  templateUrl: './catalogo-geografico-dialog.component.html',
  styleUrl: './catalogo-geografico-dialog.component.scss',
})
export class CatalogoGeograficoDialogComponent implements OnInit {
  private readonly api = inject(CatalogoGeograficoService);
  private readonly auth = inject(AuthService);
  private readonly tenant = inject(TenantContextService);
  private readonly alerts = inject(AppAlertService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = inject(MatDialogRef<CatalogoGeograficoDialogComponent>);
  readonly plataforma = inject<{ plataforma: boolean }>(MAT_DIALOG_DATA).plataforma;
  private readonly sesion = this.auth.generacionSesion();
  private readonly contexto = this.tenant.contextoVerificado();
  private readonly capacidades = signal<ReadonlySet<string>>(new Set());
  readonly tipos = TIPOS;
  readonly grupos = GRUPOS;
  readonly ocupado = signal(false);
  readonly cargando = signal(false);
  readonly errorCarga = signal(false);
  readonly requiereRecarga = signal(false);
  readonly cargandoLookup = signal(false);
  readonly errorLookup = signal(false);
  readonly paises = signal<GeoPaisPlataforma[]>([]);
  readonly paisesEmpresa = signal<GeoPais[]>([]);
  readonly referencias = signal<GeoReferenciaPlataforma[]>([]);
  readonly fuentes = signal<GeoFuente[]>([]);
  readonly total = signal(0);
  readonly lookupReferencias = signal<GeoReferenciaPlataforma[]>([]);
  readonly lookupFuentes = signal<GeoFuente[]>([]);
  readonly lookupTotal = signal(0);
  seccion: Seccion = 'paises';
  tipoReferencia: GeoTipo = 'Region';
  buscar = '';
  pagina = 1;
  filtro: 'todos' | 'activos' | 'inactivos' = 'todos';
  editor: Editor | null = null;
  private firmaInicial = '';
  lookupTipo: GeoTipo | 'Fuente' = 'Fuente';
  lookupBuscar = '';
  lookupPagina = 1;
  private consulta = 0;
  private consultaLookup = 0;
  private etiquetas = new Map<string, string>();

  constructor() {
    effect(() => {
      if (!this.vigente()) {
        this.consulta++;
        this.consultaLookup++;
        this.editor = null;
        this.paises.set([]);
        this.paisesEmpresa.set([]);
        this.fuentes.set([]);
        this.referencias.set([]);
        this.dialog.close();
      }
    });
    this.dialog.keydownEvents().pipe(takeUntilDestroyed(this.destroy)).subscribe(e => {
      if (e.key === 'Escape' && !this.ocupado()) { e.preventDefault(); void this.cerrar(); }
    });
  }
  ngOnInit(): void { void this.cargar(); }
  vigente(): boolean {
    if (this.destroy.destroyed || !this.auth.isAuthenticated() || this.auth.generacionSesion() !== this.sesion) return false;
    return this.plataforma ? this.auth.sesionPlataforma() && !this.tenant.contextoVerificado() :
      !this.auth.sesionPlataforma() && !!this.contexto && !this.contexto.esRevisionPlataforma && this.tenant.contextoVerificado() === this.contexto;
  }
  puede(p: Permiso): boolean { return this.plataforma && this.vigente() && this.capacidades().has(`ConfiguracionPlataforma:${p}`); }
  private async actualizarPermisos(): Promise<void> {
    if (!this.plataforma || !this.vigente()) return;
    const respuesta = await this.leer(this.auth.capacidadesPlataforma());
    if (!this.vigente()) return;
    this.capacidades.set(new Set(respuesta));
  }
  private async leer<T>(request: Observable<ApiResponse<T>>): Promise<T> {
    const r = await firstValueFrom(request.pipe(takeUntilDestroyed(this.destroy)));
    if (r.success !== true || r.data == null) throw new Error('Respuesta no válida.');
    return r.data;
  }
  private async aviso(titulo: string, mensaje: string, tipo: 'success' | 'warning' | 'error'): Promise<void> {
    if (this.vigente()) await this.alerts.notificar({ titulo, mensaje, tipo }).catch(() => undefined);
  }
  private mensaje(error: unknown): string {
    const status = (error as { status?: number } | null)?.status;
    if (status === 403) return 'No tienes permiso vigente para esa acción.';
    if (status === 409) return 'El registro cambió, está en uso o el código ya existe. Consulta los datos vigentes.';
    if (status === 400) {
      const detalle = (error as { error?: { message?: unknown } }).error?.message;
      return typeof detalle === 'string' && detalle.length <= 250 ? detalle : 'Revisa los campos y referencias requeridos.';
    }
    return 'No se pudo confirmar el resultado. Consulta el catálogo antes de intentar nuevamente.';
  }
  async cargar(): Promise<void> {
    if (!this.vigente() || this.ocupado()) return;
    const intento = ++this.consulta;
    this.cargando.set(true); this.errorCarga.set(false);
    this.paises.set([]); this.paisesEmpresa.set([]); this.referencias.set([]); this.fuentes.set([]); this.total.set(0);
    const vigente = () => intento === this.consulta && this.vigente();
    try {
      await this.actualizarPermisos();
      if (!vigente()) return;
      if (this.plataforma && !this.puede('Ver')) throw { status: 403 };
      const filtro = this.filtro === 'todos' ? undefined : this.filtro === 'activos';
      let resultado: GeoPagina<GeoPais | GeoPaisPlataforma | GeoReferenciaPlataforma | GeoFuente>;
      if (!this.plataforma) {
        const r = await this.leer(this.api.paisesEmpresa(this.buscar, this.pagina));
        if (!vigente()) return; this.paisesEmpresa.set(r.items); resultado = r;
      } else if (this.seccion === 'paises') {
        const r = await this.leer(this.api.paisesPlataforma(this.buscar, this.pagina, filtro));
        if (!vigente()) return; this.paises.set(r.items); resultado = r;
      } else if (this.seccion === 'referencias') {
        const r = await this.leer(this.api.referencias(this.tipoReferencia, this.buscar, this.pagina, filtro));
        if (!vigente()) return; this.referencias.set(r.items); resultado = r;
      } else {
        const r = await this.leer(this.api.fuentes(this.buscar, this.pagina));
        if (!vigente()) return; this.fuentes.set(r.items); resultado = r;
      }
      this.total.set(resultado.total); this.requiereRecarga.set(false);
    } catch (error) {
      if (vigente()) { this.errorCarga.set(true); await this.aviso('Consulta no realizada', this.mensaje(error), 'error'); }
    } finally { if (vigente()) this.cargando.set(false); }
  }
  cambiarSeccion(seccion: Seccion): void {
    if (!this.plataforma || !this.puede('Ver') || this.editor || this.ocupado()) return;
    this.seccion = seccion; this.buscar = ''; this.filtro = 'todos'; this.pagina = 1; void this.cargar();
  }
  filtrar(): void { this.pagina = 1; void this.cargar(); }
  paginar(delta: number): void { if (this.pagina + delta > 0) { this.pagina += delta; void this.cargar(); } }
  private firma(): string { return JSON.stringify(this.editor); }
  modificado(): boolean { return !!this.editor && this.firma() !== this.firmaInicial; }
  private iniciar(editor: Editor): void {
    if (!this.puede(editor.id == null ? 'Crear' : 'Editar') || this.editor || this.cargando() || this.ocupado() || this.requiereRecarga()) return;
    this.editor = editor; this.etiquetas.clear(); this.firmaInicial = this.firma(); this.lookupTipo = 'Fuente';
    this.lookupBuscar = ''; this.lookupPagina = 1; void this.cargarLookup();
  }
  alta(): void {
    if (this.seccion === 'paises') this.iniciar({ tipo: 'pais', id: null, payload: { isoAlfa2: '', isoAlfa3: '', nombre: '', regionId: 0, fuenteId: 0, revision: null,
      prefijos: [], idiomas: [], monedas: [], zonasHorarias: [] } });
    else if (this.seccion === 'referencias') this.iniciar({ tipo: 'referencia', id: null, clase: this.tipoReferencia, payload: { codigo: '', nombre: '', fuenteId: 0, revision: null } });
    else this.iniciar({ tipo: 'fuente', id: null, payload: { proveedor: '', version: '', documento: '', licencia: '', sha256: '' } });
  }
  editarPais(r: GeoPaisPlataforma): void {
    this.iniciar({ tipo: 'pais', id: r.pais.id, payload: { isoAlfa2: r.pais.isoAlfa2, isoAlfa3: r.pais.isoAlfa3, nombre: r.pais.nombre,
      regionId: r.pais.region.id, fuenteId: r.fuenteId, revision: r.revision,
      prefijos: r.prefijos.map(x => ({...x})), idiomas: r.idiomas.map(x => ({...x})), monedas: r.monedas.map(x => ({...x})), zonasHorarias: r.zonasHorarias.map(x => ({...x})) } });
    if (this.editor?.id === r.pais.id) {
      this.etiquetas.set(`Region:${r.pais.region.id}`, r.pais.region.nombre);
      for (const g of GRUPOS) for (const x of r.pais[g.campo]) this.etiquetas.set(`${g.tipo}:${x.id}`, `${x.codigo} · ${x.nombre}`);
    }
  }
  editarReferencia(r: GeoReferenciaPlataforma): void {
    this.iniciar({ tipo: 'referencia', id: r.id, clase: this.tipoReferencia, payload: { codigo: r.codigo, nombre: r.nombre, fuenteId: r.fuenteId, revision: r.revision } });
  }
  async cargarLookup(): Promise<void> {
    if (!this.editor || !this.vigente() || this.ocupado()) return;
    const intento = ++this.consultaLookup;
    this.lookupReferencias.set([]); this.lookupFuentes.set([]); this.lookupTotal.set(0); this.errorLookup.set(false); this.cargandoLookup.set(true);
    const vigente = () => intento === this.consultaLookup && this.vigente() && !!this.editor;
    try {
      if (this.lookupTipo === 'Fuente') {
        const rows = await this.leer(this.api.fuentes(this.lookupBuscar, this.lookupPagina));
        if (vigente()) { this.lookupFuentes.set(rows.items); this.lookupTotal.set(rows.total); }
      } else {
        const rows = await this.leer(this.api.referencias(this.lookupTipo, this.lookupBuscar, this.lookupPagina, true));
        if (vigente()) { this.lookupReferencias.set(rows.items); this.lookupTotal.set(rows.total); }
      }
    } catch (error) { if (vigente()) { this.errorLookup.set(true); await this.aviso('Consulta no realizada', this.mensaje(error), 'error'); } }
    finally { if (vigente()) this.cargandoLookup.set(false); }
  }
  cambiarLookup(): void { this.lookupBuscar = ''; this.lookupPagina = 1; void this.cargarLookup(); }
  buscarLookup(): void { this.lookupPagina = 1; void this.cargarLookup(); }
  paginarLookup(delta: number): void { if (this.lookupPagina + delta > 0) { this.lookupPagina += delta; void this.cargarLookup(); } }
  seleccionarFuente(f: GeoFuente): void {
    if (!this.editor || this.editor.tipo === 'fuente' || this.ocupado()) return;
    this.editor.payload.fuenteId = f.id; this.etiquetas.set(`Fuente:${f.id}`, `${f.proveedor} / ${f.version}`);
  }
  seleccionarReferencia(f: GeoReferenciaPlataforma): void {
    if (this.editor?.tipo !== 'pais' || this.lookupTipo === 'Fuente' || this.ocupado() || !f.activo) return;
    const tipo = this.lookupTipo; const d = this.editor.payload;
    this.etiquetas.set(`${tipo}:${f.id}`, `${f.codigo} · ${f.nombre}`);
    if (tipo === 'Region') { d.regionId = f.id; return; }
    if (!d.fuenteId) { void this.aviso('Fuente requerida', 'Selecciona primero la fuente que respalda el vínculo.', 'warning'); return; }
    const grupo = GRUPOS.find(x => x.tipo === tipo);
    if (grupo && !d[grupo.campo].some(x => x.referenciaId === f.id)) d[grupo.campo].push({ referenciaId: f.id, fuenteId: d.fuenteId });
  }
  quitarVinculo(campo: Grupo, id: number): void {
    if (this.editor?.tipo === 'pais' && !this.ocupado()) this.editor.payload[campo] = this.editor.payload[campo].filter(x => x.referenciaId !== id);
  }
  etiqueta(tipo: GeoTipo | 'Fuente', id: number): string { return this.etiquetas.get(`${tipo}:${id}`) || (id ? `Registro ${id}` : 'Sin seleccionar'); }
  resumen(elementos: GeoReferencia[]): string { return elementos.map(x => x.codigo).join(', ') || 'Sin datos'; }
  tipoNombre(tipo: GeoTipo): string { return TIPOS.find(x => x.id === tipo)?.nombre ?? tipo; }
  valido(): boolean {
    const e = this.editor;
    if (!e || this.requiereRecarga() || !this.modificado()) return false;
    if (e.tipo === 'fuente') { const d = e.payload; return !!d.proveedor.trim() && !!d.version.trim() && !!d.documento.trim() && !!d.licencia.trim() && /^[a-f0-9]{64}$/i.test(d.sha256.trim()); }
    if (e.tipo === 'referencia') return !!e.payload.codigo.trim() && e.payload.fuenteId > 0 &&
      (e.clase === 'Prefijo' || e.clase === 'ZonaHoraria' || !!e.payload.nombre?.trim());
    const d = e.payload;
    return /^[a-z]{2}$/i.test(d.isoAlfa2.trim()) && /^[a-z]{3}$/i.test(d.isoAlfa3.trim()) && !!d.nombre.trim() &&
      d.regionId > 0 && d.fuenteId > 0 && GRUPOS.every(g => d[g.campo].length > 0);
  }
  private async mutar<T>(accion: Permiso, confirmacion: AccionConfirmacion, entidad: string, detalle: string,
    vigenteDatos: () => boolean, enviar: () => Observable<ApiResponse<T>>): Promise<boolean> {
    if (!this.puede(accion) || this.ocupado() || this.requiereRecarga()) return false;
    const resultado = await ejecutarConfirmacionInstitucional({
      ocupado: this.ocupado, autoridad: () => this.vigente() ? this.sesion : null,
      permisoVigente: () => this.puede(accion), datosVigentes: vigenteDatos,
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(confirmacion, entidad, detalle)),
      aceptar: respuesta => respuesta === true,
      ejecutar: async (_, vigente) => {
        await this.actualizarPermisos();
        if (!vigente()) throw { status: 403 };
        return this.leer(enviar());
      }
    });
    if (resultado.estado === 'ejecutada') {
      await this.aviso('Operación realizada', 'Los datos del catálogo fueron actualizados.', 'success'); return true;
    }
    if (resultado.estado === 'resultado-incierto') {
      if (this.vigente()) { this.requiereRecarga.set(true); await this.aviso('Operación no confirmada', this.mensaje(resultado.error), 'error'); }
    } else if (resultado.estado === 'error-confirmacion') {
      await this.aviso('Confirmación no abierta', 'No se enviaron cambios.', 'warning');
    }
    return false;
  }
  async guardar(): Promise<void> {
    const e = this.editor; if (!e || !this.valido()) return;
    const firma = this.firma(); const validar = () => this.editor === e && this.firma() === firma && this.valido();
    const permiso: Permiso = e.id === null ? 'Crear' : 'Editar';
    const accion = e.id === null ? 'crear' : 'guardar';
    const detalle = 'Se actualizará exclusivamente el catálogo maestro de plataforma; no cambia datos de ninguna empresa.';
    let ok = false;
    if (e.tipo === 'pais') {
      const dto: GeoPaisGuardar = structuredClone(e.payload);
      ok = await this.mutar(permiso, accion, dto.nombre.trim(), detalle, validar, () => this.api.guardarPais(e.id, dto));
    } else if (e.tipo === 'referencia') {
      const dto: GeoReferenciaGuardar = structuredClone(e.payload);
      ok = await this.mutar(permiso, accion, dto.codigo.trim(), detalle, validar, () => this.api.guardarReferencia(e.clase, e.id, dto));
    } else {
      const dto: GeoFuenteGuardar = structuredClone(e.payload);
      ok = await this.mutar('Crear', 'crear', 'Fuente documental', 'El registro de fuente y versión será inmutable.', validar, () => this.api.registrarFuente(dto));
    }
    if (ok && this.vigente()) { this.editor = null; this.consultaLookup++; await this.cargar(); }
  }
  async estadoPais(row: GeoPaisPlataforma): Promise<void> {
    const activo = !row.activo; const permiso = activo ? 'Activar' : 'Desactivar';
    const id = row.pais.id, revision = row.revision;
    const ok = await this.mutar(permiso, activo ? 'activar' : 'desactivar', row.pais.nombre,
      'La identidad y el historial del país se conservan. Cambia su disponibilidad para nuevas consultas.', () =>
        !this.editor && this.seccion === 'paises' && this.paises().some(x => x.pais.id === id && x.revision === revision && x.activo === row.activo),
      () => this.api.estadoPais(id, activo, revision));
    if (ok) await this.cargar();
  }
  async estadoReferencia(row: GeoReferenciaPlataforma): Promise<void> {
    const activo = !row.activo; const permiso = activo ? 'Activar' : 'Desactivar';
    const tipo = this.tipoReferencia; const id = row.id, revision = row.revision;
    const ok = await this.mutar(permiso, activo ? 'activar' : 'desactivar', row.nombre,
      'Una referencia asociada a un país activo no puede desactivarse.', () =>
        !this.editor && this.seccion === 'referencias' && this.tipoReferencia === tipo &&
        this.referencias().some(x => x.id === id && x.revision === revision && x.activo === row.activo),
      () => this.api.estadoReferencia(tipo, id, activo, revision));
    if (ok) await this.cargar();
  }
  async cancelarEditor(): Promise<boolean> {
    if (this.ocupado()) return false;
    if (!this.editor) return true;
    if (this.modificado()) {
      const firma = this.firma();
      const result = await ejecutarConfirmacionInstitucional({
        ocupado: this.ocupado, autoridad: () => this.vigente() ? this.sesion : null, permisoVigente: () => this.vigente(),
        datosVigentes: () => this.firma() === firma,
        solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('cancelar', 'Formulario de catálogo geográfico', 'Se descartarán únicamente los cambios no guardados.')),
        aceptar: r => r === true, ejecutar: async () => true
      });
      if (result.estado !== 'ejecutada') return false;
    }
    this.editor = null; this.consultaLookup++;
    if (this.requiereRecarga()) await this.cargar();
    return true;
  }
  async cerrar(): Promise<void> { if (!this.ocupado() && await this.cancelarEditor()) this.dialog.close(); }
}
