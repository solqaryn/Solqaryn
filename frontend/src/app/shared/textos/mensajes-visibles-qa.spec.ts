import { describe, expect, it } from 'vitest';
import { mensajeVisible, mensajePublico } from './mensajes-visibles-qa';

describe('Redacción de mensajes visibles de QA', () => {
  it('configuracion: aviso 1', () => {
    expect(mensajeVisible('configuracion', "No se pudo guardar la configuración tenant.")).toBe("No se pudo guardar la configuración de la empresa.");
  });
  it('configuracion: aviso 2', () => {
    expect(mensajeVisible('configuracion', "No se pudo guardar el logo tenant.")).toBe("No se pudo guardar el logo de la empresa.");
  });
  it('configuracion: aviso 3', () => {
    expect(mensajeVisible('configuracion', "No se pudo restaurar el logo tenant.")).toBe("No se pudo restaurar el logo de la empresa.");
  });
  it('configuracion: aviso 4', () => {
    expect(mensajeVisible('configuracion', "No se pudo guardar la plantilla tenant.")).toBe("No se pudo guardar la plantilla de la empresa.");
  });
  it('configuracion: aviso 5', () => {
    expect(mensajeVisible('configuracion', "No se pudo desactivar la plantilla tenant.")).toBe("No se pudo desactivar la plantilla de la empresa.");
  });
  it('configuracion: aviso 6', () => {
    expect(mensajeVisible('configuracion', "No se pudo inicializar la configuración tenant.")).toBe("No se pudo preparar la configuración de la empresa.");
  });
  it('tienda: aviso 1', () => {
    expect(mensajeVisible('tienda', "El checkout requiere cliente y tarifa vigentes.")).toBe("Para completar la compra, verifica los datos del cliente y selecciona una tarifa de envío vigente.");
  });
  it('tienda: aviso 2', () => {
    expect(mensajeVisible('tienda', "Las bases fiscales del checkout no coinciden.")).toBe("Los importes de la compra no coinciden con el cálculo de impuestos. Actualiza el carrito antes de continuar.");
  });
  it('variantes: aviso 1', () => {
    expect(mensajeVisible('variantes', "La imagen seleccionada no pertenece al contexto tenant verificado.")).toBe("La imagen seleccionada no pertenece a la empresa activa.");
  });
  it('variantes: aviso 2', () => {
    expect(mensajeVisible('variantes', "No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Ajusta primero su stock a cero.")).toBe("No puedes convertir el producto a variantes comerciales mientras la variante técnica tenga existencias. Primero ajusta sus existencias a cero.");
  });
  it('variantes: aviso 3', () => {
    expect(mensajeVisible('variantes', "La variante técnica requiere stock/umbral no negativos, costo no negativo y precio mayor que cero.")).toBe("En la variante técnica, las existencias, el umbral y el costo no pueden ser negativos. El precio debe ser mayor que cero.");
  });
  it('sucursales: aviso 1', () => {
    expect(mensajeVisible('sucursales', "La empresa solicitada no coincide con el tenant autorizado para esta operación.")).toBe("La empresa solicitada no coincide con la empresa autorizada para esta operación.");
  });
  it('sucursales: aviso 2', () => {
    expect(mensajeVisible('sucursales', "No existe un tenant autorizado válido para esta operación.")).toBe("No tienes una empresa autorizada para esta operación.");
  });
  it('suscripciones: aviso 1', () => {
    expect(mensajeVisible('suscripciones', "SAAS_IDEMPOTENCY_KEY_CONFLICTIVA: el tenant ya posee una suscripción vigente para el instante solicitado.")).toBe("La empresa ya tiene una suscripción vigente para la fecha solicitada.");
  });
  it('suscripciones: aviso 2', () => {
    expect(mensajeVisible('suscripciones', "SAAS_SUSCRIPCION_NO_ENCONTRADA: el tenant no posee una suscripción vigente.")).toBe("La empresa no tiene una suscripción vigente.");
  });
  it('suscripciones: aviso 3', () => {
    expect(mensajeVisible('suscripciones', "SAAS_TENANT_NO_AUTORIZADO: tenant inválido.")).toBe("No se pudo verificar la empresa solicitada.");
  });
  it('suscripciones: aviso 4', () => {
    expect(mensajeVisible('suscripciones', "SAAS_TENANT_NO_AUTORIZADO: el usuario no posee membresía activa en el tenant solicitado.")).toBe("No tienes una membresía activa en la empresa solicitada.");
  });
  it('trazabilidad: aviso 1', () => {
    expect(mensajeVisible('trazabilidad', "No puede habilitarse una dimensión nueva de trazabilidad sobre una variante con stock existente. Registre primero una adopción/apertura trazable explícita.")).toBe("No puedes habilitar otro control de trazabilidad mientras la variante tenga existencias. Primero registra la apertura trazable.");
  });
  it('facturacionPedido: aviso 1', () => {
    expect(mensajeVisible('facturacionPedido', "El checkout histórico no contiene desglose fiscal. Requiere revisión comercial antes de facturar.")).toBe("El pedido original no tiene desglose de impuestos. Revisa el pedido antes de facturarlo.");
  });
  it('facturacionPedido: desglose fiscal', () => {
    expect(mensajeVisible('facturacionPedido', "El snapshot de impuestos de la factura no concilia con su total.")).toBe("El desglose de impuestos de la factura no coincide con su total. Revisa el pedido antes de facturarlo.");
  });
  it('mantiene los mensajes desconocidos y no cruza áreas', () => {
    expect(mensajeVisible('configuracion', 'No fue posible obtener los datos.')).toBe('No fue posible obtener los datos.');
    expect(mensajeVisible('tienda', 'La imagen seleccionada no pertenece al contexto tenant verificado.')).toBe('La imagen seleccionada no pertenece al contexto tenant verificado.');
  });
});

describe('AUD04 presentación pública y respuestas incompletas', () => {
  const fallback = 'No pudimos completar la acción.';
  it.each([
    ['No se pudo verificar la empresa de la tienda.', 'No se pudo verificar la empresa solicitada.'],
    ['No se pudo verificar la empresa de la empresa.', 'No se pudo verificar la empresa solicitada.'],
    ['Categoria no encontrada.', 'Categoría no encontrada.'],
    ['El checkout requiere cliente y tarifa vigentes.', 'Para completar la compra, verifica los datos del cliente y selecciona una tarifa de envío vigente.'],
    ['El importe de la cotización cambió. Revisa tu selección.', 'El importe de la cotización cambió. Revisa tu selección.'],
  ])('traduce de forma exacta %s', (original, esperado) => {
    expect(mensajePublico({status:403,error:{message:original}},fallback)).toBe(esperado);
  });
  it.each([
    {status:503,message:'Http failure response for https://example.invalid/servicio-publico/cuenta: 503'},
    {status:500,error:{message:'Error interno con información técnica'}},
    {status:0,message:'Unknown Error'},
    {status:403,error:{message:12},message:'Http failure response for https://example.invalid'},
    {status:400,error:{message:'Operación checkout no reconocida'}},
    {status:403,error:{message:'La tienda solicitada no tiene un contexto tenant'}},
    {status:400,error:{message:'Trace https://example.invalid/api/usuarios'}},
    null,
  ])('evita detalles técnicos y textos de ruta', error => {
    expect(mensajePublico(error,fallback)).toBe(fallback);
  });
  it('conserva mensajes locales de negocio y no normaliza datos', () => {
    expect(mensajePublico(new Error('Fallo de catálogo'), fallback)).toBe('Fallo de catálogo');
    expect(mensajePublico(new Error('Tu carrito conserva todos los productos. Puedes incluir hasta 50 líneas por pedido; revisa el carrito antes de continuar.'), fallback)).toContain('50 líneas');
    expect(mensajeVisible('configuracion','Categoria no encontrada.')).toBe('Categoria no encontrada.');
  });
});
