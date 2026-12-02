# QA-UI-01 — Evidencia general y cierre administrativo dirigido

## Evidencia general certificada

SHA causal: 4de60d75ebd031f1f03fe0d3f9624c8f22be6308. [Run 46963857170](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170) SUCCESS, intento 1.
- [Plan 143762514147](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762514147): Scope Lock, self-test y planificación PASS.
- [Backend 143762677406](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677406): 2691/2691, 0 fallos, 0 omitidas.
- [Frontend 143762677477](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677477): compilación, regresiones dirigidas y 105/105 visuales.
- Barrido: [320–390](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677675), [412–480](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677465), [768–1440](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762676631), [1920–2560](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677545); 108/108 por grupo, 432/432.
- [Smoke 143762677099](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143762677099): disponibilidad y base de datos PASS; no equivale a identidad exacta del frontend servido.
- [Cierre 143773828891](https://github.com/solqaryn/Solqaryn/actions/runs/46963857170/job/143773828891): QA_REQUIRED_CLOSURE=PASS.

Se conserva el certificado local de compras y las evidencias aprobadas anteriores. El HEAD padre 03db9f09d26900cf167e561a3d7c7691c883256a contiene únicamente cinco archivos documentales distintos del SHA causal.

## Correcciones nuevas, pendientes de evidencia

| Componente | Defecto | Corrección y prueba |
| --- | --- | --- |
| Períodos contables | El formulario envía fechas sin zona explícita, contrario a NormalizeUtc; el cierre se ejecuta sin confirmación y el filtro final excluye parte del día | Límites UTC de día completo, preservación del borrador y validación de identidad, bloqueo simultáneo, confirmación, recarga tras cierre y filtros; persistencia con 21 períodos descartables y paginación |
| Auditoría | Faltan módulos/acciones vigentes, resultado Denegado y datos de correlación/error en móvil | Filtros completos, restablecimiento, último instante UTC y paridad de detalle, navegación real de dos páginas con eventos propios y aislamiento A/B |
| Reportes administrativos | Respuestas rechazadas pueden sustituir resultados válidos; se conservan datos obsoletos al fallar; descarga no valida tipo/contenido | Cancelación de consultas, eliminación de resultados obsoletos, validación de respuesta y archivo, filtros, estado y detalle accesible; 9 descargas auténticas en runner aislado y consumidor de centro de reportes |

Alcance frontend y pruebas. No cambios de backend, seguridad, IAM, DDL ni servicios desplegados. La prueba usa el fixture autorizado existente sin ampliar roles ni conectar una base servida. El modelo de períodos no declara EmpresaId; no se atribuye aislamiento empresarial sin reconciliar su contrato. Las rutas /auditoria y /periodos-contables pertenecen a la cohorte prioritaria; /centro-reportes/administrativos se prueba como consumidor compartido. No se adelanta otra orden ni se declara ninguna ruta integralmente certificada. Rollback mediante revert del changeset.
