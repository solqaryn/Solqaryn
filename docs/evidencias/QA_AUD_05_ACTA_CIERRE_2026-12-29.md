# Acta técnica AUD-05 — compras y comprobantes privados

Fecha de corte: 29 de diciembre de 2026, Honduras. Exclusivamente rama y entorno QA de SOLQARYN. Certificación residual, sin autorización de producción.

## Alcance y evidencia histórica

La matriz exige conciliar QA-FN-01, no repetir casos verdes. La compra, recepción ordinaria/lote/serie, factura, conciliación y devolución física ya se acreditaron en [run 50451059461](https://github.com/solqaryn/Solqaryn/actions/runs/50451059461) y [run 50484820379](https://github.com/solqaryn/Solqaryn/actions/runs/50484820379). El residual fue la entrega real en R2 privado y el flujo documental durable sobre una compra con variante, proveedor, almacén, ubicación y medio de pago.

## Corrección causal y esquema

La reserva en MySQL precede al PUT, con operación e integridad SHA-256 inmutables; confirmación, retiro lógico y confirmación física son transiciones idempotentes con autorización y auditoría estricta. Se bloquea eliminar el borrador mientras exista un anexo activo o pendiente. No se inventaron hashes de históricos; default confirmado y columnas opcionales históricas. No se incorporó un segundo motor ni se amplió la autorización de usuarios.

Pruebas dirigidas: [backend y UI](https://github.com/solqaryn/Solqaryn/actions/runs/52667416632), [refinamiento causal](https://github.com/solqaryn/Solqaryn/actions/runs/52668227720), [modelo y DDL exactos](https://github.com/solqaryn/Solqaryn/actions/runs/52668489162), [25 entradas de alcance](https://github.com/solqaryn/Solqaryn/actions/runs/52669206796). Veintiún casos backend únicos y tres UI, no sumas duplicadas.

Respaldo cifrado y ensayo aislado aprobados antes de aplicar el SQL; evidencia en [esquema y corte](QA_AUD_05_ESQUEMA_Y_CORTE_2026-12-29.md). 207 tablas, 161 migraciones, 181 triggers; 206 huellas históricas conservadas, 698 FKs sin huérfanos. Se detuvo el runtime QA de VPS antiguo y se reactivó Render compatible, con mantenimiento QA durante la transición. No se tocó producción.

## LIVE autenticado y seguridad

[Run 52678405336](https://github.com/solqaryn/Solqaryn/actions/runs/52678405336), intento 2, job 163029950513: éxito. El intento 1 detectó HTTP 500 antes de crear compras o anexos; Hostinger confirmó falta de SELECT en las dos tablas fiscales que lee FiscalInternoService. Se aplicó exclusivamente SELECT no delegable a la cuenta de aplicación Render QA para ReglasImpuestoPerfilFiscal y ReglasDocumentoPerfilFiscal; ningún privilegio de escritura nuevo. Se repitió sólo el job afectado.

- Tres sesiones, dos empresas sintéticas A/B aisladas, lector propietario de un borrador vacío sin facultad de edición/exportación.
- Dos borradores IDs 45/46, total 20,26 en la moneda propia; variante, almacén, ubicación y método conciliados. Sin facturas, pagos, asientos ni movimientos de inventario.
- Dos anexos privados reales (PDF 602 B y PNG 79 B), una repetición de carga, tres descargas byte a byte, dos entregas cache private/no-store, 23 rechazos incluidos dos intentos de eliminar el documento padre antes del retiro, dos retiros físicos y dos repeticiones idempotentes. Seis capturas reales, pre/postflight exactos.
- Artefacto oficial 18210748932, SHA-256 57b040520654f5136fb5158df86470a634b6a713ee37608d43b04c00bb5ee5d1. Conciliación independiente MySQL y R2, antes y después de la limpieza, PASS A/B: dos tombstones y trazas de reserva/carga/descarga/retiro confirmados, sin duplicación, stock intacto, cero objetos R2 por prefijo sintético. FacturasProveedor se verificó por el proveedor sintético exacto, conforme al esquema físico.

## Limpieza y visual

Revocados los tres actores, roles, membresías y permisos; archivadas las dos empresas, historial preservado, temporizador detenido e inactivo, secreto QA_AUD05_EPHEMERAL eliminado; cinco secretos existentes y regla exclusiva qa conservados. Sin llaves ni contraseñas en evidencias.

La revisión de las seis capturas detectó metadatos adyacentes sin separación. La corrección es exclusivamente SCSS del componente existente; sin cambio HTML, lógica, backend, permisos o portal público. [Prueba visual aislada](https://github.com/solqaryn/Solqaryn/actions/runs/52681415920) comprobó editor/lector, 320/390/768/1280 px, nombre largo, controles y estados de carga/retiro; ocho vistas, dos casos, doce tarjetas verificadas, sin desbordes. Capturas largas móviles muestran la barra fija al desplazarse; no se afirma nuevo ensayo transversal del encabezado.

Runtime QA: Render dep-dcq85vvlot8c73ffg070 revisión 9e02cadc69d4074401fefbab079dc2cd815f621c; Vercel administrativo dpl_Dt9yU9amvchRPLAYk3eQqUPPHVEC revisión fac776710c89553896b61835d6b4485b0bdc72dd. Se conserva la aprobación funcional A/B del backend y HTML, sin repetir datos sintéticos. El CI de cierre comprueba revisiones, disponibilidad y denegación anónima.

## Cierre

Habilita AUD-06, sujeto al gate de evidencia y a la matriz canónica: 67/83 certificados, 9 diferidos autorizados y 7 activos. La raíz pública canónica HTTP 502/acceso permanece en AUD-11, sin cambios DNS. Sin emisión fiscal ni cobros reales, sin Dev/main/producción. [Conciliación estructurada](QA_AUD_05_CONCILIACION_CIERRE_2026-12-29.json).
