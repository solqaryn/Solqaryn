# QA GEO-07 — direcciones y cobertura logística normalizadas
Candidato exclusivamente QA aislado. Sin DDL en base activa ni despliegue hasta cierre coordinado GEO-11.

- Empresa, configuración global, cliente, proveedor, sucursal y dirección de cuenta de cliente conservan su texto. Selección explícita independiente de país monetario, teléfono y documento; campos nullable, FKs compuestas, jerarquía activa y guardia de escritura específica del objeto. El dueño se determina por el servicio autorizado existente, no por el DTO geográfico.
- Referencias globales de lectura mínima, catálogo paginado dependiente, sin domicilios privados; fachada pública sólo GET explícitos con tienda publicada y verificada, y parámetros permitidos. No se expone identidad empresarial ni se autoriza escritura.
- Tarifas por país/división/localidad, zonas opcionales y modalidad; prioridad, tarifa cero y fallback general explícito. Legacy sólo coincide con solicitudes legacy, jamás con país distinto por nombre. Checkout revalida monto, tarifa, moneda y expiración, conserva fingerprint legacy omitiendo campos nulos y persiste snapshot geográfico resuelto, sin reescribir pedidos anteriores.
- Migración aditiva siete tablas existentes, índice y clave territorial compuesta, CHECK, FK y disparadores; el rollback se bloquea si hay referencias. Respaldo de empresa mantiene ámbito privado y excluye configuración global. No se infieren datos.
- Verificar regresión backend, contrato MySQL/EF, comercio/costeo, catálogo/roles, fachada, frontend/Chromium y 16 anchos; no declarar certificado antes de evidencia del SHA exacto.

## Certificación aislada
Candidato 40492caf444ef9fbba353760f4675469e0122236, cierre 51918348546 SUCCESS, controles anteriores conciliados y nueva prueba normalizada 1/1. [Acta de cierre](../evidencias/QA_GEO_07_ACTA_CIERRE_2026-12-26.md). Sin cambios al entorno activo.
