import {campoInstanteUtc,instanteCampoUtc} from "../../shared/localizacion/formato-regional";
import {MonedaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import {FechaRegionalPipe} from "../../shared/localizacion/formato-regional.pipes";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { MatSlideToggleModule, MatSlideToggleChange } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { restaurarFocoInstitucional } from '../../shared/modal-institucional/foco-institucional';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { ConsultaRegistroDirective } from '../../shared/consulta-registro/consulta-registro';
import { Component, ChangeDetectionStrategy, DestroyRef, computed, effect, inject, signal, untracked, TemplateRef, ViewChild, ViewContainerRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty } from 'rxjs';
import { CommonModule, DOCUMENT } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTableModule } from '@angular/material/table';
import { MatDialog, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { modalInstitucional, TamanoModal } from '../../shared/modal-institucional/modal-institucional';
import { CostoEnvioService } from '../../services/costo-envio.service';
import { CostoEnvio, GuardarCostoEnvio } from '../../core/models/costo-envio.model';
import { RegistroAuditoria } from '../../core/models/auditoria.model';
import { PagedResult } from '../../core/models/api-response.model';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';

@Component({
  selector: 'app-costos-envio',
  standalone: true,
  imports: [MonedaRegionalPipe, FechaRegionalPipe, DireccionSelectorComponent, MatSlideToggleModule, MatTooltipModule, ConsultaRegistroDirective, CommonModule, ReactiveFormsModule, MatButtonModule, MatCheckboxModule,
    MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule, MatTableModule, MatDialogModule],
  templateUrl: './costos-envio.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './costos-envio.component.scss'
})
export class CostosEnvioComponent {
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly documento = inject(DOCUMENT);
  private readonly service = inject(CostoEnvioService);
  private readonly alerts = inject(AppAlertService);
  private readonly dialog = inject(MatDialog);
  private readonly viewContainerRef = inject(ViewContainerRef);
  @ViewChild('editorModal', { static: true }) private editorModal!: TemplateRef<unknown>;
  @ViewChild('simuladorModal', { static: true }) private simuladorModal!: TemplateRef<unknown>;
  @ViewChild('historialModal', { static: true }) private historialModal!: TemplateRef<unknown>;
  private modalRef: MatDialogRef<unknown> | null = null;
  private modalTipo: 'editor' | 'simulador' | 'historial' | null = null;
  private listadoRequest = 0;
  private historialRequest = 0;
  private simulacionRequest = 0;
  readonly modalListo = signal(false);
  readonly editorError = signal<string | null>(null);
  readonly editorIncierto = signal(false);
  readonly items = signal<CostoEnvio[]>([]);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly editor = signal(false);
  readonly editandoId = signal<number | null>(null);
  readonly search = signal('');
  readonly status = signal('todos');
  readonly simulando = signal(false);
  readonly simulacion = signal<CostoEnvio | null>(null);
  readonly simulacionError = signal<string | null>(null);
  readonly historialItem = signal<CostoEnvio | null>(null);
  readonly historial = signal<PagedResult<RegistroAuditoria> | null>(null);
  readonly historialLoading = signal(false);
  readonly historialError = signal<string | null>(null);
  readonly columnas = ['nombre', 'cobertura', 'monto', 'vigencia', 'estado', 'predeterminado', 'acciones'];
  readonly predeterminado = computed(() => this.items().find(x => x.esPredeterminado && x.estaVigente));
  readonly activas = computed(() => this.items().filter(x => x.activo && x.estaVigente).length);
  readonly filtradas = computed(() => {
    const term = this.search().trim().toLocaleLowerCase('es');
    const status = this.status();
    return this.items().filter(x => (!term || [x.nombre, x.descripcion, this.cobertura(x)].some(s => s?.toLocaleLowerCase('es').includes(term)))
      && (status === 'todos' || (status === 'vigente' && x.activo && x.estaVigente)
        || (status === 'inactivo' && !x.activo) || (status === 'fuera' && x.activo && !x.estaVigente)));
  });
  readonly form = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(120)]],
    descripcion: ['', Validators.maxLength(500)],
    coberturaEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    departamento: ['', Validators.maxLength(120)],
    ciudad: ['', Validators.maxLength(120)],
    zona: ['', Validators.maxLength(150)],
    modalidad: ['', Validators.maxLength(80)],
    monto: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(9999999999999999)]),
    vigenteDesde: [''], vigenteHasta: [''],
    prioridad: [1, [Validators.required, Validators.min(0), Validators.pattern(/^\d+$/)]],
    esPredeterminado: [false], activo: [true]
  });
  readonly simulador = this.fb.group({
    destinoGeografico: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    departamento: ['', Validators.maxLength(120)], ciudad: ['', Validators.maxLength(120)],
    zona: ['', Validators.maxLength(150)], modalidad: ['', Validators.maxLength(80)], fecha: ['']
  });

  constructor() {
    this.destroyRef.onDestroy(() => this.invalidarModal());
    this.simulador.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      // Una respuesta de una cobertura anterior no puede reemplazar la consulta actual.
      ++this.simulacionRequest;
      this.simulando.set(false);
      this.simulacion.set(null);
      this.simulacionError.set(null);
    });
    effect(() => {
      const empresa = this.tenant.contextoVerificado();
      const autorizado = this.permisos.puede('Facturacion', 'Administrar');
      untracked(() => {
        ++this.listadoRequest;
        this.items.set([]); this.ready.set(false); this.error.set(null); this.notice.set(null);
        this.saving.set(false); this.simulando.set(false); this.simulacion.set(null); this.simulacionError.set(null);
        this.invalidarModal();
        this.reiniciarEditor(); this.reiniciarSimulador(); this.reiniciarHistorial();
        if (empresa && autorizado) this.cargar(); else this.loading.set(false);
      });
    });
  }
  private vigente(empresa: ReturnType<TenantContextService['contextoVerificado']>): boolean {
    return !this.destroyRef.destroyed && empresa !== null && this.tenant.contextoVerificado() === empresa && this.permisos.puede('Facturacion', 'Administrar');
  }

  private abrirModal(tipo: 'editor' | 'simulador' | 'historial', plantilla: TemplateRef<unknown>, tamano: TamanoModal, titulo: string, origen?: HTMLElement): void {
    const empresa = this.tenant.contextoVerificado(), contenedor = origen?.closest('mat-dialog-container') ?? null;
    // No aceptar entradas mientras Material adjunta el formulario y estabiliza el foco.
    this.modalListo.set(false);
    const controles = tipo === 'editor' ? this.form : tipo === 'simulador' ? this.simulador : null;
    controles?.disable({ emitEvent: false });
    const ref = this.dialog.open(plantilla, modalInstitucional(tamano, { ariaLabel: titulo, viewContainerRef: this.viewContainerRef }));
    this.modalRef = ref;
    this.modalTipo = tipo;
    ref.afterOpened().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.modalRef !== ref || this.destroyRef.destroyed) return;
      controles?.enable({ emitEvent: false });
      this.modalListo.set(true);
    });
    ref.afterClosed().pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      if (this.modalRef !== ref) return;
      this.modalRef = null;
      this.modalTipo = null;
      this.modalListo.set(false);
      if (tipo === 'editor') this.reiniciarEditor();
      if (tipo === 'simulador') this.reiniciarSimulador();
      if (tipo === 'historial') this.reiniciarHistorial();
      if (origen) restaurarFocoInstitucional(this.documento, origen, contenedor, () => this.vigente(empresa) && !this.modalRef && !this.saving());
    });
  }

  private invalidarModal(): void {
    const ref = this.modalRef;
    this.modalRef = null;
    this.modalTipo = null;
    this.modalListo.set(false);
    ref?.close();
  }

  private reiniciarSimulador(): void {
    ++this.simulacionRequest;
    this.simulador.reset({ departamento: '', ciudad: '', zona: '', modalidad: '', fecha: '' });
    this.simulando.set(false); this.simulacion.set(null); this.simulacionError.set(null);
  }

  private reiniciarHistorial(): void {
    ++this.historialRequest;
    this.historialItem.set(null); this.historial.set(null); this.historialLoading.set(false); this.historialError.set(null);
  }

  abrirSimulador(): void {
    if (!this.ready() || this.saving() || this.modalRef || !this.tenant.contextoVerificado()) return;
    this.reiniciarSimulador();
    this.abrirModal('simulador', this.simuladorModal, 'm', 'Simular tarifa');
  }

  cerrarSimulador(): void {
    if (this.modalTipo === 'simulador') {
      ++this.simulacionRequest;
      this.modalRef?.close();
    }
  }
  private tarifaValida(value: unknown): value is CostoEnvio {
    if (typeof value !== 'object' || value === null) return false;
    const item = value as Partial<CostoEnvio>;
    return typeof item.id === 'number' && Number.isSafeInteger(item.id) && item.id > 0
      && typeof item.nombre === 'string' && item.nombre.trim().length > 0
      && typeof item.monto === 'number' && Number.isFinite(item.monto) && item.monto >= 0
      && typeof item.prioridad === 'number' && Number.isSafeInteger(item.prioridad) && item.prioridad >= 0
      && typeof item.esPredeterminado === 'boolean' && typeof item.activo === 'boolean' && typeof item.estaVigente === 'boolean'
      && [item.descripcion,item.departamento,item.ciudad,item.zona,item.modalidad].every(x => x == null || typeof x === 'string')
      && [item.vigenteDesde,item.vigenteHasta].every(x => x == null || (typeof x === 'string' && Number.isFinite(Date.parse(x))))
      && [item.fechaCreacion,item.fechaActualizacion].every(x => typeof x === 'string' && Number.isFinite(Date.parse(x)));
  }
  private mensajeRespuesta(value: unknown, fallback: string): string {
    return typeof value === 'string' && value.trim() ? value : fallback;
  }
  cargar(): void {
    const empresa = this.tenant.contextoVerificado();
    if (!this.vigente(empresa)) return;
    const request = ++this.listadoRequest;
    this.loading.set(true); this.ready.set(false);
    this.error.set(null);
    this.service.getAdministracion().pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa) || request !== this.listadoRequest) return;
        this.loading.set(false);
        if (res?.success !== true || !Array.isArray(res.data) || !res.data.every(item => this.tarifaValida(item))
          || new Set(res.data.map(item => item.id)).size !== res.data.length) {
          this.items.set([]);
          this.error.set(res?.success === false ? this.mensajeRespuesta(res.message,'No se pudieron cargar las tarifas.') : 'La respuesta del listado de tarifas no es válida.');
          return;
        }
        this.items.set(res.data); this.ready.set(true);
      },
      error: err => { if (!this.vigente(empresa) || request !== this.listadoRequest) return; this.items.set([]); this.ready.set(false);
        this.error.set(err.status === 404 ? 'La gestión empresarial de tarifas todavía no está disponible en el servidor.' : err.error?.message ?? 'No se pudieron cargar las tarifas.'); this.loading.set(false); }
    });
  }
  private borradorInicial: string | null = null;
  direccionActual:DireccionGeograficaEntrada|null=null;
  hayCambios():boolean{return this.borradorInicial===null||this.borradorInicial!==JSON.stringify(this.form.getRawValue());}
  async nuevo(): Promise<void> {
    const empresa = this.tenant.contextoVerificado();
    if (!this.ready() || this.saving() || this.modalRef || !this.vigente(empresa)) return;
    const origen = this.documento.activeElement;
    if (!this.vigente(empresa) || !this.ready() || this.modalRef) return;
    this.reiniciarEditor(); this.borradorInicial=JSON.stringify(this.form.getRawValue()); this.editor.set(true);
    this.abrirModal('editor', this.editorModal, 'l', 'Nuevo costo de envío', origen instanceof HTMLElement ? origen : undefined);
  }
  async editar(item: CostoEnvio): Promise<void> {
    const empresa = this.tenant.contextoVerificado();
    if (!this.ready() || this.saving() || this.modalRef || !this.vigente(empresa) || !this.items().includes(item)) return;
    const origen = this.documento.activeElement;
    if (!this.vigente(empresa) || !this.ready() || this.modalRef || !this.items().includes(item)) return;
    this.reiniciarEditor();
    this.editandoId.set(item.id);
    this.direccionActual=item.coberturaGeografica??null;this.form.reset({ nombre: item.nombre, descripcion: item.descripcion ?? '', departamento: item.departamento ?? '',
      ciudad: item.ciudad ?? '', zona: item.zona ?? '', modalidad: item.modalidad ?? '', monto: item.monto,
      vigenteDesde: this.fechaInput(item.vigenteDesde), vigenteHasta: this.fechaInput(item.vigenteHasta),
      prioridad: item.prioridad, esPredeterminado: item.esPredeterminado, activo: item.activo });
    this.borradorInicial=JSON.stringify(this.form.getRawValue());
    this.editor.set(true);
    this.abrirModal('editor', this.editorModal, 'l', 'Editar costo de envío', origen instanceof HTMLElement ? origen : undefined);
  }
  async cancelar(): Promise<void> {
    const empresa = this.tenant.contextoVerificado(), ref = this.modalRef;
    if (this.modalTipo !== 'editor' || this.saving() || !this.vigente(empresa) || !ref) return;
    const id = this.editandoId(), datos = JSON.stringify(this.form.getRawValue());
    if(!this.hayCambios()&&!this.editorIncierto()){ref.close();return;}
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({ titulo: 'Descartar cambios',
      mensaje: '¿Cerrar el formulario de la tarifa?', detalle: 'Solo se descartarán los cambios sin guardar.',
      confirmarTexto: 'Descartar cambios', cancelarTexto: 'Continuar editando' }).catch(() => false);
    if (!this.vigente(empresa) || ref !== this.modalRef) return;
    this.saving.set(false);
    if (aceptado === true && id === this.editandoId() && datos === JSON.stringify(this.form.getRawValue())) ref.close();
  }
  private reiniciarEditor(): void {
    this.editor.set(false); this.editandoId.set(null); this.editorError.set(null); this.editorIncierto.set(false);
    this.direccionActual=null;this.form.reset({ nombre:'', descripcion:'', departamento:'', ciudad:'', zona:'', modalidad:'', monto:null,
      vigenteDesde:'', vigenteHasta:'', prioridad:1, esPredeterminado:false, activo:true });
  }
  private datosNativos(formulario: HTMLFormElement, campos: readonly string[]): FormData | null {
    const datos = new FormData(formulario);
    return campos.every(campo => typeof datos.get(campo) === 'string') ? datos : null;
  }

  async guardar(formulario: HTMLFormElement): Promise<void> {
    const empresa = this.tenant.contextoVerificado();
    if (!this.vigente(empresa) || !this.ready() || this.saving() || this.editorIncierto() || this.modalTipo !== 'editor' || !this.editor() || !this.modalListo() || this.form.disabled) return;
    // Capturar los valores actuales del formulario enviado, también si el navegador
    // cambió un control nativo sin emitir el evento input al modelo reactivo.
    const datos = this.datosNativos(formulario, ['nombre','descripcion','departamento','ciudad','zona','modalidad','monto','prioridad','vigenteDesde','vigenteHasta']);
    const predeterminado = formulario.elements.namedItem('esPredeterminado');
    const activo = formulario.querySelector<HTMLButtonElement>('mat-slide-toggle[formcontrolname="activo"] button[role="switch"]');
    const activoMarcado=()=>activo?.getAttribute('aria-checked')==='true';
    if (!datos || !(predeterminado instanceof HTMLInputElement) || predeterminado.type !== 'checkbox'
      || predeterminado.disabled || !(activo instanceof HTMLButtonElement) || !['true','false'].includes(activo.getAttribute('aria-checked')??'') || activo.disabled) {
      this.editorError.set('El formulario no está listo. Vuelve a abrirlo antes de guardar.'); return;
    }
    const texto = (campo: string) => String(datos.get(campo));
    const numero = (campo: string) => texto(campo).trim() === '' ? null : Number(texto(campo));
    this.form.patchValue({
      nombre: texto('nombre'), descripcion: texto('descripcion'), departamento: texto('departamento'),
      ciudad: texto('ciudad'), zona: texto('zona'), modalidad: texto('modalidad'),
      monto: numero('monto'), prioridad: numero('prioridad'), vigenteDesde: texto('vigenteDesde'),
      vigenteHasta: texto('vigenteHasta'), esPredeterminado: predeterminado.checked, activo: activoMarcado()
    }, { emitEvent: false });
    if(!this.hayCambios())return;
    if (this.form.invalid) {
      this.form.markAllAsTouched(); this.editorError.set('Revisa los campos de la tarifa.'); return;
    }
    const raw = this.form.getRawValue();
    const monto = raw.monto;
    if (monto === null || !Number.isFinite(monto) || Math.abs(monto * 100 - Math.round(monto * 100)) > 0.000001) {
      this.editorError.set('Indique un monto con hasta dos decimales.'); return;
    }
    if (!raw.nombre?.trim() || (raw.esPredeterminado && (!raw.activo || [raw.departamento,raw.ciudad,raw.zona,raw.modalidad].some(x => x?.trim())))) {
      this.editorError.set('La tarifa requiere un nombre; la predeterminada debe estar activa y tener cobertura general.'); return;
    }
    if (raw.vigenteDesde && raw.vigenteHasta && raw.vigenteDesde > raw.vigenteHasta) {
      this.editorError.set('La fecha final no puede ser anterior a la inicial.'); return;
    }
    const value: GuardarCostoEnvio = {
      ...(raw.coberturaEntrada?{coberturaEntrada:raw.coberturaEntrada}:{}),
      nombre:raw.nombre.trim(), descripcion:raw.descripcion?.trim() || undefined, departamento:raw.departamento?.trim() || undefined,
      ciudad:raw.ciudad?.trim() || undefined, zona:raw.zona?.trim() || undefined, modalidad:raw.modalidad?.trim() || undefined,
      monto, prioridad:Number(raw.prioridad), esPredeterminado:raw.esPredeterminado === true, activo:raw.activo === true,
      vigenteDesde:raw.vigenteDesde ? instanteCampoUtc(raw.vigenteDesde).toISOString() : null,
      vigenteHasta:raw.vigenteHasta ? instanteCampoUtc(raw.vigenteHasta).toISOString() : null
    };
    const id = this.editandoId(), ref = this.modalRef, anterior = JSON.stringify(raw);
    const campos = ['nombre','descripcion','departamento','ciudad','zona','modalidad','monto','prioridad','vigenteDesde','vigenteHasta'];
    const huellaNativa = (d: FormData) => JSON.stringify(campos.map(campo => {
      const dato = d.get(campo);
      if ((campo === 'monto' || campo === 'prioridad') && typeof dato === 'string') {
        if (!dato.trim()) return null;
        const valor = Number(dato);
        return Number.isFinite(valor) ? valor : ['invalido',dato];
      }
      return dato;
    }));
    const nativo = huellaNativa(datos);
    this.saving.set(true);
    const aceptado = await this.alerts.confirmar({
      titulo: id === null ? 'Confirmar creación' : 'Confirmar cambios',
      mensaje: '¿Guardar esta tarifa de envío?', detalle: 'Se actualizará la tarifa de la empresa activa.',
      confirmarTexto: id === null ? 'Crear' : 'Guardar cambios'
    }).catch(() => false);
    if (!this.vigente(empresa) || ref !== this.modalRef) return;
    const actuales = this.datosNativos(formulario, campos);
    if (aceptado !== true || id !== this.editandoId() || !this.ready() || !this.editor() ||
        !this.modalListo() || this.form.disabled || this.form.invalid || this.editorIncierto() ||
        anterior !== JSON.stringify(this.form.getRawValue()) || !formulario.isConnected || !actuales || huellaNativa(actuales) !== nativo ||
        predeterminado.checked !== raw.esPredeterminado || activoMarcado() !== raw.activo) {
      this.saving.set(false); return;
    }
    this.editorError.set(null); this.error.set(null); this.notice.set(null);
    (id === null ? this.service.create(value) : this.service.update(id,value)).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa)) return;
        this.saving.set(false);
        if (res?.success === false) { this.editorError.set(this.mensajeRespuesta(res.message,'No se pudo guardar la tarifa.')); return; }
        if (res?.success !== true || !this.tarifaValida(res.data) || (id !== null && res.data.id !== id)
          || (id === null && this.items().some(item => item.id === res.data.id))) {
          this.editorIncierto.set(true);
          this.editorError.set('No se pudo confirmar el resultado. Cierra el formulario y revisa el listado antes de volver a guardar.');
          this.cargar(); return;
        }
        this.modalRef?.close(); this.notice.set('Tarifa guardada.'); this.cargar();
      },
      error: err => {
        if (!this.vigente(empresa)) return;
        this.saving.set(false);
        if (!err.status || err.status >= 500) {
          this.editorIncierto.set(true);
          this.editorError.set('No se pudo confirmar el resultado. Cierra el formulario y revisa el listado antes de volver a guardar.');
          this.cargar(); return;
        }
        this.editorError.set(err.error?.message ?? 'No se pudo guardar la tarifa.');
      }
    });
  }
  cambiarEstadoSwitch(item:CostoEnvio, evento:MatSlideToggleChange):void { evento.source.checked=item.activo; void this.cambiarEstado(item); }
  async cambiarEstado(item: CostoEnvio): Promise<void> {
    const empresa = this.tenant.contextoVerificado();
    if (!empresa || !this.ready() || this.saving()) return;
    if (item.activo && item.esPredeterminado) { this.error.set('Asigne otra tarifa predeterminada antes de desactivar esta.'); return; }
    this.saving.set(true); this.error.set(null); this.notice.set(null);
    const accion = item.activo ? 'Desactivar' : 'Activar';
    const confirmado = await this.alerts.confirmar({ titulo: accion + ' costo de envío',
      mensaje: '¿Deseas ' + accion.toLowerCase() + ' «' + item.nombre + '»?', confirmarTexto: accion, cancelarTexto: 'Cancelar' }).catch(() => false);
    if (!this.vigente(empresa)) return;
    if (!confirmado || !this.ready()) { this.saving.set(false); return; }
    this.service.cambiarEstado(item.id,!item.activo).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa)) return;
        this.saving.set(false);
        if (res?.success === false) { this.error.set(this.mensajeRespuesta(res.message,'No se pudo cambiar el estado.')); return; }
        const data = res?.data as { id?: unknown; activo?: unknown } | null | undefined;
        if (res?.success !== true || data?.id !== item.id || data?.activo !== !item.activo) {
          this.cargar(); this.error.set('No se pudo confirmar el cambio de estado. Revisa el listado actualizado.'); return;
        }
        this.notice.set('Estado actualizado.'); this.cargar();
      },
      error: err => {
        if (!this.vigente(empresa)) return; this.saving.set(false);
        if (!err.status || err.status >= 500) { this.cargar(); this.error.set('No se pudo confirmar el cambio de estado. Revisa el listado actualizado.'); return; }
        this.error.set(err.error?.message ?? 'No se pudo cambiar el estado.');
      }
    });
  }
  async eliminar(item: CostoEnvio): Promise<void> {
    const empresa = this.tenant.contextoVerificado();
    if (!empresa || !this.ready() || this.saving()) return;
    if (item.activo && item.esPredeterminado) { this.error.set('Asigne otra tarifa predeterminada antes de eliminar esta.'); return; }
    this.saving.set(true); this.notice.set(null);
    const confirmado = await this.alerts.confirmar({ titulo:'Eliminar costo de envío', mensaje:`Se eliminará lógicamente “${item.nombre}”.`,
      detalle:'Se conservarán los documentos históricos y el registro de auditoría.', tipo:'peligro', confirmarTexto:'Eliminar', cancelarTexto:'Cancelar' }).catch(() => false);
    if (!this.vigente(empresa)) return;
    if (!confirmado || !this.ready()) { this.saving.set(false); return; }
    this.error.set(null);
    this.service.delete(item.id).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa)) return;
        this.saving.set(false);
        if (res?.success === false) { this.error.set(this.mensajeRespuesta(res.message,'No se pudo eliminar la tarifa.')); return; }
        const data = res?.data as { id?: unknown } | null | undefined;
        if (res?.success !== true || data?.id !== item.id) {
          this.cargar(); this.error.set('No se pudo confirmar la eliminación. Revisa el listado actualizado.'); return;
        }
        this.notice.set('Tarifa eliminada.'); this.cargar();
      },
      error: err => {
        if (!this.vigente(empresa)) return; this.saving.set(false);
        if (!err.status || err.status >= 500) { this.cargar(); this.error.set('No se pudo confirmar la eliminación. Revisa el listado actualizado.'); return; }
        this.error.set(err.error?.message ?? 'No se pudo eliminar la tarifa.');
      }
    });
  }
  simular(campos: { departamento: string; ciudad: string; zona: string; modalidad: string; fecha: string }): void {
    const empresa=this.tenant.contextoVerificado();
    if (!empresa || !this.ready() || this.modalTipo !== 'simulador' || !this.modalListo() || this.simulador.disabled || this.simulando()) return;
    const request = ++this.simulacionRequest;
    this.simulacion.set(null);
    // Los valores proceden de las referencias explícitas del template del modal activo.
    // No se reconstruyen a partir de FormData, nombres HTML ni asociaciones implícitas.
    this.simulador.patchValue(campos, { emitEvent: false });
    if (this.simulador.invalid) {
      this.simulador.markAllAsTouched(); this.simulacionError.set('Revisa los datos de cobertura.'); return;
    }
    const raw=this.simulador.getRawValue();
    this.simulacion.set(null); this.simulacionError.set(null); this.simulando.set(true);
    this.service.resolver({ ...(raw.destinoGeografico?{destinoGeografico:raw.destinoGeografico}:{}), departamento:raw.departamento?.trim() || undefined, ciudad:raw.ciudad?.trim() || undefined,
      zona:raw.zona?.trim() || undefined, modalidad:raw.modalidad?.trim() || undefined,
      fechaUtc:raw.fecha ? instanteCampoUtc(raw.fecha).toISOString() : undefined }).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa) || request !== this.simulacionRequest) return;
        this.simulando.set(false);
        if (res?.success !== true || !this.tarifaValida(res.data)) {
          this.simulacionError.set(res?.success === false ? this.mensajeRespuesta(res.message,'No se pudo resolver una tarifa.') : 'La respuesta de simulación no es válida.'); return;
        }
        this.simulacion.set(res.data);
      },
      error: err => { if (!this.vigente(empresa) || request !== this.simulacionRequest) return; this.simulando.set(false);
        this.simulacionError.set(err.error?.message ?? 'No se pudo resolver una tarifa.'); }
    });
  }
  verHistorial(item: CostoEnvio, page=1): void {
    const empresa=this.tenant.contextoVerificado();
    if (!empresa || !this.ready() || this.saving() || (this.modalRef && this.modalTipo !== 'historial')) return;
    if (this.modalRef && this.historialItem()?.id !== item.id) return;
    this.historialItem.set(item); this.historial.set(null); this.historialError.set(null); this.historialLoading.set(true);
    if (!this.modalRef) this.abrirModal('historial', this.historialModal, 'l', 'Historial: ' + item.nombre);
    const request = ++this.historialRequest;
    this.service.historial(item.id,page).pipe(defaultIfEmpty(null),takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res => {
        if (!this.vigente(empresa) || this.historialItem()?.id !== item.id || request !== this.historialRequest) return;
        this.historialLoading.set(false);
        const data = res?.data;
        if (res?.success !== true || !data || !Array.isArray(data.items) || data.page !== page
          || !Number.isSafeInteger(data.pageSize) || data.pageSize < 1 || data.pageSize > 100 || data.items.length > data.pageSize
          || !Number.isSafeInteger(data.totalCount) || data.totalCount < data.items.length
          || !Number.isSafeInteger(data.totalPages) || data.totalPages < 0
          || !data.items.every(x => x && Number.isSafeInteger(x.id) && x.id > 0 && typeof x.accion === 'string'
            && typeof x.nombreUsuario === 'string' && typeof x.descripcion === 'string' && typeof x.fecha === 'string' && Number.isFinite(Date.parse(x.fecha)))
          || new Set(data.items.map(x => x.id)).size !== data.items.length) {
          this.historialError.set(res?.success === false ? this.mensajeRespuesta(res.message,'No se pudo consultar el historial.') : 'La respuesta del historial no es válida.'); return;
        }
        this.historial.set(data);
      },
      error: err => { if (!this.vigente(empresa) || this.historialItem()?.id !== item.id || request !== this.historialRequest) return; this.historialLoading.set(false); this.historialError.set(err.error?.message ?? 'No se pudo consultar el historial.'); }
    });
  }
  cerrarHistorial(): void { if (this.modalTipo === 'historial') { ++this.historialRequest; this.modalRef?.close(); } }
  cobertura(item: CostoEnvio): string {
    const ubicacion=[item.departamento,item.ciudad,item.zona].filter(Boolean).join(' · ') || 'Cobertura general';
    return item.modalidad ? `${ubicacion} · ${item.modalidad}` : ubicacion;
  }
  private fechaInput(fecha?: string): string {
    return campoInstanteUtc(fecha)??'';
  }
}
