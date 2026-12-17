# QA-UI-04 — Matriz de textos de SOLQARYN en QA

**Estado: en revisión.** Rama `qa`, inicio 17 de diciembre de 2026 (Honduras). La base de alcance son las 150 rutas únicas de la [matriz de QA-UI-02](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). No se reabre QA-UI-01 ni QA-UI-02. La existencia de una ruta en esa matriz no acredita calidad lingüística.

| Área | Evidencia que se exige | Inicio |
| --- | --- | --- |
| UTF-8, tildes, ñ y caracteres especiales | Decodificación estricta y detección de cadenas dañadas; comprobar ejemplos reales en navegador | Línea base en ejecución |
| Redacción contextual, traducciones, acciones y terminología | Revisar texto visible por ruta en español QA; conservar identificadores y términos operativos válidos | Pendiente |
| Mensajes dinámicos, éxito, error, advertencia y validación | Verificar condiciones, mensajes y datos con escenarios permitidos; no guardar ni llamar integraciones para medir texto | Pendiente |
| Cobertura de las 150 rutas | Conciliar ruta, estado, fuente y evidencia; distinguir estado no aplicable, simulación y comportamiento real | 150 identificadas; ninguna se acredita por este inventario |

La corrida inicial lee código versionado, no datos de clientes, y reporta sólo ubicaciones por revisar. Un candidato no es un defecto confirmado. La codificación tampoco acredita redacción, traducciones, terminología ni mensajes de ejecución. Primer bloque de navegador: acceso y navegación, Compras/Ventas y documentos contables, por orden de evidencia disponible; luego ampliación por grupos sin repetir controles sin cambios.

## Evidencia anterior que se conserva

- [Productos: carga, error y recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/50103076357/job/154479566394) y [Cargas masivas: estado vacío](https://github.com/solqaryn/Solqaryn/actions/runs/50104993259/job/154486377033) confirmaron mensajes y acciones concretas en un alcance dirigido de QA-UI-02; éxito/advertencia se midieron allí sólo como estilos, no como flujos de mensajes.
- [Edición de nota de crédito de proveedor](https://github.com/solqaryn/Solqaryn/actions/runs/50085430777/job/154417102172) y [Edición de devolución](https://github.com/solqaryn/Solqaryn/actions/runs/50082984230/job/154408458199) ejercitaron encabezados, campos y datos ficticios. Conservar esos casos sin extrapolarlos a traducciones ni a toda la familia de estados.
