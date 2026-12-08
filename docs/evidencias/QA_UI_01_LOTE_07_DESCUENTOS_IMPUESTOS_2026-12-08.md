# QA-UI-01 — Lote 07: descuentos e impuestos

## 2026-12-08 — QA-UI-01: inicio lote 07, descuentos e impuestos

- Base QA: `5423e6503c4a46f2d1b25571df346634f89bd7b3` (lote 06 certificado, 22/150, 128 pendientes; 22/54 prioritarias).
- Corregidos ambos formularios: rechazo integral de identificadores inválidos, alcance global exclusivamente explícito, comprobación de identidad y alcance en carga, reintento de lectura, validaciones de formulario y de permiso/estado durante confirmación y respuesta de guardado. Sin cambios backend ni reglas fiscales.
- Regresión unitaria dirigida integrada en QA CI. Compilación, ejecución de pruebas y validación funcional LIVE pendientes de resultados; no se certifican nuevas rutas en este cambio.
- No se modifica el estado de las demás rutas ni se autorizan escrituras LIVE.

## Pendientes de cierre

Validar formularios, operaciones de listado y permisos en entorno descartable; equivalencia LIVE autenticada sin escrituras, escenarios de datos y anchos responsive. Las dos rutas continúan sin certificación integral.
