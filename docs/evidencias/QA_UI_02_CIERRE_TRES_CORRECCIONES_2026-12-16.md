# QA-UI-02 — Cierre de tres correcciones verificadas en QA

**Resultado, 2026-12-16 17:23 HN:** seis casos dirigidos a 390 y 1280 px pasaron en QA desplegado, con cero escrituras de negocio.

| Pantalla | Evidencia |
| --- | --- |
| Alta de Categorías | «Volver a categorías» tiene nombre accesible, con el mismo icono institucional. |
| Alta de Tipos de cliente | El selector nativo de color tiene nombre accesible. |
| Detalle de factura | Icono «payments» contenido en «Pagos y saldo», objetivo táctil mínimo de 44 × 44 px y acción dentro de la pantalla. Se reutilizó la factura sintética 9 de la empresa de prueba. |

- [Candidato de frontend](https://github.com/solqaryn/Solqaryn/actions/runs/49916916489): auditoría sin alertas altas ni críticas, lint, 1.180/1.180 y build. Vite 8.3.7 y lockfile cotejados. Quedaron cuatro alertas moderadas en las familias css-what y semver; no se forzaron cambios adicionales.
- [Barridos del candidato](https://github.com/solqaryn/Solqaryn/actions/runs/49917711643): cuatro grupos, 16 anchos, MySQL desechable.
- [Cierre coordinado exacto](https://github.com/solqaryn/Solqaryn/actions/runs/49923907415/job/153889392357) de `2df5304ce40a49fc362c5cb98965b4703bdd8add`: `QA_REQUIRED_CLOSURE=PASS`. Backend y esquema intactos.
- [Verificación LIVE](https://github.com/solqaryn/Solqaryn/actions/runs/49930428868/job/153892239487) en `4b0dae4f11ce3a10941514dad45095c29c16e81c`: mismos árboles de frontend y backend que la revisión aprobada; identidad QA, autorización, seis casos, logout y `QAUI02_VISUAL_FIXES_LIVE=PASS cases=6 writes=0`.
- [Artefacto](https://github.com/solqaryn/Solqaryn/actions/runs/49930428868/artifacts/17060421018): `sha256:5b323eaa75933cfa82befe734ed2fc53d0101cb8801a9bc39223a088e02addb9`.

No se modificaron main, dev, producción, datos ni permisos. Se cierran estos tres hallazgos, no toda la accesibilidad de QA-UI-02. El barrido inicial registra 98 rutas sin hallazgos en sus controles y 52 pendientes, en la [matriz](./QA_UI_02_COBERTURA_150_RUTAS_2026-12-16.md). QA-UI-01 permanece en 150/150 funcionales.
