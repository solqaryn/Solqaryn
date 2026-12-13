# QA-UI-01 — Acta de certificación integral del lote 29

**Ruta:** `/cargas-masivas` · **Entorno:** SOLQARYN QA · **Fecha:** 2026-12-13 (Honduras) · **SHA aplicativo causal:** `0aad2e6dfebf9267ea1b2b4cc3f0ca5fe7532cf3`

**Dictamen vigente: 80/150 rutas CERTIFICADAS (53,33 %), 70 NO CERTIFICADAS; 54/54 prioritarias; lotes 01–29 cerrados.** Se incorpora únicamente `/cargas-masivas`. CI [49138381554](https://github.com/solqaryn/Solqaryn/actions/runs/49138381554), intento 1, SHA `0aad2e6dfebf9267ea1b2b4cc3f0ca5fe7532cf3`: nueve jobs SUCCESS, 2824/2824 backend, 16/16 unitarias dirigidas de cargas masivas, 105/105 regresiones visuales y 16 resoluciones. Se descargan los cuatro ZIP de qa-route-audit, se verifica cada SHA-256 contra los metadatos y se inspeccionan sus JSON: 2400/2400 combinaciones ruta/ancho PASS, 150 rutas por ancho, SHA exacto; cargas masivas 16/16 con interfaz autenticada cargada, cero solicitudes pendientes/abortadas. Render dep-dcfd21gu01pc73b85fr0 LIVE y Vercel solqaryn_qa SUCCESS en ese SHA. Se conserva LIVE autenticado 49136648385 (API/BROWSER/LIVE y revocación PASS; el fallo de conciliación fue resuelto por 49137523682, 14/14 PASS sin nuevas escrituras). La comparación 60bfe1f6→0aad2e6d sólo modifica en backend el controlador/servicio/pruebas M12 de configuración global; la comparación 7474c99d→0aad2e6d conserva toda la lógica de cargas masivas y sólo cambia su SCSS para contraste del h1, con regresión nueva aprobada. No se afirma una nueva operación LIVE tras el cambio visual ni se repite V12. Certificación causal de la ruta y sus operaciones acreditadas, no de cada importador o ruta consumidora independiente. Lote 30 sigue NO CERTIFICADO: CI aprobada para código aplicativo, pero las nuevas suites unitarias de correo y automatización global no estaban incluidas en qa-ci.yml. Se incorpora gate QA dirigido para ejecutarlas sin repetir CI general; también faltan pruebas de operaciones aplicables de SaaS poblado, numeraciones y demás superficies residuales, con LIVE causal y sin conexiones externas. No se modifica código aplicativo, esquema, datos, IAM, proveedores, DEV/MAIN/PROD/R1 ni las seis automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert.

## Evidencias verificadas

| Evidencia | Ejecución / artefacto | Resultado |
|---|---|---|
| Migración V12 y preservación | 49132208414 | SUCCESS, 142 tablas y 121 migraciones |
| Auditoría y respaldo | 49135565252 / 49135565294 | SUCCESS |
| LIVE autenticado | 49136648385, job 151151833611 | API, BROWSER, LIVE, revocación PASS; conciliación inicial fallida |
| Relectura física correctiva | 49137523682, job 151154662126, artefacto 16686495351 | 14/14 PASS, writes=0, fixtures_created=0 |
| CI final | 49138381554, jobs 151160547937, 151160641002, 151160641092, 151160641123, 151160641184, 151160641209, 151160641219, 151160641221, 151160641267 | 9/9 SUCCESS |
| Barrido móvil | 16687771332 | SHA-256 836c9a2c4c12e3431c04847ac90c2a4184f52d2acca5c327b306e34ae343ca94 |
| Barrido móvil ampliado | 16687412541 | SHA-256 068f722c976480b6af8e15eee26c823e0b12b03a89e6d8c774d35198c467f1c5 |
| Barrido tablet/escritorio | 16688050599 | SHA-256 8bb9c427de15aee6469a0fa17473fed1065d6e1aef0d25eb6f7756117b22bca1 |
| Barrido escritorio grande | 16687234317 | SHA-256 9734a4b5419def6a5d662347b6a08a0cc0497ceac382ae2572bdd40153f2c19b |

Anchos comprobados: 320, 360, 375, 390, 412, 414, 430, 480, 768, 1024, 1280, 1440, 1920, 2048, 2400 y 2560 px. El barrido es local autenticado, no una nueva prueba LIVE de todos los tipos de importación. No se extiende esta certificación a las restantes 70 rutas.
