# C11-03.M06.06 — rescate V22 de cierre de Outbox

**Riesgo R2; alcance de la acción PLAN D1693:** cerrar estado y liberar lote únicamente con evidencia suficiente. No se ejecuta liberación artificial.

## Incremento verificable (solo dev)
- Se añade test xUnit `C1103M0606ReplayOrderMysql84Tests` contra Oracle EF y MySQL 8.4 efímero, con una base aleatoria y eliminación al finalizar. Simula transporte que recibe un mensaje y devuelve timeout ambiguo, reintento posterior con la misma clave, ejecución ordenada del segundo evento A, exclusión completa de B, CAS de ACK stale y protección de datos del error persistido.
- El transporte es **simulado** y su deduplicación es una propiedad del destinatario simulado; **NO** acredita un proveedor real, webhook comercial ni entrega exactly-once del runtime.
- CI GitHub-hosted dirigida requiere `net10.0` Release, MySQL físico 8.4, TRX exactamente 1/1 aprobado, 0 failed, 0 notExecuted, Scope Lock exact-SHA. Un job en curso o SKIPPED no es PASS.
- Predecesoras M05.01–06, M06.01–05 y C10-04.M06.06 constan LISTO+A5 por evidencia del plan, pero esto **no reemplaza** la acreditación acumulativa del outbox productivo.

## LIMITACION_FASE y puerta de cierre
- No se certifica aún JWT/RBAC real por tenant, la cadena HTTP/worker/proveedor real, deduplicación persistida en el consumidor, monitorización SLO, firma/revocación, ni la liberación de la siguiente fase.
- `PLAN H=VALIDANDO` hasta superar A0–A4 causales de cierre, integraciones pertinentes y checks requeridos exact-SHA. A5 por otra Task Javier distinta del autor. No QA/main/PROD, pagos, secretos o infraestructura.
- Rollback mediante commit `git revert` no destructivo del changeset aditivo, preservando BITACORA y cambios concurrentes.

## V22 DEV05: prevenir reclamación duradera con tiempo UTC sin representación de reintento

Defecto causal R2: `RunTenantAsync` permitía `nowUtc` UTC cercano a `DateTime.MaxValue`. Tras reclamar y marcar un evento como `Procesando` en MySQL, un fallo del transporte activaba `nowUtc.Add(retryDelay)`, que lanzaba `ArgumentOutOfRangeException`. La reclamación quedaba duradera en `Procesando` sin ACK ni `RegistrarFallo`, hasta recuperar un claim stale. La corrección valida el intervalo UTC de reintento **antes de reclamar** tanto en el worker opt-in como en la fachada de auditoría; ningún secreto ni texto del proveedor se devuelve.

Prueba dirigida nueva en GitHub-hosted con Oracle EF + MySQL 8.4 efímero: insertar evento real; exigir rechazo de la ventana de desbordamiento tanto en worker como en fachada, `Intentos=0`, estado `Pendiente`, ningún envío ni reclamo; después ejecutar una ventana válida y confirmar entrega persistida. El workflow exige TRX **2/2**, sin `failed` ni `notExecuted`, además de Scope Lock y los checks R2 pertinentes exact-SHA. No se introduce DI, endpoint público, proveedor externo, JWT real, despliegue, pago, cambio de esquema ni consumidor persistente. Límite: **M06.06 permanece VALIDANDO** hasta demostrar la cadena global transport/HTTP/RBAC/tenant y A0-A4 y A5 independiente. `CHANGELOG_AI.md` se deja intacto para evitar truncar su histórico extenso; la evidencia aditiva se conserva aquí y en BITACORA. Rollback: `git revert` ordinario del commit causal, sin force-push.

## V23 DEV05: revisión integral del lote antes de cualquier envío

Hipótesis nueva de seguridad R2: si un adaptador del repositorio devolvía el
mensaje A seguido de uno ajeno B, el worker validaba B **después** de enviar A,
permitiendo un efecto parcial antes de detectar la violación contractual.
También podía enviar un lote mayor que `maximumBatch` si el adaptador
incumplía su contrato. El worker ahora valida de forma completa la identidad
tenant, los intentos y el límite de tamaño ANTES de invocar cualquier
transporte. Devuelve códigos constantes sin payload/PII ante anomalías y
conserva recuperación stale de los claims previamente durables.

Dos pruebas xUnit adversariales con Moq fuerzan `[A,B]` y un lote de dos
cuando se pidió uno, y exigen cero envíos, cero ACK cruzados y cero fallos
registrados. Son pruebas de contrato con adaptador defectuoso, **no** una
certificación de MySQL ni de un proveedor externo. Se deben comprobar también
la suite de integración REAL MySQL 8.4 ya existente, Scope Lock, seguridad y
backend Release en GitHub-hosted sobre el nuevo SHA. Un check en curso no
equivale a PASS. No se conecta un transporte productivo ni se libera M06.06;
JWT/RBAC end-to-end, deduplicación real del proveedor y A5 independiente
continúan pendientes. Rollback: `git revert` normal del commit, sin force-push.


## V23 DEV05: fallo de confirmacion SQL posterior al envio (R2)

Hipotesis causal distinta: el `try/catch` del worker incluia tanto la llamada
al transporte como `MarcarEntregadoAsync`. Cuando el proveedor ya habia aceptado
un evento pero el ACK SQL lanzaba una excepcion, se interpretaba incorrectamente
como fallo del transporte y se intentaba `RegistrarFalloAsync`, provocando
reintentos anticipados y posible doble efecto externo. Se separan fronteras:
solo una excepcion de `SendAsync` activa el retry/dead-letter seguro; una
excepcion del ACK de persistencia propaga el resultado incierto y deja que
los claims CAS/stale recuperen el mensaje. El consumidor remoto sigue necesitando
idempotencia por (tenant,clave). No se promete entrega exactly-once.

Se agregan dos xUnit adversariales: ACK SQL incierto despues de envio exitoso
sin `RegistrarFalloAsync`, y timeout real del transporte con exactamente un
retry saneado. El workflow dirigido GitHub-hosted ahora se activa por cambios
del worker o de estas pruebas y exige 2/2 pruebas fisicas Oracle MySQL 8.4 y
4/4 pruebas de contrato sin FAIL/SKIP. Verificar CI exact-SHA, Scope Lock y
V5. El cambio no introduce provider live, DI, endpoint nuevo, JWT/RBAC del
relay ni modifica bases productivas: conservar VALIDANDO hasta cerrar A0-A4
y A5 independiente. Rollback: git revert fast-forward de este changeset.

## V23 DEV05: validar estado y duplicados de claim ANTES de cualquier efecto externo

Nueva hipotesis causal R2 distinta de errores de ACK y lotes cruzados: un adaptador
que devolviera una fila ya Entregada con Intentos > 0 podia provocar
un segundo envio ANTES de que el CAS del ACK la rechazara. Asimismo, dos
filas de un mismo tenant con la misma clave idempotente en un lote podian
provocar efectos repetidos antes de detectar un adaptador anomalo.

El worker opt-in ahora exige Estado=Procesando y ProcesandoDesdeUtc no nulo,
ademas de empresa/intentos, y rechaza claves idempotentes repetidas en todo el
lote antes del primer envio. Las comprobaciones de estado se repiten justo
antes de cada envio. Dos pruebas xUnit adversariales con repositorio defectuoso
exigen cero envios, cero ACK o errores persistidos; el workflow dirigido
requiere 6/6 contratos xUnit y conserva 2/2 Oracle EF MySQL 8.4 reales,
Scope Lock, V5, seguridad y compilacion Release.

LIMITACION: guardarrail frente a adapter roto, no demuestra autenticacion real
JWT/RBAC, fuente HTTP/DI, proveedor remoto ni consumidor deduplicado. Por tanto
C11-03.M06.06 sigue VALIDANDO; A0-A4 fase incompletos y A5 independiente
pendiente. No QA/main/PROD ni secretos; rollback por git revert ordinario.


## V30 — reparación funcional de límite de reintentos del relay (2026-11-23)

Defecto de runtime del worker opt-in: el repositorio permite reclamar un evento
cuya columna Intentos supere el límite maximumAttempts actual (por cambio de
política o adaptador erróneo). La validación previa solo requería Intentos > 0
y podía hacer un envío real adicional aun con presupuesto de reintentos agotado.
La reparación exige 1 <= Intentos <= maximumAttempts ANTES de enviar cualquier
elemento del lote y repite el control antes de cada efecto externo. Rechaza el
lote completo sin transporte, ACK ni fallo falsificado. Código R2 de rechazo
preexistente, sin filtrar payload, identidad, detalles SQL ni PII.

Cobertura dirigida aditiva: una fila válida A seguida de una fila ya reintentada
dos veces, con política actual máximo 1, debe fallar sin enviar la primera fila
y sin mutaciones adicionales. El operador debe recuperar el claim durable por
el mecanismo stale/CAS existente; no se introduce un nuevo envío automático.
Se mantiene el relay sin proveedor externo ni DI automática, y la microtarea
en VALIDANDO: siguen faltando JWT/RBAC HTTP real, proveedor/consumidor duradero,
evidencia global completa A0-A4 y A5 independiente. Ejecutar el workflow
GitHub-hosted existente y todos los checks exact-SHA obligatorios; hasta su
resultado no se declara PASS. Reversión por git revert normal en dev.


## V30 — corrección del contador obligatorio tras ampliar cobertura

El primer SHA ba7f87d8 ejecutó de verdad **2/2 MySQL 8.4 y 7/7 xUnit adversariales**, con cero fallos y cero omitidas. El job dirigido terminó FAILED exclusivamente porque la condición de certificación conservaba el contador anterior 6/6, pese a haberse incorporado una prueba más del límite máximo de reintentos. Se actualiza el contador estricto a **exactamente 7/7**, sin permitir omisiones ni relajación de seguridad; el workflow sigue ejecutando también 2/2 MySQL reales. No se cambia el worker, los tests ni el runtime en este commit. Exigir nueva CI exact-SHA SUCCESS, Scope Lock y V5 antes de acreditar A4. C11-03.M06.06 permanece VALIDANDO por integración funcional pendiente. Sin QA/main/PROD.


## 2026-12-10 — R1: cancelacion ambigua y ventanas temporales del procesador Application

OutboxRetryProcessor valida las ventanas UTC stale y maximo backoff antes de tocar repositorio o proveedor. La aritmetica en ticks evita overflow con StaleClaimAfter extremo; no se cambia la politica de reintentos. Despues de recuperar/claim y despues de enviar, el procesador observa cancelacion incluso si el adaptador retorna normalmente o lanza una excepcion distinta de OperationCanceledException. No inicia ACK/NACK con cancelacion ya observada: conserva el claim durable para recuperacion stale y cercos de intento. Una cancelacion despues de un ACK ya confirmado no revierte un ACK; el consumidor debe deduplicar por tenant/clave. Las pruebas aditivas N72D verifican cero llamadas de persistencia luego de cancelar en envio y cero repositorio/proveedor para ventanas fuera de rango. La prueba Oracle EF/MySQL 8.4 efimera verifica la fila Procesando tras aceptacion ambigua, reentrega con misma clave/evento, ACK del intento vigente, rechazo stale y tenant B intacto; el receptor de prueba no acredita deduplicacion de un proveedor real. El workflow dirigido exige exactamente 3/3 MySQL y conserva 7/7 contratos previos. CI nueva pendiente, A0 localizado; sin DI, grants, destino, esquema ni consumidor live. F04/B11, A0-A4 globales y A5 independiente siguen pendientes. Rollback git revert normal en dev.
