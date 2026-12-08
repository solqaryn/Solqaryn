# QA-UI-01 — Lote 08: roles

## 2026-12-08 Honduras — Lote 08: roles

Base documental `86b000861e35456a983a443163e6ba42cb55b283`, evidencia causal del lote 07 en `9aa022d037ca6c85f6d9601e30d614e48aedab0f` / run 48118620589 SUCCESS. Contador 24/150 (16 %), 126 pendientes. Se elige /roles por prioridad y protección RBAC; no se modifica su API, reglas de autorización ni esquema.

Correcciones: lectura y DTO válidos, permisos reactivos y contexto inicial, prevención de acciones concurrentes, prohibición visual y funcional de mutar roles de sistema (backend ya lo exige), preservación de usuarios asociados, confirmación de activación/desactivación/eliminación y copia, aviso de copia administradora, límites 80/300 según persistencia, identidad y recuperación de carga del formulario, verificación de respuesta y permisos durante guardado. El privilegio administrador sigue inmutable en edición; no se cambian las reglas de creación/copia del backend. Se reutiliza el helper institucional.

Una ejecución coordinada: dos casos por grupo (8 en total), ancho 16, persistencia real en MySQL descartable, 403 reales del usuario sin acceso a Roles, verificación de rol protegido, rechazo y recuperación de guardado y operaciones completas. Validación LIVE de lectura y cancelación, rol de sistema y rol empresarial editable existente, cero escrituras. Si no existe rol editable LIVE, se bloquea la certificación sin crear datos. Backend aprobado se acredita por equivalencia causal. Las 24 certificaciones anteriores se conservan; /roles y sus subrutas no se certifican antes de resultados. No se ejecutó compilación local. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Recuperación de higiene del lote 08

Run [48122935819](https://github.com/solqaryn/Solqaryn/actions/runs/48122935819), SHA `9e7d8c4788dace2e5e617f69db07029d4c994f5b`: Scope Lock y self-tests aprobados; plan 147678164207 falló exclusivamente en `git diff --check` por una línea vacía final en el documento nuevo. No se ejecutaron compilación, casos de navegador ni LIVE. Se elimina el blanco final y se admite sólo la recuperación de padre y diff exactos, con comprobación del fallo causal y doble control de higiene. Se preserva íntegramente el código de Roles y el workflow original; el próximo run mantiene los ocho casos, la evidencia LIVE y la equivalencia backend, sin repetir pruebas backend ya acreditadas. Matriz 24/150 intacta. No se modifican datos, esquema, reglas de permisos, infraestructura ni otros entornos. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.
