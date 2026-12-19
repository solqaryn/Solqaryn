# QA-FN-02 P2 — devolución física del cliente y Cuarentena

**Estado: P2 certificado en QA dentro de este alcance.** Este punto no cierra QA-FN-02 completo.

- Candidato exacto `564575fb646dfe934fc02844e4a7051a7ae67cc3`.
- [CI completo, cuatro barridos y cierre](https://github.com/solqaryn/Solqaryn/actions/runs/50524678791) y [auditoría de esquema inicial](https://github.com/solqaryn/Solqaryn/actions/runs/50524678585).
- [Respaldo, restauración real y ensayo exacto](https://github.com/solqaryn/Solqaryn/actions/runs/50513329255); [migración solo Aiven QA](https://github.com/solqaryn/Solqaryn/actions/runs/50530213679/job/155914795897), historial 124→125, datos históricos preservados, sin reproceso.
- [Render QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcje9gt6e07s73clb4jg), [identidad/DB](https://github.com/solqaryn/Solqaryn/actions/runs/50534502806), [dominio personal QA](https://solqarynqa-nu.vercel.app) y vista previa Vercel `dpl_AL2exqSDEbK3Q15APpk2LdN6hLJB`. No se promovió a producción. Activación limitada a empresas sintéticas 195/196; 195 para casos positivos y 196 para aislamiento.

| Evidencia | Alcance aprobado |
| --- | --- |
| [MySQL aislado, API](https://github.com/solqaryn/Solqaryn/actions/runs/50508063872) | Venta directa y pedido facturado, devoluciones parciales y totales, costo original, exceso, reintentos y anulación. |
| [MySQL aislado, concurrencia y stock](https://github.com/solqaryn/Solqaryn/actions/runs/50507489225) | Dos devoluciones compitiendo, rollback, bloqueo de venta/reserva de Cuarentena, protección de la venta con devolución vigente. |
| [MySQL aislado, lote/serie](https://github.com/solqaryn/Solqaryn/actions/runs/50507098317) | Identificadores originales y capas FIFO; restitución única. |
| [QA desplegado, API y MySQL](https://github.com/solqaryn/Solqaryn/actions/runs/50534582268/job/155928474433) | Venta directa: costo Promedio L120/unidad; pedido con lote/serie: FIFO L100/unidad. Existencias y Kardex conciliados en reingreso y anulación. Cuarentena física no vendible, aislamiento A/B, sin duplicados ni cobros; credenciales revocadas. |
| [QA desplegado, navegador](https://github.com/solqaryn/Solqaryn/actions/runs/50537442676/job/155937419309) | Confirmación real en móvil (390 px) con una unidad apta y una en Cuarentena. Persistencia del estado tras recarga en escritorio (1280 px). La verificación complementaria comprobó dos reingresos al costo original de L120/unidad, saldo vendible de 8 a 9 y saldo en Cuarentena de 0 a 1; la reversión por API restituyó 8 y 0, con Kardex conciliado, sin cobros y con credenciales temporales revocadas. |

La disposición apta regresa a la variante y al almacén/ubicación de origen. Cuarentena no cuenta como stock vendible; se conserva trazabilidad y costo de salida. No incluye reembolsos, notas de crédito, integraciones externas, nuevos cobros, aplicación de créditos en CxC ni certificación de producción. No se modificaron devoluciones históricas.
