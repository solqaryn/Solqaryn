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

## Certificación técnica MySQL y preflight — 29 de noviembre de 2026

CERTIFICADAS las etapas técnicas 4 y 5. SHA 34c778a85b39bd884b5c202f0dbb5b3bf0cab2a3, rama qa. Runs 46258127485, 46258127555, 46258127450 y 46258127605: completed/success, siete jobs aprobados. Job 141331360525: Scope Lock aprobado; una prueba integral ejecutada y aprobada, marcador `QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_MYSQL=PASS total=244.25 payments=2 balance=0 existencias=6 isolation=PASS`. Controlador checkout y servicios reales sobre MySQL descartable, no HTTP desplegado. Job 141331360625: `QA_INTEGRAL_DEPLOYED_READONLY_PREFLIGHT=PASS`, propietario público EmpresaId=1, cero pedidos/ventas/facturas/pagos al momento de la lectura y moneda coincidente. Job 141331360421: `QA_FACTURA_PAGO_SCHEMA=PASS`, `QA_CHECKOUT_SCHEMA=PASS`, `QA_DATABASE_WRITES=0`, historial 116. No hay cambios en fuentes ejecutables respecto a la certificación precedente.

Etapa 6: preflight acreditado, pendiente autorización específica para retener documentos sintéticos en la empresa pública 1, o identificación de un entorno público QA de ensayo aislado ya autorizado. Cero documentos no demuestra que la empresa sea descartable. No se cambia identidad pública, no se escribe en la empresa 1 ni se emiten cargos externos sin esa decisión. Etapa 7 pendiente de prueba desplegada. No se reabren otros puntos.

## Autorización y ensayo desplegado — 29 de noviembre de 2026

El propietario indicó continuar y certificar expresamente la etapa bloqueada por autorización de documentos sintéticos. Se interpreta esa instrucción en el alcance concreto previamente solicitado: empresa pública ID 1 de QA, una operación sintética con retención de documentos y auditoría, sin cargos externos. No se amplía a otras empresas reales, otros ambientes o identidad pública. Se exige revalidación de empresa, moneda, V6/V7, historial y ausencia de pedidos/ventas/facturas/pagos, sin modificar configuración existente; fail-closed si cambia la línea base. Se conserva el código certificado (Render personal LIVE 85752167993bdaca54b9c0d40dbcd56ca0eeab5a; Vercel personal READY f8d135412c7aee6297ce58423f332a4e8bc13be8, equivalencia comprobada).

Ensayo único anclado al padre exacto f8d135412c7aee6297ce58423f332a4e8bc13be8, sin repetición automática. Cotización y pedido mediante API pública desplegada, ERP autenticado y reserva real, conversión mediante navegador, cobro parcial real con pérdida de respuesta y recuperación en navegador, cobro final concurrente y replay. Comprobación del mismo pedido/venta/factura, snapshot fiscal, consumo único de reserva, dos pagos, saldo cero, auditoría, aislamiento A/B y lectura física en Aiven. Sólo roles temporales no administradores con permisos necesarios, empresa B sintética y catálogos nuevos identificados. Revocación de accesos y desactivación de catálogos sintéticos de la empresa 1 y de B; no borrar documentos, movimientos ni auditoría. Si falla tras escrituras, revisar los IDs retenidos y no repetir automáticamente. Cierre sujeto a marcador QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS y revalidación de despliegues. No se modifica aplicación, migraciones, infraestructura, Skills ni automatizaciones.
