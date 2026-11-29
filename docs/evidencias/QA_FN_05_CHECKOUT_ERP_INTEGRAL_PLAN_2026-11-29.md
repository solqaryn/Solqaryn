# QA-FN-05 — Recorrido integral checkout, pedido, factura y cobro ERP

Estado: EN VALIDACION. Alcance manual exclusivo rama qa; autorización del propietario del 29 de noviembre de 2026. No se reabre ningún punto previamente certificado.

## Análisis y diseño

Los certificados de checkout, fiscal, punto 10 y punto 12 tienen evidencia funcional individual; la conversión real del punto 10 usó una cotización y los cobros del punto 12 usaron ventas directas. No prueban que un mismo pedido público llegue a una factura pagada. La ruta pública obtiene el tenant de la configuración de tienda; no admite seleccionar una empresa sintética por un encabezado arbitrario. Se conserva esa frontera.

Caso de aceptación: dos unidades a HNL 100, descuento 10%, impuesto adicional HNL 27, incluido HNL 18.18, envío HNL 37.25, total HNL 244.25. Crear un pedido mediante controlador checkout y conservar el snapshot, confirmar y reservar dos unidades, facturar por el servicio real, cobrar HNL 100 y HNL 144.25 en la misma factura. Verificar replay de pedido, factura y pago, conflicto, aislamiento B, consumo único de reserva, stock final 6, ledger pagado, auditoría, sin pasarela externa.

## Ejecución por etapas

1. Integración técnica sobre MySQL descartable de CI, servicios/repositorios reales, controlador checkout real. El contexto autorizado de HTTP/actor se inyecta en el test; no es E2E de navegador ni prueba de middleware desplegado. Storage externo no se utiliza.
2. Preflight desplegado de solo lectura, identidad Aiven QA, V7, readiness, proxy y propiedad pública. Sin crear datos ni cambiar configuraciones. Verificar metadata de Render/Vercel personal separadamente.
3. Diseñar/ejecutar prueba desplegada sobre un tenant de pruebas explícitamente autorizado para retener documentos contables sintéticos. No cambiar el tenant público global ni dejar facturas de ensayo en una empresa comercial no autorizada. No borrar ventas, pagos, movimientos o auditorías para simular limpieza. Si no se acredita aislamiento, detener la etapa de escrituras, preservar el resultado técnico y solicitar decisión específica del propietario.
4. Cierre solo tras evidencia integral desplegada, readback SQL independiente, permisos, revocación y equivalencia causal; no por el verde de CI técnico.

## Impacto

Sólo test de integración, workflow QA y documentación. No cambian DTOs, rutas, arquitectura, seguridad, dependencias, DDL, configuraciones ni código ejecutable de aplicación; rollback por revert ordinario de los archivos nuevos y bitácora. No tocar DEV/MAIN, Skills o automatizaciones. No se ejecuta ninguna migración sobre Aiven QA. No se confirma certificación antes de evidencia.

## Corrección de higiene y Scope Lock — 29 de noviembre de 2026

Ejecución 46257850827 (jobs 141330489240 y 141330489365), ejecución 46257850744 (job 141330489203) y ejecución 46257850754 (job 141330488986): el gate de identidad rechazó el mensaje de salida de la prueba nueva, línea 344, por terminología retirada. Se sustituye exclusivamente esa palabra por `existencias`. No se altera el gate, las aserciones, el escenario, el código de aplicación, las migraciones, las reglas de seguridad ni los workflows. La certificación viva 46257850755 terminó correctamente; no constituye evidencia de la nueva prueba integral. Se valida de nuevo el HEAD correctivo por CI. La integración y el preflight originales no alcanzaron sus pasos funcionales; su resultado permanece pendiente. Reversión ordinaria del changeset si procede, sin reescribir historial.
