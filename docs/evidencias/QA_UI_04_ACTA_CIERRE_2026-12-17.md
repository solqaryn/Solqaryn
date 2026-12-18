# QA-UI-04 · Acta de cierre en QA

**Cerrado en el alcance documentado.** 17 de diciembre de 2026, Honduras. Rama `qa`; frontend servido `1c1c716946243b4447c08c8f8c69f0b272353682`; revisión de evidencia `4654bb0ba50e5030acf2dd51e37ee0f1a90aeb66`. Sin publicación a producción.

## Alcance y evidencia

| Control | Evidencia y resultado |
| --- | --- |
| Codificación y textos de la interfaz | [Línea base](https://github.com/solqaryn/Solqaryn/actions/runs/50108686292/job/154499483754): 987 archivos; sin UTF-8 inválido ni corrupción detectada por el detector. |
| Rutas | [Conciliación por ruta](./QA_UI_04_CONCILIACION_150_RUTAS_2026-12-17.md): 149 pantallas con 298 comprobaciones dirigidas a 390/1280 px y una redirección. No representa todos los estados posibles. |
| Terminología | [Glosario](./QA_UI_04_GLOSARIO_2026-12-17.md): 210 señales clasificadas; las 39 del último corte se concilian como 22 con corrección de presentación y 17 sin cambio dentro del alcance revisado. |
| Gates | [CI exacto](https://github.com/solqaryn/Solqaryn/actions/runs/50202247726): frontend, backend, higiene, smoke, cuatro barridos y cierre obligatorio; [prevalidación exacta](https://github.com/solqaryn/Solqaryn/actions/runs/50209415390/job/154849931767); [despliegue del frontend en el proyecto personal de QA](https://vercel.com/solqaryn-platform/solqaryn_qa/4JqKGFB1JgUTSckXuArcFsDLCtUZ). |
| Browser final | [6/6 casos](https://github.com/solqaryn/Solqaryn/actions/runs/50210590793/job/154853825583) a 390/1280 px, con respuestas GET sintéticas: Configuración de empresa y Plantillas, denegación de Suscripciones y estado neutro sin suscripción. Identidades verificadas al inicio/final; cero escrituras de negocio. |
| Pruebas aisladas | [21/21 del diccionario](https://github.com/solqaryn/Solqaryn/actions/runs/50210590793/job/154853825583); [formulario general de Productos](https://github.com/solqaryn/Solqaryn/actions/runs/50202247726/job/154833751066): incluye los dos rechazos semánticos y el aviso de autorización. Las pruebas de diccionario acreditan traducción exacta y conservación de mensajes no catalogados, no activación de cada ruta o flujo de mutación. |

Se conservan las comprobaciones anteriores de la matriz, incluidos los 4 casos de Recepciones, los 8 casos de Correo y Productos de la corrida parcial y los 2 de Antigüedad del reintento. No se reejecutaron ni se suman como rutas nuevas.

## Límites

Hoja de alcance editorial de QA, no auditoría exhaustiva de todos los mensajes dinámicos, datos históricos o idiomas. No se guardó configuración, no se emitieron facturas, no se enviaron correos, no se activaron suscripciones y no se hicieron cobros, cambios de existencias ni modificación de registros de Auditoría para esta verificación. Los casos de escritura o integraciones se mantuvieron aislados o fuera del alcance. QA-UI-01 y QA-UI-02 permanecen independientes.
