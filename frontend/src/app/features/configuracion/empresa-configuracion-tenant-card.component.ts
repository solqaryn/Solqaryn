import {LocalizacionSelectorComponent} from "../../shared/localizacion/localizacion-selector.component";
import type {LocalizacionEntrada,LocalizacionResumen} from "../../shared/localizacion/localizacion.model";
import { FormControl as DireccionFormControl } from "@angular/forms";
import { DireccionSelectorComponent, DireccionGeograficaEntrada } from "../../shared/direcciones/direccion-selector.component";
import { MonedaSelectorComponent, MonedaBaseResumen } from '../../shared/monedas/moneda-selector.component';
import { DocumentoSelectorComponent } from '../../shared/documentos/documento-selector.component';
import { DocumentoIdentidadResumen } from '../../shared/documentos/documento-reglas';
import { ViewChild } from '@angular/core';
import { TelefonoReglaSelectorComponent } from '../../shared/telefonia/telefono-regla-selector.component';
import { resolverEdicionTelefono } from '../../shared/telefonia/telefono-reglas';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';
import { GRUPOS_VISUALES, IdentidadVisualEditorComponent, temaContrasteSeguro } from './identidad-visual-editor.component';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { ColorContrastService } from '../../services/color-contrast.service';
import { TemaVisualService } from '../../services/tema-visual.service';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { mensajeVisible } from '../../shared/textos/mensajes-visibles-qa';

import { Component, OnInit, DestroyRef, computed, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { HttpErrorResponse } from '@angular/common/http';
import { clasificarResultadoError, RechazoOperacion } from '../../shared/alerts/resultado-institucional';
import { defer, finalize, Observable, firstValueFrom, defaultIfEmpty } from 'rxjs';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { AccionConfirmacion, datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional } from '../../shared/modal-institucional/confirmacion-institucional';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ApiResponse } from '../../core/models/api-response.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { ConfigEmpresaTenant, EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';

import { SECCIONES_VISUALES_EMPRESA, SeccionVisualEmpresa } from './configuracion-navegacion';

const SECCIONES_EMPRESA = {"datos":["nombre","razonSocial","correoContacto","rtn","direccion","direccionEntrada","telefono","telefonoPublico"],"redes":["facebook","instagram","whatsApp","tikTok","sitioWeb"],"tema":["tema"],"textos":["piePaginaActivo","piePaginaTexto","mostrarCopyright","copyright","usarAnioAutomaticoCopyright"],"localizacion":["moneda","zonaHoraria","localizacionEntrada"],"impuestos":["impuestosJson","emisionJson"],"correo":["correoRemitente","correoNombreRemitente"]} as const;
type SeccionEmpresa = keyof typeof SECCIONES_EMPRESA;

@Component({
  selector: 'app-empresa-configuracion-tenant-card',
  standalone: true,
  imports: [IdentidadVisualEditorComponent, LocalizacionSelectorComponent, DireccionSelectorComponent, MonedaSelectorComponent, DocumentoSelectorComponent, TelefonoReglaSelectorComponent, MatSlideToggleModule, MatTooltipModule, ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, MatProgressSpinnerModule],
  template: `
    <section class="card tenant-card" aria-labelledby="tenant-config-title">
      <div class="header-row">
        <div>
          <h2 id="tenant-config-title">Configuración de la empresa activa</h2>
          <p class="hint">Estos cambios se aplican únicamente a la empresa activa verificada. Para configurar otra, selecciona primero una empresa autorizada.</p>
        </div>
        <button mat-icon-button type="button" (click)="cargar()" [disabled]="loading() || saving()" aria-label="Recargar" title="Recargar" matTooltip="Recargar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
      </div>

      @if (!empresaId()) {
        <div class="state error" role="alert">
          <mat-icon>domain_disabled</mat-icon>
          <span>Selecciona una empresa autorizada para administrar su configuración.</span>
        </div>
      } @else if (!puedeVer()) {
        <div class="state error" role="alert">No tienes permiso para consultar esta configuración.</div>
      } @else if (loading()) {
        <div class="state" role="status" aria-live="polite"><mat-spinner diameter="32"></mat-spinner><span>Cargando configuración de la empresa…</span></div>
      } @else if (!contextoCargado()) {
        <div class="state error" role="alert">
          <mat-icon>error_outline</mat-icon><span>{{ error() || 'Recarga la configuración de la empresa activa.' }}</span>
          <button mat-icon-button type="button" (click)="cargar()" aria-label="Reintentar" title="Reintentar" matTooltip="Reintentar"><mat-icon aria-hidden="true">refresh</mat-icon></button>
        </div>
      } @else {
        <nav class="tenant-config-tabs" aria-label="Secciones de configuración empresarial">
          @for (seccion of seccionesVisuales;track seccion.id) {
            <button type="button" [attr.data-config-subsection]="seccion.id" [attr.aria-pressed]="seccionVisual()===seccion.id" (click)="cambiarSeccionVisual(seccion.id)">{{seccion.titulo}}</button>
          }
        </nav>
        <form [formGroup]="form" (ngSubmit)="$event.preventDefault()" class="tenant-form" aria-label="Configuración de la empresa activa">

          <section class="tenant-settings-section" [hidden]="seccionVisual() !== 'datos'"><div class="section-title"><h3>Datos de empresa</h3><span>Empresa #{{ empresaId() }}</span></div>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Nombre</mat-label><input matInput formControlName="nombre" maxlength="200" autocomplete="organization"><mat-error>El nombre es obligatorio.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Razón social</mat-label><input matInput formControlName="razonSocial" maxlength="250" autocomplete="organization"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Correo de contacto</mat-label><input matInput type="email" formControlName="correoContacto" maxlength="254" autocomplete="email"><mat-error>Correo no válido.</mat-error></mat-form-field>
            <app-documento-selector #selectorDocumento categoria="fiscal" [existente]="documentoExistente" [resumen]="documentoResumen" [deshabilitado]="saving() || confirmando() || !puedeEditar()"></app-documento-selector>
            <mat-form-field appearance="outline" class="wide"><mat-label>Dirección</mat-label><textarea matInput formControlName="direccion" rows="2" maxlength="500"></textarea></mat-form-field>
<app-direccion-selector [modo]="'empresa'" [actual]="form.controls.direccionEntrada.value || direccionActual" [deshabilitado]="form.disabled" (cambio)="$event && form.controls.direccionEntrada.setValue($event)"></app-direccion-selector>
            <mat-form-field appearance="outline"><mat-label>Teléfono de empresa</mat-label><input matInput type="tel" formControlName="telefono" maxlength="64"></mat-form-field>
            @if(puedeEditar()){<app-telefono-regla-selector #selectorTel [valor]="form.controls.telefono.value" [original]="telefonoBase()"></app-telefono-regla-selector>}
            <mat-slide-toggle formControlName="telefonoPublico">Permitir mostrar este teléfono públicamente</mat-slide-toggle>
          </div>

          <h3 class="logo-subtitle">Logo</h3>
          <div class="logo-row">
            @if (logoUrl()) {
              <img class="tenant-logo" [src]="logoUrl()" alt="Logo actual de la empresa">
            } @else {
              <div class="logo-placeholder" aria-label="Empresa sin logo"><mat-icon>image_not_supported</mat-icon></div>
            }
            <div class="logo-actions">
              <input #logoInput type="file" accept="image/*" hidden (change)="subirLogo($event)">
              <button mat-icon-button type="button" (click)="logoInput.click()" [disabled]="!puedeEditar() || saving() || confirmando() || conflict()" aria-label="Subir logo" title="Subir logo" matTooltip="Subir logo"><mat-icon aria-hidden="true">upload</mat-icon></button>
              @if (logoUrl()) {
                <button mat-icon-button type="button" (click)="eliminarLogo()" [disabled]="!puedeEditar() || saving() || confirmando() || conflict()" aria-label="Quitar logo" title="Quitar logo" matTooltip="Quitar logo"><mat-icon aria-hidden="true">delete_outline</mat-icon></button>
              }
            </div>
          </div>

          @if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('datos')" [disabled]="!seccionModificada('datos') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de datos" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('datos')" [disabled]="!seccionValida('datos') || !seccionModificada('datos') || saving() || confirmando() || conflict()" aria-label="Guardar datos" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'redes'"><h3>Redes sociales</h3>
          <p class="hint">Datos públicos de esta empresa. Guardar el número no abre WhatsApp ni envía mensajes.</p>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Facebook</mat-label><input matInput type="url" formControlName="facebook" maxlength="500" placeholder="https://www.facebook.com/…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Instagram</mat-label><input matInput type="url" formControlName="instagram" maxlength="500" placeholder="https://www.instagram.com/…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>TikTok</mat-label><input matInput type="url" formControlName="tikTok" maxlength="500" placeholder="https://www.tiktok.com/@…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Sitio web</mat-label><input matInput type="url" formControlName="sitioWeb" maxlength="500" placeholder="https://…"></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>WhatsApp de la empresa</mat-label><input matInput type="tel" formControlName="whatsApp" maxlength="25" placeholder="+504…"></mat-form-field>
          <app-telefono-regla-selector #selectorWa [valor]="form.controls.whatsApp.value" [original]="whatsappBase()"></app-telefono-regla-selector>
          </div>
          @if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('redes')" [disabled]="!seccionModificada('redes') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de redes" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('redes')" [disabled]="!seccionValida('redes') || !seccionModificada('redes') || saving() || confirmando() || conflict()" aria-label="Guardar redes" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section tenant-settings-wide" [hidden]="seccionVisual() !== 'tema'">
          <p class="hint">Colores de esta empresa. Puedes heredar cada campo de la plataforma sin perder los demás.</p>
          <app-identidad-visual-editor #editor ambito="empresa" [temaHeredado]="temaHeredado()" [contexto]="form.controls.nombre.value || 'Empresa activa'" [tema]="form.controls.tema.getRawValue()" [temaGuardado]="temaGuardadoVisual()" [contextoClave]="'empresa:'+empresaId()" [revisionBorrador]="revisionBorradorVisual()" [editable]="puedeEditar() && contextoCargado()" [ocupado]="saving() || confirmando() || conflict()" [modificado]="seccionModificada('tema')" (paletaSeleccionada)="aplicarPaletaBorrador($event)" (sugerenciaSeleccionada)="cambiarCampoTema($event.campo,$event.valor)">
            <div editor-campos formGroupName="tema">
              @for (grupo of gruposVisuales; track grupo.titulo) {
                <details class="visual-group" [open]="$first">
                  <summary><mat-icon aria-hidden="true">{{grupo.icono}}</mat-icon> {{grupo.titulo}}</summary>
                  <div class="grid">
                    @for (campo of grupo.campos; track campo.clave) {
                      <div class="tenant-color-field">
                        <mat-form-field appearance="outline"><mat-label>{{campo.etiqueta}}</mat-label><input matInput [formControlName]="campo.clave" maxlength="7" placeholder="Heredado"><mat-error>Introduce un color hexadecimal válido.</mat-error></mat-form-field>
                        <div class="tenant-color-actions">
                          <input type="color" [attr.aria-label]="campo.etiqueta+' selector visual'" [value]="editor.valorEfectivo(campo.clave)" [disabled]="!puedeMutar()" (input)="cambiarCampoTema(campo.clave,$any($event.target).value)">
                          <button mat-icon-button type="button" [attr.aria-label]="'Heredar '+campo.etiqueta" matTooltip="Heredar de plataforma" [disabled]="!puedeMutar() || !form.controls.tema.get(campo.clave)?.value" (click)="cambiarCampoTema(campo.clave,'')"><mat-icon aria-hidden="true">link</mat-icon></button>
                          <button mat-icon-button type="button" [attr.aria-label]="'Restaurar campo '+campo.etiqueta" matTooltip="Recuperar valor guardado" [disabled]="!puedeMutar() || form.controls.tema.get(campo.clave)?.value===(temaGuardadoVisual()[campo.clave]||'')" (click)="cambiarCampoTema(campo.clave,temaGuardadoVisual()[campo.clave]||'')"><mat-icon aria-hidden="true">undo</mat-icon></button>
                        </div>
                        <small [attr.data-campo-origen]="campo.clave">{{editor.origenCampo(campo.clave)}} · {{editor.valorVisible(campo.clave)}}</small>
                      </div>
                    }
                  </div>
                </details>
              }
            </div>
            <div editor-acciones class="actions">
              @if (puedeEditar()) {
                <button mat-icon-button type="button" (click)="cancelarSeccion('tema')" [disabled]="!seccionModificada('tema') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de tema" matTooltip="Descartar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button>
                <button mat-icon-button type="button" (click)="restaurarBorradorTema()" [disabled]="saving() || confirmando() || conflict()" aria-label="Restaurar colores heredados" matTooltip="Restaurar colores heredados"><mat-icon aria-hidden="true">restart_alt</mat-icon></button>
                <button mat-icon-button color="primary" type="button" (click)="guardar('tema')" [disabled]="!seccionValida('tema') || !seccionModificada('tema') || saving() || confirmando() || conflict()" aria-label="Guardar tema" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button>
              }
            </div>
          </app-identidad-visual-editor>
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'textos'"><h3>Pie de página público</h3>
          <p class="hint">Visibilidad y textos del catálogo público de esta empresa.</p>
          <label><input type="checkbox" formControlName="piePaginaActivo"> Mostrar pie de página</label>
          <label><input type="checkbox" formControlName="mostrarCopyright"> Mostrar copyright</label>
          <label><input type="checkbox" formControlName="usarAnioAutomaticoCopyright"> Usar año automático</label>
          <mat-form-field appearance="outline"><mat-label>Texto del pie de página</mat-label><textarea matInput rows="2" maxlength="500" formControlName="piePaginaTexto"></textarea></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Copyright personalizado</mat-label><textarea matInput rows="2" maxlength="500" formControlName="copyright"></textarea><mat-hint>Vacío: se muestra el nombre de la empresa y el año.</mat-hint></mat-form-field>
          @if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('textos')" [disabled]="!seccionModificada('textos') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios del pie" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('textos')" [disabled]="!seccionValida('textos') || !seccionModificada('textos') || saving() || confirmando() || conflict()" aria-label="Guardar pie de página" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'localizacion'"><h3>Localización y moneda</h3>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Moneda actual</mat-label><input matInput formControlName="moneda" readonly></mat-form-field><app-moneda-selector #selectorMoneda [actual]="monedaResumen" [deshabilitado]="saving()||confirmando()||!puedeEditar()"></app-moneda-selector>
            <mat-form-field appearance="outline"><mat-label>Zona horaria IANA</mat-label><input matInput formControlName="zonaHoraria" readonly maxlength="100"><mat-error>La zona horaria es obligatoria.</mat-error></mat-form-field>
<app-localizacion-selector [modo]="'empresa'" [actual]="localizacionActual" [pendiente]="form.controls.localizacionEntrada.value" [deshabilitado]="form.disabled || saving() || confirmando() || !puedeEditar()" (cambio)="form.controls.localizacionEntrada.setValue($event)"></app-localizacion-selector>
          </div>

          @if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('localizacion')" [disabled]="!seccionModificada('localizacion') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de localizacion" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('localizacion')" [disabled]="!seccionValida('localizacion') || !seccionModificada('localizacion') || saving() || confirmando() || conflict()" aria-label="Guardar localizacion" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'impuestos'"><h3>Impuestos y emisión</h3>
          <p class="hint">Los maestros de impuestos y secuencias se gestionan en sus módulos respectivos. Los parámetros técnicos adicionales se conservan.</p><details><summary>Parámetros avanzados de impuestos y emisión</summary>
          <div class="grid">
            <mat-form-field appearance="outline" class="wide"><mat-label>Política de impuestos (JSON)</mat-label><textarea matInput formControlName="impuestosJson" rows="5" spellcheck="false"></textarea></mat-form-field>
            <mat-form-field appearance="outline" class="wide"><mat-label>Parámetros de emisión (JSON)</mat-label><textarea matInput formControlName="emisionJson" rows="5" spellcheck="false"></textarea></mat-form-field>
          </div>

          </details>@if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('impuestos')" [disabled]="!seccionModificada('impuestos') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de impuestos" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('impuestos')" [disabled]="!seccionValida('impuestos') || !seccionModificada('impuestos') || saving() || confirmando() || conflict()" aria-label="Guardar impuestos" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'correo'"><h3>Correo</h3>
          <div class="mail-status" [class.configured]="correoConfigurado()">
            <mat-icon>{{ correoConfigurado() ? 'verified' : 'info' }}</mat-icon>
            <span>{{ correoConfigurado() ? 'Credencial de correo configurada. El secreto no se muestra.' : 'No hay credencial de correo activa.' }}</span>
          </div>
          <div class="grid">
            <mat-form-field appearance="outline"><mat-label>Correo remitente</mat-label><input matInput type="email" formControlName="correoRemitente" autocomplete="email"><mat-error>Correo no válido.</mat-error></mat-form-field>
            <mat-form-field appearance="outline"><mat-label>Nombre del remitente</mat-label><input matInput formControlName="correoNombreRemitente" maxlength="200"></mat-form-field>
          </div>

          @if (puedeEditar()) { <div class="actions"><button mat-icon-button type="button" (click)="cancelarSeccion('correo')" [disabled]="!seccionModificada('correo') || saving() || confirmando() || conflict()" aria-label="Cancelar cambios de correo" matTooltip="Cancelar cambios"><mat-icon aria-hidden="true">undo</mat-icon></button><button mat-icon-button color="primary" type="button" (click)="guardar('correo')" [disabled]="!seccionValida('correo') || !seccionModificada('correo') || saving() || confirmando() || conflict()" aria-label="Guardar correo" matTooltip="Guardar esta tarjeta"><mat-icon aria-hidden="true">save</mat-icon></button></div> }
          </section><section class="tenant-settings-section" [hidden]="seccionVisual() !== 'plantillas'"><h3>Plantillas de correo (resumen)</h3>
          @if (plantillas().length === 0) {
            <p class="hint">No hay plantillas de correo configuradas para esta empresa.</p>
          } @else {
            <div class="templates" role="list">
              @for (plantilla of plantillas(); track plantilla.tipoPlantilla) {
                <article role="listitem"><strong>{{ plantilla.tipoPlantilla }}</strong><mat-slide-toggle class="status-toggle" [checked]="plantilla.activa" [disabled]="true" [aria-label]="plantilla.activa ? 'Activa' : 'Inactiva'" title="Estado de solo lectura"></mat-slide-toggle><small>{{ plantilla.asunto }}</small></article>
              }
            </div>
          }

          </section><div class="tenant-settings-wide">
          @if (conflict()) {
            <div class="actions">
              <button mat-icon-button type="button" (click)="recargarConflicto()" [disabled]="loading() || confirmando()" aria-label="Recargar versión" title="Recargar versión" matTooltip="Recargar versión"><mat-icon aria-hidden="true">refresh</mat-icon></button>
            </div>
          }

          @if (!puedeEditar()) {
            <p class="hint readonly"><mat-icon>lock</mat-icon> Vista de solo lectura: falta el permiso Configuración: Editar.</p>
          }
          </div>
        </form>
      }
    </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .tenant-color-field{display:grid;gap:.25rem;min-width:0}.tenant-color-actions{display:flex;flex-wrap:wrap;align-items:center;gap:.25rem}.tenant-color-actions input{width:3rem;min-height:2.75rem;max-width:100%}.tenant-color-field small{overflow-wrap:anywhere}
    .visual-group{min-width:0;border:1px solid #d0d9e2;border-radius:.4rem;margin-block-end:.4rem}.visual-group summary{display:flex;align-items:center;gap:.5rem;min-height:2.75rem;padding:.45rem .6rem;cursor:pointer;font-weight:600}.visual-group>.grid{padding:.6rem}

    :host{display:block;width:100%;min-width:0;max-width:100%;box-sizing:border-box}.tenant-card{margin-top:1.25rem;padding:clamp(10px,2vw,20px);width:100%;max-width:100%;min-width:0;box-sizing:border-box}.header-row,.section-title,.actions,.mail-status,.conflict,.readonly,.logo-row,.logo-actions{display:flex;align-items:center;gap:.75rem}.header-row,.section-title{justify-content:space-between;flex-wrap:wrap}h2,h3{margin:0}.tenant-form{display:grid;width:100%;max-width:100%;min-width:0;box-sizing:border-box;gap:1rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));align-items:start}.tenant-settings-section{min-width:0;width:100%;max-width:100%;box-sizing:border-box;grid-template-columns:minmax(0,1fr);border:1px solid var(--color-border);border-radius:12px;padding:clamp(12px,2vw,20px);display:grid;gap:12px}.tenant-settings-section .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,170px),1fr));gap:8px;width:100%;max-width:100%;min-width:0}.grid mat-form-field{min-width:0;width:100%;max-width:100%}.tenant-settings-section .grid{align-items:start}.tenant-settings-section .grid>app-telefono-regla-selector,.tenant-settings-section .grid>app-documento-selector,.tenant-settings-section .grid>app-direccion-selector,.tenant-settings-section .grid>app-moneda-selector,.tenant-settings-section .grid>app-localizacion-selector{grid-column:1/-1;min-width:0}.tenant-settings-section h3,.section-title span,.tenant-settings-section .hint{overflow-wrap:anywhere;min-width:0}.tenant-settings-wide{grid-column:1/-1}.tenant-settings-section .logo-subtitle{font-size:1rem}.tenant-form>.state{grid-column:1/-1}.hint{margin:.25rem 0;opacity:.78}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1rem}.wide{grid-column:1/-1}.state{min-height:120px;display:flex;align-items:center;justify-content:center;gap:.75rem;text-align:center}.error,.conflict{color:var(--color-error,#b3261e)}.state.error{flex-wrap:wrap}.mail-status,.conflict,.readonly{padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.mail-status.configured{color:#1b5e20}.logo-row{align-items:flex-start;flex-wrap:wrap;width:100%;max-width:100%;min-width:0}.tenant-logo,.logo-placeholder{width:120px;height:72px;border:1px solid rgba(0,0,0,.12);border-radius:8px;object-fit:contain;background:rgba(0,0,0,.02)}.logo-placeholder{display:grid;place-items:center}.logo-actions{flex-wrap:wrap;min-width:0;max-width:100%}.templates{display:grid;gap:.5rem}.templates article{display:grid;grid-template-columns:minmax(140px,1fr) auto;gap:.25rem 1rem;padding:.75rem 1rem;border:1px solid rgba(0,0,0,.12);border-radius:8px}.templates small{grid-column:1/-1;opacity:.75}.actions{justify-content:flex-end;flex-wrap:wrap;min-width:0;max-width:100%}.readonly{width:fit-content}@media(max-width:760px){.tenant-settings-section .grid,.grid{grid-template-columns:minmax(0,1fr)}.wide{grid-column:auto}.header-row>button,.actions button,.conflict button{flex:0 0 auto}.conflict{align-items:flex-start;flex-wrap:wrap}.logo-actions{width:100%}.tenant-logo,.logo-placeholder{max-width:100%;box-sizing:border-box}.templates article{grid-template-columns:minmax(0,1fr) auto}}

    .tenant-card{margin:0;padding:clamp(12px,2vw,20px);min-width:0}
    .tenant-config-tabs{display:flex;flex-wrap:wrap;gap:7px;min-width:0;margin:.85rem 0}
    .tenant-config-tabs button{flex:0 1 auto;min-height:44px;max-width:100%;overflow-wrap:anywhere;white-space:normal;padding:.45rem .7rem;border:1px solid var(--color-border);border-radius:8px;background:var(--color-surface);color:var(--color-heading);font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}
    .tenant-config-tabs button[aria-pressed=true]{border-color:var(--color-primary);background:color-mix(in srgb,var(--color-primary) 10%,var(--color-surface));color:var(--color-heading)}
    .tenant-config-tabs button:focus-visible{outline:2px solid var(--color-primary);outline-offset:2px}
    .tenant-form{display:block;min-width:0}
    .tenant-form [hidden]{display:none!important}
    .tenant-settings-section{padding:clamp(10px,1.7vw,18px);margin:0;gap:10px}
    .tenant-settings-section .grid{grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}
    .tenant-settings-section .actions{padding-top:10px;border-top:1px solid var(--color-border)}
    .tenant-logo,.logo-placeholder{background:var(--color-surface);border-color:var(--color-border)}
`]
})
export class EmpresaConfiguracionTenantCardComponent implements OnInit {
  readonly seccionesVisuales=SECCIONES_VISUALES_EMPRESA;
  readonly seccionVisual=signal<SeccionVisualEmpresa>('datos');
  cambiarSeccionVisual(id:SeccionVisualEmpresa):void {if(this.seccionesVisuales.some(s=>s.id===id))this.seccionVisual.set(id);}

  localizacionActual:LocalizacionResumen|null=null;
  direccionActual:DireccionGeograficaEntrada|null=null;
  @ViewChild("selectorMoneda") selectorMoneda?:MonedaSelectorComponent;
  monedaResumen:MonedaBaseResumen|null=null;
  @ViewChild("selectorDocumento") selectorDocumento?:DocumentoSelectorComponent;
  documentoExistente=false;
  documentoResumen?:DocumentoIdentidadResumen;
  @ViewChild("selectorTel") selectorTel?: TelefonoReglaSelectorComponent;
  @ViewChild("selectorWa") selectorWa?: TelefonoReglaSelectorComponent;
  telefonoBase(){return this.baseFormulario?.telefono??"";}
  whatsappBase(){return this.baseFormulario?.whatsApp??"";}
  private readonly fb = inject(FormBuilder);
  private readonly tenant = inject(TenantContextService);
  private readonly permisos = inject(PermisosRuntimeService);
  private readonly empresaService = inject(EmpresaConfiguracionService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly tema = inject(ThemeApplierService);
  private readonly temaPlataforma = inject(TemaVisualService);
  readonly temaHeredado=signal<TemaVisual|null>(null);
  private readonly contrasteTema=inject(ColorContrastService);
  private readonly identidadShell = inject(EmpresaIdentidadService);
  readonly camposTema = CAMPOS_TEMA;
  readonly gruposVisuales = GRUPOS_VISUALES;
  readonly revisionBorradorVisual=signal(0);
  temaGuardadoVisual():Partial<TemaVisual>{return this.baseFormulario?.tema??{};}
  aplicarPaletaBorrador(tema:TemaVisual):void {
    if (!this.puedeMutar()) return;
    this.form.controls.tema.patchValue(tema);
  }
  cambiarCampoTema(campo:keyof TemaVisual,valor:string):void{
    if(!this.puedeMutar() || !this.camposTema.some(c=>c.clave===campo))return;
    this.form.controls.tema.patchValue({[campo]:valor});
  }
  restaurarBorradorTema():void {
    if (!this.puedeMutar()) return;
    this.form.controls.tema.patchValue(Object.fromEntries(this.camposTema.map(c=>[c.clave,''])));
  }
  private readonly destroyRef = inject(DestroyRef);

  readonly empresaId = this.tenant.empresaIdVerificada;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly confirmando = signal(false);
  private readonly alerts = inject(AppAlertService);
  readonly error = signal<string | null>(null);
  readonly conflict = signal(false);
  private seccionRecuperacion?:SeccionEmpresa|'logo';
  private avisoMutacion?:{titulo:string;mensaje:string;tipo:'warning'|'error'};
  readonly puedeVer = computed(() => this.permisos.puede('Configuracion', 'Ver'));
  readonly puedeEditar = computed(() => this.permisos.puede('Configuracion', 'Editar'));
  readonly correoConfigurado = signal(false);
  readonly logoUrl = signal<string | null>(null);
  readonly plantillas = signal<ConfigEmpresaTenant['plantillasCorreo']>([]);

  private version = 0;
  private initialized = false;
  private contextoSolicitado: TenantContextoVerificado | null = null;
  private readonly contextoAplicado = signal<TenantContextoVerificado | null>(null);
  private loadGeneration = 0;
  readonly contextoCargado = computed(() => {
    const contexto = this.tenant.contextoVerificado();
    return !!contexto && this.puedeVer() && this.contextoAplicado() === contexto;
  });

  readonly form = this.fb.group({
    nombre: ['', [Validators.required, Validators.maxLength(200)]],
    razonSocial: ['', Validators.maxLength(250)],
    correoContacto: ['', [Validators.email, Validators.maxLength(254)]],
    rtn: ['', Validators.maxLength(50)],
    direccionEntrada: new DireccionFormControl<DireccionGeograficaEntrada|null>(null),
    direccion: ['', Validators.maxLength(500)],
    telefono: ['', Validators.maxLength(64)],
    telefonoPublico: [false],
    moneda: ['', [Validators.required, Validators.pattern(/^[A-Za-z]{3}$/)]],
    localizacionEntrada:new DireccionFormControl<LocalizacionEntrada|null>(null),
    zonaHoraria: ['', [Validators.required, Validators.maxLength(100)]],
    impuestosJson: ['{}', Validators.required],
    emisionJson: ['{}', Validators.required],
    correoRemitente: ['', Validators.email],
    correoNombreRemitente: ['', Validators.maxLength(200)],
    facebook: ['', Validators.maxLength(500)],
    instagram: ['', Validators.maxLength(500)],
    whatsApp: ['', Validators.maxLength(25)],
    tikTok: ['', Validators.maxLength(500)],
    sitioWeb: ['', Validators.maxLength(500)],
    piePaginaActivo:[true], piePaginaTexto:['', Validators.maxLength(500)], mostrarCopyright:[true], copyright:['', Validators.maxLength(500)], usarAnioAutomaticoCopyright:[true],
    tema: this.fb.nonNullable.group({
      colorPrimario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorSecundario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorAcento: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      fondoPrincipal: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      fondoTarjetas: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      menuLateral: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      barraSuperior: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      encabezados: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      botonesPrincipales: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      textoPrincipal: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      textoSecundario: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorExito: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorAdvertencia: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorError: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
      colorInformacion: ['', Validators.pattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)],
    })
  });

  private readonly tenantWatcher = effect(() => {
    const contexto = this.puedeVer() ? this.tenant.contextoVerificado() : null;
    if (this.initialized && contexto !== this.contextoSolicitado) untracked(() => this.cargar());
  });

  private readonly editWatcher = effect(() => {
    const editable = this.contextoCargado() && this.puedeEditar() && !this.saving() && !this.conflict();
    if (editable) this.form.enable({ emitEvent: false });
    else this.form.disable({ emitEvent: false });
  });

  ngOnInit(): void {
    this.initialized = true;
    this.cargar();
  }

  cargar(): void {
    const contexto = this.puedeVer() ? this.tenant.contextoVerificado() : null;
    // A refresh must not race with a write in the same verified context.
    if ((this.saving()||this.confirmando()||this.loading()) && contexto && contexto === this.contextoSolicitado) return;
    if(contexto&&contexto===this.contextoAplicado()&&this.conflict()&&this.seccionRecuperacion){void this.recargarConflicto();return;}
    const generation = ++this.loadGeneration;
    this.seccionRecuperacion=undefined;this.avisoMutacion=undefined;
    if(this.contextoSolicitado!==contexto)this.seccionVisual.set('datos');
    this.contextoSolicitado = contexto;
    this.contextoAplicado.set(null);
    this.version = 0;
    this.error.set(null);
    this.conflict.set(false);
    this.correoConfigurado.set(false);
    this.logoUrl.set(null);
    this.plantillas.set([]);
    this.temaHeredado.set(null);
    this.baseFormulario = undefined;
    this.form.reset();
    this.form.disable({ emitEvent: false });
    if (!contexto) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.temaPlataforma.getBase().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: res=>{if(this.vigente(contexto,generation)&&res.success&&res.data)this.temaHeredado.set(res.data);},
      error: ()=>{if(this.vigente(contexto,generation))this.temaHeredado.set(null);}
    });
    this.empresaService.getTenant(contexto.empresaId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        if (!this.vigente(contexto, generation)) return;
        this.loading.set(false);
        if (!this.contextoCargado() && !this.error()) this.error.set('No se pudo cargar la configuración de la empresa activa.');
      })
    ).subscribe({
      next: res => {
        if (this.vigente(contexto, generation)) this.aplicar(res, contexto);
      },
      error: err => {
        if (this.vigente(contexto, generation)) this.error.set(mensajeVisible('configuracion', err.error?.message ?? 'No se pudo cargar la configuración de la empresa activa.'));
      }
    });
  }

  private baseFormulario?: ReturnType<EmpresaConfiguracionTenantCardComponent['form']['getRawValue']>;
  seccionModificada(seccion: SeccionEmpresa): boolean {
    if (!this.baseFormulario) return false;
    const actual = this.form.getRawValue();
    return seccion==="localizacion"&&!!this.selectorMoneda?.modificado() || seccion==="datos"&&!!this.selectorDocumento?.modificado() || SECCIONES_EMPRESA[seccion].some(k => JSON.stringify(actual[k]) !== JSON.stringify(this.baseFormulario![k]));
  }
  seccionValida(seccion: SeccionEmpresa): boolean {
    return (seccion!=='tema'||temaContrasteSeguro(this.form.controls.tema.getRawValue(),this.temaHeredado(),this.contrasteTema))&&(seccion!=="localizacion"||this.selectorMoneda?.resultado().valido!==false)&&SECCIONES_EMPRESA[seccion].every(k => this.form.controls[k].valid);
  }
  async cancelarSeccion(seccion: SeccionEmpresa): Promise<void> {
    if (!this.puedeMutar() || !this.baseFormulario || !this.seccionModificada(seccion)) return;
    const contexto = this.tenant.contextoVerificado(), generation = this.loadGeneration, base = this.baseFormulario;
    if (!contexto) return;
    const borrador = JSON.stringify(this.form.getRawValue());
    const docFirma=JSON.stringify(seccion==="datos"?this.selectorDocumento?.resultado():undefined);
    const monedaFirma=JSON.stringify(seccion==="localizacion"?this.selectorMoneda?.resultado():undefined);
    await ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(contexto,generation) ? contexto : null,
      permisoVigente: () => this.puedeEditar() && !this.conflict(),
      datosVigentes: () => base === this.baseFormulario && borrador === JSON.stringify(this.form.getRawValue()) && docFirma===JSON.stringify(seccion==="datos"?this.selectorDocumento?.resultado():undefined)&&monedaFirma===JSON.stringify(seccion==="localizacion"?this.selectorMoneda?.resultado():undefined),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional('cancelar','Descartar cambios de esta tarjeta','Las demás tarjetas conservarán sus cambios.')),
      aceptar: valor => valor === true,
      ejecutar: async () => {this.form.patchValue(Object.fromEntries(SECCIONES_EMPRESA[seccion].map(k => [k,base[k]])));if(seccion==='tema')this.revisionBorradorVisual.update(n=>n+1);if(seccion==="datos")this.selectorDocumento?.reset();if(seccion==="localizacion")this.selectorMoneda?.reset();}
    });
  }

  private vigente(contexto: TenantContextoVerificado, generation: number): boolean {
    return !this.destroyRef.destroyed && generation === this.loadGeneration && contexto === this.tenant.contextoVerificado() && this.puedeVer();
  }

  puedeMutar(): boolean {
    return this.contextoCargado() && this.puedeEditar() && !this.loading() && !this.saving() && !this.confirmando() && !this.conflict();
  }

  private aplicar(res: ApiResponse<ConfigEmpresaTenant>, contexto: TenantContextoVerificado, preservar?: SeccionEmpresa | 'logo'): boolean {
    const anterior = this.form.getRawValue(), base = this.baseFormulario;
    const config = res?.data;
    if (res?.success !== true || !config || config.empresaId !== contexto.empresaId ||
        !Number.isSafeInteger(config.version) || config.version < 0 || !Array.isArray(config.plantillasCorreo)) {
      this.error.set(res?.success === false && res.message ? res.message : 'La respuesta no corresponde a una configuración válida de la empresa verificada.');
      return false;
    }
    this.version = config.version;
    this.monedaResumen=config.monedaBase??null;if(!preservar||preservar==="localizacion")this.selectorMoneda?.reset();
    this.plantillas.set(config.plantillasCorreo);
    this.correoConfigurado.set(config.correoConfigurado);
    this.logoUrl.set(config.logoUrl ?? null);
    if (!preservar || preservar==='localizacion') this.identidadShell.refrescarRegionEmpresa?.(contexto.empresaId,config.moneda,config.zonaHoraria,config.monedaBase,config.localizacion);
    if (preservar === 'logo') this.identidadShell.refrescarLogoEmpresa(contexto.empresaId, config.logoUrl);
    this.localizacionActual=config.localizacion??null;this.direccionActual=config.direccionGeografica??null;
    this.form.reset({
      nombre: config.nombre,
      razonSocial: config.razonSocial ?? '',
      correoContacto: config.correoContacto ?? '',
      rtn: config.rtn ?? '',
      direccion: config.direccion ?? '',direccionEntrada:null,
      telefono: config.telefonoE164 ?? '',
      telefonoPublico: config.telefonoPublico ?? false,
      moneda: config.moneda,
      zonaHoraria: config.zonaHoraria,localizacionEntrada:null,
      impuestosJson: config.impuestosJson || '{}',
      emisionJson: config.emisionJson || '{}',
      correoRemitente: config.correoRemitente ?? '',
      correoNombreRemitente: config.correoNombreRemitente ?? '',
      facebook: config.identidadVisual?.facebook ?? '',
      instagram: config.identidadVisual?.instagram ?? '',
      whatsApp: config.identidadVisual?.whatsApp ?? '',
      tikTok: config.identidadVisual?.tikTok ?? '',
      sitioWeb: config.identidadVisual?.sitioWeb ?? '',
      piePaginaActivo:config.identidadVisual?.piePaginaActivo ?? true,
      piePaginaTexto:config.identidadVisual?.piePaginaTexto ?? '',
      mostrarCopyright:config.identidadVisual?.mostrarCopyright ?? true,
      copyright:config.identidadVisual?.copyright ?? '',
      usarAnioAutomaticoCopyright:config.identidadVisual?.usarAnioAutomaticoCopyright ?? true,
      tema: config.identidadVisual?.tema ?? {}
    });
    this.baseFormulario = this.form.getRawValue();
    this.documentoExistente=!!(config.documentoRegistrado||config.rtn);this.documentoResumen=config.documentoResumen;
    if(!preservar||preservar==="datos")this.selectorDocumento?.reset();
    if(!preservar||preservar==="datos")this.selectorTel?.reset();if(!preservar||preservar==="redes")this.selectorWa?.reset();
    if (preservar && base) {
      const claves = (Object.keys(anterior) as (keyof typeof anterior)[]).filter(k => (preservar === 'logo' || !(SECCIONES_EMPRESA[preservar] as readonly string[]).includes(k)) && JSON.stringify(anterior[k]) !== JSON.stringify(base[k]));
      this.form.patchValue(Object.fromEntries(claves.map(k=>[k,anterior[k]])));
    }
    this.contextoAplicado.set(contexto);
    this.conflict.set(false);
    if (this.puedeEditar() && !this.saving()) this.form.enable({ emitEvent: false });
    this.error.set(null);
    return true;
  }

  private mutar(contexto: TenantContextoVerificado, peticion: () => Observable<ApiResponse<ConfigEmpresaTenant>>, mensaje: string, fallback: string, seccion?: SeccionEmpresa | 'logo'): Promise<void> {
    const generation = this.loadGeneration;
    this.avisoMutacion=undefined;
    this.saving.set(true);
    this.form.disable({ emitEvent: false });
    this.error.set(null);
    let recibida = false;
    return new Promise<void>(resolve => defer(peticion).pipe(takeUntilDestroyed(this.destroyRef), finalize(() => {
      this.saving.set(false);
      if (this.contextoCargado() && this.puedeEditar() && !this.conflict()) this.form.enable({ emitEvent: false });
      if (this.vigente(contexto, generation) && !recibida) {
        this.registrarResultadoIncierto(seccion,fallback);
      }
      resolve();
    })).subscribe({
      next: res => {
        recibida = true;
        if (!this.vigente(contexto, generation) || !this.puedeEditar()) return;
        if(res?.success===false){this.registrarRechazo(new RechazoOperacion(res.message||fallback),seccion);return;}
        if (!this.aplicar(res, contexto,seccion)) {
          this.registrarResultadoIncierto(seccion,'No se verificó la empresa o la versión de la respuesta.');
          return;
        }

        this.tema.aplicarTemaGuardado(contexto.empresaId);
        void this.alerts.notificar({titulo:'Operación realizada',mensaje,tipo:'success'});
      },
      error: err => {
        recibida = true;
        if (!this.vigente(contexto, generation)) return;
        this.registrarRechazo(err,seccion);
      }
    }));
  }

  private registrarResultadoIncierto(seccion:SeccionEmpresa|'logo'|undefined,mensaje:string):void{
    this.conflict.set(true);this.seccionRecuperacion=seccion??'logo';
    this.avisoMutacion={titulo:'Resultado no confirmado',mensaje:mensaje+' Se consultará la configuración vigente.',tipo:'warning'};
  }
  private registrarRechazo(fallo:unknown,seccion:SeccionEmpresa|'logo'|undefined):void{
    const clasificacion=clasificarResultadoError(fallo);
    const revisar=!clasificacion.rechazado||fallo instanceof HttpErrorResponse&&[401,403,409].includes(fallo.status);
    if(revisar){this.conflict.set(true);this.seccionRecuperacion=seccion??'logo';}
    this.avisoMutacion={titulo:clasificacion.rechazado?'Operación no ejecutada':'Resultado no confirmado',mensaje:clasificacion.mensaje,tipo:clasificacion.rechazado?'error':'warning'};
  }
  async recargarConflicto():Promise<void>{
    const contexto=this.tenant.contextoVerificado(),generation=this.loadGeneration,seccion=this.seccionRecuperacion;
    if(!contexto||!seccion||!this.vigente(contexto,generation)||!this.conflict()||this.confirmando()||this.saving()||this.loading())return;
    this.loading.set(true);
    try{
      const res=await firstValueFrom(this.empresaService.getTenant(contexto.empresaId).pipe(takeUntilDestroyed(this.destroyRef),defaultIfEmpty(null)));
      if(!this.vigente(contexto,generation))return;
      if(!res||!this.aplicar(res,contexto,seccion))throw new Error('Configuración no verificada');
      this.seccionRecuperacion=undefined;this.tema.aplicarTemaGuardado(contexto.empresaId);
    }catch{
      if(this.vigente(contexto,generation))void this.alerts.notificar({titulo:'Consulta pendiente',mensaje:'No se pudo verificar la configuración de la empresa. Vuelve a consultar antes de guardar.',tipo:'warning'});
    }finally{if(this.vigente(contexto,generation))this.loading.set(false);}
  }

  private confirmarMutacion(contexto: TenantContextoVerificado, accion: AccionConfirmacion, detalle: string,
      peticion: () => Observable<ApiResponse<ConfigEmpresaTenant>>, mensaje: string, fallback: string, seccion?: SeccionEmpresa | 'logo'): Promise<void> {
    const generation = this.loadGeneration;
    const version = this.version;
    const borrador = JSON.stringify(this.form.getRawValue());
    const docFirma=JSON.stringify(seccion==="datos"?this.selectorDocumento?.resultado():undefined);
    const monedaFirma=JSON.stringify(seccion==="localizacion"?this.selectorMoneda?.resultado():undefined);
    const logo = this.logoUrl();
    return ejecutarConfirmacionInstitucional({
      ocupado: this.confirmando,
      autoridad: () => this.vigente(contexto, generation) && this.contextoCargado() ? contexto : null,
      permisoVigente: () => this.puedeEditar() && !this.conflict(),
      datosVigentes: () => !this.loading() && !this.saving() && version === this.version &&
        logo === this.logoUrl() && borrador === JSON.stringify(this.form.getRawValue()) && docFirma===JSON.stringify(seccion==="datos"?this.selectorDocumento?.resultado():undefined)&&monedaFirma===JSON.stringify(seccion==="localizacion"?this.selectorMoneda?.resultado():undefined) &&
        (seccion === 'logo' || !seccion || this.seccionValida(seccion)),
      solicitar: () => this.alerts.confirmar(datosConfirmacionInstitucional(accion, 'Configuración de la empresa activa', detalle)),
      aceptar: valor => valor === true,
      ejecutar: () => this.mutar(contexto, peticion, mensaje, fallback,seccion)
    }).then(async resultado => {
      if(!this.vigente(contexto,generation))return;
      if (resultado.estado === 'error-confirmacion')void this.alerts.notificar({titulo:'Confirmación no abierta',mensaje:'No se enviaron cambios.',tipo:'error'});
      const aviso=this.avisoMutacion;this.avisoMutacion=undefined;
      if(aviso){await this.alerts.notificar(aviso).catch(()=>undefined);if(this.vigente(contexto,generation)&&this.conflict())await this.recargarConflicto();}
    });
  }

  guardar(seccion?: SeccionEmpresa): Promise<void> | void {
    if (!seccion || !this.puedeMutar() || !this.seccionValida(seccion) || !this.seccionModificada(seccion) || !this.baseFormulario) return;
    const contexto = this.tenant.contextoVerificado();
    if (!contexto) return;
    if (seccion === 'impuestos' && (!this.jsonValido('impuestosJson') || !this.jsonValido('emisionJson'))) return;
    const actual = this.form.getRawValue();
    const value = { ...this.baseFormulario, ...Object.fromEntries(SECCIONES_EMPRESA[seccion].map(k=>[k,actual[k]])) };
    const nombre = value.nombre?.trim(), zonaHoraria = value.zonaHoraria?.trim();
    if (!nombre || !zonaHoraria) return;
    const tel=seccion==='datos'?(this.selectorTel?.resultado(value.telefono,this.telefonoBase())??resolverEdicionTelefono(value.telefono,this.telefonoBase(),undefined)):{valido:true,entrada:undefined};
    const wa=seccion==='redes'?(this.selectorWa?.resultado(value.whatsApp,this.whatsappBase())??resolverEdicionTelefono(value.whatsApp,this.whatsappBase(),undefined)):{valido:true,entrada:undefined};
    if(!tel.valido||!wa.valido){void this.alerts.notificar({titulo:'Teléfono no válido',mensaje:'Selecciona un país y un prefijo válidos.',tipo:'error'});return;}
    const doc=seccion==='datos'?this.selectorDocumento?.resultado():undefined;
    const mon=seccion==='localizacion'?this.selectorMoneda?.resultado():undefined;
    if(mon&&!mon.valido){void this.alerts.notificar({titulo:'Moneda no válida',mensaje:mon.motivo,tipo:'error'});return;}
    if(doc&&!doc.valido){void this.alerts.notificar({titulo:'Documento no válido',mensaje:doc.motivo,tipo:'error'});return;}
    const visualModificado = seccion === 'redes' || seccion === 'tema' || seccion === 'textos';
    const version = this.version;
    return this.confirmarMutacion(contexto, 'guardar', 'Los cambios se guardarán únicamente para la empresa activa.', () => this.empresaService.updateTenant(contexto.empresaId, {
      seccion, ...(mon?.entrada?{monedaBaseEntrada:mon.entrada}:{}),
      ...(tel.entrada?{telefonoEntrada:tel.entrada}:{}), ...(seccion==="datos"?{telefonoPublico:!!value.telefonoPublico}:{}), ...(wa.entrada?{whatsAppEntrada:wa.entrada}:{}),
      ...(visualModificado ? { identidadVisual: {
        facebook: value.facebook?.trim() || null,
        instagram: value.instagram?.trim() || null,
        whatsApp: value.whatsApp?.trim() || null,
        tikTok: value.tikTok?.trim() || null,
        sitioWeb: value.sitioWeb?.trim() || null,
        tema: value.tema,
        ...(seccion==='textos'?{piePaginaActivo:!!value.piePaginaActivo,piePaginaTexto:value.piePaginaTexto??'',mostrarCopyright:!!value.mostrarCopyright,copyright:value.copyright??'',usarAnioAutomaticoCopyright:!!value.usarAnioAutomaticoCopyright}:{})
      } } : {}),
      nombre,
      razonSocial: value.razonSocial?.trim() || '',
      correoContacto: value.correoContacto?.trim() || '',
      ...(doc?.entrada?{documentoEntrada:doc.entrada}:{}), rtn: doc?.entrada?null:value.rtn?.trim() || null,
      direccion: value.direccion?.trim() || null,...(seccion==="datos"&&value.direccionEntrada?{direccionEntrada:value.direccionEntrada}:{}),
      moneda: value.moneda!.trim().toUpperCase(),
      zonaHoraria,...(seccion==="localizacion"&&value.localizacionEntrada?{localizacionEntrada:value.localizacionEntrada}:{}),
      impuestosJson: value.impuestosJson!.trim(),
      emisionJson: value.emisionJson!.trim(),
      correoRemitente: value.correoRemitente?.trim() || null,
      correoNombreRemitente: value.correoNombreRemitente?.trim() || null,
      version
    }), 'Se guardó únicamente esta tarjeta.', 'No se pudo guardar la configuración de la empresa activa.',seccion);
  }

  subirLogo(event: Event): Promise<void> | void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const contexto = this.tenant.contextoVerificado();
    if (!file || !contexto || !this.puedeMutar()) return;
    return this.confirmarMutacion(contexto, 'guardar', 'Se cargará el logo seleccionado de esta empresa sin afectar los demás cambios pendientes.', () => this.empresaService.updateTenantLogo(contexto.empresaId, file),
      'Logo de la empresa actualizado.', 'No se pudo actualizar el logo de la empresa.','logo');
  }

  eliminarLogo(): Promise<void> | void {
    const contexto = this.tenant.contextoVerificado();
    if (!contexto || !this.puedeMutar() || !this.logoUrl()) return;
    return this.confirmarMutacion(contexto, 'eliminar', 'Se quitará el logo de esta empresa sin descartar cambios de las demás tarjetas.', () => this.empresaService.restaurarTenantLogo(contexto.empresaId),
      'Logo de la empresa eliminado.', 'No se pudo eliminar el logo de la empresa.','logo');
  }

  private jsonValido(controlName: 'impuestosJson' | 'emisionJson'): boolean {
    const control = this.form.controls[controlName];
    try {
      JSON.parse(control.value || '{}');
      control.setErrors(null);
      return true;
    } catch {
      control.setErrors({ json: true });
      control.markAsTouched();
      void this.alerts.notificar({titulo:'Dato no válido',mensaje:controlName === 'impuestosJson' ? 'La política de impuestos debe ser JSON válido.' : 'Los parámetros de emisión deben ser JSON válido.',tipo:'error'});
      return false;
    }
  }
}
