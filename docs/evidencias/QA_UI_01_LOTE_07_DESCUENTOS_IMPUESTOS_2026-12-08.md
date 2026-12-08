# QA-UI-01 — Lote 07: descuentos e impuestos

## 2026-12-08 Honduras — CIERRE LOTE 07 (2/2 CERTIFICADAS)

**Dictamen vigente: 24/150 rutas CERTIFICADAS (16 %); 126 NO CERTIFICADAS. Cohorte prioritaria: 24/54, 30 pendientes.** Se incorporan /descuentos y /impuestos; se preservan las 22 anteriores. No se trasladan certificaciones a las cuatro rutas de alta/edición independientes ni se cierra QA-UI-01 global.

[Run 48118620589](https://github.com/solqaryn/Solqaryn/actions/runs/48118620589), SHA `9aa022d037ca6c85f6d9601e30d614e48aedab0f`, rama qa, intento 1 SUCCESS: 39 jobs, 11 aprobados y 28 omitidos por alcance, cero fallos. Plan 147662784113 y backend 147663016979: QA_LOTE07_COMERCIAL_BACKEND=PASS tests=2731 preserved_routes=22. Higiene 147663017042, frontend 147663017343 y smoke 147663014210: SUCCESS. Los cuatro grupos 147663017622, 147663017539, 147663017577, 147663017489 acreditaron cuatro casos cada uno (16/16), con lectura, fallos y recuperación, filtros, validación de alcance, creación, edición con rechazo y recuperación, persistencia de identificadores, cambio de estado, duplicación y eliminación lógica en MySQL descartable. Artefactos JUnit 16195145631, 16194796986, 16194910826, 16195115840. Se conservan los controles previos de consulta UI/API por perfil y guards documentados en cada fila; esta corrida no es una repetición individual de todos los perfiles granulares.

LIVE 147669129486: QA_LOTE07_LIVE_IDENTITY=PASS, QA_LOTE07_LIVE_CONTEXT=PASS, ambas rutas pobladas PASS (listado, lectura, filtro sin coincidencia, alta, edición modal, validación de alcance y cancelación; 16 anchos de cada estado). QA_LOTE07_COMERCIAL_LIVE=PASS routes=2 populated=2 widths=16 writes=0. Artefacto [16195356308](https://github.com/solqaryn/Solqaryn/actions/runs/48118620589/artifacts/16195356308), digest sha256:11e6e61cfd8a045395f92876b9191b8ec51da0e753fc505691f87e54d6c35ebd coincide en logs y metadatos; no se descargó el ZIP. Cierre 147670025231: QA_LOTE07_COMERCIAL_CLOSURE=PASS routes=2 y QA_REQUIRED_CLOSURE=PASS. No se atribuyen mutaciones comerciales a LIVE: fueron verificadas en MySQL aislado. Cierre documental de los listados y sus modales, con RBAC y aislamiento preservados. Sin cambios de aplicación, esquema, infraestructura, otros entornos ni datos. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## 2026-12-08 Honduras — Cierre de recuperación login y desarrollo comercial del lote 07

[Run 48114160855](https://github.com/solqaryn/Solqaryn/actions/runs/48114160855) SUCCESS, SHA `3ff9fe77c3f130cf5d9330120eabcedd2a66bc8c`, 10 jobs aprobados, sin fallos: Scope Lock, backend 2731 por equivalencia, frontend, smoke, cuatro grupos de navegador y cierre obligatorio. Se acredita la recuperación de acceso y se mantiene el contador 22/150 sin certificar descuentos ni impuestos por extrapolación.

Se corrigen ambos listados: permisos reactivos ligados al contexto inicial, lecturas con identidad/alcance válido y sin duplicados, bloqueo de mutaciones concurrentes, validación del envelope y resultado de activar/desactivar/eliminar y duplicar, realimentación ante rechazo y acciones identificables. Se conserva el helper institucional de mutación y se mantiene el contrato backend y el código fiscal inmutable. Se añade cobertura con MySQL descartable de creación, alcance restringido, rechazo de guardado, edición, lectura, activar/desactivar, copia y eliminación lógica, además de la recuperación de listados. La corrida dirigida exige cuatro casos por grupo (16 casos, 16 anchos), compilación, smoke y evidencia autenticada LIVE con dos registros poblados, modales y cero escrituras. Sin cambios de aplicación backend ni infraestructura o datos LIVE. La equivalencia del backend se comprueba contra la ejecución verde precedente. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

Pendiente: resultado efectivo de esta corrida y revisión de brechas de permisos y estados; no se incrementa el contador hasta cerrar íntegramente ambas rutas.

## 2026-12-08 Honduras — Recuperación del acceso del lote 07

[Run 48106841354](https://github.com/solqaryn/Solqaryn/actions/runs/48106841354), SHA `833f03c5b55e26930552e35bf0e4a67a849a6f49`: plan, higiene, backend (2731/2731), frontend (19 unitarias nuevas, compilación y 105 visuales), smoke y grupo 768/1024/1280/1440 aprobados. Job 147621057081 (412/414/430/480): 136 aprobados y un fallo en denegación real de catálogos: el usuario con Dashboard:Ver recibió sus permisos, pero fue a /perfil. No se cancelan los otros grupos ni se atribuyen resultados no comprobados.

Se elimina la carga duplicada de permisos durante verificación de empresa (confirmación automática y selector autoactivado); una redirección por identidad, descarte de callbacks de instancia destruida o contexto sustituido y estado de progreso. Se preservan guards, RBAC, API y salida segura ante rechazo. Cuatro regresiones unitarias nuevas y mismo escenario de navegador, ampliado a cuatro rutas denegadas en cada uno de 16 anchos, 403 reales y cero lecturas indebidas. La hipótesis causal y la corrección deben confirmarse en CI; sin ejecución local.

Una corrida coordinada: changeset exacto, matriz 150/22 intacta, equivalencia causal de backend y esquema, frontend por impacto transversal, higiene, smoke y sólo el caso de navegador fallido en los cuatro grupos. No se repite el barrido general ni las 2731 pruebas backend. Descuentos e impuestos permanecen NO CERTIFICADOS hasta cierre funcional y LIVE propio. Sin cambios backend, infraestructura, datos LIVE, automatizaciones u otros entornos. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

## 2026-12-08 — QA-UI-01: inicio lote 07, descuentos e impuestos

- Base QA: `5423e6503c4a46f2d1b25571df346634f89bd7b3` (lote 06 certificado, 22/150, 128 pendientes; 22/54 prioritarias).
- Corregidos ambos formularios: rechazo integral de identificadores inválidos, alcance global exclusivamente explícito, comprobación de identidad y alcance en carga, reintento de lectura, validaciones de formulario y de permiso/estado durante confirmación y respuesta de guardado. Sin cambios backend ni reglas fiscales.
- Regresión unitaria dirigida integrada en QA CI. Compilación, ejecución de pruebas y validación funcional LIVE pendientes de resultados; no se certifican nuevas rutas en este cambio.
- No se modifica el estado de las demás rutas ni se autorizan escrituras LIVE.

## Dictamen final

Lote 07 cerrado: dos listados y sus modales CERTIFICADOS. Las subrutas independientes continúan pendientes.
