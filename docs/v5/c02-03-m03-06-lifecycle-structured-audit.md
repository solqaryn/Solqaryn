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
