# Incidencia LIVE QA vinculada a AUD-11 (abierta)

29/12/2026 HN. No se modifica el DNS, proxy ni infraestructura.

| Control | Resultado observado |
|---|---|
| Despliegue QA administrativo | READY c536eb6903fda8aa42cde3246768358d97d71550, dpl_26h1vj4yZLjfr4FJs8dN7MUtyidK |
| Despliegue QA público | READY mismo SHA, dpl_HgMmvKbRSAktWwuFcZmz3BwXsYms, dominio previamente asignado verificado en Vercel |
| Readiness/identidad administrativa | 200 y base conectada; backend 63003d3426dc0f894c005c1eca7f01899cd6102d. Ventana compartida mostró login sin 403; no se autenticó. |
| Protección alias público | Ruta patrimonial 404 en smoke. Robots alias HTTP 404, header noindex ausente, no cuerpo robots. |
| Raíz canónica | [52652009984](https://github.com/solqaryn/Solqaryn/actions/runs/52652009984/job/162939305211), **HTTP 502**; meta noindex en respuesta de error no equivale a aplicación web exacta ni identidad de build. |
| Dominio externo | Vercel informa Cloudflare como DNS externo, configuración no conforme (proxy puede producir esa indicación, no prueba causal). No hay registros de runtime del despliegue en la ventana examinada. |

**Acción pendiente:** inspección de sólo lectura de registro de origen, reglas de origen/redirect/TLS para el dominio QA, sin acceder a otros dominios. Contrastar origen con proyecto Vercel QA y, una vez recuperado, demostrar HTTP 200, noindex en página válida, huella de recurso público versionado de candidato exacto, negativas sin alcance y A/B autenticado sintético bajo AUD-11. No apagar proxy ni alterar DNS por inferencia. Usuario autorizado para acceso seguro; sesión Cloudflare requiere intervención manual. No se solicita una segunda autenticación automática ni se compra nada. El bloqueo es real y se conserva; AUD-04 no certifica disponibilidad canónica ni autoriza producción. 
