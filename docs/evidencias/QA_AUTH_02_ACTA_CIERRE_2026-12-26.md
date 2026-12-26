# QA AUTH-02 — acta única de certificación técnica
 
Fecha 26/12/2026, 12:02 HN. SOLQARYN, rama qa, QA_MANUAL_OWNER, Scope Lock STRICT. Orden 29 de 83: certificado técnico del candidato aislado; no certificado como nuevo runtime activo. La matriz única avanza a 29/83 (34.94%), 54 pendientes, sólo tras este cierre.
 
## 1. Alcance y versión
Política persistida de intentos fallidos y bloqueo temporal progresivo, con umbrales 3/5/10, límites globales, ventana y revisión CAS. Personal global compartido conserva un solo dueño; cliente de empresa separado por empresa/cuenta. Cuatro propósitos normalizados (login, solicitud, comprobante de recuperación y verificación de contacto); AUTH-03 y siguientes activarán sus propios flujos, no duplicarán el contador de login. Se mantiene rate limit IP vigente, roles/grants/plan, lectura y mutación por autoridad, transacción y auditoría. La política temporal no reemplaza el bloqueo administrativo permanente. No se revelan contadores ni identidad inexistente a solicitudes anónimas.
 
Candidato inicial 284a611480af1b92ff7eef5596331257b730dcde (44 archivos, árbol adc701c9751c0c563868100dc8735584a7388751). Reparación causal dba67e147ff9951222aea41798333bb67335ccb2 (5 archivos); último ajuste de prueba 22c745931f60d8f8e25f73909e08d65034ff25f4 (árbol 749b2a782663ef7a2e1850a7009c7d64c30298a2). Los commits siguientes 9a1247a86153893e1786b66e8b0da02adfb4eff6 y b0d938ad20bcb721ae7dba58ca4138b3d1768ca3 contienen únicamente workflows de comprobación. El guard causal del barrido acredita mismo árbol ejecutable que 22c7459, sin relajar guardas originales.
 
Modelo/migración 20261226164500_QaPoliticasIntentos, cuatro tablas privadas nuevas, esquema candidato 186 tablas y 133 exportables. EF sin cambios pendientes y SQL de migración generado; ensayo en MySQL desechable, sin aplicar a base activa.
 
## 2. Pruebas dirigidas y recuperación
- [51978947647](https://github.com/solqaryn/Solqaryn/actions/runs/51978947647): backend 15/19 y frontend 72 unitarias, 7 fachada, 3 Chromium × 16 anchos (48), 649.05 kB, calidad, auditoría sin vulnerabilidades reportadas. Fallos: filtro EF nullable de login, y fixtures históricos de restricción de publicación, versión de sesión y llave compuesta. Se mantuvo restricción de propietario, empresa y propósito, rechazo de llave inmutable EF y MySQL, revocación/versión faltante y obsoleta.
- [51979802732](https://github.com/solqaryn/Solqaryn/actions/runs/51979802732): recuperación 3/4, 18/19 acumuladas. Residual: aserción del contador con lectura rastreada, tras constatar bloqueo correcto. Cambio de lectura fresca AsNoTracking únicamente en la prueba.
- [51980521480](https://github.com/solqaryn/Solqaryn/actions/runs/51980521480), job 160715676142 SUCCESS: 1/1 residual más evidencia TRX exacta 18/19. Total 19/19. 23 solicitudes concurrentes, umbral exacto y expiración, bloqueo sin prolongación, credencial con permiso faltante sin limpiar contador, cliente legacy real, personal global compartido, A/B con mismo correo, ausencia de autoridad sin mutar, política con RBAC efectivo, CAS/auditoría y restauración, modelo exacto y migración desechable. QA_AUTH02_RECOVERY_MYSQL=PASS.
- [51978947899](https://github.com/solqaryn/Solqaryn/actions/runs/51978947899): controles únicos backend 3176/3176, MySQL administrativo 3/3, higiene y frontend 73+99+4. Sus cuatro grupos obsoletos fueron detenidos antes del paso 9, no ejecutaron ningún test; 51979803053 fue cancelado automáticamente por concurrencia sin jobs.
- [51980521739](https://github.com/solqaryn/Solqaryn/actions/runs/51980521739): jobs 160716667740 higiene, 160716667955 backend 3176/3176, 160716668010 MySQL 3/3 y 160716668001 frontend 73+99+4 (176 Chromium), 649.05 kB, auditorías sin vulnerabilidades reportadas, todos SUCCESS. El coordinador terminó FAILURE por el guard de binding vivo (despliegue candidato aún no aplicado) y el cierre con SWEEP_REQUIRED=false debido al último commit sólo de prueba; no se presenta ese coordinador como verde integral.
- [51980928279](https://github.com/solqaryn/Solqaryn/actions/runs/51980928279), job 160716967638 SUCCESS: control independiente de runtime anterior ee71ea4a67fc41d3039135fa1a355204d56f1dac, API directa y proxy, encabezado QA, readiness con DB conectada, siete registros DI exactos; SHA256 delta 78a38727be1deea5a791fcf415fb9eb9927a60057164217a940a1d69eee8a839; guardas de infraestructura intactas. QA_AUTH02_PREVIOUS_RUNTIME_BINDING=PASS. No se anula ni se da por aprobado el binding del futuro runtime; se verificará con AUTH-10.
 
## 3. Único barrido canónico completo
[51982598782](https://github.com/solqaryn/Solqaryn/actions/runs/51982598782), candidato equivalente b0d938ad20bcb721ae7dba58ca4138b3d1768ca3. Guard causal job 160722309246 SUCCESS. Los cuatro jobs de Chromium concluyeron SUCCESS. Logs finales y artefactos:
 
| Anchos px | Job | Pruebas | Artefacto |
|---|---:|---:|---:|
| 320/360/375/390 | 160722472386 | 153/153 | 17926307160 |
| 412/414/430/480 | 160722472401 | 153/153 | 17926684786 |
| 768/1024/1280/1440 | 160722472398 | 153/153 | 17925523737 |
| 1920/2048/2400/2560 | 160722472409 | 153/153 | 17926657240 |
| Total | 16 anchos | **612/612** | cuatro resultados |
 
Último caso aprobado 18:01:35 UTC. Grupo 412/414/430/480 con 1 worker, 29.5 min; los otros grupos 2 workers. Dos equivalencias ajenas omitidas conforme al workflow original; ningún barrido adicional. No se repitieron casos verdes.
 
## 4. Infraestructura y continuidad
Auditoría Hostinger sólo lectura [51980521329](https://github.com/solqaryn/Solqaryn/actions/runs/51980521329) SUCCESS; esquema activo GEO-11 178 tablas, 146 migraciones, 111 disparadores, TLS y aislamiento A/B; sin escritura ni despliegue en esta fila. Checkout, FN05, galerías, Caja, sucursales, historial, identidad y correo automatizado aprobaron sus controles orig. 51978947351, 51978947459, 51978947478, 51978947379, 51978947516, 51978947460, 51978947485 y 51978947499; las correcciones ulteriores no alteran sus rutas de negocio. No producción, DNS, compras ni datos reales. Rollback de código por revert; migración activa requiere respaldo/restauración y prueba independiente AUTH-10. Siguiente AUTH-03: motor de recuperación restringida y sin proveedor real, pruebas de un solo uso, separación de titulares, idempotencia y criptografía.
