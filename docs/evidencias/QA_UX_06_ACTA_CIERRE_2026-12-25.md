# Acta QA UX-06 — estándar de acciones y confirmaciones

**CERTIFICADO EN EL ALCANCE UX-06.** Corte: 25/12/2026, 20:44 HN (UTC−06). Orden 16 de 83; este cierre habilita GEO-01. Certificación técnica con pruebas autenticadas en entorno desechable, verificación de los despliegues QA y comprobación anónima en vivo; no se realizó inicio de sesión con credenciales reales del propietario.

## Identificación y alcance
- Candidato de barrido: bc2f1976fc27f7dd695984c0857175b9bc5b7bbd; runtime programado aa2d4cbe2db906289c77ce3d5381383a1a0d3511. El commit de precierre añade únicamente documentos y orquestación.
- Repositorio solqaryn/Solqaryn, rama qa. Backend QA 554ceca (sin variaciones), MySQL esquema y datos intactos. No DNS, producción ni pagos.
- 1.985 controles trazados (1.970 inventariados + 15 host explícitos), 150/150 rutas históricas, 293 candidatos HTTP no equivalentes a 293 escrituras. 1.821 IDs históricos conciliados, 1.820 asociados y uno retirado intencionalmente. Fuentes estáticas y pruebas representativas diferenciadas; 112 referencias de método no constituyen prueba individual.
- Evidencia GitHub: [precierre y trazabilidad](https://github.com/solqaryn/Solqaryn/blob/bc2f1976fc27f7dd695984c0857175b9bc5b7bbd/docs/evidencias/QA_UX_06_TRAZABILIDAD_PRECIERRE_2026-12-25.md).
- 11 brechas de preparación de pedidos, cotización, solicitud de compra y dirección de cuenta pública corregidas; 4 protecciones de plataforma (permiso de revisión, estado rol/usuario, vínculo plan/suscripción) reforzadas. Permisos, contexto, consentimiento, bloqueo de doble acción, rechazo y no escritura antes de aceptar, sin automatizar cobros.

## Controles dirigidos
| Control | Resultado |
| --- | --- |
| Control histórico G | 55 unitarias + Chromium/API/MySQL aislado, [51877430570](https://github.com/solqaryn/Solqaryn/actions/runs/51877430570) SUCCESS. |
| ERP y cuenta | 35 pruebas unitarias iniciales y 5 del ajuste causal, 6 combinaciones de ruta pública y 1 prueba Chromium ERP de las familias afectadas. Inicial 51878662914: único fallo de ámbito público resuelto; [51879211883](https://github.com/solqaryn/Solqaryn/actions/runs/51879211883) SUCCESS. |
| Plataforma | 24 unitarias y 4 Chromium, compilación bajo 650kB; [51880383233](https://github.com/solqaryn/Solqaryn/actions/runs/51880383233) SUCCESS. |
| Identidad | 5 backend, 131 unitarias y 10 Chromium; [51880383023](https://github.com/solqaryn/Solqaryn/actions/runs/51880383023) SUCCESS. |
| Histórico | 17 referencias verificadas contra logs de pruebas de catálogos, roles, compras/ventas, Caja y costos de envío. Preservar las pruebas ya aprobadas. |
| Paquete público exacto | Artefacto 17885366578 de 51879211883, ZIP SHA256 a8d69772602010d466be419cfeea55d1a246bc496cb0f0cfb3c9663efa14c4e7 verificado, integridad ZIP y 26/26 archivos SHA256 idénticos con compilación local del candidato bc2f197. |

## Barrida integral única
**APROBADO: 612/612 ejecuciones, 16 resoluciones.** [51881183774](https://github.com/solqaryn/Solqaryn/actions/runs/51881183774), cuatro grupos de 16 anchos en conjunto, 153/153 por grupo; sin fallos ni reejecuciones. API/MySQL aislados, no dependen de Vercel. [51881183495](https://github.com/solqaryn/Solqaryn/actions/runs/51881183495) prevalidación SUCCESS, evidencia exacta del candidato.
- Plan: QA_UX06_FINAL_SCOPE=PASS controls=1985 actions=293 historic=1820 retired=1.
- Grupo 320,360,375,390: 153/153, SUCCESS (16,2 min), [job 160400829058](https://github.com/solqaryn/Solqaryn/actions/runs/51881183774/job/160400829058).
- Grupo 412,414,430,480: 153/153, SUCCESS (27,1 min), [job 160400829094](https://github.com/solqaryn/Solqaryn/actions/runs/51881183774/job/160400829094).
- Grupo 768,1024,1280,1440: 153/153, SUCCESS (15,0 min), [job 160400829072](https://github.com/solqaryn/Solqaryn/actions/runs/51881183774/job/160400829072).
- Grupo 1920,2048,2400,2560: 153/153, SUCCESS (15,5 min), [job 160400829138](https://github.com/solqaryn/Solqaryn/actions/runs/51881183774/job/160400829138).
- Cierre coordinado y predeploy: SUCCESS. Marcadores QA_UX06_FINAL_CLOSURE=PASS y QA_UX06_FINAL_PREDEPLOY=PASS. QA_VERCEL_PREDEPLOY=PASS sha=bc2f1976fc27f7dd695984c0857175b9bc5b7bbd cierre=51881183774.

## Despliegue y verificación QA
- Administrativo QA: dpl_AnckWtzzpdJMZe4ZUYQFfnm2urHw, READY, SHA exacto bc2f197 y aliases originales. HTTPS 200 en [acceso QA](https://solqarynqa-nu.vercel.app/login). Chromium cloud muestra marca SOLQARYN, campos usuario y contraseña sin selector de empresa y botón Ingresar deshabilitado. Assets main-OVZUQM4W.js y styles-COSIUBLW.css: SHA-256 servido idéntico al build local verificado (de60b0f3e4e65f86a6929e864c81d7c40b681fb676765cf1dd36dae7f392f32e y 43fa66d1f3d6a0ca13a8da28a6ad4197220ae94800485dab6e3a41788767f5fa).
- Web pública QA: dpl_ErtTeYypnhFouuwkC55Pdf9jZdfJ, READY; 26/26 UID SHA-1 coinciden con cada archivo aprobado y todos los aliases se conservaron. [Dominio de prueba](https://varistorehn.com) HTTPS 200, main-MVOJDDRU.js y styles-IG2UTQJG.css SHA-256 exactos (17bed3977f6b7ec0e18bbbc8f7304da3ffcfed683700ad00ef9844d0bb0cff0e y 0d0eb7307b851cc5b0d76a816f65de4f9c57e304871d48ac5a191b2c175390e5). Navegador confirmó identidad, logo circular, navegación y apertura de carrito vacío con 0 unidades/L 0.00, sin compra ni pedido. QA noindex confirmado. Las pruebas de seis modalidades A/B se ejecutaron autenticadas en entorno aislado; las consultas live al slug y subdominio recibieron 403 del filtro del ejecutor (x-openai-site-blocked), no respuesta funcional de la aplicación. Alias presentes en Vercel; no se certifica acceso live adicional por esos dos hosts ni se evadió el filtro.
- Render QA: dep-dcnf3el9fdbs73dq61m0, LIVE, SHA 554cecae72c9a01fe556f78f15d82fe23a28b762. /health devuelve status ok. Backend y esquema sin cambios en UX06. No se creó ni modificó empresa, usuario, permiso, registro financiero, secreto o configuración del VPS durante el despliegue.
- Rollback frontend QA: administrativo dpl_sBV5fqARUBYDBnkeerJCK7R63EJL y pública dpl_Y4Bij7ATR1LUHoFYKCYw6fQ7ZjhW (UX05, versiones previamente verificadas). Si hay regresión, revertir exclusivamente ambos frontend QA al par identificado y confirmar aliases y /health. No restaurar DB ni aplicar DDL, pues no se modificaron. Sin compras, cargos, producción, DNS, Main/Dev ni Aiven.

## Cierre de matriz
UX-06 aprobado técnicamente en QA: 16/83 certificados, 67 pendientes. Registrar una sola transición en la matriz canónica. GEO-01 en borrador separado, no integrado ni ejecutado todavía. No se afirma la certificación de otras filas, ni salida a producción.
