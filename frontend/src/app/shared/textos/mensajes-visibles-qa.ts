// Redacción de mensajes ya recibidos. No altera códigos, permisos ni respuestas HTTP.
const mensajes = {
  configuracion: new Map<string, string>([
    ["No se pudo guardar la configuración tenant.", "No se pudo guardar la configuración de la empresa."],
    ["No se pudo guardar el logo tenant.", "No se pudo guardar el logo de la empresa."],
    ["No se pudo restaurar el logo tenant.", "No se pudo restaurar el logo de la empresa."],
    ["No se pudo guardar la plantilla tenant.", "No se pudo guardar la plantilla de la empresa."],
    ["No se pudo desactivar la plantilla tenant.", "No se pudo desactivar la plantilla de la empresa."],
    ["No se pudo inicializar la configuración tenant.", "No se pudo preparar la configuración de la empresa."],
  ]),
  tienda: new Map<string, string>([
    ["El checkout requiere cliente y tarifa vigentes.", "Para completar la compra, verifica los datos del cliente y selecciona una tarifa de envío vigente."],
    ["Las bases fiscales del checkout no coinciden.", "Los importes de la compra no coinciden con el cálculo de impuestos. Actualiza el carrito antes de continuar."],
  ]),
  variantes: new Map<string, string>([
    ["La imagen seleccionada no pertenece al contexto tenant verificado.", "La imagen seleccionada no pertenece a la empresa activa."],
    ["No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Ajusta primero su stock a cero.", "No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Primero ajusta sus existencias a cero."],
    ["La variante técnica requiere stock/umbral no negativos, costo no negativo y precio mayor que cero.", "En la variante técnica, las existencias, el umbral y el costo no pueden ser negativos. El precio debe ser mayor que cero."],
  ]),
  sucursales: new Map<string, string>([
    ["La empresa solicitada no coincide con el tenant autorizado para esta operación.", "La empresa solicitada no coincide con la empresa autorizada para esta operación."],
    ["No existe un tenant autorizado válido para esta operación.", "No tienes una empresa autorizada para esta operación."],
  ]),
  suscripciones: new Map<string, string>([
    ["SAAS_IDEMPOTENCY_KEY_CONFLICTIVA: el tenant ya posee una suscripción vigente para el instante solicitado.", "La empresa ya tiene una suscripción vigente para la fecha solicitada."],
    ["SAAS_SUSCRIPCION_NO_ENCONTRADA: el tenant no posee una suscripción vigente.", "La empresa no tiene una suscripción vigente."],
    ["SAAS_TENANT_NO_AUTORIZADO: tenant inválido.", "No se pudo verificar la empresa solicitada."],
    ["SAAS_TENANT_NO_AUTORIZADO: el usuario no posee membresía activa en el tenant solicitado.", "No tienes una membresía activa en la empresa solicitada."],
  ]),
  trazabilidad: new Map<string, string>([
    ["No puede habilitarse una dimensión nueva de trazabilidad sobre una variante con stock existente. Registre primero una adopción/apertura trazable explícita.", "No puedes habilitar otro control de trazabilidad mientras la variante tenga existencias. Primero registra la apertura trazable."],
  ]),
  facturacionPedido: new Map<string, string>([
    ["El snapshot de impuestos de la factura no concilia con su total.", "El desglose de impuestos de la factura no coincide con su total. Revisa el pedido antes de facturarlo."],
    ["El checkout histórico no contiene desglose fiscal. Requiere revisión comercial antes de facturar.", "El pedido original no tiene desglose de impuestos. Revisa el pedido antes de facturarlo."],
  ]),
};

export function mensajeVisible(area: keyof typeof mensajes, mensaje: string): string {
  return mensajes[area].get(mensaje) ?? mensaje;
}
