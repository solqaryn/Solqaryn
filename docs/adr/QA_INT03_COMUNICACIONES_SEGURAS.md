# QA INT-03: frontera comercial, privacidad y resultado de transporte

## Impacto y riesgo
- Servicio de factura y controlador conservan la autorización de factura, permisos y alcance vigente. El cliente no puede fabricar un resultado de correo ni registrar entrega de WhatsApp manual; se descarta texto arbitrario del cliente. La confirmación de destinatario de la UI no equivale al consentimiento durable por empresa.
- SMTP comercial existente: el servidor puede aceptar DATA y fallar en QUIT. La aceptación no equivale a recepción final. Una respuesta SMTP explícita 4xx permite reintento; una desconexión sin respuesta durante envío es indeterminada y no se repite. HTTP 409 exige conciliación. No se registran excepciones brutas del proveedor en el camino de envío.
- Historial conserva filas históricas, enmascara correo al escribir y al consultar; estado previo Enviado se distingue como histórico sin verificar. El dato completo solo se usa en el transporte autorizado. El PDF original se genera en servidor, no lo aporta el cliente.
- Clave de memoria incluye empresa de entrada, sesión, factura, usuario, destinatario y clave de solicitud. No es idempotencia durable: el TTL y reinicio siguen siendo una brecha. No se promete exactamente una vez. Un estado incierto se conserva en la caché local de la misma clave y exige conciliación.
- No modificar base de datos, migraciones, permisos, frontend, transporte de recuperación AUTH04, servidores externos ni otros entornos. Revertir este changeset si falla un control; no desplegar hasta evidencia causal.
- Pruebas dirigidas: autorización/error de historial, escape de identidad, adjunto, mensajes repetidos, SMTP local con rechazo explícito, aceptación y fallo de QUIT, corte DATA sin respuesta. Capturador local no es entrega real.
- Pendientes de INT03: distinguir remitente comercial por empresa y credenciales de seguridad; contrato de consentimiento y plantillas, cola persistente con clave única por empresa/canal/operación, lease transaccional y estado incierto para conciliación; no reintentar a ciegas. Para canal externo, proveedor/identidad adecuados y destino sintético autorizado, no clientes reales. WhatsApp API oficial requiere habilitación. El punto no está certificado.

## Resultado esperado
Servidor acepta o rechaza; solo el proveedor acreditado permite confirmar recepción. El envío real requiere autorización y prueba independiente. No efectuar compra ni enviar dinero, datos o documentos a clientes reales.
