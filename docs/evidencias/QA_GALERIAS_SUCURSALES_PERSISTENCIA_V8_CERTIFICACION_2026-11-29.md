# QA — Certificación técnica 9.3: persistencia V8 y almacenamiento privado de sucursales

Fecha: 2026-11-29. Repositorio solqaryn/Solqaryn, rama qa, QA_MANUAL_OWNER autorizado. **PUNTO 9.3 CERTIFICADO TÉCNICAMENTE EN CI (persistencia MySQL descartable y contrato de almacenamiento privado simulado).** No se certifica todavía el almacenamiento remoto auténtico, la aplicación de V8 en Aiven QA, la API/UI ni el flujo operativo desplegado. Estos controles pertenecen a las etapas de integración, migración/despliegue y certificación viva del punto 9. No se cierra el requisito general de galerías de sucursales.

## 1. Base causal y corrección

HEAD examinado: 3e006d0159029b732fa386feda77ea22e18a944f. Skill QA instalada y canónica iguales (blob 3238ca846e153edcc2b6ab23eb2fb8190bc916a8); referencia de arquitectura 1931e1229752028229b6ad1bb3368038e2c6769b. Stack comprobado Angular 22.2.1, Zone 0.16.3, net10.0, EF Core 10.0.12 y MySql.EntityFrameworkCore 10.0.9. Scope Lock de QA aprobado sobre SHA exacto en job 141397739284 del run 46279346420 y job 141397739089 del run dirigido 46279346467. Se conserva la separación de gobierno de DEV.

Implementación original 9a7d5263b249be34a643ed37613bc59e9c08c8cd. Run 46278267397, job 141394364941: 2577 aprobadas, 9 fallidas, 0 omitidas, error común SQLite JSON_LENGTH al crear el esquema. Comparación Git hasta 3e006d01: exclusivamente siete líneas de configuración de CHECK específicas de SQLite en AppDbContext, nueva prueba relacional SucursalGaleriaSqliteTests y bitácora. No se modifican MySQL, migración V8, snapshot, reglas de negocio, storage ni los nueve tests originales para hacerlos pasar. La regresión verifica versión de 32 caracteres, arrays JSON válidos, máximo de cinco fotos y cincuenta retiros, rechazando los nueve estados inválidos mediante CHECK.

## 2. Evidencias verificadas en GitHub

| Control | Run / job | Resultado |
|---|---|---|
| Scope Lock | 46279346420 / 141397739284 | SUCCESS, marcador SOLQARYN PROJECT SCOPE GATE OK |
| Backend Release, auditoría y regresión no Integration | 46279346420 / 141397739207 | SUCCESS; 2587/2587, 0 fallos, 0 omitidas. Recuperadas las nueve pruebas anteriormente fallidas; una nueva prueba de regresión incluida. |
| Frontend y Chromium | 46279346420 / 141397738995 | SUCCESS; 77/77 Chromium |
| Suite dirigida SucursalGaleria | 46279346467 / 141397739089 | SUCCESS; 32/32, 0 fallos, 0 omitidas; filtro FullyQualifiedName~SucursalGaleria, MySQL 8.4 local descartable |
| Regresión de propiedad comercial A/B | 46279346437 / 141397739127 | SUCCESS |
| Regresión checkout MySQL | 46279346446 / 141397738920 | SUCCESS |
| Esquema Oracle de QA vivo existente | 46279346501 / 141397739444 | SUCCESS, historial 116, baseline preservada, QA_DATABASE_WRITES=0; no acredita V8 aplicada |
| Disponibilidad y smoke de QA existente | 46279346423 / 141397739161 | SUCCESS; no certifica una ruta de galería que aún no existe |

Enlaces: [CI](https://github.com/solqaryn/Solqaryn/actions/runs/46279346420), [suite V8](https://github.com/solqaryn/Solqaryn/actions/runs/46279346467), [A/B](https://github.com/solqaryn/Solqaryn/actions/runs/46279346437), [checkout](https://github.com/solqaryn/Solqaryn/actions/runs/46279346446), [schema](https://github.com/solqaryn/Solqaryn/actions/runs/46279346501), [smoke](https://github.com/solqaryn/Solqaryn/actions/runs/46279346423). Se comprobó el SHA exacto y los totales en logs de los jobs dirigidos, backend, frontend y Scope Lock; los demás resultados se verificaron por estado de jobs. No se afirma haber extraído el TRX individual. Run 46279346452 in_progress al registrar el cierre técnico; el barrido anterior 46278267216 consta con todos sus jobs SUCCESS. El diff correctivo no toca frontend ni rutas. Su resultado final no sustituye las pruebas dirigidas de persistencia.

## 3. Cobertura y dictamen

Se revisaron las aserciones del test de integración V8 en MySQL: reconstrucción del delta pre-V8 sólo en base efímera, ejecución de migración exacta, verificación física, cero migraciones pendientes y ausencia de drift del modelo, preservación de sucursales históricas con owner nulo, FK compuesta que impide vínculo cruzado o legacy, CHECK de máximo de fotos, concurrencia de alta con un único ganador, lectura/guardado A/B, versión obsoleta, retirada y confirmación por versión, rollback ante fallo de auditoría, autoridad pública denegada, bloqueo de escrituras EF directas y baja lógica inaccesible. El runner no usa secretos de Aiven ni Cloudinary.

La suite dirigida incluye las reglas de aplicación, el test MySQL, pruebas de transporte firmado simulado y la regresión SQLite. El adaptador exige prefijo QA y tipo authenticated, rechaza respuesta pública, valida firma, locator, bytes y contenido de imagen, rechazo de redirección y respuesta sobredimensionada, y sólo confirma retiro con respuesta ok/not found. La sanitización de 15 MiB se incluye en la regresión backend general. El paso de estas pruebas no constituye una prueba de entrega privada por Cloudinary auténtico, ni confirma que una URL directa real no sea accesible. No se debe activar el adaptador o servir imágenes antes de comprobar ese contrato real.

**9.3 — aprobación técnica de desarrollo y pruebas:** acreditada. **Privacidad efectiva, carga/descarga/retiro reales en Cloudinary y V8 aplicada en Aiven QA:** no certificadas; se mantienen como requisitos obligatorios de 9.5/9.6, sin excluirlos del alcance final. La evidencia de 9.2 queda respaldada por el total dirigido y la regresión; no se declara inspección de cada resultado individual. Siguiente etapa de desarrollo: 9.4, interfaz visual e integración API, aún no iniciada en este changeset.

## 4. Entornos y protección del alcance

Vercel personal QA: dpl_4E6T7iowJJKK1dSg1NFPecbjiykP READY, rama qa, SHA 3e006d0159029b732fa386feda77ea22e18a944f, GitHub SUCCESS. Render personal QA: dep-dc5r9hd6e07s73br1e20 LIVE, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a (versión anterior; no contiene esta nueva funcionalidad). No se afirma equivalencia de ese backend con V8. No hay despliegue manual, migración real, cambio de credenciales ni prueba de proveedor real.

Se publican exclusivamente este comprobante, actualización del documento de implementación, índice del componente y bitácora. No se modifica código, workflows, datos, schema vivo, IAM, APIs, frontend, configuración, Skills, automatizaciones, DEV, MAIN, otras galerías ni el registro activo general. QA-FN-05 continúa cerrado. El changeset documental puede iniciar un build automático Vercel. Rollback mediante revert ordinario en qa. MAPA_ARQUITECTURA: SIN_CAMBIO.
