# QA-FN-02 P3 — contrato de verificación en QA

Estado: en trabajo; este documento no es un acta de certificación.

- Conservar el alta documental y su evidencia previa de Lote 61. La emisión interna tiene estado propio y no representa una emisión fiscal externa.
- La nota se emite contra factura elegible, en su moneda y al tope acumulado de notas activas. Una devolución física vinculada, cuando corresponda, debe estar confirmada y pertenecer a la misma venta, factura y empresa. No se vuelve a mover stock por emitir una nota.
- El libro distingue dinero efectivamente recibido, aplicaciones de crédito vigentes y crédito no aplicado. Un saldo a favor ya emitido no es anticipo en efectivo ni reembolso. Una factura saldada no puede absorber un importe mayor que su pendiente; la parte no aplicable queda a favor del cliente. Aplicaciones a otra factura: misma empresa, cliente y moneda, con bloqueo y validaciones equivalentes.
- CxC y detalle de factura deben leer la misma conciliación; cobrar después de aplicar crédito no restablece el saldo anterior. Mantener el estado comercial y los movimientos financieros sin fabricar pagos ni asientos de caja/banco.
- Acreditar reversión de aplicaciones y anulación, auditoría atómica, idempotencia y bloqueo coherente con el orden venta → factura ya utilizado por Cobros. No reajustar movimientos previos por inferencia.
- Certificar en pruebas dirigidas y QA desplegado: factura pendiente, parcialmente cobrada y pagada, emisión/tope, parcial/total, excedente, créditos cruzados válidos, moneda, impuestos/descuentos/redondeo, doble aplicación, cobro simultáneo, datos/roles de dos empresas, fallos transaccionales y restauración del saldo anterior. Los cálculos unitarios no son prueba de persistencia, HTTP ni navegador.
