import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialogModule } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { datosConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { crearEditorInstitucional } from '../../shared/modal-institucional/acciones-institucionales';

import { Component, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { defaultIfEmpty, finalize, map, switchMap, type Subscription } from 'rxjs';
import { documentoInventarioValido } from './contexto-listado-inventario';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { CapturarConteoInventarioLinea, ConteoInventario, ConteoInventarioDetalle, EstadoConteoInventario } from '../../core/models/conteo-inventario.model';
import { ConteoInventarioService } from '../../services/conteo-inventario.service';

@Component({
  selector: 'app-conteo-inventario-detail',
  standalone: true,
  imports: [MatTooltipModule, MatDialogModule, FormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <div [class.app-dialog-layout]="!!editor.ref">
      @if (editor.ref) { <h2 mat-dialog-title id="conteo-detail-title">{{ conteo?.numero || 'Conteo físico' }}</h2> }
      <div [class.app-dialog-layout__body]="!!editor.ref">
    @if (!loading && conteo; as item) {
      <section class="page" [class.modal-page]="!!editor.ref" aria-labelledby="conteo-detail-title">
        <header class="header">
          <div class="title">@if (!editor.ref) { <button mat-icon-button type="button" aria-label="Volver" (click)="volver()"><mat-icon>arrow_back</mat-icon></button> }<div><p class="eyebrow">Conteo físico</p>@if (!editor.ref) { <h1 id="conteo-detail-title">{{ item.numero }}</h1> }<p>{{ item.tipoNombre }} · {{ item.almacenNombre || ('Almacén #' + item.almacenId) }}</p></div></div>
          <span class="badge">{{ item.estadoNombre }}</span>
        </header>
        @if (error) {
          <div class="error" role="alert">{{ error }}</div>
        }
        <section class="summary" aria-label="Resumen del conteo">
          <article><span>Líneas</span><strong>{{ item.cantidadLineas }}</strong></article>
          <article><span>Capturadas</span><strong>{{ item.cantidadCapturadas }}</strong></article>
          <article><span>Con diferencia</span><strong>{{ item.cantidadConDiferencia }}</strong></article>
          <article><span>Diferencia neta</span><strong>{{ item.diferenciaNeta }}</strong></article>
        </section>
        <section class="meta">
          <div><span>Ubicación</span><strong>{{ item.ubicacionNombre || 'Todas / no aplica' }}</strong></div>
          <div><span>Categoría</span><strong>{{ item.categoriaNombre || 'Todas / no aplica' }}</strong></div>
          <div><span>Modo</span><strong>{{ item.esCiego ? 'Ciego' : 'Visible' }}</strong></div>
          <div><span>Observaciones</span><strong>{{ item.observaciones || 'Sin observaciones' }}</strong></div>
        </section>
        <div class="toolbar">
          @if (puedeEditar && item.estado === Estado.Borrador) {
            <button mat-icon-button type="button" (click)="editar()" aria-label="Editar" title="Editar" matTooltip="Editar"><mat-icon aria-hidden="true">edit</mat-icon></button>
          }
          @if (puedeCambiarEstado && item.estado === Estado.Borrador) {
            <button mat-icon-button color="primary" type="button" [disabled]="accionando || editor.pendiente()" (click)="iniciar()" aria-label="Iniciar" title="Iniciar" matTooltip="Iniciar"><mat-icon aria-hidden="true">play_arrow</mat-icon></button>
          }
          @if (puedeCerrar && item.estado === Estado.EnProceso) {
            <button mat-icon-button color="primary" type="button" [disabled]="accionando || editor.pendiente() || hayCapturasPendientes || item.cantidadLineas <= 0 || item.cantidadCapturadas !== item.cantidadLineas" (click)="cerrar()" aria-label="Cerrar" title="Cerrar" matTooltip="Cerrar"><mat-icon aria-hidden="true">lock</mat-icon></button>
          }
          @if (puedeAprobar && item.estado === Estado.Cerrado) {
            <button mat-icon-button color="primary" type="button" [disabled]="accionando || editor.pendiente()" (click)="aprobar()" aria-label="Aprobar" title="Aprobar" matTooltip="Aprobar"><mat-icon aria-hidden="true">verified</mat-icon></button>
          }
          @if (puedeCrear && item.estado === Estado.Aprobado && item.cantidadConDiferencia > 0) {
            <button mat-icon-button color="primary" type="button" [disabled]="accionando || editor.pendiente()" (click)="generarAjuste()" aria-label="Generar ajuste" title="Generar ajuste" matTooltip="Generar ajuste"><mat-icon aria-hidden="true">tune</mat-icon></button>
          }
          @if (puedeAnular && item.estado !== Estado.Aprobado && item.estado !== Estado.Cancelado) {
            <button mat-icon-button color="warn" type="button" [disabled]="accionando || editor.pendiente()" (click)="cancelar()" aria-label="Cancelar" title="Cancelar" matTooltip="Cancelar"><mat-icon aria-hidden="true">cancel</mat-icon></button>
          }
        </div>
        <section class="table-wrap" aria-labelledby="lineas-title">
          <div class="section-title"><div><h2 id="lineas-title">Líneas de conteo</h2><p>La captura se persiste por clave física. El stock esperado se oculta en modo ciego mientras el conteo está en proceso.</p>@if (hayCapturasPendientes) { <p role="status">Guarda las capturas pendientes antes de cerrar el conteo.</p> }</div>@if (puedeEditar && item.estado === Estado.EnProceso) {
          <button mat-icon-button color="primary" type="button" [disabled]="accionando || editor.pendiente() || !hayCapturasPendientes" (click)="guardarCapturas()" aria-label="Guardar capturas" title="Guardar capturas" matTooltip="Guardar capturas"><mat-icon aria-hidden="true">save</mat-icon></button>
        }</div>
        <div class="scroll app-table-shell" role="region" tabindex="0" aria-label="Detalle de conteos"><table class="app-data-table"><thead><tr><th>Variante</th><th>Ubicación</th><th>Stock esperado</th><th>Conteo</th><th>Diferencia</th><th>Ajuste</th></tr></thead><tbody>@for (detalle of item.detalles; track detalle) {
        <tr><td><strong>{{ detalle.productoSku || ('Variante #' + detalle.productoVarianteId) }}</strong><small>{{ descripcion(detalle) }}</small></td><td>{{ detalle.ubicacionAlmacenId ? ('#' + detalle.ubicacionAlmacenId) : 'Sin ubicación' }}</td><td>{{ stockEsperadoVisible(detalle) }}</td><td>@if (puedeEditar && item.estado === Estado.EnProceso) {
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="cantidad"><input matInput type="number" min="0" max="2147483647" step="1" [name]="'cantidad-' + detalle.id" [(ngModel)]="capturas[detalle.id]" [disabled]="accionando || editor.pendiente()" [attr.aria-label]="'Cantidad contada para ' + (detalle.productoSku || detalle.productoVarianteId)" /></mat-form-field>
        }@if (item.estado !== Estado.EnProceso || !puedeEditar) {
        <span>{{ detalle.cantidadContada ?? 'Pendiente' }}</span>
        }</td><td [class.diff]="detalle.diferencia !== 0 && detalle.diferencia != null">{{ detalle.diferencia ?? '—' }}</td><td>@if (detalle.ajusteInventarioId) {
        @if (puedeVerAjuste) {
          <button mat-button type="button" (click)="verAjuste(detalle.ajusteInventarioId)">#{{ detalle.ajusteInventarioId }}</button>
        } @else { <span>#{{ detalle.ajusteInventarioId }}</span> }
        }@if (!detalle.ajusteInventarioId) {
        <span>—</span>
      }</td></tr>
    }</tbody></table></div>
    </section>
    </section>
    } @else {
      @if (loading) {
        <div class="state"><mat-spinner diameter="38"></mat-spinner><span>Cargando conteo…</span></div>
        }@if (!loading && error) {
        <div class="state error"><mat-icon>error_outline</mat-icon>{{ error }}<button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button></div>
      }
    }
    
    
      </div>
      @if (editor.ref) { <mat-dialog-actions align="end"><button mat-icon-button type="button" (click)="volver()" [disabled]="accionando || editor.pendiente()" aria-label="Cerrar detalle" title="Cerrar detalle" matTooltip="Cerrar detalle"><mat-icon aria-hidden="true">close</mat-icon></button></mat-dialog-actions> }
    </div>
    `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`.modal-page{padding:0;min-width:0}
    .page{padding:24px;display:grid;grid-template-columns:minmax(0,1fr);min-width:0;gap:20px}.header,.title,.toolbar,.section-title{display:flex;align-items:center}.header,.section-title{justify-content:space-between;gap:16px}.title{gap:10px;align-items:flex-start}.title h1,.section-title h2{margin:0}.title p,.section-title p{margin:4px 0;color:#667085}.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:.72rem;font-weight:700;color:var(--primary,#3f51b5)!important}.badge{padding:6px 12px;border-radius:999px;background:#f2f4f7;font-weight:700}.summary{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.summary article,.meta{border:1px solid #e4e7ec;border-radius:12px;padding:16px}.summary span,.meta span{display:block;font-size:.78rem;color:#667085}.summary strong{font-size:1.45rem}.meta{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}.toolbar{gap:8px;flex-wrap:wrap}.toolbar mat-icon{margin-right:5px}.table-wrap{border:1px solid #e4e7ec;border-radius:12px;overflow:hidden}.section-title{padding:16px}.scroll{overflow:auto}table{width:100%;border-collapse:collapse;min-width:850px}th,td{padding:12px 14px;text-align:left;border-top:1px solid #eaecf0}th{font-size:.78rem;color:#667085;background:#f9fafb}.cantidad{width:120px}.summary article,.meta>div,.title>div,.section-title>div{min-width:0;overflow-wrap:anywhere}td small{display:block;color:#667085;margin-top:3px}.diff{font-weight:700;color:#b54708}.state{min-height:260px;display:flex;gap:12px;align-items:center;justify-content:center}.error{color:#b42318}.page>.error{padding:12px;border-radius:8px;background:#fef3f2}@media(max-width:850px){.page{padding:16px}.summary{grid-template-columns:repeat(2,minmax(0,1fr))}.meta{grid-template-columns:repeat(2,minmax(0,1fr))}.header,.section-title{align-items:flex-start;flex-direction:column}}@media(max-width:520px){.summary,.meta{grid-template-columns:1fr}}
  `]
})
export class ConteoInventarioDetailComponent implements OnInit {
  readonly editor = crearEditorInstitucional('MovimientosInventario');
  readonly Estado = EstadoConteoInventario;
  private _conteo: ConteoInventario | null = null;
  get conteo(): ConteoInventario | null { return this.editor.valido('Ver') ? this._conteo : null; }
  private consulta?: Subscription;
  private readonly estadosValidos = [EstadoConteoInventario.Borrador, EstadoConteoInventario.EnProceso, EstadoConteoInventario.Cerrado, EstadoConteoInventario.Aprobado, EstadoConteoInventario.Cancelado];
  capturas: Record<number, number | null> = {};
  loading = true;
  accionando = false;
  error = '';
  private id = 0;
  private capturasOriginales: Record<number, number | null> = {};

  constructor(
    private readonly service: ConteoInventarioService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly permisos: PermisosRuntimeService
  ) {}
  ngOnInit(): void { if (!this.editor.valido('Ver')) { this.loading = false; this.error = 'Registro no autorizado.'; return; } this.id = Number((this.editor.ref ? this.editor.id : this.route.snapshot.paramMap.get('id'))); this.cargar(); }
  get puedeEditar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Editar'); }
  get puedeCrear(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Crear'); }
  get puedeVerAjuste(): boolean { return this.editor.valido('Ver') && this.permisos.puede('Inventario', 'Ver'); }
  get puedeCerrar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Cerrar'); }
  get puedeAprobar(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Aprobar'); }
  get puedeAnular(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'Anular'); }
  get puedeCambiarEstado(): boolean { return this.editor.valido('Ver') && this.permisos.puede('MovimientosInventario', 'CambiarEstado'); }
  get hayCapturasPendientes(): boolean {
    return !!this.conteo && this.conteo.detalles.some(d => (this.capturas[d.id] ?? null) !== (this.capturasOriginales[d.id] ?? null));
  }

  cargar(estadoEsperado?: EstadoConteoInventario, lineas: readonly CapturarConteoInventarioLinea[] = []): void {
    if (this.accionando || this.editor.pendiente()) return;
    this.consulta?.unsubscribe();
    this._conteo = null;
    this.capturas = {};
    this.capturasOriginales = {};
    this.error = '';
    if (!this.editor.valido('Ver') || !Number.isSafeInteger(this.id) || this.id <= 0) { this.loading = false; this.error = 'Registro no autorizado o inválido.'; return; }
    this.loading = true;
    this.consulta = this.service.getById(this.id).pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.loading = false)).subscribe({
      next: response => {
        if (!this.editor.valido('Ver')) return;
        if (response?.success !== true || !documentoInventarioValido(response.data, this.id, estadoEsperado === undefined ? this.estadosValidos : [estadoEsperado]) ||
            response.data.detalles.some(d => d.conteoInventarioId !== this.id) || !this.capturasCoinciden(response.data, lineas)) {
          this.error = 'No se pudo verificar el conteo solicitado.'; return;
        }
        this._conteo = response.data;
        for (const detalle of response.data.detalles) {
          const cantidad = detalle.cantidadContada ?? null;
          this.capturas[detalle.id] = cantidad;
          this.capturasOriginales[detalle.id] = cantidad;
        }
      },
      error: () => { if (this.editor.valido('Ver')) this.error = 'No se pudo cargar el conteo.'; }
    });
  }

  async guardarCapturas(): Promise<void> {
    if (!this.conteo || this.conteo.estado !== EstadoConteoInventario.EnProceso || this.accionando || this.loading || this.editor.pendiente()) return;
    const conteo = this.conteo;
    const lineas: CapturarConteoInventarioLinea[] = [];
    for (const detalle of conteo.detalles) {
      const cantidadContada = this.capturas[detalle.id] ?? null;
      if (cantidadContada === (this.capturasOriginales[detalle.id] ?? null)) continue;
      if (cantidadContada === null || !Number.isSafeInteger(cantidadContada) || cantidadContada < 0 || cantidadContada > 2147483647) { this.error = 'Las cantidades capturadas deben ser enteros entre 0 y 2147483647.'; return; }
      lineas.push({ detalleId: detalle.id, cantidadContada });
    }
    if (!lineas.length) { this.error = 'No hay cambios de captura pendientes.'; return; }
    if (!await this.editor.confirmar('Editar', { titulo: 'Confirmar capturas', mensaje: '¿Guardar las cantidades contadas?', confirmarTexto: 'Guardar' }) || this.conteo !== conteo || conteo.estado !== EstadoConteoInventario.EnProceso) return;
    if (conteo.detalles.some(d => (this.capturas[d.id] ?? null) !== (lineas.find(l => l.detalleId === d.id)?.cantidadContada ?? this.capturasOriginales[d.id] ?? null))) {
      this.error = 'Las capturas cambiaron durante la confirmación. Revísalas y confirma nuevamente.'; return;
    }
    this.ejecutar(() => this.service.capturarLote(this.id, lineas), EstadoConteoInventario.EnProceso, 'Editar', lineas);
  }
  async iniciar(): Promise<void> {
    if (this.accionando || this.loading || this.editor.pendiente() || !(this.conteo?.estado === EstadoConteoInventario.Borrador)) return;
    const confirmado = await this.editor.confirmar('CambiarEstado', {
      titulo: 'Iniciar conteo físico',
      mensaje: '¿Iniciar el conteo? El alcance quedará bloqueado para captura.',
      tipo: 'advertencia',
      confirmarTexto: 'Iniciar'
    });
    if (confirmado && (this.conteo?.estado === EstadoConteoInventario.Borrador)) this.ejecutar(() => this.service.iniciar(this.id), EstadoConteoInventario.EnProceso, 'CambiarEstado');
  }

  async cerrar(): Promise<void> {
    if (this.accionando || this.loading || this.editor.pendiente() || !(!!this.conteo && this.conteo.estado === EstadoConteoInventario.EnProceso && this.conteo.cantidadLineas > 0 && this.conteo.cantidadCapturadas === this.conteo.cantidadLineas)) return;
    if (this.hayCapturasPendientes) { this.error = 'Guarda las capturas pendientes antes de cerrar el conteo.'; return; }
    const confirmado = await this.editor.confirmar('Cerrar', {
      titulo: 'Cerrar conteo físico',
      mensaje: '¿Cerrar el conteo? Verifica que todas las líneas estén capturadas.',
      tipo: 'advertencia',
      confirmarTexto: 'Cerrar conteo'
    });
    if (confirmado && !this.hayCapturasPendientes && (!!this.conteo && this.conteo.estado === EstadoConteoInventario.EnProceso && this.conteo.cantidadLineas > 0 && this.conteo.cantidadCapturadas === this.conteo.cantidadLineas)) this.ejecutar(() => this.service.cerrar(this.id), EstadoConteoInventario.Cerrado, 'Cerrar');
  }

  async aprobar(): Promise<void> {
    if (this.accionando || this.loading || this.editor.pendiente() || !(this.conteo?.estado === EstadoConteoInventario.Cerrado)) return;
    const confirmado = await this.editor.confirmar('Aprobar', {
      titulo: 'Aprobar diferencias',
      mensaje: '¿Aprobar las diferencias de este conteo?',
      tipo: 'advertencia',
      confirmarTexto: 'Aprobar'
    });
    if (confirmado && (this.conteo?.estado === EstadoConteoInventario.Cerrado)) this.ejecutar(() => this.service.aprobar(this.id), EstadoConteoInventario.Aprobado, 'Aprobar');
  }

  async generarAjuste(): Promise<void> {
    if (this.accionando || this.loading || this.editor.pendiente() || !(!!this.conteo && this.conteo.estado === EstadoConteoInventario.Aprobado && this.conteo.cantidadConDiferencia > 0)) return;
    const confirmado = await this.editor.confirmar('Crear', {
      titulo: 'Generar ajuste de inventario',
      mensaje: '¿Generar un ajuste borrador con las diferencias? El ajuste requerirá confirmación formal posterior.',
      tipo: 'advertencia',
      confirmarTexto: 'Generar ajuste'
    });
    if (!confirmado || this.accionando || this.loading || !this.editor.valido('Crear') || !(!!this.conteo && this.conteo.estado === EstadoConteoInventario.Aprobado && this.conteo.cantidadConDiferencia > 0)) return;
    this.accionando = true;
    this.error = '';
    this.service.generarAjuste(this.id).pipe(
      switchMap(response => {
        if (!this.editor.valido('Ver') || !this.editor.valido('Crear') || response?.success !== true ||
            !Number.isSafeInteger(response.data?.id) || response.data.id <= 0 ||
            !['Borrador', 'Confirmado', 'Anulado'].includes(response.data.estado) ||
            typeof response.data.numeroAjuste !== 'string' || !response.data.numeroAjuste.trim() ||
            !Array.isArray(response.data.detalles)) throw new Error('Resultado de ajuste no verificable.');
        const ajusteId = response.data.id;
        return this.service.getById(this.id).pipe(map(lectura => ({ ajusteId, lectura })));
      }),
      defaultIfEmpty(null),
      takeUntilDestroyed(this.editor.destroyRef),
      finalize(() => this.accionando = false)
    ).subscribe({
      next: resultado => {
        if (!resultado) { this.invalidarOperacion(); return; }
        const { ajusteId, lectura } = resultado;
        if (!this.editor.valido('Ver') || !this.editor.valido('Crear') || lectura?.success !== true ||
            !documentoInventarioValido(lectura.data, this.id, [EstadoConteoInventario.Aprobado]) ||
            lectura.data.detalles.some(d => d.conteoInventarioId !== this.id)) {
          this.invalidarOperacion(); return;
        }
        const diferencias = lectura.data.detalles.filter(d => d.diferencia != null && d.diferencia !== 0);
        if (!diferencias.length || !diferencias.every(d => d.ajusteInventarioId === ajusteId)) {
          this.invalidarOperacion(); return;
        }
        this._conteo = lectura.data;
        if (this.puedeVerAjuste) {
          if (this.editor.ref) this.editor.cerrar(true);
          void this.router.navigate(['/inventario/ajustes', ajusteId]);
        }
      },
      error: () => this.invalidarOperacion()
    });
  }

  async cancelar(): Promise<void> {
    if (this.accionando || this.loading || this.editor.pendiente() || !(!!this.conteo && ![EstadoConteoInventario.Aprobado, EstadoConteoInventario.Cancelado].includes(this.conteo.estado))) return;
    const motivo = await this.editor.solicitarTexto('Anular', {
      titulo: 'Cancelar conteo físico',
      mensaje: 'Indica el motivo de cancelación. Esta acción no se puede deshacer.',
      tipo: 'peligro',
      confirmarTexto: 'Cancelar conteo',
      entrada: { etiqueta: 'Motivo de cancelación', requerida: true }
    });
    if (motivo && (!!this.conteo && ![EstadoConteoInventario.Aprobado, EstadoConteoInventario.Cancelado].includes(this.conteo.estado))) this.ejecutar(() => this.service.cancelar(this.id, motivo), EstadoConteoInventario.Cancelado, 'Anular');
  }
  async editar(): Promise<void> { if (this.accionando || this.loading || this.editor.pendiente() || this.conteo?.estado !== EstadoConteoInventario.Borrador || !this.editor.valido('Editar')) return; if (this.editor.ref) { if (await this.editor.abrir(() => import('./conteo-inventario-form.component').then(m => m.ConteoInventarioFormComponent), 'xl', 'Editar', this.id)) this.cargar(); } else {
      const actual = this.conteo;
      const id = this.id;
      const confirmado = await this.editor.confirmar('Editar', datosConfirmacionInstitucional(
        'editar', 'Registro seleccionado', 'Se abrirá la edición sin registrar cambios.'));
      if (!confirmado || this.accionando || this.loading || this.editor.pendiente() ||
        this.id !== id || this.conteo !== actual || actual?.estado !== EstadoConteoInventario.Borrador || !this.editor.valido('Editar')) return;
      void this.router.navigate(['/inventario/conteos', id, 'editar']);
    }
  }
  volver(): void { if (this.accionando || this.editor.pendiente()) return; if (this.editor.ref) this.editor.cerrar(true); else void this.router.navigate(['/inventario/conteos']); }
  verAjuste(id: number): void {
    if (this.accionando || this.loading || this.editor.pendiente() || !Number.isSafeInteger(id) || id <= 0 ||
        !this.puedeVerAjuste || !this.conteo?.detalles.some(d => d.ajusteInventarioId === id)) return;
    if (this.editor.ref) this.editor.cerrar(true);
    void this.router.navigate(['/inventario/ajustes', id]);
  }
  descripcion(detalle: ConteoInventarioDetalle): string { return [detalle.productoMarca, detalle.productoModelo, detalle.productoColor, detalle.productoTalla].filter(Boolean).join(' · ') || `Variante #${detalle.productoVarianteId}`; }
  stockEsperadoVisible(detalle: ConteoInventarioDetalle): string | number { return this.conteo?.esCiego && this.conteo.estado === EstadoConteoInventario.EnProceso ? 'Oculto' : (detalle.stockEsperado ?? '—'); }

  private capturasCoinciden(conteo: ConteoInventario, lineas: readonly CapturarConteoInventarioLinea[]): boolean {
    return lineas.every(l => conteo.detalles.some(d => d.id === l.detalleId && d.cantidadContada === l.cantidadContada));
  }

  private ejecutar(factory: () => ReturnType<ConteoInventarioService['iniciar']>, estado: EstadoConteoInventario, permiso: string,
    lineas: readonly CapturarConteoInventarioLinea[] = []): void {
    if (this.accionando || this.loading || this.editor.pendiente() || !this.conteo || !this.editor.valido(permiso)) return;
    this.accionando = true;
    this.error = '';
    factory().pipe(defaultIfEmpty(null), takeUntilDestroyed(this.editor.destroyRef), finalize(() => this.accionando = false)).subscribe({
      next: response => {
        if (!this.editor.valido('Ver') || !this.editor.valido(permiso) || response?.success !== true ||
            !documentoInventarioValido(response.data, this.id, [estado]) || response.data.detalles.some(d => d.conteoInventarioId !== this.id) ||
            !this.capturasCoinciden(response.data, lineas)) {
          this.invalidarOperacion(); return;
        }
        this.accionando = false;
        this.cargar(estado, lineas);
      },
      error: () => this.invalidarOperacion()
    });
  }

  private invalidarOperacion(): void {
    this._conteo = null;
    this.capturas = {};
    this.capturasOriginales = {};
    this.error = 'No se pudo verificar el resultado de la operación. Consulta nuevamente el registro antes de continuar.';
  }
}
