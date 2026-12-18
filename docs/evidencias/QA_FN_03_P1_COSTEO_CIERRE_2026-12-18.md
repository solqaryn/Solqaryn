# QA-FN-03 P1 — Cierre de valoración efectiva de inventario

**Certificado en QA, solo para el alcance y los flujos documentados.** 18 de diciembre de 2026, Honduras. No cierra P2, P3 ni el acta única P4.

## Versiones y evidencia base

- Backend Render QA: `860501429c622b324772c925c4d1271fac85313e`. [CI exacto, cuatro barridos y cierre obligatorio](https://github.com/solqaryn/Solqaryn/actions/runs/50306268899). [Despliegue Render QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcijrdss728c738dk4rg).
- Frontend QA Vercel personal: `7ae3351f0c140b3ee77298866b35202ebf0b1aaa`. No se recompiló al corregir el backend: no hubo cambios de frontend. El runner verificó los dos SHA por separado y el paso a Render a través del dominio QA.
- Empresa sintética dedicada 186: [provisión y 97 tablas sin registros previos](https://github.com/solqaryn/Solqaryn/actions/runs/50302394452/job/155159434418). La [primera recepción sin valoración](https://github.com/solqaryn/Solqaryn/actions/runs/50305072164) se [anuló por API sin borrar su historial](https://github.com/solqaryn/Solqaryn/actions/runs/50306024540/job/155171875378), saldo cero, dos movimientos, sin asignaciones ni duplicados. El reintento verificó ese punto de partida y usó variantes nuevas.

## Resultados en QA desplegado

[API y MySQL de QA, empresa 186](https://github.com/solqaryn/Solqaryn/actions/runs/50312063521/job/155192592164).

| Método | Costeo de compra de prueba | Costo de salida de 12 unidades |
| --- | ---: | ---: |
| FIFO | L750 | L1,280 |
| Promedio ponderado | L750 | L1,440 |
| Estándar (L110/unidad) | L550 | L1,320 |

- Para los tres métodos: recepción y anulación pasaron de 0 a 10 y de vuelta a 0, tanto en existencias físicas como en la proyección de producto y variante. Se conciliaron compra, venta, reversiones, costos y movimientos de Kardex.
- La venta FIFO recuperó L1,280 al revertir después de cambiar a Estándar, sin recalcular el costo original. Se rechazó la venta sin almacén. Las repeticiones no duplicaron movimientos.
- Se denegó el acceso a la empresa ajena; los usuarios de QA usados quedaron revocados. No se registraron cobros. El ejercicio dejó registros sintéticos trazables en la empresa de prueba; no modificó el historial de otras empresas.
- Navegador desplegado, solo lectura: **18/18 casos únicos**, Compras, Ventas y el movimiento de reversión en Kardex, para los tres métodos en 390 y 1280 px. Evidencia sumada de [8 aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/50314461760/job/155200824464), [3 aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/50315679371/job/155205028943) y [7 aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/50316096564/job/155206454702). La pantalla acreditó estado, producto y el movimiento identificado; **los importes se comprobaron por API/MySQL**, no como valores renderizados.

## Evidencia en MySQL aislado y exclusiones

- [Tres métodos y operación directa](https://github.com/solqaryn/Solqaryn/actions/runs/50229759178), [recepción y reversión](https://github.com/solqaryn/Solqaryn/actions/runs/50225063513), [facturación de pedido y Kardex](https://github.com/solqaryn/Solqaryn/actions/runs/50218388161), [concurrencia de dos pedidos](https://github.com/solqaryn/Solqaryn/actions/runs/50218900407) y [reversión de factura interna al costo original](https://github.com/solqaryn/Solqaryn/actions/runs/50220959452). La guarda contra anulación de venta pagada se acreditó en el runner aislado, [sin cobros en QA](https://github.com/solqaryn/Solqaryn/actions/runs/50287391486/job/155108656156).
- La activación se limitó al commit de backend y a la empresa sintética 186. No se hizo activación global, migración de esquema, apertura valorada de saldos históricos, integración externa ni despliegue productivo. Los saldos históricos requieren su propio procedimiento de apertura acreditada.
- Siguiente: P2, mismo conteo → ajuste confirmado → Kardex; siguen P3 trazabilidad y P4 acta única posterior.
