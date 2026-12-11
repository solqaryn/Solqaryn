# C06-04.M03.05 — Portal de cliente: frontera segura de despacho (incremento R2)

Autor: SOLQARYN PRIMARY DEV 01 JAVIER. Fuente V5 FINAL; dev exclusivo; PROJECT_SCOPE_LOCK=STRICT.

## A0 y alcance

Se incorpora una frontera Application `C0604PortalWorkDispatchBoundary` con puerto `IC0604PortalWorkQueue` y pruebas xUnit. Consume el gate existente `C0604PortalClienteAuthorizationGate`, cuya propiedad `GrantsWrite` es siempre falsa. No se registra un puerto en DI, no se crea API, worker alojado, cron, outbox MySQL, proveedor externo, email, pedido, reserva, pago o despliegue. El código no expone PII ni credenciales. La cola real queda deliberadamente **sin activación**, porque no existe una prueba de autorización runtime firmada y deduplicación persistente para este scope. Esta entrega es un checkpoint auténtico de código seguro, **no M03.05 terminado**.

## A1–A3

Se agregan xUnit con denegaciones sobre operaciones no permitidas, claves idempotentes inválidas/hostiles, UTC ausente, versión inválida, roles autoatribuidos, solicitud de escritura o entrega externa, error de evidencia y cancelación; se verifica que no llega ningún enqueue al puerto. El camino nominal también deniega en ausencia de permisos vigentes, incluso si la información estructural es aparentemente favorable. Las pruebas de backend y seguridad deben ejecutarse en GitHub Actions del SHA causal. Estas pruebas son in-process, NO_APLICA para MySQL/HTTP/Chromium de este diff, pero el cierre del scope R2 completo **sí exige** integración real: JWT CUSTOMER, tenant A/B, RBAC, ownership, revocación, CAS durable, idempotencia atómica, retry/dead-letter y worker con proveedor auditado. No simular un PASS.

## A4, A5 y reversión

Verificar Scope Lock, V5, .NET Release/xUnit y seguridad en el SHA exacto con logs, además de readback de PLAN/COLA/BITACORA. Mantener VALIDANDO mientras la integración productiva autorizada y los criterios P1 permanezcan sin acreditar. A5 por otra Task Javier distinta. Revertir con commit Git normal conservando trabajos concurrentes e historial, nunca force-push ni borrar registros.

## V22 — Corrección adversarial de cancelación posterior al await (2026-11-20)

Una fuente confiable puede completar una lectura después de que el llamante cancele, sin lanzar excepción. El límite Application comprueba ahora el CancellationToken inmediatamente después del preflight asíncrono y antes de decidir si una operación puede despacharse; un test xUnit reproduce la carrera (cancelación al leer evidencia), exige OperationCanceledException y verifica cero llamadas a la cola. El test falla con la versión anterior al cambio. No se activa cola, adaptador ni escritura y no se afirma integración JWT/HTTP/MySQL real por este diff aislado. El cierre global R2 sigue pendiente de autenticación CUSTOMER real, control de tenant A/B, idempotencia durable y worker probado. Scope Lock, V5, backend Release/xUnit y seguridad requieren GitHub Actions SUCCESS en el SHA publicado; A5 por otra Task Javier; no QA/main/PROD.

## V22 — incremento MySQL 8.4 durable y aislado (2026-11-20)

La clase Infrastructure `C0604IsolatedMySqlDurableQueue` implementa SQL InnoDB real pero queda **sin DI, sin HTTP, sin scheduler, sin migración productiva y sin proveedor**. La tabla `v22_c0604_portal_work` se crea y elimina únicamente en el servicio MySQL 8.4 efímero de GitHub Actions. Se verifica deduplicación atómica `UNIQUE(tenant_id,idempotency_key)`, colisiones de payload, aislamiento por empresa A/B, lease único con `FOR UPDATE SKIP LOCKED`, rechazo de ACK de otro tenant/worker, lease vencido, reintentos y DEAD al agotar intentos. El test de integración genérico sin variable no acredita MySQL; solo el workflow dirigido exige MySQL 8.4 y TRX real con cero fallos.

La propiedad `trustedTenantId` **no autentica al cliente**: antes de conectar el adaptador de runtime siguen siendo obligatorias sesión firmada CUSTOMER/JWT, verificación de pertenencia/RBAC y propiedad de recurso, migración controlada, proveedor/worker con entrega verificable, auditoría, pruebas HTTP/tenant A/B/revocación, rollback, CI exact SHA y A5 independiente. Este cambio no acredita la fase M03.05 completa ni autoriza el despacho a clientes.

## V22 - Reparacion real P2: lease final expirado sin ACK (2026-11-20)

La cola aislada tenia un defecto de recuperacion: TryLeaseAsync filtraba attempts < maxAttempts, de modo que un worker que moria tras recibir el ultimo intento dejaba para siempre la fila LEASED cuando vencia el tiempo, en vez de registrar DEAD. El nuevo UPDATE InnoDB, dentro de la misma transaccion y condicionado por tenant_id, marca DEAD exclusivamente los ultimos leases caducados; no reenvia nada al proveedor ni rebaja la proteccion de tenant.

La prueba adversarial real MySQL 8.4 reserva tenant 15, simula caida sin ACK en el intento final, verifica que tenant 16 no modifica esa fila, rechaza ACK tardio y exige DEAD/attempts=1 con cero redespachos. Antes de la correccion, la expectativa de estado DEAD fallaba; despues debe pasar en GitHub-hosted con C0604_MYSQL84_TEST y el TRX dirigido. Sigue sin existir integracion CUSTOMER JWT/RBAC, API HTTP y worker externo: VALIDANDO; NO LISTO/A5 hasta completar A0-A4 globales y revision distinta. Rollback: revert normal de este commit sin tocar datos reales ni historial.

## V22 — P2: ACK antiguo del mismo worker no puede cerrar otro lease (2026-11-20)

La reentrega podia asignarse al MISMO `workerId` tras vencimiento del lease original; `SettleAsync` solo verificaba tenant, workId, workerId y vencimiento actual, lo que permitia que un ACK rezagado del primer intento marcara DONE el segundo intento. Se exige ahora `expectedAttempt` obtenido de `LeasedWork.Attempt` y CAS SQL InnoDB `attempts=@attempt` en el mismo UPDATE de resultado. No se acepta intento 0, fuera de 1..10 ni mayor que maxAttempts; el worker solo puede confirmar la entrega que realmente adquirio. No se añade HTTP, DI, proveedor, scheduler ni dato productivo.

Prueba adversarial dedicada MySQL 8.4 efimero: tenant 17 reserva, recibe lease #1, caduca, `worker_shared` readquiere lease #2, ACK obsoleto de #1 retorna false y ACK #2 retorna true, estado durable DONE/attempts=2; las regresiones de tenant 11/12/14/15 y dead-letter siguen activas. El codigo anterior permitiria el ACK obsoleto. Riesgo R2; exigir GitHub Actions exact-SHA C0604_MYSQL84_TEST, 0 FAIL/0 SKIPPED, Backend Release, seguridad, Scope Lock y V5. Mantener VALIDANDO: siguen faltando JWT CUSTOMER/RBAC, HTTP, worker/proveedor real y auditoria para A0-A4 global; A5 independiente, sin QA/main/PROD. Rollback por revert normal con HEAD revalidado y bitacora preservada.

## V22 — R2: clave de idempotencia con alias de colacion (20 noviembre 2026)

El indice InnoDB `utf8mb4_0900_ai_ci` considera iguales `request_0001` y `REQUEST_0001`, aunque no sean la misma solicitud exacta. Antes `ReserveAsync` comparaba recurso, operacion y version, pero omitia la clave de idempotencia original: podia afirmar `Duplicate` para una clave distinta. Ahora la lectura transaccional `FOR UPDATE` incorpora `idempotency_key` y exige comparacion ordinal; un alias retorna `Conflict`, sin atribuirse el trabajo de otra solicitud. El test fija la colacion adversarial en MySQL efimero y falla sobre el codigo previo. No hay nueva tabla de produccion, DI, JWT, HTTP, worker ni proveedor real. Seguir VALIDANDO con A0-A4 globales incompletas y A5 independiente pendiente. Verificar en GitHub Actions job dirigido MySQL 8.4, Backend Release, Scope Lock, V5 y seguridad exact-SHA; NO certificar RUN pendiente. Rollback: revert normal.

## V5 — R2: identidad exacta del titular de lease (24 noviembre 2026)

La tabla InnoDB de la cola aislada usa una colación insensible a mayúsculas. El CAS de `SettleAsync` ahora compara el titular persistido y el parámetro como cadenas binarias, además de tenant, ID, intento y vencimiento; `WORKER_A` no puede confirmar el lease de `worker_A`. La regresión en el fixture MySQL 8.4 mantiene los negativos de tenant y de intento y verifica que el titular original todavía puede completar el flujo. No se activa DI, HTTP, JWT CUSTOMER, proveedor ni entrega externa. CI dirigida exact-SHA y A5 independiente requeridas; conservar VALIDANDO mientras falte la integración del worker/proveedor. Reversión normal por Git.

## V5 — R2: recuperación durable al reducir el límite de reintentos (24 noviembre 2026)

Si un trabajo PENDING ya consumió tantos intentos como el nuevo límite, el selector anterior lo excluía indefinidamente sin llevarlo a DEAD. La limpieza transaccional InnoDB ahora incluye PENDING agotados del tenant autorizado además de leases vencidos; los leases vigentes y los otros tenants quedan intactos. La regresión del fixture MySQL 8.4 existente crea trabajos de dos tenants con NACK y reduce el límite solo para uno, verifica DEAD, ausencia de redespacho al volver a elevar el límite, PENDING ajeno y conservación/ACK del lease vigente. A0: cambio acotado de Infrastructure, prueba y documentación, sin esquema, API, DI, JWT/RBAC, proveedor ni datos productivos. No se afirma PASS de la nueva CI hasta ejecución real dirigida exact-SHA. El alcance global sigue VALIDANDO; falta integración CUSTOMER JWT/RBAC/ownership y worker/proveedor autorizado. A5 independiente; rollback normal de Git.

## 2026-12-07 — D08: backpressure transaccional por empresa y operacion

La cola InnoDB aislada exige un limite positivo suministrado por politica de servidor para cada tenant/operacion, sin default comercial. Una fila de exclusion InnoDB por tenant/operacion serializa reservas concurrentes; la nueva insercion se revierte si PENDING+LEASED excede el limite. Los replays exactos y conflictos existentes mantienen su respuesta; DONE/DEAD no consumen capacidad activa. La cuota no es autorizacion de cliente ni purga de historia. El esquema adicional se crea exclusivamente en el fixture MySQL efimero dirigido; ninguna migracion de producto ni registro DI. Prueba causal: conexiones concurrentes y clientes distintos, cuota llena, replay/conflicto, otra operacion/empresa, capacidad recuperada y ausencia de fila para reserva rechazada. CI y A5 aun pendientes; permanece VALIDANDO por JWT CUSTOMER, RBAC/ownership y worker/proveedor real. Rollback git revert ordinario DEV.


## 2026-12-08 — R2: identidad de cliente exacta con colacion no binaria

La igualdad SQL por colacion no debe decidir propiedad: una tabla con customer_id no binario puede confundir alias de mayusculas y atribuirles el replay, lease, ACK o dead-letter de otro cliente. La reserva compara tambien el titular persistido de forma ordinal; las cuatro fronteras SQL de lease, recuperacion y settlement preservan el predicado indexado y exigen igualdad binaria del titular. El fixture MySQL 8.4 efimero conserva todas las pruebas anteriores y al final altera solamente la colacion de su propia tabla para probar conflicto del alias, replay exacto, denegacion de lease y ACK ajenos, no mutacion por recuperacion agotada y reentrega/ACK del titular real. No se cambia el esquema comercial ni se concede autorizacion CUSTOMER; sin DI, proveedor o despacho real. R2; CI causal exact SHA pendiente, A0-A4 globales incompletas, A5 independiente pendiente. Rollback git revert ordinario en dev.


## 2026-12-08 — R2: resultados tipados del puerto de reserva durable

El puerto Application antes devolvia ValueTask sin resultado y la frontera afirmaba QUEUED sin distinguir rechazo, conflicto, replay o capacidad agotada. El puerto ahora devuelve los cinco resultados de reserva; solo Stored implica una nueva fila. Un adaptador Infrastructure aislado llama al ReserveAsync real y traduce sus resultados sin inventar autoridad: el tenant y cliente se vinculan exclusivamente desde un contexto que debera estar autenticado y autorizado en servidor. No se registra en DI, no se cambia GrantsWrite=false ni se activa despacho, proveedor o migracion comercial. Se agregan seis casos de mapeo (incluido enum desconocido fail-closed) y se extiende el Fact MySQL 8.4 efimero con dos tenants, replay, conflicto, cuota, rechazo y lectura/settlement del titular. No se acreditan JWT, grants, ownership de recurso ni consumo real. CI exact-SHA nueva y A5 independiente pendientes; mantener VALIDANDO. Rollback revert ordinario dev.


## 2026-12-08 — R2: identidad CUSTOMER vinculada a cuenta persistida

El preflight consumido por AuthorizationGate y DispatchBoundary comparaba el cliente verificado con el propietario del recurso y la cuenta con el cliente persistido, pero no vinculaba ambos clientes entre sí. Una evidencia estructuralmente coherente con recurso del cliente 102 y cuenta/sesion del cliente 101 de la misma empresa podia alcanzar el codigo de preflight favorable. La nueva igualdad explicita de identidad deniega esa mezcla. Dos regresiones xUnit en Application y AuthorizationGate, con negativos y control positivo, sin conceder acceso ni cambiar GrantsWrite=false. No se afirma explotabilidad HTTP actual: no hay adaptador runtime registrado. Sin cambio de API, schema, DI, JWT, grants, worker ni datos reales. CI exacta pendiente; el cierre exige JWT CUSTOMER real, grant por operacion, ownership/version y revalidacion durante consumo autorizado. A5 independiente. Rollback git revert ordinario dev.


## 2026-12-08 — R2: reserva vinculada a la decisión por recurso, operación y versión

El adaptador aislado Infrastructure antes vinculaba únicamente empresa y cliente, pero admitía cualquier operación válida y cualquier recurso/version en el comando posterior. Ahora exige el recurso, operación y versión de la decisión del servidor al construirlo y deniega sustituciones ordinales antes de I/O. La prueba MySQL 8.4 existente verifica negativos de recurso, operación y versión, una única fila durable, replay y conflicto entre decisiones separadas; preserva tenant A/B y capacidad. El adaptador sigue sin DI: no autentica JWT, no crea grants ni acredita autorización persistida o revalidación en consumo. No activa proveedor, despacho, esquema comercial ni permisos. CI exact-SHA pendiente, A0 localizado, A1–A4 integrales y A5 independiente pendientes. Rollback git revert ordinario dev.


## 2026-12-10 — R1: contrato transaccional previo a mutaciones de la cola aislada

La cola requiere tablas base InnoDB sin triggers y cercos unicos exactos para reserva, cuota y lease. Un cambio de engine, trigger o perdida de indice no debe producir una reserva aparentemente durable ni permitir mutacion de trabajo. El adaptador fija metadata mediante lectura dentro de la transaccion, verifica engine/tipo/trigger e indices completos y falla antes del DML. Settle usa la misma transaccion y fence de intento/tenant/cliente. Readback ambiguo o payload insertado alterado revierte. El fixture real de MySQL8.4 efimero incluye negativos MyISAM, trigger y perdida de unicidad, y control positivo despues de restaurar el contrato; no se ejecuta DDL de producto. Revisión estatica del codigo y fixture, CI causal pendiente (sin .NET ni MySQL local). No afirmar reproduccion runtime nueva ni activar DI/worker, grants, proveedor o migracion. CUSTOMER JWT/RBAC/ownership/consumer autorizado siguen pendientes; A5 independiente de todos los autores. Rollback: revert ordinario dev.


### R1 DEV06 — contrato persistido previo al lease (2026-12-10)

La cola aislada valida la fila seleccionada bajo lock antes de entregar trabajo: ID, recurso, operación permitida, clave y digest, versión, intentos y forma canónica del estado/lease. Las transiciones de agotamiento y settlement exigen estado binario exacto. Si la fila candidata no cumple el contrato, la transacción falla sin entregar trabajo. La fixture efímera MySQL 8.4 introduce ocho mutaciones de datos y verifica rechazo/ausencia de lease, restauración, ACK legítimo, replay y tenant B; no modifica esquemas ni datos reales. Revisión estática del contraejemplo; pruebas nuevas pendientes de CI exacta, no ejecutadas localmente. Sigue sin DI ni proveedor; falta autorización CUSTOMER, ownership/version y consumidor real con política aprobada. Reversión por revert del lote, sin alterar datos ni grants.
