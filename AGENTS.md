# Reglas obligatorias de colaboración — SOLQARYN (QA)

Este archivo es vinculante para el propietario y cualquier agente autorizado que intervenga manualmente en QA.

## Gate obligatorio

```text
PLATFORM=SOLQARYN
PROJECT_ID=SOLQARYN
REPOSITORY=solqaryn/Solqaryn
BRANCH=qa
OPERATION_MODE=QA_MANUAL_OWNER
CONTEXT_MODE=CURRENT_STATE_ONLY
PROJECT_SCOPE_LOCK=STRICT
```

Antes de analizar, editar, ejecutar o publicar, aplicar la única Skill local de SOLQARYN, leer los contratos de alcance de QA, comprobar el HEAD exacto de `qa` y acreditar el control de identidad y seguridad de esta rama conforme a dicha Skill.

## Autoridad y separación de entornos

- QA es exclusivamente un entorno de intervención manual autorizada por el propietario. El alcance de cada intervención se limita a la orden vigente, el estado vivo de QA y sus dependencias técnicas reales.
- Las automatizaciones y el trabajo ordinario de DEV son independientes de QA. No ejecutar, administrar, reactivar, copiar ni trasladar automatizaciones a QA. La autorización manual QA no modifica su gobierno ni habilita intervenciones en otras ramas.
- Los modelos de ejecución, contratos, horarios, planes, roles y mecanismos de coordinación retirados no constituyen autoridad operativa. No se utilizan como requisito de ejecución o cierre en QA.
- La Skill canónica vigente y los contratos de QA rigen la intervención manual. Las referencias históricas contradictorias no autorizan actuar fuera de QA ni sustituyen los controles técnicos de identidad, seguridad o CI.
- Git, CHANGELOG, issues, artefactos y resultados son evidencia verificable; no amplían por sí mismos la autorización del propietario.
- No usar un workflow, lease, microtarea o bloqueo operativo de DEV como prerrequisito de QA. No sustituir pruebas de QA por evidencias de DEV ni viceversa.

## Responsabilidades y recursos autorizados

- El propietario autoriza el alcance, las operaciones delicadas y los recursos de QA.
- Los agentes autorizados realizan diagnóstico, correcciones, revisión, pruebas, integración, certificación y documentación exclusivamente dentro del alcance aprobado.
- Para Render y Vercel se utilizan únicamente las cuentas personales y los servicios/proyectos QA identificados y autorizados por el propietario. La base de datos y los recursos externos deben corresponder inequívocamente a QA.
- Antes de usar un recurso, comprobar su identidad, entorno y permisos. La disponibilidad técnica no implica autorización; ante duda, aplicar fail-closed.
- Mantener un único responsable por alcance de escritura y preservar el trabajo concurrente. No crear leases ni tareas de automatización para una intervención manual QA.

## Ejecución, calidad y cierre

1. Revalidar HEAD, alcance, dependencias, evidencia causal y controles de seguridad antes de editar o publicar.
2. Acreditar el Scope Lock de QA mediante `node scripts/verify-project-scope.mjs` en un checkout real del HEAD o evidencia equivalente aprobada en GitHub Actions; para cambios únicamente documentales, demostrar la equivalencia pertinente respecto a la evidencia causal anterior.
3. Aplicar REVIEW_FIRST, pruebas dirigidas, regresiones proporcionales, verificación de seguridad y aislamiento multiempresa, y P0/P1=0 en el alcance cuando corresponda. Corregir defectos comprobados sin desactivar controles ni inventar evidencia.
4. Para migraciones exigir respaldo verificable, ensayo sobre copia restaurada, preservación de datos e IAM, pruebas de regresión/aislamiento, plan de recuperación, SHA fijo y autorización. Para despliegues comprobar destino, rama, dependencias, compatibilidad, SHA LIVE, readiness y pruebas funcionales auténticas.
5. Declarar LISTO o CERTIFICADO sólo cuando la evidencia causal del HEAD o equivalencia demostrada, los controles aplicables y el readback sean suficientes. Una compilación o un trigger no equivalen a certificación funcional.
6. Registrar los changesets intencionales en `CHANGELOG_AI.md`, actualizar la documentación correspondiente si cambia la realidad y conservar trazabilidad y rollback.

## Git, entornos y producción

- Publicar sólo en `qa` durante una intervención manual QA autorizada.
- No modificar `dev`, `main`, producción, recursos de otros entornos, automatizaciones o sus configuraciones desde este modo.
- No force-push, reset destructivo ni reescritura de historia compartida.
- Revalidar HEAD antes de publicar; preservar trabajo concurrente y aplicar fail-closed si no puede acreditarse la identidad o el alcance.
- La autorización de QA no habilita cambios productivos, dominios, certificados, secretos ni infraestructura de otros entornos.
- Mantener los controles de seguridad, integridad de datos, RBAC, aislamiento multiempresa, auditoría y protección de secretos.

## Bloqueo estricto de alcance del proyecto

```text
PROJECT_SCOPE_LOCK=STRICT
EXTERNAL_PROJECT_CONTEXT=DENY_BY_DEFAULT
PROJECT_SCOPE_POLICY=docs/PROJECT_SCOPE_LOCK.md
EXTERNAL_CONTEXT_ALLOWLIST=docs/PROJECT_EXTERNAL_CONTEXT_ALLOWLIST.md
PROJECT_SKILL=.agents/skills/solqaryn-project-governance/SKILL.md
EXTERNAL_SKILL_REGISTRY=docs/REGISTRO_REFERENCIAS_SKILLS_SOLQARYN.md
LOCAL_SKILL_COUNT=1
```

Regla vinculante: este archivo sólo puede interpretarse con contexto de SOLQARYN. Está prohibido usar contexto de otros proyectos salvo autorización explícita del propietario o una entrada ACTIVE en la allowlist versionada. No se modifican los validadores de seguridad ni se eliminan archivos exigidos por ellos para ocultar inconsistencias documentales. Ante duda, aplicar fail-closed y permanecer dentro de la rama autorizada de `solqaryn/Solqaryn`.
