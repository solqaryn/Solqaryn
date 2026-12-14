# QA-UI-01 — Lote 33 transferencias LIVE

## 2026-12-14 Honduras — Lote 33: estabilización del despliegue antes de mutaciones

- Run 49285227646, SHA `fb99a159f7373b6e0ae24cbf285bb6aedccfed91`: causal 151638030345 SUCCESS, Scope Lock y sintaxis, identidad causal, preflight público y provisión sintética PASS. Backend servido f56ef7baddc72578255e8bc346625480dfa5ecbc y frontend c1ccbb7a9a899239136fb79a996c0073b4e5d66d al primer control. El job 151638125189 falló por cambio de identidad antes de ejecutar el navegador y las mutaciones comerciales. Revocación transaccional e independiente PASS. No se ejecutó alta de producto, stock ni transferencia.
- Causa: el frontend puede actualizarse automáticamente durante la preparación; una identidad equivalente anterior no acredita estabilidad operativa. Se exige frontend servido igual al HEAD de la ejecución y estado Vercel exitoso; se verifica backend equivalente por ancestro y diff de código y guardas. Render QA tiene autoDeployTrigger checksPass y último deploy LIVE f56ef7b, por lo que no se exige un despliegue del propio workflow antes de que termine. Se fija la pareja de identidades después de provisión sintética y antes de toda operación de negocio, tras nueva comprobación exacta de QA y huella pública. La igualdad de identidades durante las operaciones y al final permanece obligatoria. Sin reintentos de mutaciones ni relajación de aislamiento, conciliaciones o revocación.
- Se fija la cadena exacta BASE → PARENT → primer candidato → primera recuperación → segunda recuperación. Sin cambios de aplicación, infraestructura, esquema ni empresas preexistentes. 86/150 certificadas, lotes 01–32 intactos. Lote 33 pendiente LIVE. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

## 2026-12-14 Honduras — Recuperación lote 33: identidad documental exacta

- Run 49284640231, SHA `c1ccbb7a9a899239136fb79a996c0073b4e5d66d`: causal 151636009661 SUCCESS; 151636060818 FAILURE en preflight de ascendencia documental (`Exact documentary parent`). Se consultó identidad MySQL en lectura, pero la excepción precede a creación del journal, provisión de identidades, navegador y mutaciones; no hay certificación LIVE.
- Causa: el conjunto exacto de cuatro documentos de 2e7325e..f56ef7b nombraba incorrectamente el expediente de lotes 31–32. Se verifica el conjunto real de GitHub y se fija la cadena BASE → PARENT → candidato fallido → recuperación con tres comparaciones exactas, diff --check, equivalencia de frontend/backend/guardas y HEAD QA. Los seis archivos originales se verifican sin omisiones. Los dos jobs se vinculan al padre exacto fallido y mantienen el CI causal 49228912514; no se desactiva ninguna aserción ni control de datos, seguridad, geometría o Kardex.
- 86/150 certificadas, lotes 01–32 preservados. Sin cambios de aplicación, esquema, IAM, empresas, proveedores o ramas; MAPA_ARQUITECTURA: SIN_CAMBIO. Lote 33 pendiente del resultado LIVE y conciliación. Revert del changeset como rollback.

## 2026-12-14 Honduras — Lote 33: certificación LIVE de transferencias de inventario

- Causal aprobado: 49228912514, SHA 2e7325e049fb275408ed15964eaddf7248034078, 2836 backend, 34 unitarias de inventario, 105 visuales, 2400/2400 barrido y smoke; HEAD documental f56ef7baddc72578255e8bc346625480dfa5ecbc equivalente. Se conservan las 86/150 rutas certificadas y los lotes 01–32.
- Se incorpora arnés dirigido de tres rutas: alta y edición por UI con confirmación institucional y POST 201/PUT 200; detalle y acciones reales Solicitar, Aprobar, Despachar, Registrar recepción, con seis mutaciones autorizadas por identidad empresarial, ruta, verbo y payload exactos. Relectura por API tras cada operación, rechazo local de recepción que no cuadra, saldo inicial 12/0, tránsito 7/0+5 y recepción 7/5 sin tránsito residual. Auditoría de 16 anchos por ruta, seis capturas, acceso anónimo y empresa B de solo lectura.
- MySQL: conciliación de producto y dos existencias, un documento y una línea recibida, dos Kardex físicos correlacionados (salida 12→7 y entrada 0→5), B sin datos; verificación de identidad estable del despliegue, versión y topología V12, protección de resolución pública, revocación transaccional y comprobación independiente. No se introducen migraciones ni se modifican empresas preexistentes; navegador bloquea orígenes ajenos al QA, mutaciones no previstas y operaciones de proveedores.
- Solo arnés, workflow QA y documentación. Se reutilizan controles causales aprobados sin reejecutar el barrido general; prueba LIVE y conciliación pendientes de resultado real. No se suma ninguna certificación al publicar el candidato. Sin cambios de aplicación, esquema, infraestructura o arquitectura; MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

### Rutas dirigidas

- `/inventario/transferencias/nueva`
- `/inventario/transferencias/1/editar`
- `/inventario/transferencias/1`

El dictamen definitivo exige éxito de la ejecución, conciliaciones y revocación, además de revisión de la evidencia. No acredita todavía cancelación positiva en tránsito ni recepción con discrepancias reales; el alcance de estas rutas incluye el ciclo positivo completo y el rechazo local de cantidades incoherentes, conservando pruebas de cancelación y discrepancias del backend causal.
