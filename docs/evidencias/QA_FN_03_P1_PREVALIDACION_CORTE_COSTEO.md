# QA-FN-03 P1 — propuesta de prevalidación del corte de costeo

No certifica ni activa nada. Mantener el código de prueba separado del candidato desplegable.

## Condiciones escritas de activación
1. Usar solo QA y separar la empresa sintética de prueba de las empresas con operaciones previas. Verificar en el backend real el ambiente, la huella autorizada de la base QA y el SHA exacto. Mantener desactivados los despliegues automáticos y no aplicar cambios en producción.
2. Para cada existencia de la empresa habilitada, conciliar producto/variante, almacén/ubicación, saldo físico, reservas, tránsito, política vigente y costo acreditado. No utilizar costo de catálogo como reemplazo de una apertura ausente; no inventar un movimiento pasado. Un saldo no conciliado impide habilitar esa empresa, no justifica cambios masivos.
3. Para la prueba desplegada se puede usar una empresa sintética nueva, existencia inicial cero y compras/recepciones reales de prueba con importes aprobados. Los casos deben verificar cantidades, asientos, variaciones, cancelación, bloqueo de operaciones ajenas e idempotencia desde la API y en la interfaz. Ningún pago o proveedor externo debe ejecutarse.
4. Los historiales con saldo anterior requieren un procedimiento de apertura acreditada y registrable. El control no habilita empresas con stock pendiente solo porque un fixture efímero pasó. Conservar sin cambios las empresas no habilitadas.
5. Una vez integrado lo anterior, conservar los resultados aislados, compilar y ejecutar el CI completo sobre el mismo SHA; después prevalidar ese SHA, desplegar QA una sola vez y verificar el backend y frontend que realmente sirven el candidato. Si hay reversión del despliegue, no revertir documentos ya confirmados por fuera de su flujo.
