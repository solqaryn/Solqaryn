# Acta de cierre QA COM-02 — Editor administrativo de publicación comercial

**Fecha:** 28 de diciembre de 2026 (Honduras). **Ámbito:** exclusivamente QA, rama `qa`, Render/Vercel. **Predecesor:** COM-01 certificado. **Resultado técnico:** pruebas, despliegue, recorridos reales, auditoría y retiro aprobados; formalización documental sujeta al gate exacto de este commit.

## Alcance verificado

- Vitrina comercial privada por empresa: listado, búsqueda y paginación, alta/edición, publicación y pausa, prioridad, vigencia UTC, límites, selector paginado de producto/categoría y stock de fuente ERP. Vista previa local y confirmación de guardado/descarte; cancelación sin escritura; navegación institucional, focus visible y 16 resoluciones. El backend mantiene autoridad, permisos separados y aislamiento efectivo.
- Se conserva la autoridad única de precios, inventario, descuentos y facturación del ERP. Sin nueva proyección comercial pública (COM-03), sin migración, DDL, cambios de permisos/grants ni datos de empresas reales.
- Revisión exacta desplegada en Render (dep-dcp7ftflot8c73cl4thg) y Vercel administrativo (dpl_H1SxG1KpP14zTgJAEkQQcXQFR3Z2): `9052f937f463cd4894fb21bd8bf471c9a215bc91`. Readiness 200, base conectada y ambos headers exactos antes y después del recorrido; portal público privado 404; noindex y API privada protegida. Se mantiene la base única Hostinger: 196 tablas, 151 migraciones, 111 triggers (último conteo certificado COM-01 y sin modificación de esquema en COM-02). R2 y la base histórica permanecen sin cambios.

## Evidencia técnica exacta

| Control | Resultado | Corrida |
|---|---|---|
| Backend unidades (3) y MySQL descartable (1), Angular unidades (4) | Aprobados | [52313563073](https://github.com/solqaryn/Solqaryn/actions/runs/52313563073) |
| Inventario de rutas 11/11, presupuesto estricto 649.99 kB sin advertencia, catálogo histórico 150 + route dedicada COM-02 | Aprobados | [52316125456](https://github.com/solqaryn/Solqaryn/actions/runs/52316125456) |
| Navegador aislado A/B, lector, plataforma, teclado, descartes, 16 dimensiones, recuperación 503, paginación | 3/3, JUnit sin omitidos | [52317786474](https://github.com/solqaryn/Solqaryn/actions/runs/52317786474) |
| Publicación exacta y equivalencia bytes, sin esquema | Aprobada | [52318833433](https://github.com/solqaryn/Solqaryn/actions/runs/52318833433) |
| Regresión exacta: backend 3363/3363, frontend, aislamiento MySQL, scope/higiene | Aprobados | [52318833838](https://github.com/solqaryn/Solqaryn/actions/runs/52318833838) |
| Identidad/Logo y FN-05 autoridad | Aprobados | [52318828985](https://github.com/solqaryn/Solqaryn/actions/runs/52318828985), [52318829536](https://github.com/solqaryn/Solqaryn/actions/runs/52318829536) |

El smoke histórico de Hostinger del coordinador quedó rojo por diferencia de revisiones del VPS separado, no del runtime autorizado de Render/Vercel. El auditor histórico de schema [52318828963](https://github.com/solqaryn/Solqaryn/actions/runs/52318828963) se detiene antes de SSH porque su antiguo secreto retirado no existe; no se recreó ni debilitó el control. El chequeo directo del operador sobre la base activa, la identificación real de ambos despliegues, el aislamiento y la prueba local MySQL acreditaron este alcance. Estos dos rojos históricos no se presentan como pases.

## Recorrido real autenticado

Primera corrida [52322667016](https://github.com/solqaryn/Solqaryn/actions/runs/52322667016), job 161821113830: plataforma login/catálogo/denegación tenant verdaderos, preflight exacto; timeout posterior en el recorrido de A antes de crear campaña. Render respondió GET 200; cero campañas escritas. Se retiraron las cuatro identidades y su secreto. Artefacto 18061976236 SHA-256 `3c5cce36b116154df0b8dbc9bc8a915ac48953e393d6036b4902c0c49d23f65d`. Se conservó exclusivamente la evidencia plataforma.

Recuperación [52325035204](https://github.com/solqaryn/Solqaryn/actions/runs/52325035204), job 161829216619; revisión de prueba `5e72907186e19636d879a120bda68d7d904baa64`. Verificó la evidencia previa y no repitió plataforma. Espera explícita de listado vacío y control habilitado; sólo tres actores nuevos.

- Empresa A: alta, publicación y pausa persistidas en campaña sintética 3, versión 3; preview y ambos descartes sin escritura, foco/teclado y 16 anchos (320–2560), sin contaminación de referencias ajenas.
- Empresa B: campaña sintética 4, versión 1, referenciando únicamente su producto/categoría; A/B aisladas. Lector A: puede consultar, controles de alta/edición ausentes, cero mutaciones. Acceso cruzado denegado, API y ruta privadas no accesibles desde portal público/anónimo.
- Artefacto 18061014644, ZIP JSON sin PII, SHA-256 `f6d41e711865ea3801300e03141adf5ba7362964f1d8fc5b4dad3fdd45da7004`, verificado localmente byte por byte. Preflight/postflight exactos. `QA_COM02_RECOVERY=PASS UI=PASS AB=PASS READER=PASS NO_CANCEL_WRITE=PASS WIDTHS=16`.
- Se observó latencia del entorno gratuito (consultas/escrituras de aproximadamente 4–9 s en Render); no constituye certificación de rendimiento del VPS ni se flexibilizaron los controles de seguridad.

## Conciliación y limpieza

Lectura directa MySQL en la base activa, antes de limpiar: campaña A versión/estado 3:3, B 1:1, relación única propia producto/categoría y cuatro auditorías de actor/ámbito exactos; precio 10.25 intacto en los productos sintéticos.

`QA_COM02_LIVE_DB_AUDIT_PASS A=3 B=1 tenant_authority=PASS ERP_prices_unchanged=PASS`

`QA_COM02_CLEANUP_PASS actors=3 synthetic_tenants=2 plan=1 campaigns_removed audit_preserved`

`QA_COM02_LIVE_CLEANUP_ALL=PASS`

Identidades, roles, membresías y sesiones temporales revocados; campañas y referencias sintéticas retiradas, catálogos/empresas/planes archivados, dos timers detenidos y leases ausentes; las auditorías se conservan. Ambos secretos temporales QA ausentes tras recarga de la configuración. No se creó otra base activa, no se cobraron servicios, no se tocaron producción/Main/DEV/DNS ni usuarios reales.

**Cierre:** conciliar ambos artefactos en el gate documental exacto, actualizar únicamente COM-02 de la matriz maestra y continuar COM-03 (ofertas, descuentos y promociones) después del cierre verde.
