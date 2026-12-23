# SOLQARYN QA — Acta P6: búsqueda, enlaces compartibles y canónica

**Fecha:** 2026-12-23 Honduras. **Dictamen:** certificado y cerrado en QA dentro del alcance P6. P1–P5 conservados. P7 no ejecutado.

## Contrato acreditado

- Directorio raíz QA de empresas activas y publicadas; busca por nombre e identificador, con consulta parametrizada, máximo 80 caracteres, páginas acotadas y 24 resultados por página. Devuelve exclusivamente nombre público, slug y dirección principal efectiva.
- Enlace directo y copia a la dirección principal; la portada alternativa conserva su URL. Una empresa no publicada/inactiva, identificador inexistente o dominio no vigente no habilita acceso. No hay ID, desafío DNS, datos fiscales, clientes, cuentas ni credenciales en el directorio.
- Dominio registrado verificado y habilitado, subdominio habilitado o slug. Canónica de HTML inicial y metadatos del cliente derivan del mismo registro y no del navegador. Si el dominio deja de ser elegible, se usa el slug de esa misma empresa. Rutas privadas sin etiqueta canónica propia ni identificadores compartibles.
- QA: encabezado y HTML con noindex, nofollow y noarchive, robots con directiva legible por buscadores y sitemap sin URLs. No se solicita indexación. No se promete aparición inmediata ni eliminación instantánea de resultados preexistentes. Ver [Google Search Central](https://developers.google.com/search/docs/crawling-indexing/block-indexing). Robots no es un control de acceso.
- La raíz de cada host pasa por resolución previa de empresa, aun cuando exista index.html estático; acceso directo a index.html rechazado.

## Validación

| Prueba | Evidencia |
|---|---|
| Backend / MySQL | 29/29, sin fallos; [job exacto](https://github.com/solqaryn/Solqaryn/actions/runs/51441562117/job/158959936578) sobre 4f5466c311a703255628fb9211741bff9279a804. |
| Frontend | [job verde](https://github.com/solqaryn/Solqaryn/actions/runs/51441990840/job/158961829648) sobre 26a1e63ce0f86ba210756ff21c32fb9bc742e3ed: Node, 18/18 unitarias, lint, npm audit cero, paquete aislado, prueba Chromium del directorio, seis recorridos P3 y P5. La primera corrida detectó una espera anticipada del resultado de búsqueda; revalidación aprobada. |
| Raíz y robots | [80/80 Node](https://github.com/solqaryn/Solqaryn/actions/runs/51443807140/job/158967714911) sobre 4f8cb5ad6dcfa56315e3279e74ca21307db75f44. |
| Hostinger | [auditoría solo lectura](https://github.com/solqaryn/Solqaryn/actions/runs/51441561942/job/158959934524) y [binding efectivo](https://github.com/solqaryn/Solqaryn/actions/runs/51443677304/job/158967525483). |
| LIVE HTTPS | Tres modalidades de una misma empresa con cada modalidad elegida como principal: 9/9 respuestas HTTP 200, canonical y og:url coincidentes, sin redirección, no-store y noindex. Segunda empresa independiente; cuenta sin canonical; dominio no publicado y desconocido 404; búsqueda sin coincidencias; robots, sitemap vacío; restauración PASS. |
| LIVE Chromium | [job verde](https://github.com/solqaryn/Solqaryn/actions/runs/51444258076/job/158969265447) sobre ca1415194c57b20623ec55b026ac5c5f7383c8f0: búsqueda empresa sintética, copia al portapapeles, regreso a resultados de dos empresas, click a principal, título/contexto y canonical, noindex, recarga y dirección persistente. P6_LIVE_CHROMIUM_DIRECTORY_SHARE_PRIMARY_RELOAD_PASS. |

El primer ensayo LIVE detectó que el sistema de archivos servía el índice estático en la raíz del subdominio, omitiendo no-store y metadatos. Se ajustó el orden de rutas y se repitió exitosamente el ensayo desplegado, incluido el dominio propio. No se relajaron controles.

## Trazabilidad y conciliación

- Render QA dep-dcm3pn2vcj2c73c111ng, revisión 26a1e63ce0f86ba210756ff21c32fb9bc742e3ed (backend equivalente exacto al probado). Vercel público QA dpl_4s8uuEXLvRd1wLBsKHa4Qo5RjNcq. Paquete CI 17707849072 SHA-256 7c594c5e99c9075e405a205e0d362f93fa0640697319d455b2a5783fcccfda45; mismos archivos compilados, actualización dirigida del enrutamiento y robots certificada por corrida 51443807140.
- Evidencia HTTPS P6_LIVE_PASS y P6_FIXTURES_RESTORED; evidencia visual P6_UI_FIXTURES_RESTORED. Consulta final: publicaciones activas 0, sintéticas 0, usuarios 263, membresías 287, cuentas de clientes históricas 2, migraciones 130. Sin datos de ensayo persistentes ni secretos nuevos. Sin DDL, ningún cambio DNS, Aiven, pago, modificación del ERP administrativo o producción.
- La evidencia se circunscribe a los controles dirigidos y LIVE citados; no se declara aprobado un barrido coordinado todavía en curso o cancelado. La certificación no equivale a garantía absoluta de ausencia de defectos.

## Conciliación transversal P1–P6: cierre del barrido integral

La revisión posterior del barrido coordinado 51444258384 (frontend 158971119995) identificó cuatro expectativas E2E obsoletas de nomenclatura pública tras P4: categorías y catálogo esperaban «Datos de la tienda», el destacado «Destacado de la tienda» y checkout «La tienda confirmará…». El comportamiento de la aplicación ya era el correcto. El commit de pruebas `a5f5b2f227e880a4d720695b8991504ff8b287d2` ajustó exclusivamente cuatro archivos E2E a «Catálogo actualizado», «Producto destacado» y «La empresa confirmará…», conservó las demás aserciones y añadió rechazos explícitos de los textos anteriores.

**Resultado del nuevo [cierre coordinado integral 51447529434](https://github.com/solqaryn/Solqaryn/actions/runs/51447529434): SUCCESS.**
- [Frontend 158980570045](https://github.com/solqaryn/Solqaryn/actions/runs/51447529434/job/158980570045): cuatro casos corregidos PASS; 72/72 recorridos Storefront y 99/99 pruebas visuales adicionales (171/171 Chromium), más lint, compilación y regresiones dirigidas aprobados.
- [Backend 158980570168](https://github.com/solqaryn/Solqaryn/actions/runs/51447529434/job/158980570168): 2980/2980 pruebas, cero fallos, NuGet sin vulnerabilidades reportadas.
- [QA LIVE 158980569941](https://github.com/solqaryn/Solqaryn/actions/runs/51447529434/job/158980569941): disponibilidad, aislamiento y conexión QA aprobados. Higiene y Scope Lock aprobados.
- Comparación de la revisión: cambios únicamente en `frontend/e2e/storefront-fase2.spec.ts`, `storefront-fase3.spec.ts`, `storefront-fase6.spec.ts`, `storefront-fase7.spec.ts`. Sin modificación de código aplicativo, bases, DNS, secretos, despliegues o producción. Las evidencias LIVE P1–P6 se conservan por equivalencia exacta del aplicativo.

Dictamen conciliado: **P1–P6 certificados y cerrados en QA sin deuda de pruebas conocida en su alcance.** No se ejecutó el punto 7. La afirmación se limita a los controles acreditados, sin garantía absoluta de ausencia de defectos.
