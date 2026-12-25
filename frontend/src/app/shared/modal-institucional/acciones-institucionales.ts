import { DestroyRef, Injector, Type, effect, inject, signal } from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { restaurarFocoInstitucional } from './foco-institucional';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { AppAlertData, AppAlertService } from '../alerts/app-alert.service';
import { modalInstitucional, TamanoModal } from './modal-institucional';
import { datosConfirmacionInstitucional, ejecutarConfirmacionInstitucional, ResultadoConfirmacion } from './confirmacion-institucional';

/** Control por consumidor, no singleton: evita mezclar formularios o permisos entre listas. */
export function crearAccionesInstitucionales(modulo: string) {
  const injector = inject(Injector);
  const destroyRef = inject(DestroyRef);
  const pendiente = signal(false);
  const contexto = () => injector.get(TenantContextService).contextoVerificado();
  const autorizado = (accion: string) =>
    !destroyRef.destroyed && injector.get(PermisosRuntimeService).puede(modulo, accion);

  async function confirmar(accion: string, data: AppAlertData): Promise<boolean> {
    const inicial = contexto();
    if (!inicial || !autorizado(accion) || pendiente()) return false;
    pendiente.set(true);
    try {
      const respuesta = await injector.get(AppAlertService).confirmar(data);
      return respuesta === true && inicial === contexto() && autorizado(accion);
    } catch {
      return false;
    } finally {
      pendiente.set(false);
    }
  }

  async function solicitarTexto(accion: string, data: AppAlertData): Promise<string | null> {
    const inicial = contexto();
    if (!inicial || !autorizado(accion) || pendiente()) return null;
    pendiente.set(true);
    try {
      const respuesta = await injector.get(AppAlertService).solicitarTexto(data);
      return typeof respuesta === 'string' && !!respuesta.trim() && inicial === contexto() && autorizado(accion) ? respuesta.trim() : null;
    } catch { return null; }
    finally { pendiente.set(false); }
  }

  async function abrir(
    cargar: () => Promise<Type<unknown>>, tamano: TamanoModal, accion: 'Crear' | 'Editar' | 'Ver',
    id?: number
  ): Promise<boolean> {
    const inicial = contexto();
    if (!inicial || !autorizado(accion) || pendiente()) return false;
    if (accion !== 'Crear' && (!Number.isInteger(id) || (id ?? 0) <= 0)) return false;
    const documento = injector.get(DOCUMENT);
    const origen = documento.activeElement;
    const contenedor = origen?.closest('mat-dialog-container') ?? null;
    let abierto = false, guardado = false;
    pendiente.set(true);
    try {
      // Abrir un editor no escribe datos. Se confirma únicamente la mutación
      // al guardar o el descarte de un borrador modificado.
      const componente = await cargar();
      if (inicial !== contexto() || !autorizado(accion)) return false;
      const ref = injector.get(MatDialog).open(componente, modalInstitucional(tamano, { data: { id }, ariaLabel: accion + ' registro' }));
      abierto = true;
      guardado = await firstValueFrom(ref.afterClosed(), { defaultValue: false }) === true;
      return guardado && autorizado(accion) && inicial === contexto();
    } catch {
      if (!destroyRef.destroyed) injector.get(MatSnackBar).open('No se pudo abrir el registro.', 'Cerrar', { duration: 5000 });
      return false;
    } finally {
      pendiente.set(false);
      // Material puede intentar enfocar mientras el botón del listado aún
      // está deshabilitado. Restaurar solo al cancelar/cerrar sin escritura,
      // mientras se mantiene la empresa y permiso del origen.
      if (abierto && !guardado && origen instanceof HTMLElement && autorizado(accion) && inicial === contexto())
        restaurarFocoInstitucional(documento, origen, contenedor, () =>
          !pendiente() && autorizado(accion) && inicial === contexto());
    }
  }

  async function ejecutarApertura<T>(accion: string, navegar: () => Promise<T>, datosVigentes: () => boolean): Promise<ResultadoConfirmacion<T>> {
    const inicial = contexto();
    const vigente = () => !!inicial && inicial === contexto() && autorizado(accion) && datosVigentes();
    if (pendiente() || !vigente()) return { estado: 'bloqueada' };
    pendiente.set(true);
    try {
      await Promise.resolve();
      if (!vigente()) return { estado: 'contexto-cambiado' };
      const resultado = await navegar();
      return vigente() ? { estado: 'ejecutada', resultado } : { estado: 'resultado-desactualizado' };
    } catch (error) {
      return { estado: 'resultado-incierto', error };
    } finally {
      pendiente.set(false);
    }
  }

  function ejecutarConfirmada<T>(accion: string, data: AppAlertData, ejecutar: (vigente: () => boolean) => Promise<T>,
    datosVigentes?: () => boolean): Promise<ResultadoConfirmacion<T>> {
    return ejecutarConfirmacionInstitucional({
      ocupado: pendiente, autoridad: contexto, permisoVigente: () => autorizado(accion), datosVigentes,
      solicitar: () => injector.get(AppAlertService).confirmar(data),
      aceptar: resultado => resultado === true, ejecutar: (_, vigente) => ejecutar(vigente)
    });
  }

  function ejecutarConMotivo<T>(accion: string, data: AppAlertData,
    ejecutar: (motivo: string, vigente: () => boolean) => Promise<T>, datosVigentes?: () => boolean): Promise<ResultadoConfirmacion<T>> {
    return ejecutarConfirmacionInstitucional({
      ocupado: pendiente, autoridad: contexto, permisoVigente: () => autorizado(accion), datosVigentes,
      solicitar: () => injector.get(AppAlertService).solicitarTexto(data),
      aceptar: motivo => typeof motivo === 'string' && !!motivo.trim(),
      ejecutar: (motivo, vigente) => ejecutar(motivo!.trim(), vigente)
    });
  }

  return { confirmar, solicitarTexto, abrir, ejecutarApertura, ejecutarConfirmada, ejecutarConMotivo, contexto, vigente: (inicial: ReturnType<typeof contexto>, accion: string) => !!inicial && inicial === contexto() && autorizado(accion), pendiente: pendiente.asReadonly() };
}

/** Adaptador de formulario para navegación directa protegida o diálogo de la lista. */
export function crearEditorInstitucional(modulo: string) {
  const acciones = crearAccionesInstitucionales(modulo);
  const tenant = inject(TenantContextService);
  const permisos = inject(PermisosRuntimeService);
  const destroyRef = inject(DestroyRef);
  const ref = inject(MatDialogRef<unknown>, { optional: true });
  const data = inject<{ id?: number }>(MAT_DIALOG_DATA, { optional: true });
  const inicial = tenant.contextoVerificado();
  const valido = (accion: string) => !destroyRef.destroyed && !!inicial &&
    inicial === tenant.contextoVerificado() && permisos.puede(modulo, accion);
  if (ref) effect(() => {
    if (!inicial || inicial !== tenant.contextoVerificado()) ref.close(false);
  });
  return {
    ref,
    id: data?.id,
    destroyRef,
    valido,
    async confirmar(accion: string, data: AppAlertData): Promise<boolean> {
      return valido(accion) && await acciones.confirmar(accion, data) && valido(accion);
    },
    pendiente: acciones.pendiente,
    async solicitarTexto(accion: string, datos: AppAlertData): Promise<string | null> {
      if (!valido(accion)) return null;
      const texto = await acciones.solicitarTexto(accion, datos);
      return valido(accion) ? texto : null;
    },
    async abrir(cargar: () => Promise<Type<unknown>>, tamano: TamanoModal, accion: 'Crear' | 'Editar' | 'Ver', id?: number): Promise<boolean> {
      return valido(accion) && await acciones.abrir(cargar, tamano, accion, id) && valido(accion);
    },
    ejecutarConfirmada<T>(accion: string, data: AppAlertData, ejecutar: (vigente: () => boolean) => Promise<T>,
      datosVigentes?: () => boolean): Promise<ResultadoConfirmacion<T>> {
      return acciones.ejecutarConfirmada(accion, data, ejecutar, () => valido(accion) && (datosVigentes?.() ?? true));
    },
    ejecutarConMotivo<T>(accion: string, data: AppAlertData,
      ejecutar: (motivo: string, vigente: () => boolean) => Promise<T>, datosVigentes?: () => boolean): Promise<ResultadoConfirmacion<T>> {
      return acciones.ejecutarConMotivo(accion, data, ejecutar, () => valido(accion) && (datosVigentes?.() ?? true));
    },
    /** Descarte solicitado por la persona. El cierre forzado por una sesión
     * revocada se mantiene separado y jamás intenta guardar datos. */
    async descartar(accion: 'Crear' | 'Editar', datosVigentes: () => boolean,
      salir?: () => Promise<unknown> | void, hayCambios: () => boolean = () => true): Promise<void> {
      if (acciones.pendiente()) return;
      if (!valido(accion)) { ref?.close(false); return; }
      if (!hayCambios() && datosVigentes()) {
        if (ref) ref.close(false); else await salir?.();
        return;
      }
      await acciones.ejecutarConfirmada(accion,
        datosConfirmacionInstitucional('cancelar', 'Formulario del registro',
          'Se descartarán solo los cambios sin guardar. Los cambios ya confirmados se conservan.'),
        async () => {
          if (ref) ref.close(false);
          else await salir?.();
        }, () => valido(accion) && datosVigentes());
      if (!valido(accion) && !destroyRef.destroyed) ref?.close(false);
    },
    cerrar(guardado: boolean): void { ref?.close(guardado); }
  };
}
