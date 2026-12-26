# QA GEO-08 — Localización regional y calendario civil

## Decisión y límite de alcance
- País de localización, idioma y zona IANA explícitos vinculados a los catálogos GEO-01; relaciones físicas compuestas. Sin duplicar catálogo ni deducir domicilio, moneda o zona por otro campo.
- Global y empresa mantienen su configuración propia; usuario global y membresía individual guardan preferencias distintas, sólo en sesión propia autorizada. No se modifica zona comercial por preferencia ni se exponen preferencias en tienda.
- Formato regional de números, importes, fechas e instantes; preservación del código y precisión documentados. Sin convertir monedas ni reescribir hechos históricos. Para referencias no normalizadas se conserva la zona explícita válida y se usa representación neutral cuando falta locale.
- Día civil de negocio convertido a intervalo UTC semiabierto con IANA (23/25h DST). Instantes, JWT, caducidades técnicas y auditoría permanecen UTC. CSV/máquina permanece invariante.
- Migración 20261226080500_QaLocalizacionRegional: cuatro propietarios existentes, FKs, CHECK e integridad física; rollback bloquea referencias pobladas para no perder configuración. Manifest de respaldo y adopción canónica actualizados.
- QA aislado: prueba A/B, actualización autorizada, FK negativa, preferencia global/empresa, rechazo de revisión, DST, frontend y navegador en 16 anchos; regresión proporcional backend, caja, checkout, facturación y coste. No escribir a base activa, no despliegue hasta compuerta GEO-11. No se registra certificación antes de evidencia exacta.

## Cierre técnico aislado
- Acta: [QA GEO-08](../evidencias/QA_GEO_08_ACTA_CIERRE_2026-12-26.md). Cierre causal 51922948453 y auditoría 51922948070, ambos SUCCESS. Sin aplicar DDL en QA activa.
