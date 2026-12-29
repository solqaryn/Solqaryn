# ADR QA PHY-01 — Caja física
Estado: certificado en QA. Rama exclusiva qa. [Acta de cierre](../evidencias/QA_PHY_01_ACTA_CIERRE_2026-12-28.md).

Se amplía Caja, sin segundo agregado de tesorería. EmpresaId es la autoridad existente; código normalizado y único por empresa; sucursal, almacén derivado de la ubicación y responsable de membresía activa. Se valida la cadena completa y los estados vigentes en transacción; las opciones sólo muestran referencias mínimas de la empresa autorizada. No hay concesión automática de permisos por ser responsable. Acciones preexistentes Caja Crear/Actualizar/Ver/Activar gobiernan las mutaciones y aperturas; auditoría estricta participa en la transacción. Identidad no se modifica durante turno activo.

Migración 20261228234000_QaCajaFisica, sólo aditiva, con campos nullable para preservar el histórico sin inferir asignaciones; unicidad y llaves compuestas más restricciones de completitud. El nuevo turno conserva snapshot de identidad al abrir. Turnos previos no se rellenan; sus saldos, usuarios, movimientos, fechas y arqueos permanecen intactos. Caja histórica sin identidad no puede abrir nuevo turno hasta asignación explícita; no bloquea cierre de turno previo ni lectura histórica. DDL debe ensayarse sobre copia aislada restaurada antes de aplicar a QA activa; no se admite rollback destructivo.

Frontend Finanzas / Caja y turnos: mismo panel y mismo motor; formulario dirigido, opciones filtradas, controles institucionales y rechazo de edición en turno activo. La información histórica no se deriva de la ubicación actual.

Pruebas obligatorias: MySQL real A/B, código duplicado y cruzado, ubicación hermana/ajena, membresía ajena e inactiva, permisos, turno activo, reintento de movimiento, cierre, traslado y snapshot histórico, DDL desde esquema previo con datos sintéticos, verificación de QA exacta, auditoría y limpieza. Sin producción, pagos reales, DNS, compras ni datos de clientes.
