# QA punto 9.4 — Certificación técnica de interfaz visual e integración API

Fecha: 2026-11-29. Repositorio solqaryn/Solqaryn, rama qa, modo QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. Skill instalada y canónica QA idénticas; stack vigente verificado.

## Evidencia causal

- SHA de implementación 2f8d151e06b81bbed799f6ad2bea4239eed3c0a1: runs 46280800349 (compilación/pruebas), 46280800364 (persistencia V8 dirigida), 46280800357 (certificación viva) y 46280800388 (Oracle EF10 read-only), todos completed/success consultados vía GitHub. Los tres jobs de compilación y el job de persistencia constan SUCCESS.
- SHA correctivo 3fe18426634746f9b9712ac2ec985e4fd73ef9ab: diff contra implementación limitado a .github/workflows/qa-responsive-audit.yml y CHANGELOG_AI.md. Sin cambios a código de aplicación, pruebas, migraciones, contratos de entorno ni dependencias; por equivalencia se conservan las evidencias anteriores.
- Run 46281942803, completed/success, HEAD exacto qa: jobs 141405881146, 141405881318, 141405881410 y 141405881620, todos SUCCESS con paso Scope y credenciales desechables SUCCESS. Matriz de 16 resoluciones íntegra; el HTTP 503 original queda corregido activando la galería sólo en el proceso API local con credenciales ficticias tras bootstrap V8. No se desactivan verificaciones HTTP, consola ni geometría.
- Se acredita el desarrollo técnico y su CI: controlador privado, permisos y alcance empresarial, UI institucional, almacenamiento de blobs autenticados, portada, orden y retirada, límite y optimización, fallback sin activación. Los tests de proveedor y navegador específicos usan simulación; no acreditan privacidad Cloudinary real ni flujo desplegado habilitado.

## Resolución

9.4 CERTIFICADA TÉCNICAMENTE. Se mantienen 9.1–9.3 acreditadas. La galería desplegada sigue sin activación autorizada; 9.5 exige respaldo recuperable, ensayo exacto de V8 en restauración, comprobación de preservación e IAM, autorización y aplicación segura en Aiven QA, configuración compatible y despliegue exclusivamente en servicios personales QA. 9.6 conserva certificación funcional real y documental. No se reabre QA-FN-05 ni se cierra el requisito general de galerías.

No se modifica código, datos, infraestructura, Skills, automatizaciones, DEV, MAIN ni otros módulos. Rollback documental mediante revert ordinario en qa.
