# AUD-04 — Acta técnica de claridad y textos dinámicos

**29 de diciembre de 2026 (HN). Cierre del alcance editorial residual QA, no certificación de acceso público LIVE.**

## Resultado y alcance

- Preservadas las 149 pantallas dirigidas a 390/1280 px (298 controles) y una redirección de [QA-UI-04](QA_UI_04_ACTA_CIERRE_2026-12-17.md); no se recertifican como nuevas.
- Inventario estricto: 1.326 archivos, 722 modificados respecto al control anterior, cero UTF-8 inválido y cero corrupción. 377 señales clasificadas contra su blob exacto, 247 residuales. Una señal no equivale a defecto.
- Correcciones causales: aviso duplicado de empresa (tres fuentes), Categoría con tilde (dos fuentes), redacción de límite de 50 líneas y enlace accesible a contenido de compra. Respuestas públicas incompletas/transporte no exponen diagnóstico ni rutas internas; se conserva negocio, HTTP, RBAC, cálculo y datos. Contratos históricos y nombres de empresa/producto no se reescriben.
- ERP: 10/10 recorridos de roles, 5 catálogos, geografía, activos y expedientes lote/serie; 30 estados × 390/1280 = 60 controles/capturas con Material Icons cargado. El rótulo sintético con edición, búsqueda, ubicación, compañía y Ñandú se reprodujo sin corrupción.
- Público: 12/12 combinaciones de 2 empresas × 3 direcciones × 320/1280; errores 403 y 503 dirigidos en cuenta y compra, body y ARIA sin palabra prohibida, terminología ni diagnóstico. Precios A L 1,234.50 HNL y B $ 987.65 USD. 24 capturas revisadas. No se crearon cuentas ni pedidos reales.
- Formato regional conforme a [GEO-08](QA_GEO_08_ACTA_CIERRE_2026-12-26.md): locale es-HN y en-US verificados en Chromium; moneda/fecha/número también aislado (es-ES, JPY, UTC/Tegucigalpa). El contrato mantiene la **interfaz en español**, no existe autorización para una traducción UI integral ni se declara que todos los locales de datos sean idiomas de la interfaz.

## Evidencia y recuperación

| Control | Resultado |
| --- | --- |
| Inventario | [52649077722](https://github.com/solqaryn/Solqaryn/actions/runs/52649077722), 377/377 disposiciones sobre fuente exacta. |
| Contrato y unitarias | [52650309558](https://github.com/solqaryn/Solqaryn/actions/runs/52650309558/job/162933694784): 70/70 Node + 47/47 unitarias; navegador detectó enlace accesible pendiente. |
| Recuperación pública | [52650588517](https://github.com/solqaryn/Solqaryn/actions/runs/52650588517): 12/12, 1/1 componente impactado, ambos builds, 649,73 kB ERP. |
| ERP visual | [52650774259](https://github.com/solqaryn/Solqaryn/actions/runs/52650774259): 10/10, 60 comprobaciones/capturas; fuente institucional acreditada. |
| Conciliación | [377 señales con hash](QA_AUD_04_CONCILIACION_EDITORIAL_2026-12-29.json). |

Vercel QA exclusivamente: administrativo `dpl_26h1vj4yZLjfr4FJs8dN7MUtyidK`, público `dpl_HgMmvKbRSAktWwuFcZmz3BwXsYms`, READY en `c536eb6903fda8aa42cde3246768358d97d71550` rama qa, alias QA previamente acreditados. Ventana compartida administrativa mostró login tras recarga, sin intento de autenticación. Render backend permanece en `63003d3426dc0f894c005c1eca7f01899cd6102d`. No se realizaron cambios de MySQL, Hostinger, R2, DNS, DEV, MAIN ni producción.

**Límites:** el navegador dirigido es aislado, no acredita todos los mensajes dinámicos futuros ni datos históricos individuales. La autenticación real y el fixture mínimo se mantienen para AUD-11; disponibilidad y negativas anónimas no equivalen a prueba autenticada. Sin compras. Si el control de conciliación editorial pasa, matriz 66/83 (79,52%), 9 diferidos, 8 activos; siguiente AUD-05. AUD-11 permanece pendiente y su control de dominio público no está aprobado.

## Disposición del control LIVE (no se oculta el fallo)

El control documental exacto [52651745079, paso de conciliación](https://github.com/solqaryn/Solqaryn/actions/runs/52651745079/job/162938420615) aprobó la evidencia de contenido: 377/377 disposiciones, ERP 10/10/60 y público 12/12/24. El smoke de ese run falló en el recurso robots del alias técnico. La [recuperación 52652009984](https://github.com/solqaryn/Solqaryn/actions/runs/52652009984/job/162939305211) **FALLÓ**, HTTP 502 en la raíz canónica QA; meta noindex presente en la respuesta de error, no demuestra contenido servido ni SHA. Alias técnico negó acceso a ruta administrativa; API/ERP exactos y MySQL conectada. Sin autenticación real.

La incidencia está registrada en [AUD-11, dominio público e identidad final](QA_AUD_04_INCIDENCIA_PUBLICA_AUD11_2026-12-29.md), que por matriz exige dominios públicos, noindex y prueba autenticada real. No se altera el workflow fallido ni se declara verde. AUD-04 audita mensajes, grafías, formatos, textos dinámicos y estados; su control editorial dirigido y publicación son acreditados por separado. Se conserva la incidencia roja, prohibida la salida a producción; la recuperación requiere origen y recurso versionado verificados, y autorización separada para cualquier cambio DNS.
