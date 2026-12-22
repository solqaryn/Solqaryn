# QA-FN-04 P3 — Cierre en QA, 22 de diciembre de 2026

**Estado: aprobado el punto 3 en su alcance contractual.** No cierra QA-FN-04 ni sustituye los puntos siguientes. Rama `qa`, backend `20debd73c0d4225baec5be76537d5418f2965b4c`, [Render QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcl73rk0916s73d21g6g). Live a las 12:53 UTC. Se verificó el SHA servido tanto en Render como a través del dominio habitual de QA y la conexión de la API con MySQL de Hostinger. Sin migración, sin recompilar Vercel ni intervenir producción.

## Backend y MySQL aislado

- [Candidato integrado](https://github.com/solqaryn/Solqaryn/actions/runs/51060928571/job/157657085180): 2,929 pruebas de backend aprobadas; compilación Release y paridad EF aprobadas. Pasaron los seis grupos: configuración activa por empresa, naturaleza e historial, protección de cuentas usadas, fecha documental frente a fecha contable, cierre concurrente y retroactividad, y uso y baja lógica de centros de costo. [Diagnóstico y detalle](./QA_FN_04_P3_VERIFICACION_AISLADA_2026-12-22.md).
- [Cierre coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/51060928571/job/157659164116): aprobado; reutiliza frontend y cuatro barridos del [CI previo](https://github.com/solqaryn/Solqaryn/actions/runs/50968416970), sin repetirlos. Se reutilizó [la verificación de Hostinger](https://github.com/solqaryn/Solqaryn/actions/runs/50978861873/job/157381833013), con esquema y configuración de destino sin cambios. El [Oracle legado](https://github.com/solqaryn/Solqaryn/actions/runs/51060927871/job/157656741323) sigue rojo por DNS del destino retirado Aiven; no se contabiliza como aprobado ni se hizo depender el despliegue de ese destino.

## Verificación en QA desplegado

- Empresas sintéticas 195 y 196. Antes de cualquier operación, se confirmó el SHA, disponibilidad y el inventario de MySQL QA: 147 tablas, 127 migraciones y 35 triggers.
- En la empresa 195, asiento sintético n.º 7, período n.º 7 y cuenta de ingresos n.º 21. Debe y Haber conciliados a L23.00 en MySQL. Las líneas correspondientes de activos e ingresos conservaron L23.00 en los estados, incluso después de desactivar la cuenta. El mismo asiento se mantuvo sin duplicación; no se reinició el recorrido.
- La reclasificación de la cuenta en uso dio **409**; usuario lector **403** y empresa ajena **404**. La cuenta libre de la empresa 196 sí admitió reclasificación, y sus informes no mostraron la cuenta de la 195. No se tocaron registros de empresas operativas.
- La primera prueba asumía que el total histórico del Balance General coincidía con el importe de un único asiento. Se corrigió la expectativa y se conciliaron **las líneas de las mismas cuentas**. Se conservaron los documentos originales, se cerraron ambos períodos de prueba y se comprobó la revocación de usuarios, roles y membresías temporales en ambos pases. Marcadores finales: `QA_FN04_P3_LIVE_PASS` y `QA_FN04_P3_REVOCACION_PASS`.

No se repitió el alta administrativa ya acreditada. No se añadieron reapertura, distribución por partida, imputación ni reportes nuevos por centro, no exigidos por el contrato actual. Concurrencia y centros se acreditaron en el entorno aislado; no se declaran repetidos en QA desplegado.
