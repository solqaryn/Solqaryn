# C02-03.M03.06 - Auditoria durable y logs seguros del ciclo de vida aislado

## Alcance y limites

Esta unidad incorpora una frontera de auditoria NO AUTORIZANTE sobre recibos confirmados de C02-03.M03.04 y la cola durable aislada de C02-03.M03.05. Usa exclusivamente Oracle MySql.Data en MySQL 8.4 efimero loopback con esquema c0203_m0304_ seguido de 32 hex. No registra DI ni hosted workers, no expone HTTP ni proveedor, no modifica Empresa comercial, IAM, JWT live, QA, main o PROD.

## Reglas implementadas

- Persistencia: tabla V44C0203LifecycleAudit con clave primaria (TenantId,ResultRevision,AuditKind,AttemptCount), FK restrictiva hacia recibo inmutable, estado de resultado acotado y fecha UTC del servidor. Sin JWT, DSN, excepciones, PII ni tokens.
- Transaccion: consulta con FOR UPDATE de recibo, estado y cola; se verifica hash de recibo, estado, revision, intento y token de lease actual antes de registrar el hecho. La insercion y comprobacion de replay son atomicas en READ COMMITTED y disponen el reader antes del COMMIT.
- Eventos: Committed, Leased, Acknowledged, Retry, Quarantined. Cuarto intento con lease aun vigente devuelve Deferred y NO permite acreditar cuarentena anticipada; intento 5 nunca es creado.
- Idempotencia: reobservacion exacta retorna Replay sin nueva fila, colisiones incongruentes retornan Denied.
- Seguridad: rechaza tenant ajeno, DSN no efimera, token errado, recibo/cola incoherente y errores de estado; todo resultado expresa flags de permisos comerciales false.
- Logging: EventId fijo 20306, solo Status, Kind e intento acotado. Nada de identificador empresarial, actor, payload, clave, token, fuente DSN ni texto de error. ILogger no reemplaza el registro durable.
- Errores: fail-closed Unavailable ante caida de tabla/SQL, sin mutacion de recibos o cola. CancellationToken se propaga, sin captura insegura de secretos. La auditoria no autoriza ni realiza efectos comerciales.

## Evidencia A0-A5 y rollback

A0 requiere diff/contrato, tenancy, consumidores y rollback revisados.
A1 exige xUnit real Oracle MySQL 8.4 de persistencia, replay y resultados validos.
A2 exige adversariales tenant A/B, token invalido, tamper del hash, DSN no permitida y logs sin datos sensibles.
A3 exige recibos/leases/ACK/retry/quarantine reales, error parcial, recuperacion, no quinto intento e idempotencia.
A4 requiere GitHub CI exact SHA, Scope Lock, V5, Backend Release y MySQL. NO declarar PASS antes de su resultado.
A5 requiere Task distinta de autores/reparadores, evento BITACORA y readback PLAN H379 y COLA E379 en LISTO. No reivindicar worker comercial live/JWT live por una prueba de frontera aislada.
Rollback: git revert ordinario del changeset en dev. La prueba descarta SOLO su esquema efimero. Nunca migracion/despliegue productivo.


## Perfil auditado FULL MACRO: atomicidad y tokens liberados

Este perfil aislado crea AuditSchemaSql y luego instala ReceiptAuditTriggerSql, QueueCaptureAuditTriggerSql y QueueAuditTriggerSql ANTES de las operaciones. Los triggers persisten COMMITTED, LEASED, ACKNOWLEDGED, RETRY y QUARANTINED en la misma transaccion InnoDB que actualiza la fuente o la cola. Si la auditoria falla, la transaccion original hace rollback; no existe una ventana de escritura exitosa sin audit. El UPDATE de duplicado sin cambios no emite un evento ficticio.

El nuevo campo LastLeaseTokenHash persiste el SHA-256 del token de lease aleatorio en la cola y permanece tras ACK/retry/cuarentena; la tabla de auditoria almacena LeaseTokenHash, nunca token original. ObserveAsync no escribe: solo valida la evidencia ya registrada por el trigger y enlaza hash, tenant, revision, estado e intento. Un evento correcto preexistente retorna Replay; ausencia de evento retorna Unavailable. Tokens ajenos, cuarto intento falso, queue tampering y lease cruzado retornan Denied. Los logs ILogger conservan solo valores fijos y no identificadores sensibles.

Las fixtures certificadas de M03.04/M03.05 sin triggers se mantienen aisladas sin nueva dependencia. No registrar DI, HTTP, workers, migraciones de DB comercial, permisos de plataforma, QA, main o PROD. Prueba Oracle/MySQL 8.4: 23 eventos transaccionales, negativos de token incorrecto tras liberar lease y rollback de Store/Queue al eliminar tabla audit. Las pruebas nuevas y A0-A4 requieren SHA causal nuevo, A5 de Task independiente ajena a autores/reparadores. Revertir mediante git revert normal sobre dev, no reset.


## Reconciliacion CI MySQL 182/183: replay y fallo de journal

El job MySQL [48310813858](https://github.com/solqaryn/Solqaryn/actions/runs/48310813858) del commit `03825ea2` aprobo 182/183 pruebas. El unico FAIL fue una expectativa de prueba inconsistente en la linea 267: se exigia que `CaptureCommittedAsync(812)` retornase `true` despues de eliminar `V44C0203LifecycleAudit`. Cuando el perfil auditado instala el trigger AFTER UPDATE, incluso el UPDATE idempotente sin cambio debe pasar por la comprobacion del journal; sin tabla de auditoria, MySQL falla y el adaptador retorna `false` sin mutar los datos, conforme a fail-closed. La prueba original tenia una expectativa incorrecta; no debe modificarse el código productivo para aceptar operaciones sin evidencia.

La regresion ahora cubre las dos ramas: captura repetida con journal disponible (resultado true, recuento de 23 eventos invariable y cuarentena persistente) y recaptura sin journal (false, cuarentena/recibo sin cambio, no hay quinto intento). La anterior prueba de Store/ACK/Retry ante caida de journal permanece. No se eliminan aserciones de seguridad ni se alteran las otras suites. Se requiere nueva compilacion y MySQL real sobre el SHA actualizado antes de A5.

## V44 - ancla de recibo y orden causal del perfil auditado

El journal conserva ReceiptKeyHash en COMMITTED y cada evento de cola. Observe verifica el ancla COMMITTED, incluso ante alteracion coordinada de recibo y cola, y verifica el hash del evento observado. El trigger rechaza cambios de cola sin ancla concordante y transiciones si falta un terminal auditado valido para un recibo anterior del mismo tenant (incluida materializacion parcial). ACK/retry verifica tambien intento, estado y hash del token del lease, sin ampliar permisos. La prueba Oracle aislada incluye corrupcion privilegiada solo en fixture, restauracion del trigger, orden entre dos revisiones, dos consumidores concurrentes, recuperacion, replay, rechazo de lease alterado y regresiones de caida del journal. Las fixtures anteriores sin perfil auditado conservan su frontera; no se reabre M03.04/05 ni se cambia esquema comercial. La revision DEV01 no es A5 de este changeset; requiere CI exacta y A5 no autora. Rollback dev por revert del commit y recreacion del esquema efimero, sin datos comerciales.

## Cierre de la primera materializacion de la cola

El perfil auditado instala BEFORE INSERT en la cola, ademas de Receipt AFTER INSERT y Queue AFTER UPDATE. Cada materializacion verifica el mismo ancla COMMITTED por tenant/revision/hash/estado y exige estado inicial sin lease, intento previo, ACK ni cuarentena. Un ancla ausente, alterada, cruzada o tabla no disponible aborta el INSERT SELECT completo de InnoDB, tambien en el camino de duplicado. La prueba Oracle MySQL 8.4 agrega dos revisiones del mismo tenant, ancla ausente y corrupta, rollback total, recuperacion y replay sin nuevos eventos, aislamiento de otro tenant, inserciones directas invalidas y fallo de primera captura al caer el journal. No modifica el perfil M03.04/05 sin triggers ni habilita worker, DI, API o permisos comerciales. Revert ordinario del changeset; esquema efimero solamente. A0-A4 exact-SHA y A5 ajena siguen requeridos.

## Fencing de transiciones y perfil auditado explícito

El trigger de cola exige una transición real desde el lease anterior, con ancla histórica LEASED, intento, token/hash y vigencia del servidor; rechaza ACK tras retry o expiración, cambios de identidad o terminales, y retry/quarantine fuera de los límites. Se conserva la cuarentena del cuarto lease expirado y el replay sin mutación. El perfil aislado auditado se selecciona explícitamente en Store y Queue; antes de leer/replay/escribir, los tres triggers y sus cuerpos se verifican bajo la misma transacción con metadata locks. Ausencia o sustitución falla cerrado, incluso si el nombre coincide. Los perfiles históricos sin auditoría conservan su modo por defecto; no se activa DI ni proveedor comercial. La regresión Oracle MySQL añade casos negativos de ACK directo, expiración, triggers ausentes/sustituidos, replay sin ancla y restauración, sin quitar positivos de concurrencia, recuperación, tenant y rollback. A0 estático y revisión del diff antes de publicar; A1–A4 requieren CI exacta, A5 independiente de DEV02 y de los demás autores. Rollback: revert ordinario en dev, fixtures efímeras solamente.
