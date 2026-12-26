# QA GEO-03 — Telefonía internacional normalizada
Estado: candidato aislado, 25 de diciembre de 2026 (HN). No aplicar en la base activa ni desplegar hasta GEO-11.

## Contrato
- Una regla de numeración nacional por país y prefijo vigente; varios países pueden compartir prefijo. Regla enlazada a país/prefijo y fuente verificada de GEO-01. Rango literal, longitud y troncal administrables. Las versiones se sellan e historizan; no editar o borrar reglas/rangos históricos. Activación explícita, revisión concurrente y auditoría. No importar datos reales ni inferir país de un texto.
- Entrada estructurada: reglaId, revision, valor. Acepta nacional con troncal permitido o internacional con + explícito; ASCII, hasta 15 dígitos E.164; rechaza ambigüedad, duplicidad de prefijo y reglas inactivas. Cero significativo se conserva. Validación de formato no demuestra titularidad del contacto.
- Valores antiguos se preservan sin inferencia. Nueva escritura o borrado requiere entrada explícita; no alterar históricos de ventas, compras, facturas, entrega ni cobros. Perfil personal independiente; teléfono raíz de empresa privado por defecto, publicación explícita. El checkout valida contacto nuevo antes del registro, conserva idempotencia/recibos históricos, no altera titularidad del cliente.
- Backend es autoridad; UI permite seleccionar país/prefijo y previsualizar E.164. Rutas de plataforma con RBAC y catálogo mínimo de reglas vigentes, sin datos privados. WhatsApp enlaza únicamente número internacional explícito; no envía mensajes ni activa proveedor. El registro de auditoría enmascara teléfono.
- Dos tablas globales nuevas excluidas de respaldo empresarial; metadatos de contacto asociados al registro propietario. Número personal de identidad global omitido del respaldo empresarial. Verificación de esquema, claves, restricciones, disparadores y rollback de migración en base desechable. No se ejecuta DDL sobre QA activa.

## Validación
Pruebas del normalizador, reglas compartidas y versiones, migración MySQL desde GEO-02, permisos y privacidad; consumidores y checkout, compra/venta y respaldo. Pruebas frontend, Chromium 16 anchos, compilación y regresiones causales. Los resultados se concilian en acta una vez verdes; GEO-11 integra, respalda, aplica y verifica el bloque internacional completo.
