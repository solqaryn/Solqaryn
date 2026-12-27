# SOLQARYN QA — Acta técnica AUTH-07

**Fecha:** 26/12/2026, Honduras. **Orden 34:** Interfaces Olvidaste tu contraseña. **Certificado técnicamente en QA.** Con este cierre: 32/83 (38.55%), dos diferidos autorizados (AUTH-05/06 por recepciones reales) y 49 pendientes activos. El candidato no se ha desplegado en la API activa ni se ha migrado su base; la integración aprobada corresponde a AUTH-10. Producción, Main, Dev y DNS intactos. No compras ni activaciones de canales.

## Candidato y trazabilidad

- Implementación exacta `cc87a38a9943f2dc65deb24256f0e657df57f792`, árbol `e72c55a58d47cc26f9af0e46d4b6dfc2315386df`, 32 rutas de archivo.
- Recuperación `8c4dc72fecf2f89e88990f8ae1c7774102e5711b`, únicamente cuatro remociones de línea final vacía en aplicación y workflow dirigido; equivalencia de contenido verificada.
- Candidato final `14c8dfa258e9df427700a8accb615fca4398e68a`, árbol `42153e9994dc590d3978d8d5ea5762b885f70324`, cuatro archivos de prueba/workflow. No cambia ejecutables de la recuperación previa ni modelo físico. [ADR](../adr/QA_AUTH_07_INTERFACES_RECUPERACION.md).

## Funcionalidad y seguridad

- Recuperación desde login ERP, cuenta pública por dominio propio/subdominio/slug y acceso privado de personal. Sin selección ni ID manual de empresa. Resolver el contexto por la ruta autorizada; negar ruta inválida, restringir operaciones POST (canales, solicitar, confirmar, restablecer); respuesta neutra/no enumeración, no-store, límites y protección contra cabeceras no autorizadas.
- Desafío y token restringido HMAC, ligados al titular, contacto verificado, propósito y versión de credencial; caducidad, consumo irreversible de un solo uso, lock y transacción. Cambio de contraseña y revocación de versión personal o sesión ordinaria cliente en la misma transacción; rollback en fallo, concurrencia un único ganador; jamás cambiar roles o pertenencia por recuperar acceso.
- Angular comparte interfaz de recuperación; OTP como cadena con ceros iniciales, memoria temporal sin almacenamiento de token, limpieza de fragmento, retorno al login correcto, estados accesibles, rutas de origen. Entrada privada con CSP de hash, mismo origen, campos y salida mínimos; no credenciales/cookies compartidas. No se transmitieron mensajes a personas ni se activaron proveedores.
- AUTH-05/06 permanecen diferidos por instrucción del propietario exclusivamente para la recepción real; las pruebas de interfaz emplean canales sintéticos y no acreditan entrega externa.

## Evidencia comprobada y recuperación causal

| Control | Ejecución / evidencia | Resultado |
|---|---|---|
| Original dirigido, fachada | [52044356400](https://github.com/solqaryn/Solqaryn/actions/runs/52044356400), job 160920327921, artifact 17949852347 | 16/16 Node (8 privado + 8 público), 16/16 Chromium (48 recorridos privados de modalidad y resolución). |
| Dirigido backend y MySQL | [52044767540](https://github.com/solqaryn/Solqaryn/actions/runs/52044767540), job 160921634693, artifact 17949941651 | 112/112, EF sin cambios pendientes, Compose y equivalencia de espacios en blanco PASS. Primera ejecución dirigida detenida por git diff --check antes de compilar, corregida sin alterar semántica. |
| Backend general original | [52044357197](https://github.com/solqaryn/Solqaryn/actions/runs/52044357197), job 160920456012, artifact 17949503318 | 3291/3292; único fallo de lista histórica de autorización debido a cuatro endpoints nuevos explícitos. No se repitieron los 3291 verdes. |
| Recuperación autorización | [52045971560](https://github.com/solqaryn/Solqaryn/actions/runs/52045971560), job 160925671071, artifact 17949814381 | 22/22, cero fallos, pruebas negativas; permite únicamente cuatro nuevos métodos revisados y asegura sus restricciones. |
| Frontend general original | job 160920456018, artifacts 17949788333 y 17949970980 | 176/176 Chromium (73 + 99 + 4); compilación 649.05 kB inicial administrativo. |
| Interfaz compilada y teclado | job 160925671038, artifact 17950627178 | 5/5 unitarias; 17/17 Chromium (ERP y 3 rutas públicas, 16 anchos, 64 recorridos; teclado y retorno privado adicional). |
| MySQL homologación e higiene | jobs 160920456006, 160920456112, artifact 17950120677 | MySQL 3/3, scope/higiene aprobados. |
| Auditoría Hostinger | [52045971445](https://github.com/solqaryn/Solqaryn/actions/runs/52045971445), original 160920327699 | PASS, cifrado TLS, 178 tablas, 146 migraciones, 111 disparadores; sólo lectura, sin mutación. |
| Equivalencia y servidor anterior | job 160925531316 | QA_AUTH07_EQUIVALENCIA_APLICACION, QA_AUTH07_EVIDENCIA_BACKEND_3291_1, QA_AUTH07_PREVIOUS_RUNTIME_BINDING: PASS. API directa y proxy conectados a GEO-11. |

El smoke original detectó correctamente la diferencia entre candidato y runtime anterior; no se redujeron las protecciones ni se desplegó anticipadamente. Se cancelaron únicamente dos coordinadores duplicados antes de que repitieran pruebas. El cierre causal combina evidencias exactas y ejecuta un único barrido posterior a las recuperaciones de autorización e interfaz. No se afirma que el coordinador original haya aprobado ni que los 3292 tests completos se hayan reejecutado.

## Barrido final único, 612/612
Ejecución [52045971560](https://github.com/solqaryn/Solqaryn/actions/runs/52045971560), SHA exacto final. Cuatro grupos sobre API y MySQL desechables:
| Anchos (px) | Job | Resultado | Artifact |
|---|---|---|---|
| 320, 360, 375, 390 | 160926441169 | 153/153 SUCCESS | 17950839582 |
| 412, 414, 430, 480 | 160926441172 | 153/153 SUCCESS | 17951349509 |
| 768, 1024, 1280, 1440 | 160926441140 | 153/153 SUCCESS | 17951451927 |
| 1920, 2048, 2400, 2560 | 160926441163 | 153/153 SUCCESS | 17951466080 |

Resultado exacto 612/612, cero fallos, último grupo finalizado 27/12/2026 03:15:53 UTC (26/12/2026 21:15:53 HN). Los cuatro logs y artefactos se conciliaron por SHA, nombre y job; no se reejecutaron grupos aprobados.

## Límites y siguiente punto

No hay cambios en producción, DNS, compras, datos de clientes ni proveedores activados. Runtime anterior GEO-11 `ee71ea4a67fc41d3039135fa1a355204d56f1dac` sigue activo. AUTH-10 exige migración y despliegue integrado; AUTH-05/06 permanecen diferidos en esta certificación; el propietario autorizó retomarlos en llamada posterior y sólo sus pruebas reales permitirán cerrar esos puntos. AUTH-08 sigue inmediatamente en orden, panel de administración, revocación real de JWT/sesión cliente y desbloqueo auditado, separación por rol/empresa, sin activar una identidad deshabilitada.
