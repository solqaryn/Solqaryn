# AUTH-10 — Integración física de la cola privada de verificación por correo (QA)

Fecha UTC: 2026-12-31, 16:48. Alcance autorizado explícitamente por el propietario: SOLQARYN QA, Hostinger, base `solqaryn_qa`; producción, main, dev y demás entornos excluidos.

## Identidad y evidencia
- Candidato: `e3c0e6b6bd643f7732216898dbc443f76afac8a3`; migración `20261231162100_QaVerificacionContactoCorreoOutbox` (EF 10.0.12).
- [Esquema desechable: 5/5](https://github.com/solqaryn/Solqaryn/actions/runs/52999013948), [trabajador privado: 6/6](https://github.com/solqaryn/Solqaryn/actions/runs/53001010548), [principal SQL mínimo: 8/8](https://github.com/solqaryn/Solqaryn/actions/runs/53001623974), [paquete exacto](https://github.com/solqaryn/Solqaryn/actions/runs/53001789361). Compilación sin errores ni advertencias en pruebas de permisos.
- Hostinger MySQL 8.4.13; previo: 208 tablas, migración anterior `20261230053000_QaLiquidacionMonetaria`. No existían la cola ni las dos claves candidatas. Tipos/collation de las referencias comprobados. Migraciones automáticas desactivadas en el servicio Render QA.

## Ejecución y readback
Se ejecutaron únicamente los tres DDL aditivos autorizados del código de migración, con límite de espera de bloqueo y validación independiente por paso: claves únicas de titular en `UsuarioDesafiosContacto` y `CuentaClienteDesafiosContacto`, luego creación de `VerificacionContactoCorreoOutbox`. Se confirmó la huella previa/pos de ambas tablas relacionadas; ninguna fila de negocio fue modificada. Tras verificar dieciséis columnas, dos FK compuestas y cuatro CHECK obligatorios y cola vacía, se registró el ID exacto en `__EFMigrationsHistory`. Lectura posterior independiente confirmó sus cinco índices, las 209 tablas, 189 triggers originales, 3 empresas, 4 usuarios ERP, 0 clientes y 0 entregas pendientes. No se crearon cuentas, contenedores, copias completas, ni se abrieron puertos. Los cuatro contenedores preexistentes permanecieron activos. La disponibilidad del backend anterior posterior al DDL respondió `ready / connected`.

## Estado
Esquema aplicado y comprobado; no equivale a certificación de AUTH-10. Render QA inició despliegue `dep-dcr8f3ivcj2c73aki110` con `95ad0ce802485d661ba78445fc1d756a84a681cf` (única diferencia vs candidato aprobado: workflow de empaquetado). Al emitir esta acta aún compilaba; no se habilitó el transporte ni se activaron flags temporales. Falta ensayo real de verificación por correo con identidades sintéticas, revocación y limpieza documentada. Matriz 74/83; producción bloqueada.
