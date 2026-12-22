# QA-FN-04 P3 — verificación de cuentas, períodos y centros en uso

**Corrección verificada en MySQL aislado; pendiente de integrar y verificar en QA desplegado.** No certifica QA-FN-04 en conjunto.

- [Diagnóstico](https://github.com/solqaryn/Solqaryn/actions/runs/51055036596/job/157636566008): la API aceptó reclasificar una cuenta con un asiento ya registrado (HTTP 200). Los estados leen el tipo de la cuenta para determinar su naturaleza y clasificación, por lo que cambiarlo puede alterar informes históricos sin cambiar las partidas. La operación con sucursal ajena se rechazó correctamente con 403 y sin persistir; el guion inicial no contemplaba ese código.
- [Corrección candidata y seis controles dirigidos, aprobados](https://github.com/solqaryn/Solqaryn/actions/runs/51055855860/job/157639370145), revisión `0673c57706a3d0713ffc2173b3d8dbf35bd2b587`. El cambio de código se aplicó **solo en el runner**, no al código de la rama ni al backend activo. Bloquea el cambio de tipo si hay partidas contabilizadas o una configuración contable activa que usa la cuenta. Permite reclasificar una cuenta libre y conserva las validaciones existentes.

| Control | Resultado en MySQL aislado |
| --- | --- |
| Plan de cuentas | Jerarquía padre/hija; rechazo de asientos en cuentas inactivas, no aptas o ajenas; los saldos históricos de cuentas desactivadas permanecen visibles y su naturaleza concilia con Balance General y Estado de Resultados. |
| Cuenta con partidas | Reclasificación rechazada; cifras históricas conservadas. |
| Configuración por empresa | Mismo tipo de evento configurado por separado en A/B. Se impide reclasificar una cuenta activa en esa configuración y se conservan ambas referencias. |
| Fecha de origen | Una compra confirmada mantuvo su fecha documental, y el asiento usó la fecha contable de un período abierto distinto, con vínculo persistente al origen. |
| Períodos | Sin período y después del cierre: rechazo. Cuatro carreras cierre/alta conciliadas contra las filas persistidas; una alta tardía se rechazó en cada caso. Retroactividad admitida en un período abierto y rechazada después de cerrarlo. No se habilitó reapertura. |
| Centros | Sucursal propia, filtros de activos, desactivación, conservación de vínculo e historial en baja lógica y rechazo de una sucursal de otra empresa. Unidad de negocio es una categoría sin vínculo estructural propio. |

No se agregó imputación a partidas ni distribución por centro: el contrato vigente no las implementa ni las exige en este alcance. Se reutiliza la evidencia administrativa del lote 20 y el [cierre P2 de reglas contables](QA_FN_04_P2_CIERRE_QA_2026-12-22.md). Sin DDL, datos de Hostinger, Render, Vercel ni producción modificados. No se repitieron barridos visuales.
