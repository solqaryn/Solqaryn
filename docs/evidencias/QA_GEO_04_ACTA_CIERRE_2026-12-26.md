# Acta de certificación GEO-04 — Documentos por país y finalidad

**Entorno:** QA exclusivo. **Fecha:** 26 de diciembre de 2026 (Honduras). **Candidato técnico:** `935f18541500240515b75393ba7712b5f1555e7d`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** Pruebas de aplicación, conciliación de evidencias y cierre coordinado aprobaron. No acredita despliegue de este esquema sobre la base activa.

## Alcance y contrato

- Catálogo de tipos documentales por país emisor y finalidad fiscal/personal; versiones, fuente explícita, máscara, límites, separadores, checksum acreditado y validación de revisión. Solo plataforma administra el catálogo. La validación de formato no acredita titularidad; no se importaron reglas reales por inferencia.
- Nuevos documentos protegidos con AES-256-GCM, nonce aleatorio, AAD por propietario/ámbito/versión y HMAC independiente y scoped para unicidad. Claves externas sin fallback; valores mínimos y enmascarados en DTO y auditoría. Históricos conservados, sin inferir titulares.
- Formularios de empresa, cliente, proveedor, perfil propio y configuración global; autorización efectiva y control de persistencia. Contactos protegidos no se asocian por coincidencias implícitas. Compras, ventas y facturación usan referencias explícitas; el dato fiscal se obtiene solo al emitir con autorización. La importación rechaza documentos antes de persistir vistas previas; alta protegida por formulario.
- Contrato propuesto: 171 tablas y 133 consultas de respaldo. Restricciones físicas, migración/rollback protegidos; se excluyen metadatos personales globales del respaldo empresarial, y se mantiene la custodia separada de claves.

## Controles dirigidos y regresiones

| Control | Resultado |
|---|---|
| Backend Release | 3,109/3,109 conciliadas: 2,830 anteriores y 279 recuperadas; 0 errores y 0 advertencias. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51904699441/job/160476235726). |
| MySQL aislado | 6/6, EF sin cambios pendientes, script exacto de la migración 20261226053000_QaDocumentosPais. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51904699441/job/160476235745). |
| Comercio y costeo | 17/23 iniciales verdes y 6/6 de costeo recuperadas con credencial del contenedor sintético; sin cambio de cálculos. [Anterior](https://github.com/solqaryn/Solqaryn/actions/runs/51904699441/job/160476235610), [recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51905582680/job/160478966449). |
| Frontend | 1,552/1,552, 177 archivos, calidad y auditoría aprobadas; paquete inicial 649.22 kB bajo límite 650 kB. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51904105955/job/160474251096). |
| Chromium | 3/3, catálogo plataforma, operaciones de cancelación/desactivación y empresas A/B; 16 anchos. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51905582680/job/160478966450). |
| Regresiones | [Caja](https://github.com/solqaryn/Solqaryn/actions/runs/51904699258) 22 backend, 6 interfaz y 1 recorrido real; [checkout](https://github.com/solqaryn/Solqaryn/actions/runs/51904699165) 2/2; [galería sucursales](https://github.com/solqaryn/Solqaryn/actions/runs/51904699159) 42/42; [propiedad comercial](https://github.com/solqaryn/Solqaryn/actions/runs/51904699192) 51/51 y EF; [Hostinger](https://github.com/solqaryn/Solqaryn/actions/runs/51904699175) auditoría de solo lectura. |
| Cierre coordinado | SUCCESS: [ejecución final](https://github.com/solqaryn/Solqaryn/actions/runs/51906694234). |

## Recuperación causal e integridad

Se corrigieron el espacio documental, la configuración tardía de la propiedad sombra EmpresaId en EF, el localizador de Chromium por rol semántico y la discordancia de contraseña del contenedor desechable de las seis pruebas de costeo. No fue un fallo de cálculo. Las validaciones se conciliaron por SHA y alcance, sin repetir lo aprobado. El cierre histórico se activó por colisión de una variable del plan; [registro V10](https://github.com/solqaryn/Solqaryn/actions/runs/51905582680/job/160478970665) omitido y [registro de cierre](https://github.com/solqaryn/Solqaryn/actions/runs/51905582680/job/160480442650) confirma que V10 y despliegue permanecieron omitidos. Se aisló la conciliación en una función, con invariantes de exclusión de flujos históricos.

- Artefactos: backend 17894963212, MySQL 17895273006, comercio anterior 17895156988, costeo 17896135446 y Chromium 17895133737. Los dos últimos corresponden exactamente a la recuperación de los nueve casos afectados.

## Estado de integración

No se aplicó DDL sobre la base QA activa, no hubo despliegue, DNS, producción, otras ramas ni datos reales. Integración de datos y recuperación de claves en GEO-10; despliegue con respaldo, restauración y validación en GEO-11. Matriz única: **20/83 certificados, 63 pendientes**, siguiente GEO-05, monedas normalizadas y base monetaria.
