# QA-FN-04 P4 — Cierre de contabilización y reversión en QA

**Punto 4 certificado en QA en el alcance acordado, 22 de diciembre de 2026.** No cierra QA-FN-04 completo ni inicia P5. La [evidencia anterior de P4](./QA_FN_04_P4_VERIFICACION_QA_2026-12-22.md) conserva el detalle de registro por documento, impuestos/descuentos/redondeo, anulaciones comerciales, saldo, rollback, concurrencia y evidencia reutilizada de QA-FN-01/02/03 para Kardex, auxiliares y Tesorería.

## Regla de reversión acordada

- `POST /asientos-contables/{id}/revertir`, permiso `FINANZAS.ANULAR` dentro de la empresa; requiere fecha contable y motivo. Invierte las partidas completas del asiento original y las vincula usando su ID. No permite elegir importe, cuenta ni número del contraasiento. No cancela facturas, inventario, auxiliares ni movimientos por cascada.
- Dentro del candado transaccional de empresa, el primer envío crea el contraasiento y un reintento idéntico devuelve el mismo ID. Una segunda reversión con datos distintos se rechaza. El original y su auditoría se conservan; no se habilita revertir el contraasiento ni crear una reversión en un período cerrado. La operación genérica no acepta el tipo o número reservado del contraasiento.
- No se reclasifican ni vinculan históricos por inferencia. Si un asiento manual sin vínculo estructurado tiene una referencia textual conocida al original, la operación pide conciliación y no presume una reversión. Los asientos manuales independientes no son el flujo certificado de reversión. No se añadieron reversiones parciales, automatismos, conversión monetaria ni una pantalla o botón nuevo.

## MySQL descartable y cierre causal

[Backend dirigido](https://github.com/solqaryn/Solqaryn/actions/runs/51075905832/job/157708493584): 2,929 pruebas, Scope Lock, paridad EF y pruebas funcionales de reversión aprobados. Sobre venta sintética contabilizada, el contraasiento invirtió el total sin modificar CxC, preservó el original y mantuvo una sola reversión bajo concurrencia. Un fallo inyectado en la base descartable dejó cero cabeceras o partidas parciales y permitió continuar. Se rechazaron acceso cruzado, intento de escribir la referencia reservada vía genérica, fecha anterior, periodo cerrado, doble reversión y referencia ambigua. El reintento idéntico ya registrado pudo consultarse después del cierre. [Cierre obligatorio](https://github.com/solqaryn/Solqaryn/actions/runs/51075905832) verde; frontend y cuatro barridos anteriores reutilizados por equivalencia. [Oracle histórico separado](https://github.com/solqaryn/Solqaryn/actions/runs/51075904907) no se contabiliza como verde. No se aplicaron migraciones.

## Prueba funcional desplegada

- [Render QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcl871nlot8c73dnkpt0), activo a las 14:08:10 UTC, SHA `b5b8c577bd08a1c860e5f33df04211c89617fd1f`. Misma identidad en el proxy QA existente, base conectada y esquema de 147 tablas, 127 migraciones y 35 triggers. Vercel no se recompiló; producción intacta.
- Empresas sintéticas 195 y 196. El original **8**, por L19.75, quedó intacto; dos solicitudes simultáneas dieron 201 y 200 con el mismo contraasiento **9**, único en MySQL y con saldo neto cero por cuenta. Una segunda solicitud distinta y el intento de revertir el contraasiento devolvieron 409; lector 403, empresa ajena 404.
- Se cerró el período sintético y se verificó la revocación de usuarios, roles y membresías temporales. Marcadores `QA_FN04_P4_REV_LIVE_PASS`, `QA_FN04_P4_REV_LIVE_REVOCACION_PASS` y `EXIT=0`. No se tocó dinero, empresa operativa ni histórico de asientos.
