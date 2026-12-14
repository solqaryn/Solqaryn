# QA-UI-01 — Lote 33 transferencias LIVE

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
