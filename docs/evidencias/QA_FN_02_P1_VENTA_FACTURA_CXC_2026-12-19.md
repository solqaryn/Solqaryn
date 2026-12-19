# QA-FN-02 P1: venta, factura, cobro y CxC

> Corte histórico de pruebas aisladas. Ver el [cierre posterior en QA desplegado](./QA_FN_02_P1_CIERRE_QA_2026-12-19.md).

- Estado: corrección preparada y validada en MySQL aislado; frontend compilado. **No certificado en QA desplegado.**
- Rama y entorno autorizados: `solqaryn/Solqaryn:qa` (QA manual). No hubo datos de negocio en QA compartido, migración, despliegue ni escritura productiva.
- Candidato aislado: [`90b6b72fabe311dd28908f437eb65ca0f82f2b11`](https://github.com/solqaryn/Solqaryn/commit/90b6b72fabe311dd28908f437eb65ca0f82f2b11). Al integrar, aplicar únicamente los tres archivos de aplicación y la regresión del candidato, acreditando identidad de sus blobs o volviendo a verificar cualquier diferencia. No copiar cambios de workflows como si fueran código de producto.

## Regla y reproducción

La autoridad financiera vigente es Factura/FacturaPago; CxC es una proyección de facturas con saldo. La emisión no implica un cobro.
[Diagnóstico API de aplicación y MySQL aislado](https://github.com/solqaryn/Solqaryn/actions/runs/50489447736/job/155788642628):
venta e ingreso automático quedaron Pagado, factura Emitida por el total, cero pagos, y la misma factura apareció por cobrar por el total. No acredita doble cobro. Las dos corridas diagnósticas anteriores solo encontraron carencias de los datos de la prueba (variante y tratamiento del envío).

El candidato rechaza estados pagado/parcial/ajenos al contrato al crear o editar el borrador. El formulario deja de ofrecer un cambio de estado y dirige el cobro a la factura. La transacción de emisión directa o de pedido inicializa venta e ingreso pendientes incluso si el borrador anterior tenía estado Pagado; no crea un pago. Los pagos reales mantienen la transición ya existente. No se reescriben ventas confirmadas ni registros históricos.

## Evidencia y alcance del cierre técnico

| Control | Evidencia |
| --- | --- |
| P5.07 — vencimientos y saldo | Relectura de CxC y reversión que deja Vencida una factura de prueba con fecha de vencimiento anterior. No se incorporaron términos comerciales nuevos a la emisión directa. |
| P5.08 — moneda | HNL y USD en empresas independientes, con mismo total y saldo reconciliado en moneda original; no se introduce conversión de divisas. |
| P5.09 — períodos cerrados | Dependencia explícita del paso 5 de tesorería. No se declara validada en este candidato. |
| P5.10 — factura, saldo y movimientos | Venta directa al contado con cobro total; caso con saldo abierto, cobro parcial/total y anulaciones; CxC aparece, desaparece y reaparece según saldo; ingreso y estado de venta coinciden. Aplicación de notas de crédito pertenece al paso 3: no se creó un crédito o cobro ficticio. |
| P5.11 — concurrencia e idempotencia | Dos cobros distintos concurrentes con un solo ganador y replay sin duplicado; anulación repetida rechazada; intento de cobro cruzado rechazado. Regresiones existentes de pedido/factura y cobros, incluido rollback. |
| P12.01–P12.02 — evidencia anterior y brecha | Se conserva [el recorrido interno en QA](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), sin atribuirlo al nuevo commit. Hallazgo reproducido por separado. |

- [MySQL aislado, 28/28](https://github.com/solqaryn/Solqaryn/actions/runs/50490008497/job/155790367928): pruebas dirigidas, pedido, cobros y servicio. La repetición se limitó a MySQL y corrigió el contexto empresarial del harness; el código de aplicación no cambió.
- [Frontend, compilación de producción y contrato 3/3](https://github.com/solqaryn/Solqaryn/actions/runs/50489478320/job/155788730278): mismo contenido de formulario, TypeScript y servicio de aplicación corroborado por SHA de blobs. No equivale a navegador LIVE.
- Pendiente del cierre combinado: incorporar y comprobar el candidato en el CI único con los otros puntos, verificar identidad y flujos afectados en QA desplegado con datos sintéticos, y registrar en acta/matriz general. No trasladar estados de los bloques de notas de crédito o tesorería a este punto.
