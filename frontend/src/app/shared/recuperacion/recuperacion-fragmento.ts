// Contrato exacto de RecuperacionEnlaceSeguro.Crear. No acceder a cookies,
// storage, query, headers, logs ni enviar peticiones desde este helper.
export interface EnlaceRecuperacion {
  referencia: string;
  comprobante: string;
}
export function interpretarFragmentoRecuperacion(hash: string): EnlaceRecuperacion | null {
  const m = /^#recuperar=([a-f0-9]{32})&prueba=([a-f0-9]{64})$/.exec(hash);
  if (!m || m[1] === '0'.repeat(32)) return null;
  const id = m[1];
  return {
    referencia: id.slice(0, 8) + '-' + id.slice(8, 12) + '-' +
      id.slice(12, 16) + '-' + id.slice(16, 20) + '-' + id.slice(20),
    comprobante: m[2]
  };
}
// El llamador debe ejecutar esto al iniciar el contexto de autenticación,
// antes de analytics, navegación, recursos externos o inicialización de sesión.
// Elimina también un fragmento de recuperación malformado; no devuelve secreto
// si no se pudo retirar de la barra de direcciones.
export function tomarFragmentoRecuperacion(location: Pick<Location,'hash'|'pathname'|'search'>,
    history: Pick<History,'replaceState'|'state'>): EnlaceRecuperacion | null {
  const hash = location.hash;
  if (!hash.startsWith('#recuperar') && !hash.startsWith('#prueba')) return null;
  try {
    history.replaceState(history.state, '', location.pathname + location.search);
  } catch {
    return null;
  }
  return interpretarFragmentoRecuperacion(hash);
}
