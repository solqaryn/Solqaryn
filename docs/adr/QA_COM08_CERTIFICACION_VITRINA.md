# QA COM-08 — Decisión técnica y cierre de vitrina integral

Fecha: 2026-12-28 HN. Estado: adoptada para certificación QA, sin modificación del producto.

**MAPA_ARQUITECTURA: SIN_CAMBIO**. Backend ERP/servicio público, frontend publicado, gateway, MySQL privado y R2 conservan los mismos contratos y revisiones acreditados por COM-07. No se añade tabla, migración, IAM, proveedor, DNS, puerto ni ruta de producto. Autoridad ERP de precios, descuentos, stock y ranking no se replica en la vitrina.

Separación de imágenes: el repositorio proyecta galería general únicamente cuando ProductoVarianteId es nulo y galería de variante por identificador específico; la interfaz toma las imágenes de la variante seleccionada y las generales. Test y DOM verifican ambas sin duplicación ni cruce de empresa. El reintento está limitado a HTTP 503 en resolver/cotización sin efectos comerciales y al único control visible de recuperación, no ante 401/403/404 ni contratos inválidos. No se oculta disponibilidad intermitente; validar capacidad/readiness y smoke de corte final VPS como tarea operativa independiente.

Se preservan la evidencia aislada y todas las corridas M/N/O, y se concilia O (proyecciones, cotización API, RBAC y carruseles A) con P (carruseles B, bytes A/B, carritos y revalidación, expiración/restauración). El gate verifica artefactos y datos reales; los fixtures se revocaron y archivaron con auditoría preservada. Revert de verificadores/documentación no cambia producto ni datos. Ver [acta COM-08](../evidencias/QA_COM_08_ACTA_CIERRE_2026-12-28.md).
