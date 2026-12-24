import type { WritableSignal } from '@angular/core';
import type { AppAlertData } from '../alerts/app-alert.service';

/** Las decisiones son UI, no una autorización del servidor. El consumidor conserva las
 * guardas de negocio y envia una sola solicitud despues de una aceptación explícita. */
export type ResultadoConfirmacion<T> =
  | { estado: 'ejecutada'; resultado: T }
  | { estado: 'bloqueada' | 'rechazada' | 'contexto-cambiado' | 'resultado-desactualizado' }
  | { estado: 'error-confirmacion' | 'resultado-incierto'; error: unknown };

export interface ConfirmacionInstitucional<C, D, T> {
  ocupado: WritableSignal<boolean>;
  autoridad: () => C | null;
  permisoVigente: () => boolean;
  /** Debe comprobar identidad del registro, validación del formulario y vigencia de la vista. */
  datosVigentes?: () => boolean;
  solicitar: () => Promise<D>;
  aceptar: (respuesta: D) => boolean;
  /** Construir la solicitud dentro de esta función, nunca antes de abrir el diálogo. */
  ejecutar: (respuesta: D, vigente: () => boolean) => Promise<T>;
}

/** Bloquea dialogo y operación como una unidad. Nunca reintenta ni aplica el resultado
 * de una sesión o vista que ha cambiado. Una operación iniciada puede tener resultado incierto. */
export async function ejecutarConfirmacionInstitucional<C, D, T>(
  op: ConfirmacionInstitucional<C, D, T>
): Promise<ResultadoConfirmacion<T>> {
  const inicial = op.autoridad();
  const vigente = () => inicial != null && inicial === op.autoridad() &&
    op.permisoVigente() && (op.datosVigentes?.() ?? true);
  if (op.ocupado() || !vigente()) return { estado: 'bloqueada' };
  op.ocupado.set(true);
  try {
    let respuesta: D;
    try {
      respuesta = await op.solicitar();
      if (!op.aceptar(respuesta)) return { estado: 'rechazada' };
    } catch (error) {
      return { estado: 'error-confirmacion', error };
    }
    if (!vigente()) return { estado: 'contexto-cambiado' };
    try {
      const resultado = await op.ejecutar(respuesta, vigente);
      // This does not roll a committed change back; do not show an old response
      // in a new tenant/session. The caller must reconcile through an authorized read.
      return vigente() ? { estado: 'ejecutada', resultado } : { estado: 'resultado-desactualizado' };
    } catch (error) {
      return { estado: 'resultado-incierto', error };
    }
  } finally {
    op.ocupado.set(false);
  }
}

export type AccionConfirmacion = 'abrirAlta' | 'crear' | 'editar' | 'guardar' | 'eliminar' | 'cancelar' | 'cerrarEdicion' | 'cancelarOperacion' | 'restaurar' | 'activar' | 'desactivar' | 'anular';

const ETIQUETAS: Readonly<Record<AccionConfirmacion, { titulo: string; aceptar: string; rechazar: string; riesgo?: 'advertencia' | 'peligro' }>> = {
  abrirAlta: { titulo: 'Abrir formulario de alta', aceptar: 'Abrir formulario', rechazar: 'Volver' },
  crear: { titulo: 'Confirmar creación', aceptar: 'Crear', rechazar: 'Cancelar' },
  editar: { titulo: 'Abrir edición', aceptar: 'Editar', rechazar: 'Volver' },
  guardar: { titulo: 'Confirmar cambios', aceptar: 'Guardar cambios', rechazar: 'Continuar editando' },
  eliminar: { titulo: 'Confirmar eliminación', aceptar: 'Eliminar', rechazar: 'Cancelar', riesgo: 'peligro' },
  cancelar: { titulo: 'Descartar cambios', aceptar: 'Descartar cambios', rechazar: 'Continuar editando', riesgo: 'advertencia' },
  cerrarEdicion: { titulo: 'Cerrar edición', aceptar: 'Cerrar edición', rechazar: 'Continuar editando' },
  cancelarOperacion: { titulo: 'Confirmar cancelación de la operación', aceptar: 'Cancelar operación', rechazar: 'Volver', riesgo: 'peligro' },
  restaurar: { titulo: 'Confirmar restauración', aceptar: 'Restaurar', rechazar: 'Cancelar', riesgo: 'advertencia' },
  activar: { titulo: 'Confirmar activación', aceptar: 'Activar', rechazar: 'Cancelar' },
  desactivar: { titulo: 'Confirmar desactivación', aceptar: 'Desactivar', rechazar: 'Cancelar', riesgo: 'advertencia' },
  anular: { titulo: 'Confirmar anulación', aceptar: 'Anular', rechazar: 'Cancelar', riesgo: 'peligro' }
};

/** Texto institucional, la entidad y el efecto se reciben del consumidor autorizado.
 * No interpolar HTML, credenciales, datos de tarjeta, documentos ni identificadores sensibles. */
export function datosConfirmacionInstitucional(
  accion: AccionConfirmacion,
  entidadVisible: string,
  consecuencia: string
): AppAlertData {
  const e = entidadVisible.trim();
  const c = consecuencia.trim();
  const a = ETIQUETAS[accion];
  if (!e || !c || !a) throw new Error('La confirmación requiere acción, entidad y consecuencia.');
  return {
    titulo: a.titulo, mensaje: e, detalle: c,
    tipo: a.riesgo ?? 'confirm',
    confirmarTexto: a.aceptar, cancelarTexto: a.rechazar
  };
}
