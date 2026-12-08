# QA-UI-01 — Lote 07: descuentos e impuestos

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

## Pendientes de cierre

Validar formularios, operaciones de listado y permisos en entorno descartable; equivalencia LIVE autenticada sin escrituras, escenarios de datos y anchos responsive. Las dos rutas continúan sin certificación integral.
