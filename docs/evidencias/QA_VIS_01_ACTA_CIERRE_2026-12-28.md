# ACTA DE CERTIFICACIÓN QA — VIS-01

Fecha: 28 diciembre 2026, 00:08 HN. Alcance: diseño de editor unificado de identidad visual. Estado: **certificado en QA Render/Vercel**, sujeto al alcance de esta fila; no equivale a certificación de VIS-02 a VIS-07.

## Resultado

- Presentación unificada en configuración de plataforma y empresa, contexto visible, pestaña del ámbito ajeno deshabilitada, permiso de lectura/edición, cinco grupos y 15 campos existentes por tema.
- Selección de paleta en borrador, vista previa local ERP y web pública en escritorio/móvil, estado sin guardar y descarte confirmado. Sin mutaciones de vista previa. Reutiliza APIs y autorizaciones vigentes; se mantiene separación de datos e identidad.
- Pruebas iniciales: 28/28 unitarias, lint y build aprobados. Recuperación de Chromium aislado con 4 roles × 16 resoluciones (64 controles). Se corrigió la etiqueta de un campo de recordatorios financieros sin alterar el contrato operativo ni sus valores.
- Optimización de paquete inicial: **649,45 kB** con límite 650 kB intacto; 3/3 unitarias dirigidas y 4/4 recorridos Chromium × 16 resoluciones sin desbordamiento ni escrituras. [Evidencia 52233087719](https://github.com/solqaryn/Solqaryn/actions/runs/52233087719). [Equivalencia exacta 52233870210](https://github.com/solqaryn/Solqaryn/actions/runs/52233870210).

## Verificación viva

- Vercel administrativo QA, despliegue `dpl_CbJLKNwJKmzKwMxtzChUuwvQzz2E`, frontend `cbd109c91135133a007b026d2416a3a492c59924`; Render API `e64f7073f998acf30e5835622384b8b172b2631e`. Revisión exacta y readiness antes y después de los recorridos.
- Plataforma: [52235115484](https://github.com/solqaryn/Solqaryn/actions/runs/52235115484), job 161531554167, artefacto 18025262746: ámbito, paleta, cambio visual, vista web/móvil, descarte, 360/375/1280 px, cero escrituras. Corrida global roja sólo por el caso empresa.
- Empresa: [52235643155, intento 2](https://github.com/solqaryn/Solqaryn/actions/runs/52235643155/attempts/2), job 161535312312, artefacto 18026216348: mismos controles y tenant sintético 202. El primer intento redirigió correctamente por no tener contratado el módulo Configuración; se recuperó únicamente ese caso con asignación temporal de un plan existente a esa empresa de prueba. No se desbloqueó ningún permiso fuera del plan ni se modificó el catálogo.
- Cierre de recursos verificado en la base activa: plan de suscripción sintética restituido (4), las dos identidades, las dos relaciones y roles inactivos, sesiones de revisión revocadas y ambos temporizadores detenidos: `QA_VIS01_PLAN_RESTORED 202:4`, `QA_VIS01_CLEANUP_PASS actors=2 roles=2`, `QA_VIS01_TIMERS_STOPPED`. Se eliminó el secreto cifrado temporal en GitHub QA y se comprobó su ausencia tras recargar. Sin contraseñas en evidencia ni datos reales.
- Producción, Main, DEV, DNS, R2, MySQL operativo, Backend Render y portal público no se redesplegaron ni alteraron en su configuración de servicio. Los cambios sintéticos se revocaron; no hubo compras ni mensajes externos.

## Cierre y continuidad

VIS-01 cumple su alcance. No se declara todavía certificación del catálogo avanzado de paletas, contrastes, herencia, persistencia y consolidación final de VIS-02 a VIS-07. Matriz única: pasa de 34 a 35 de 83 certificados, manteniendo los tres diferidos autorizados. Siguiente VIS-02.
