/** Presentacion del fallo de lectura; nunca concede acceso ni refleja el cuerpo remoto. */
export function feedbackDirectorio(status: number | null): { sinPermiso: boolean; mensaje: string } {
  if (status === 401 || status === 403) {
    return { sinPermiso: true, mensaje: 'No tienes permiso de plataforma vigente. No se muestran datos de empresas.' };
  }
  if (status === 404) {
    return { sinPermiso: false, mensaje: 'El directorio no está disponible en este momento. Reintenta la consulta.' };
  }
  if (status === 429) {
    return { sinPermiso: false, mensaje: 'Se alcanzó el límite de consultas. Espera un momento antes de reintentar.' };
  }
  if (status !== null && status >= 500 && status <= 599) {
    return { sinPermiso: false, mensaje: 'El servicio del directorio no está disponible temporalmente. Reintenta más tarde.' };
  }
  return { sinPermiso: false, mensaje: 'No se pudo consultar el directorio global. No se mostrará información de empresas sin autorización verificada.' };
}
