## QA AUTH-10 — entrega privada de verificación de contacto

Candidato QA inactivo hasta configuración, migración y autorización del propietario. La solicitud autenticada conserva reautenticación, consentimiento y lock del titular; valida y reserva el desafío, y cifra sus seis dígitos con AAD de entrega que no puede servir como destino ni como HMAC. Se usa una tabla privada `VerificacionContactoCorreoOutbox` con dueño XOR, claves externas compuestas al desafío, exclusión de respaldo empresarial y cancelación terminal. La API sólo encola en la transacción de identidad; nunca lee credenciales Graph ni transmite un correo.

El mismo trabajador privado de seguridad procesa verificación separadamente del motor de restablecimiento, reutilizando `IRecuperacionOutbox`, política de lease y transporte Graph send-only. Descubrimiento de IDs sin prueba ni destinatario, lock de dueño/sesión/desafío/entrega, autoridad exclusiva exacta, revalidación inmediatamente antes de enviar, TTL, consentimiento y sesión vigente. La guarda EF sólo permite modificar campos de entrega y prohíbe cambios a desafío, contacto o datos de negocio; envío incierto nunca se relanza a ciegas. El modo temporal conserva los titulares exactos, vencimiento y buzón dedicado. No se agrega listener, otro contenedor, nuevo proveedor, identidad permanente ni servicio público. La verificación sigue requiriendo el comprobante correcto en la sesión autenticada; aceptación Graph no equivale a entrega acreditada.

Referencia [ADR](docs/adr/QA_AUTH_10_VERIFICACION_CONTACTO_CORREO_PRIVADO.md). La migración se ensayó sólo en MySQL descartable, y el despliegue/credenciales/autoridad real continúan pendientes. No se toca producción.

## QA AUD-06 — arquitectura de liquidación monetaria interna

- La revisión de los privilegios reales QA confirmó sólo SELECT en catálogo. Se usa FOR SHARE para la lectura actual de catálogos y raíz inmutable; se mantiene FOR UPDATE en configuración empresarial, cuentas y saldos. Nuevos permisos técnicos estrictamente SELECT para pares/tasas y SELECT+INSERT para raíz, sin UPDATE/DELETE ni DDL. La restauración aislada exacta verificó 206 huellas, 711 FKs sin huérfanos, 208 tablas/163 migraciones/189 triggers. Migración activa QA y permisos mínimos aprobados bajo mantenimiento.
- Se conserva Domain ← Application ← Infrastructure y el ledger de `MovimientosFinancieros`: `Monto` es contable en unidad base, `MontoCuenta` es la pata nativa y `LiquidacionMonetariaId` enlaza una raíz inmutable. Cuenta secundaria autorizada vincula especificación normalizada y base al alta; no altera históricos ni cambia la moneda base. Dos cuentas ajenas a la base quedan fuera del contrato.
- Flujo: cotizar con par, versión publicada vigente y fecha de servidor; confirmar importe/versión; verificar actor, tenant, permiso, período, cuentas y saldo actual; bloquear configuración/cuentas/unidades/tasa; persistir importe y patas en una transacción; reintento por identidad exacta, reversión con el snapshot original. Cobro/pago parcial y conciliación conservan importe de documento y nativo, con referencia/recibo exactos; rechazo cruzado y sin tasa. No conexión a institución bancaria.
- DDL aditivo `QaCuentaMonedaSecundaria` y `QaLiquidacionMonetaria` (3 columnas nullable y raíz nueva; contratos físicos y FKs restrictivas, 2 triggers sustituidos y 8 nuevos); no reescritura de datos anteriores. El manifiesto de respaldo QA se ajusta; se acreditaron respaldo cifrado, ensayo exacto, migración y permisos técnicos mínimos en QA. No se acredita despliegue por este mapa.
- Frontend institucional: selector de cuenta elegible y confirmación de FX sin inventar tasa, moneda o saldos; los recibos recuperan snapshot por ID sin confundir otra aplicación. [ADR](docs/adr/QA_AUD06_LIQUIDACION_MONETARIA.md). Producción, DNS y otros entornos excluidos.
- Migración QA real bajo mantenimiento aprobada: SQL d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, respaldo cifrado 0003ff17453a69a32f0afb26699c42cb8bfcdc845ba2bf6df9c72eb964631d96, resultado 14229377c28bcdbd5e0629d40278e967c041012b398e6f7dd5cb6806db06d2fe. 17/17 DDL; 208 tablas, 163 migraciones, 189 triggers, 206 huellas históricas intactas y 711 FKs sin huérfanos. Permisos mínimos comprobados, raíz vacía. Aún bajo mantenimiento; despliegue y autenticación LIVE pendientes.

## QA AUD-05 — consistencia de escritura privada R2 y MySQL

- Reutilización del patrón documental Activo/Lote/Serie, sin proveedor ni outbox paralelo: reserva durable EstadoCarga 0 bajo lock de compra exacta, PUT condicional y lectura SHA esperada, confirmación EstadoCarga 1 y auditoría estricta en misma transacción. UUID de operación opaco, hash de bytes y locator inmutables; reintento confirma/relee el mismo registro, no duplica PUT confirmado ni entrega un objeto ausente. Retiro 2 identifica tombstone no servible, repetición del retiro sobre clave exacta y confirmación 3 sólo tras ausencia física; el padre no se elimina con anexos vigentes o retiro pendiente. Separación EmpresaId y actor, RBAC servidor, pendientes visibles sólo a editor autorizado, ninguna exposición de locator ni operación de otro actor; descarga con firma/hash y política privada. El respaldo usa estado 1/3 para metadatos y estado1 no eliminado para archivo, compara SHA y tamaño, omite token y locator; propiedad y datos históricos no se infieren. Migración aditiva, evidencia MySQL restaurada: Ensayo aislado y migración real QA verificados: respaldo AES256 fa3bdd356e6a456f582360b0ec39adbfc09929b6619d410faf14606c8b6bcf1b; DDL d888dff45bb125d538ad8f79682bf56f9b006459f5198f50cdd71d3d574af602; resultado de ensayo 420886e82f9ad33093b9b6af4d751096f991d1e66e057013869cf3842abbd54d; resultado real 01cd6158402561d27fa9280ecf734faddaeb7ed4b716de4f954b1d5548519375. 207 tablas, 161 migraciones, 181 triggers, 206 huellas históricas iguales, 698 FKs sin huérfanos. Render QA reactivado en revisión 9e02cadc; antiguos runtimes VPS permanecen apagados sin reinicio. Cierre LIVE A/B, auditoría MySQL/R2, limpieza de tres cuentas/dos empresas/secreto/timer, y visual aislado 8 vistas aprobados. Vercel admin QA fac77671 READY; gate 52681981529 verde, matriz V100 67/83 certificados. [Acta AUD05](docs/evidencias/QA_AUD_05_ACTA_CIERRE_2026-12-29.md). No se habilitan motores adicionales ni se afecta DEV/Main/producción.

## QA AUD-01 — cierre técnico de estados residuales

- [Acta AUD01](docs/evidencias/QA_AUD_01_ACTA_CIERRE_2026-12-29.md), [conciliación](docs/evidencias/QA_AUD_01_CONCILIACION_RESIDUAL_2026-12-29.json) y [auditoría](docs/evidencias/QA_AUD_01_AUDITORIA_FINAL_2026-12-29.json). 150 rutas históricas preservadas; 35 componentes agregados, 132 modificados, uno huérfano retirado; 50 fuentes y cinco ZIP exactos. Trece casos causales corregidos, registro 11/11 y panel 36/36. Vercel administrativo QA 482738f5 READY, sin cambio backend/portal público/DB/producción. Corrida LIVE adicional 52634546022 FAILURE por 401 de cuenta histórica, preflight y negativa anónima PASS; acceso autenticado pendiente AUD-11 explícito, no se declara verde. Cierre sólo de alcance técnico AUD-01; al aprobar gate, 63/83, nueve diferidos, siguiente AUD-02.

## QA INT-06 — consolidación exacta de nueve canales externos

- [Acta INT06](docs/evidencias/QA_INT_06_ACTA_CIERRE_2026-12-29.md), [auditoría](docs/evidencias/QA_INT_06_AUDITORIA_2026-12-29.json), inventario 52628468155: 14 fuentes por hash y revisión GitHub QA de nombres de secretos, no valores. Nueve canales con decisión explícita; se certifica consolidación, no proveedor diferido. AUTH09/QA LIVE y passphrase conservados por dependencias QA; sin credenciales temporales de integraciones nuevas. Al cierre 62/83, nueve diferidos, siguiente AUD-01 tras gate/readback. Sin cambio de runtime ni producción.

## QA FUT-01 — candidato sandbox aprobado en CI y diferimiento externo

- [Acta FUT01](docs/evidencias/QA_FUT_01_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_FUT_01_AUDITORIA_2026-12-29.json): 47 unitarias + 1 MySQL A/B, 48 únicas, concurrencia, replay, cifrado, firma y consulta autenticada preparada. Candidato inactivo sin integración a rutas/DI ni DDL o despliegue QA activo. Pagadito exige alta legítima; falta acceso sandbox, contrato del proveedor, migración/backup y LIVE. Diferido autorizado, no certificado; matriz 61/83, nueve diferidos, siguiente INT-06 después del gate.

## QA FUT-01 — repositorios internos de intención y evento (candidato inactivo)

- Cuenta de proveedor única por huella y ámbito monetario normalizado, rotación protegida, pedido fiscal bajo bloqueo, idempotencia concurrente, estado de envío incierto sin doble registro, token cifrado AES-GCM con AAD de empresa/cuenta/intención, eventos verificados y CAS en transacción. Transporte de solo conexión/consulta sandbox con límite, timeout y sin redirecciones; registro de cobro NO habilitado. Recuperación física previa 52625312193 SUCCESS, 1/1, artefacto 18189116215 digest sha256:52b50fcefa645d3a327103345c2f183a49d44681c0d9197c531911b6c34f9aed; nuevas pruebas dirigidas pendientes de esta revisión. No DI, rutas, migración efectiva, respaldo activo, compra ni certificación.

## QA FUT-01 — contrato sintético 41/41; candidato físico descartable

- Run [52623718689](https://github.com/solqaryn/Solqaryn/actions/runs/52623718689), SHA e4e16529, Scope Lock, build y 41/41; artefacto 18187921785 digest sha256:91cf9a2612fb468f7268c9415ee16f3cf507bc1aaea2dae0e1560422a4042af9. Se agrega DDL candidato aislado de cuenta/capacidad, intención, evento inmutable, unicidad por empresa, FK, bloqueo/transiciones y CAS para el ensayo MySQL descartable. No integra migración, bootstrap, DI ni rutas; no aplica cambios físicos a QA activa ni certifica pasarela. Pendientes respaldo, registro, integración y prueba sandbox real.

## QA FUT-01 — candidato inactivo de seguridad de pasarela sandbox

- [ADR FUT01](docs/adr/QA_FUT01_PASARELA_SANDBOX_INACTIVA.md): intención desde pedido fiscal existente y USD exacto sin FX implícito; firma RSA, pin de certificado, consulta independiente y decisión sin cobro ERP. Protocolo WSPG sandbox en preparación sin HTTP habilitado. No se incorpora a DI, rutas ni EF; pendientes cuenta sandbox, WSDL/retorno/token reales, persistencia normalizada, pruebas MySQL A/B y respaldo/restauración, LIVE, reembolso oficial y cierre. No certificado, no compras.

## QA INT-05 — importación protegida LIVE, diferimiento proveedor de lectura

- [Acta INT05](docs/evidencias/QA_INT_05_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_05_AUDITORIA_2026-12-29.json): 63 previas incluida integración MySQL A/B, recuperación 3/3, 66 únicas conciliadas, exactitud de ID externo, moneda y bloqueo por cuenta; ledger y auditoría protegidos. Render QA live 63003d34, sin DDL/frontend. BAC API Center exige habilitación; falta cuenta/credencial sandbox, consulta real y prueba autenticada LIVE. No certificado ni operación bancaria real. Matriz 61/83, ocho diferidos; sigue FUT-01 tras gate/readback.

## QA INT-05 — importación de extracto sin confundir referencias (candidato)

- [ADR INT05](docs/adr/QA_INT05_IDENTIDAD_EXTRACTO_BANCARIO.md): identidad externa estable por cuenta/empresa; replay exacto, conflicto con distinto contenido visible sin sobrescribir datos, grupo ambiguo rechazado. Validar fecha, importe, precisión, moneda declarada y límites; account lock sobre período activo en transacción y contadores por intento. Errores no exponen identificadores. Prueba MySQL descartable A/B, concurrencia, conciliación y saldo sin crear operaciones bancarias. Sin DDL/frontend. BAC API Center requiere habilitación y contrato; extracto sintético no acredita proveedor externo. Pendiente CI, no certificado.

## QA INT-04 — tarifa interna acreditada; diferimiento externo

- [Acta INT04](docs/evidencias/QA_INT_04_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_04_AUDITORIA_2026-12-29.json): snapshot aditivo de tarifa interna y guard de identidad, MySQL A/B 2/2, regresión automática 2/2 sin sumar solapadas; Render QA live 489ffa08. No DDL/frontend. DHL exige cliente UAT, alternativas HCC/FedEx sin credenciales autorizadas; sin tracking real, despacho ni compra. Diferido autorizado, no certificado; matriz 61/83, siete diferidos; siguiente INT-05 tras gate y readback.

## QA INT-04 — trazabilidad de tarifa interna (candidato)

- [ADR INT04](docs/adr/QA_INT04_AUTORIDAD_TARIFA_INTERNA.md): se preserva la tarifa ERP, se exige identidad positiva de la tarifa recalculada y se incorpora un snapshot aditivo server-side (ID, monto, moneda, nombre, expiración) al JSON existente del pedido en ambas formas de dirección. Histórico intacto; ningún tracking, despacho ni proveedor ficticio. Prueba causal MySQL A/B y regresión geográfica por ejecutar. MyDHL UAT requiere cliente autorizado; pendiente acceso real y contrato externo. No certificado ni cambio de DDL/frontend.

## QA INT-03 — seguridad y reserva durable acreditadas; diferido autorizado

- [Acta INT03](docs/evidencias/QA_INT_03_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_03_AUDITORIA_2026-12-29.json): SMTP 34/34; reserva durable en batería 63/63, MySQL real descartable A/B y ocho solicitudes concurrentes, Scope Lock, privacidad e incertidumbre. Backend Render live e9d6c998, frontend sin cambio, sin DDL. Falta entrega comercial, consentimiento/plantilla y dispatcher autónomo; prueba autenticada LIVE pendiente, acceso directo a base QA bloqueado. No certificado ni envío externo; matriz 61/83, seis diferidos, siguiente INT-04 sólo después del gate y readback.

## QA INT-03 — reutilización de outbox durable (candidato)

- [ADR reserva durable](docs/adr/QA_INT03_COMUNICACIONES_DURABLES.md): se reutiliza MensajesOutbox existente, exclusión del worker genérico para el tipo de envío de factura, clave única por tenant y huella de destinatario sin PII, reserva anterior al transporte, CAS de intento y conciliación ante caída. No DDL ni frontend. El gate anterior 52610839637 aprobó 34/34; este candidato exige comprobar concurrencia MySQL A/B y regresión de outbox. Falta habilitar remitente, consentimiento/plantillas por empresa y acreditación de transporte real; no certificado.

## QA INT-03 — frontera de resultado y privacidad (candidato)

- [ADR INT03](docs/adr/QA_INT03_COMUNICACIONES_SEGURAS.md): correo registrado exclusivamente por el servidor; WhatsApp manual solo prepara/apertura. SMTP no repite DATA incierto ni el mensaje ya aceptado ante fallo de cierre. Historial enmascarado, aceptación no equivale a entrega; HTTP 409 para incertidumbre. Idempotencia de memoria por sesión/empresa y clave; falta cola durable, consentimiento por empresa, remitente comercial acreditado y entrega real. Candidato QA sin cambio DDL ni frontend, no certificado; pendiente CI y verificación de entorno. No envío externo, compra ni cambio en otros entornos.

# QA INT-02 — frontera fiscal externa (diseño condicionado)

- [Acta INT02](docs/evidencias/QA_INT_02_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_02_AUDITORIA_2026-12-29.json): catálogo HN/GT/SV activo, cero perfiles fiscales vigentes publicados/asignados en QA; contrato interno exacto GEO09 no equivale a emisión externa. Diseño separa factura/estado fiscal, identidad, idempotencia/outbox, consulta y anulación, firma por contribuyente/tenant, privacidad y conciliación. Sin sandbox, credencial, proveedor ni homologación acreditados, no se implementa o certifica emisión externa. Cero emisión, compra o cambios de aplicación/otros entornos. Diferido autorizado, matriz 61/83 y cinco diferidos sólo tras gate; siguiente INT-03.

# QA INT-01 — límites de integraciones externas (inventario)

- [Acta INT01](docs/evidencias/QA_INT_01_ACTA_DIFERIDO_2026-12-29.md) y [registro](docs/evidencias/QA_INT_01_INVENTARIO_2026-12-29.json): nueve funciones/canales, alcance, identidad/consentimiento, proveedor, costo, sandbox y condición pendiente. Graph AUTH-04 preservado, canales efectivos ausentes, Meta 131031 y SMS sin acreditación; emisión fiscal, envío y banca externa sin acceso; Pagadito candidato sandbox gratuito, sólo FUT-01. No activación, compras, envío ni cambios de aplicación/otros entornos. Diferido autorizado por orden vigente, no certificado; matriz 61/83 tras gate, cuatro diferidos. Siguiente INT-02.

# QA PHY-12 — certificación integrada de bienes e historial

- [Acta PHY12](docs/evidencias/QA_PHY_12_ACTA_CIERRE_2026-12-29.md): 127 pares conciliados (110 nuevos en MySQL descartable, 220 positivos/220 negativos), recepción 2/1 con FIFO y tres series, cotizaciones borrador A/B, Caja, activos y contabilidad, 62 observaciones LIVE (51 distintas), 24 negativas, 22 capturas en 16 anchos. API/DB/Chromium en revisión exacta cd1d33a; cuentas, roles, medios, secreto e indicador temporal retirados, historial preservado. Sin cambios de aplicación ni otros entornos. Matriz V88 61/83 sólo tras gate exacto y readback. Siguiente INT-01.

# QA PHY-11 — ensayo de restauración y medios privados

- [Acta PHY11](docs/evidencias/QA_PHY_11_ACTA_CIERRE_2026-12-29.md): respaldo cifrado, rollback exclusivo en copia aislada, ocho migraciones aplicadas en copia, 207 tablas, 160 migraciones, 179 triggers y 698 claves foráneas sin huérfanos. Contrato R2 por empresa/tipo y retención; sin cambios de aplicación ni datos activos. 84 pruebas iniciales y 4 recuperadas; matriz V87 60/83 solamente tras gate exacto y readback. Siguiente PHY-12.

# QA PHY-10 — integración del historial de Caja y Activos (cierre QA)

- [Acta PHY10](docs/evidencias/QA_PHY_10_ACTA_CIERRE_2026-12-29.md): evidencia causal 3456/3456 backend, 33/33 historiales MySQL, 3/3 físicas, 3 sesiones, 8 denegaciones, 34 capturas finales, limpieza comprobada. Matriz V86 59/83 únicamente tras gate y readback; PHY-11 siguiente.

[ADR](docs/adr/QA_PHY10_HISTORIAL_CAJA_ACTIVOS.md). Extiende frontera P14/PHY09 GET tenant/no-store y mantiene ocho tipos. Caja: EF privado, identidad de apertura y movimientos sin datos sensibles. Activos: consultas parametrizadas de contratos existentes, bigint/char sin truncar, fuente/acción adicional y evidencia privada activa mediante descarga autorizada existente. Sin DDL. MAPA_ARQUITECTURA: ACTUALIZADO.

# QA PHY-09 — historial de ubicación y alcance jerárquico (cierre técnico acreditado; gate final)

- [Acta PHY09](docs/evidencias/QA_PHY_09_ACTA_CIERRE_2026-12-29.md): 3448/3448 backend, frontend verde, 25/25 MySQL, LIVE 52569908901 SUCCESS; topología vigente, A/B, lectura privada, 17 capturas; limpieza y auditoría directa PASS. No DDL. Matriz V85 sólo tras gate y revisión visual.

# QA PHY-09 — historial de ubicación y alcance jerárquico (candidato)

[ADR](docs/adr/QA_PHY09_HISTORIAL_UBICACION.md). Consulta exacta preservada, descendencia sólo explícita y autoridad de almacén/ubicación/fuente; jerarquía vigente de consulta, claves físicas persistidas, sin duplicar documentos ni saldos. Frontera GET privada y paginada; sin DDL. MAPA_ARQUITECTURA: ACTUALIZADO.

# QA PHY-08 — clasificación al documento (cierre técnico acreditado; gate final)
- [Acta PHY08](docs/evidencias/QA_PHY_08_ACTA_CIERRE_2026-12-29.md): LIVE 52561389040 SUCCESS, limpieza completa, snapshot Oracle recuperado 52563526712; matriz V84 tras gate exacto. En futuras migraciones verificar modelo y SQL antes de aplicar.


[ADR](docs/adr/QA_PHY08_HISTORIAL_CATEGORIA.md). Snapshots por línea en las 18 fuentes de historial, DDL aditiva y autoridad física de tenant; no backfill. Reutilizar query GET y permisos maestro/fuente; clasificación vigente y original separadas, legado no determinable; ubicación exacta sin cambios. Matriz V83; controles causales, restore y LIVE antes de certificar. MAPA_ARQUITECTURA: ACTUALIZADO.

# QA PHY-07 — integración contable patrimonial (candidato)

[ADR PHY-07](docs/adr/QA_PHY07_VINCULACION_CONTABLE.md). Contrato de valoración explícito con asiento previo de adquisición, cuentas y período propios; ledger inmutable y proyección por empresa/activo con depreciación, disposición y contraasiento. Reutiliza el escritor y coordinador contable, no automatiza compras, pagos ni impuestos. DDL aditiva, respaldo tenant, habilitación sólo después de ensayo exacto y controles.

## QA PHY-06 — ciclo de vida y mantenimiento (candidato)

[ADR](docs/adr/QA_PHY06_CICLO_PATRIMONIAL.md). Ledger append-only por empresa/activo y proyección lazy, idempotencia de contenido y actor, versiones y bloqueo de empresa, evento/ficha/auditoría atómicos. Evidencia privada del titular; costo declarado sin asiento, compra, pago o stock. Permisos explícitos, API y UI dentro de frontera patrimonial. No producción.

## QA PHY-05 — registro patrimonial (certificado)

[ADR](docs/adr/QA_PHY05_REGISTRO_PATRIMONIAL.md). Nueva frontera patrimonial independiente de inventario y contabilidad: catálogo tenant dinámico, identidad y documento de adquisición, ubicación/custodia verificados, concurrencia y auditoría. API/RBAC propio, Angular lazy y R2 privado reutilizado con respaldo tenant; sin altas de stock, movimientos, pagos ni depreciación. DDL ensayada y aplicada en QA, LIVE Render/Vercel certificado; producción no modificada. MAPA_ARQUITECTURA: ACTUALIZADO.

## QA — PHY-04 expediente privado de unidad serializada (candidato)

[ADR](docs/adr/QA_PHY04_EXPEDIENTE_SERIE.md). Extensión de custodia individual con partida original inmutable, transferencia explícita y Kardex real en la misma transacción; consulta de ubicación vigente separada. Expediente privado, retención y respaldo tenant, sin duplicar autoridad física ni derivar evidencia de fotos comerciales. MAPA_ARQUITECTURA: ACTUALIZADO. CI/DDL/LIVE pendientes.

## QA — PHY-01 Caja física (certificado en QA, 2026-12-28 HN)

## QA — PHY-03 expediente privado de lote (candidato)
[ADR](docs/adr/QA_PHY03_EXPEDIENTE_LOTE.md). FKs compuestas empresa/variante/lote/partida y empresa/partida/evento, fecha y origen persistidos, historial documental no mutable, reserva/confirmación R2 y retiro autorizado después de retención; servicios App/Infrastructure/API y UI trazabilidad sin modificación de stock/Kardex. Respaldo tenant homologado con adjuntos privados por clave exacta; no producción. MAPA_ARQUITECTURA: ACTUALIZADO. CI/DDL/LIVE pendientes.

[ADR](docs/adr/QA_PHY01_CAJA_FISICA.md). Caja conserva la autoridad empresarial, agrega identidad física validada y snapshot de apertura. No crea un subsistema monetario ni atribuye retrospectivamente sucursales. Migración aditiva aplicada tras ensayo, seguridad y certificación real A/B aprobadas. [Acta](docs/evidencias/QA_PHY_01_ACTA_CIERRE_2026-12-28.md).

## QA — COM-02 editor administrativo comercial (2026-12-28 HN)

[ADR COM-02](docs/adr/QA_COM02_EDITOR_VITRINA_COMERCIAL.md). Vitrina comercial privada Angular lazy en /admin/vitrina-comercial, RBAC y tenant verificado; paginación del listado y selector de referencias empresariales mínimas, stock desde InventarioPublicoService sin duplicar autoridad. Estado, calendario UTC, preview local, confirmación y descarte, control de versión y respuesta exacta. Sin migración ni proyección pública, no se habilitan roles/planes automáticamente. Cierre vivo pendiente.

## QA — COM-01 contrato maestro de vitrina comercial (2026-12-28 HN)

[ADR COM-01](docs/adr/QA_COM01_CONTRATO_VITRINA_COMERCIAL.md). Módulo de presentación por tenant, tres tablas de campañas y referencias con integridad compuesta; API privada, RBAC por plan y rol, vigencias UTC, versionado y auditoría transaccional. El ERP conserva toda autoridad del precio. Editor COM-02 y consulta pública COM-03 son sus propios alcances. Migración aditiva, sin publicación ni roles/planes preexistentes habilitados. [COM-01 certificado](docs/evidencias/QA_COM_01_ACTA_CIERRE_2026-12-28.md).

## QA — VIS-06 calendario estacional de identidad visual (2026-12-28 HN)

TemaCalendario agrega un único registro versionado por ámbito (plataforma Id 0 o tenant Id=EmpresaId, FK restrict), programación acotada, historial, prioridad y auditoría estricta. TemaCalendarioPolicy resuelve fechas locales con zona canónica, intervalos UTC, solapamiento de igual prioridad y precedencia empresarial/global/base sin sobrescribir herencia; protege contraste efectivo. TemaCalendarioController exige RBAC y vínculo de empresa, TemaVisualController y TenantContextController consumen tema efectivo, TiendaBootstrapService revalida por reloj, PublicHttpCacheAttribute evita caducidad de tema. TemaVisual/base autenticado preserva el editor. AppComponent y StorefrontJourney actualizan en próxima transición y descartan contexto ajeno; editor de calendario es lazy, preview local, confirmación, conflicto y restauración. DDL aditivo 20261228090000_QaTemaCalendario, sin autoaplicación en QA: respaldo cifrado, ensayo aislado y grants mínimos antes del despliegue. [Evidencia](docs/evidencias/QA_VIS_06_CANDIDATO_2026-12-28.md). MAPA_ARQUITECTURA: ACTUALIZADO. Verificación viva pendiente.

## QA — VIS-05 contraste semántico y estados (2026-12-28 HN)

TemaContrastePolicy en aplicación valida seis combinaciones efectivas texto/fondos (4,5:1) con TemaVisualService y EmpresaConfiguracionService, incl. herencia efectiva. El editor compartido Angular mide las parejas explícitas, derivadas y foco; bloquea guardado inseguro, ofrece cambios explícitos y visualiza estados representativos con texto, iconos y movimiento reducido. Sin nuevo contrato de datos ni migración; se mantienen lecturas heredadas. [Evidencia](docs/evidencias/QA_VIS_05_CANDIDATO_2026-12-28.md). MAPA_ARQUITECTURA: ACTUALIZADO. Cierre vivo pendiente.

## QA — VIS-04 sandbox de vista previa detallado (2026-12-28 HN)

El editor visual compartido amplía únicamente su plantilla y estilos encapsulados: menú, cabecera, KPI, formulario ilustrativo readonly, botones/estados, buscador, categorías circulares y producto. Los quince tokens existentes se verifican en elementos representativos, sin enlaces externos ni envío, con selección local ERP/web, móvil/escritorio y descarte. Conserva el contexto autenticado y aislamiento del contenedor, sin nueva API, esquema, datos reales, portal público ni cambios de seguridad. [Evidencia](docs/evidencias/QA_VIS_04_CANDIDATO_2026-12-28.md). MAPA_ARQUITECTURA: ACTUALIZADO. Contraste integral y persistencia quedan en sus puntos específicos.

## QA — VIS-03 campos y herencia selectiva (2026-12-28 HN)

El mismo editor proyecta los quince campos del DTO en cinco grupos, con selector visual/HEX, valor efectivo y origen. La empresa consulta los colores públicos de plataforma mediante el servicio existente y descarta respuestas de otro contexto; vacío representa herencia conforme a IdentidadVisualEmpresaCodec, sin nueva tabla, endpoint ni configuración duplicada. La restauración selectiva recupera sólo el campo guardado en borrador; la persistencia mantiene confirmaciones, permiso y conflicto por versión de empresa. La vista previa no escribe. No se cambia backend, esquema, portal público ni almacenamiento. [Evidencia](docs/evidencias/QA_VIS_03_CANDIDATO_2026-12-28.md). MAPA_ARQUITECTURA: ACTUALIZADO. Cierre vivo pendiente.

## QA — VIS-02 catálogo versionado de paletas visuales (2026-12-28 HN)

El editor de VIS-01 amplía el catálogo inmutable en frontend a versión VIS02.1 con cinco familias principales y catorce alternativas, códigos explícitos y muestras; no se incorpora tabla ni modelo de persistencia. La comparación Borrador/Guardado consume una instantánea del formulario del ámbito activo, sin llamadas de escritura. La recuperación personalizada conserva sólo una copia local del borrador en memoria indexada por contexto autorizado y se invalida por cambio de ámbito, nueva base guardada o descarte explícito. Los formularios propietarios mantienen autoridad de permiso/validación y los quince campos existentes. No cambia API, dominio, R2 ni datos. Reversión por revert de fuentes y despliegue administrativo anterior. [Evidencia](docs/evidencias/QA_VIS_02_CANDIDATO_2026-12-28.md). MAPA_ARQUITECTURA: ACTUALIZADO. Cierre vivo pendiente.

## QA — VIS-01 editor unificado de identidad visual (2026-12-27 HN)

El componente standalone `IdentidadVisualEditorComponent` comparte presentación de configuración de plataforma y empresa, con ámbito visible y pestaña ajena deshabilitada. Sus paletas y vista previa ERP/web móvil/escritorio actúan sobre borrador local, sin consumir datos comerciales ni escribir. Los formularios propietarios conservan autoridad sobre permisos, validación de los quince campos existentes, confirmación de descarte/restauración y guardado por sus APIs vigentes. La configuración empresarial conserva titularidad y reinicia estado ante cambio de contexto. Se ajusta sólo la presentación de una etiqueta de recordatorio financiero ya existente para evitar desbordamiento; no cambia automatización operativa. El portal público y backend no cambian; contratos, tablas, migraciones, R2 y seguridad permanecen intactos. Reversión por revert de fuentes y despliegue administrativo anterior. [Evidencia](docs/evidencias/QA_VIS_01_CANDIDATO_2026-12-27.md). MAPA_ARQUITECTURA: ACTUALIZADO. Cierre de runtime pendiente.

## QA — Entrega visual administrativa estrictamente vinculada a la membresía (2026-12-27)

La identidad del shell empresarial acredita sólo su logo exacto mediante un marcador de servidor, restringido a la ruta GET, actor, empresa y referencia. R2 revalida sesión, membresía y propiedad antes de emitir la capacidad. No se amplía el contexto de datos ni escritura. [Contrato](docs/QA_AUTH09_ADMIN_BRANDING.md).

## QA — frontera de entrada de empresa y estilos comerciales diferidos (2026-12-27)

El gateway entrega documentos públicos/entrada privada con referencia estricta al origen HTTPS sin ruta/consulta; las demás respuestas mantienen no-referrer. El código efímero debe originarse en empresa acreditada, canjearse únicamente en ámbito administrativo y validar membresía. Los estilos comerciales se montan con su encabezado y no aumentan el paquete administrativo inicial; botones usan iconos y stock por variante.

## QA — identidad pública y acceso empresarial (2026-12-27)

La configuración del pie persiste en la identidad JSON existente de cada empresa, sin DDL. El gateway conserva identidad sólo dentro de la misma empresa; catálogo y detalle comparten estilos responsivos. El código de acceso empresarial de un solo uso se transmite por POST únicamente al destino administrativo autorizado. Verificación viva pendiente; no producción.

# ARCHITECTURE — Solqaryn

## QA VPS — autoridad de marca pública y fachada mismo-origen (candidato AUTH-09)
- El gateway Node obtiene el nombre y logo global exclusivamente en la raíz y resuelve la marca de empresa por publicación autorizada y host/ruta. Las fachadas binarias consumen la capacidad R2 asignada por el resolver, nunca un identificador arbitrario del navegador; origen exacto, WebP acotado, no-cache y sin propagar credenciales/tenant. La frontera de autorización privada, MySQL y R2 permanecen intactas. [Contrato y evidencia](docs/QA_AUTH09_VPS_VISUAL_CANDIDATO.md). Publicación del código no equivale a despliegue ni certificación.

## QA VPS — acreditación de dominios propios mediante proxy DNS (2026-12-27 HN; candidato)
- Se incorpora prueba de corta duración generada por operador aislado, sólo para dominios gestionados explícitamente: titularidad TXT, destino real y TLS público/origen. La API y el reconciliador conservan la validación directa para los demás dominios y no reciben tokens ni permisos DNS. Se verifica identidad, desafío, IP, frescura y origen; el gateway excluye pruebas obsoletas. Sin cambios de esquema, de datos ni DNS. [Contrato](docs/QA_VPS_DOMINIOS_GESTIONADOS.md). MAPA_ARQUITECTURA: ACTUALIZADO. Matriz 33/83; certificación en QA pendiente.

## QA AUTH-07 — 2026-12-26 HN (candidato)
- Recuperación anónima accesible desde ERP, cuenta pública y entrada privada; consumo restringido de sesión, cambio de contraseña y revocación atómicos, canales por ruta y pruebas A/B. Sin DDL ni despliegue. [ADR](docs/adr/QA_AUTH_07_INTERFACES_RECUPERACION.md). MAPA_ARQUITECTURA: ACTUALIZADO.

## QA AUTH-06: transporte privado SMS
[ADR AUTH-06](docs/adr/QA_AUTH_06_TRANSPORTE_SMS.md): canal fijo SMS, OTP existente, candidato Twilio Verify CustomCode sin autoridad local delegada, perfil privado independiente deshabilitado, acreditación real y costo cero pendientes.

## QA AUTH-05: transporte privado WhatsApp
[ADR AUTH-05](docs/adr/QA_AUTH_05_TRANSPORTE_WHATSAPP.md): núcleo de entrega compartido, canal fijo, control de autoridad/lease, proceso sandbox separado, plantilla oficial OTP y configuración privada por ámbito; candidato, sin activación ni despliegue.

## QA AUTH-04: transporte privado de recuperación

[ADR AUTH-04](docs/adr/QA_AUTH_04_TRANSPORTE_CORREO.md): trabajador autónomo QA Hostinger, sin puerto público, cuenta MySQL de mínimo privilegio, lease exacto y transporte explícito Graph HTTPS (envío exclusivo acreditado) o SMTP TLS de un intento, con remitente dedicado. Candidato, sin despliegue ni canal habilitado en el runtime.

## QA GEO-05: catálogo y unidad monetaria

[ADR GEO-05](docs/adr/QA_GEO_05_MONEDA_BASE.md): catálogo de especificaciones inmutables, referencia normalizada por país/ámbito, bloqueo de cambio ante dependencias y captura monetaria por transacción. Snapshot fiscal histórico preservado; migración activa reservada a GEO-11.


## QA GEO-04: tipos y documentos de identidad

[ADR GEO-04](docs/adr/QA_GEO_04_DOCUMENTOS_IDENTIDAD.md): catálogo global versionado, secretos externos, AES-GCM y huellas HMAC independientes, autoridad de propietario, validación explícita y transacción, preservación de historial comercial. Migración aditiva no activa; integración y ensayo coordinados en GEO-11.


## QA GEO-03: telefonía internacional

[ADR](docs/adr/QA_GEO_03_TELEFONIA_INTERNACIONAL.md). Catálogo global de reglas versionadas sobre GEO-01, contactos canónicos asociados a su regla y a la autoridad original. Datos preexistentes no se infieren ni convierten. Perfil y teléfonos privados se mantienen fuera de exposición empresarial no autorizada. Integración física activa reservada para GEO-11.

## QA GEO-01: catálogo internacional

[ADR QA GEO-01](docs/adr/QA_GEO_01_CATALOGO_MAESTRO.md). Nuevo catálogo maestro global normalizado, con fuentes y vínculos auditables; API y UI de gestión global y consulta empresarial autorizada. El esquema candidato incorpora 11 tablas, excluidas del respaldo empresarial. La integración y aplicación autorizada en QA se reservan para GEO-11. No se asigna un país a registros históricos.

## Candidato QA gobierno global y revisión de módulos

[Contrato de revisión](docs/adr/QA_GOBIERNO_GLOBAL_REVISION_MODULOS.md): autoridad global separada, sin membresía ficticia; capa relacional aditiva, sin grants automáticos. Pendiente implementación y certificación integral.

- QA acceso administrativo neutral: [contrato candidato](docs/adr/QA_ACCESO_ADMINISTRATIVO_DIRECTO.md). Separación del ámbito global y la empresa sin selector, pendiente de certificación.

## 2026-12-24 Honduras — Vitrina visual P6 certificada QA

Validación integral sobre runtime equivalente al candidato P5: dos empresas, cuatro entradas, galerías, geometría, carrito y ERP con rol efectivo; sin cambios de arquitectura, runtime, DNS ni esquema. Restauración verificada y secreto sintético retirado. [Contrato P6](docs/adr/QA_VITRINA_VISUAL_P6.md) y [acta](docs/evidencias/QA_VITRINA_VISUAL_P6_VALIDACION_2026-12-23.md).


## 2026-12-23 Honduras — Vitrina visual P5 certificada QA

El bootstrap de publicación verificada distingue fallas de cada sección y vacío legítimo, sin cambio de autoridad empresarial; reintento de lectura por operación, espera acotada y foco local sin perder la ruta. DTO aditivo, sin DDL. [Contrato P5](docs/adr/QA_VITRINA_VISUAL_P5.md) y [acta definitiva](docs/evidencias/QA_VITRINA_VISUAL_P5_VALIDACION_2026-12-23.md).

## 2026-12-23 Honduras — Vitrina visual P4 certificada QA

Tarjetas públicas con rejillas fluidas y jerarquía foto/nombre/precio, interacción común acotada y feedback táctil local, sin cambio de lógica comercial, API, seguridad ni esquema. [Contrato P4](docs/adr/QA_VITRINA_VISUAL_P4.md). [Acta](docs/evidencias/QA_VITRINA_VISUAL_P4_VALIDACION_2026-12-23.md).

## 2026-12-23 Honduras — Vitrina visual P3 certificada QA

Carruseles públicos de categorías y productos con estado por instancia, 5 s, pausa por foco/cursor/visibilidad/movimiento reducido, variantes y ampliación preservadas. DTO resumen agrega sólo URLs acotadas y verificadas por el catálogo de la empresa, sin DDL ni permisos nuevos. CI causal, LIVE, limpieza y barrido integral aprobados. [Contrato](docs/adr/QA_VITRINA_VISUAL_P3.md) y [acta](docs/evidencias/QA_VITRINA_VISUAL_P3_VALIDACION_2026-12-23.md).

## 2026-12-23 Honduras — Vitrina visual P1 y P2 certificadas QA

Portada compacta con destacado real del ERP y categorías inmediatamente visibles si no hay destacado; encabezado, búsqueda y carrito preservados. Marcos e imágenes circulares con color secundario empresarial, margen interno y ajuste proporcional. Sin DDL ni permisos nuevos. [P1](docs/evidencias/QA_VITRINA_VISUAL_P1_CIERRE_2026-12-23.md) y [P2](docs/evidencias/QA_VITRINA_VISUAL_P2_VALIDACION_2026-12-23.md). [Reconciliación P1–P5](docs/evidencias/QA_VITRINA_VISUAL_P1_P5_RECONCILIACION_2026-12-23.md).

## 2026-12-23 Honduras — QA P6 certificado

Directorio público read-only, principal verificada por registro, canónica compartible y noindex QA. [ADR P6](docs/adr/QA_TIENDA_DIRECCION_P6.md). Sin DDL. [Acta P6](docs/evidencias/QA_TIENDA_DIRECCION_P6_CIERRE_2026-12-23.md).

## 2026-12-23 Honduras — QA P5 certificado funcionalmente

Entrada de empresa unificada; ticket opaco de un uso entre proyecto público y administrativo, JWT vinculado a empresa y RBAC vigente. [ADR P5](docs/adr/QA_TIENDA_DIRECCION_P5.md). Sin migración. [Acta P5](docs/evidencias/QA_TIENDA_DIRECCION_P5_CIERRE_2026-12-23.md).

## 2026-12-23 Honduras — QA P4 certificado

Contexto de publicación estable por empresa, no por slug mutable. El borde público compara el ámbito verificado con la resolución canónica de cada solicitud; catálogo y checkout consultan ERP único, caché tipada y particionada. Ver [ADR P4](docs/adr/QA_TIENDA_DIRECCION_P4.md). CI dirigida y prueba LIVE aprobadas. Ver [acta P4](docs/evidencias/QA_TIENDA_DIRECCION_P4_CIERRE_2026-12-23.md).

## 2026-12-23 Honduras — QA P3 recorrido público

Entrada Angular pública amplía P2 con páginas del recorrido y BFF de operaciones permitidas; API resuelve tenant por registro de publicación en cada solicitud. Cuenta con propietario físico y correo único por empresa. Ver [ADR P3](docs/adr/QA_TIENDA_DIRECCION_P3.md). Aprobado en QA. Consulta el [acta P3](docs/evidencias/QA_TIENDA_DIRECCION_P3_CIERRE_2026-12-23.md) con las salvedades de entorno.

## 2026-12-23 Honduras — QA P2: frontera pública independiente

La portada P2 dispone de la configuración Angular `publicQa` y una entrada standalone separada. Sólo incorpora el componente de publicación por dirección y no el shell, las rutas o los servicios privados. El proyecto personal QA público (`solqaryn_qa_publica`) recibe exclusivamente el paquete verificado de `frontend/public-qa/package-build.mjs`; el administrativo conserva su proyecto y protección. El único resolvedor GET público consulta el API canónico QA sin credenciales ni fallback. El dominio propio requiere la comprobación vigente del registro backend; el paquete no la sustituye. Sin cambio de esquema, permisos ni entornos.

## 2026-12-14 Honduras — Lote 41 CERTIFICADO; cierre integral 01–41

**Dictamen vigente: 109/150 rutas CERTIFICADAS (72,67 %), 41 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–41: 41/41 CERTIFICADOS.**

- Se cierran exclusivamente `/tienda/productos`, `/tienda/ofertas`, `/tienda/categorias` y `/tienda/categoria/demo` (patrón dinámico con slug publicado real), conservando las 105 rutas anteriores.
- Evidencia causal: [CI 49401860864](https://github.com/solqaryn/Solqaryn/actions/runs/49401860864) SUCCESS sobre `f9169ea73b31aa86c428fbe5eecd36a4feada213`, 10 jobs activos aprobados; LIVE [49415943252](https://github.com/solqaryn/Solqaryn/actions/runs/49415943252) parcial de vacío/404 y seguridad; [49420791632](https://github.com/solqaryn/Solqaryn/actions/runs/49420791632) PASS funcional y visual poblado (fallo global de limpieza MEMORY); [49423480568](https://github.com/solqaryn/Solqaryn/actions/runs/49423480568) SUCCESS, intento 1, job 152129660380, SHA `4de05fd802676bafd073bd54dcf16e2b3b01deab`. Scope Lock y equivalencia, guard InnoDB, seis filas sintéticas eliminadas, huella de datos no-fixture preservada durante recuperación, ausencia física y pública, despliegue estable. [Artefacto 16825254822](https://github.com/solqaryn/Solqaryn/actions/runs/49423480568/artifacts/16825254822), sha256:fd1bf497bdb6e4235d482c23349a5275cc407189cd2e423adc6cddd552884386.
- Se acredita catálogo/ofertas, búsqueda, filtro, navegación, estados poblado/vacío/404, recuperación, 16 anchos, rechazo de API privada anónima, identidad empresarial y cero escrituras del navegador. No se declara comparación de huella anterior a la primera inserción: no quedó persistida; el último run demuestra preservación de filas ajenas durante la limpieza. No se ejecutaron compras ni proveedores. MAPA_ARQUITECTURA: SIN_CAMBIO.
- Siguiente lote autorizado: 42, portada y detalle de producto. No se extiende este cierre a carrito, checkout, cuenta ni pedido.

## 2026-12-14 Honduras — Lote 37 CERTIFICADO; cierre integral de lotes 01–40

**Dictamen vigente: 105/150 rutas CERTIFICADAS (70 %), 45 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–40: 40/40 CERTIFICADOS.**

- Ruta certificada: `/inventario/costeo`, alcance QA-UI-01 del lote 37. CI [49388328920](https://github.com/solqaryn/Solqaryn/actions/runs/49388328920) SUCCESS, 2839/2839 backend y 105/105 visuales, Scope Lock y smoke; se conserva por equivalencia causal. Migración EF [49393088699](https://github.com/solqaryn/Solqaryn/actions/runs/49393088699) SUCCESS, job 152022278496, 142 tablas preservadas, 122 migraciones, datos e IAM previos intactos; respaldo descargado, verificado y ensayado. Artefacto 16808049599, digest sha256:af7586587d692ec21de6c48fad47853890adb882787bae970c546a3941b5c2c9.
- LIVE [49398146298](https://github.com/solqaryn/Solqaryn/actions/runs/49398146298) SUCCESS, intento 1, SHA `d79efb7c18c25161ea156c27475427b598a5f20b`, causal 152040263208 y live 152040340365 SUCCESS. Identidad servida acreditada: backend `56d10fd7b2bbeb533b09cbec0ee3056ec23853d9` y frontend `d79efb7c18c25161ea156c27475427b598a5f20b`; equivalencia exacta de aplicación. QA_COSTEO_CAUSAL_MIGRATION, QA_COSTEO_STATIC_REFERENCE, QA_LOTE37_DEPLOY_IDENTITY, QA_LOTE37_PUBLIC_GUARD, QA_LOTE37_OPERATION_IDENTITY, QA_COSTEO_A_B_LIVE, QA_COSTEO_RESPONSIVE, QA_COSTEO_RBAC, QA_LOTE37_DB_RECONCILIATION, QA_LOTE37_REVOKE (doble) y QA_CIERRE_LOTE37: PASS.
- Primera política explícita de A y B, cambio de A con cierre temporal exacto, historial, filtro, idempotencia sin duplicado, separación de propietarios, rechazo de lectura/escritura cruzadas y edición revocada en B, relectura API y MySQL, 16 anchos por empresa (32 controles) y revocación de las identidades sintéticas. Se conservaron políticas preexistentes y configuración pública; no se reasignó el legado global ni se operaron proveedores externos. Las filas sintéticas de auditoría permanecen con accesos revocados.
- [Artefacto LIVE 16811838007](https://github.com/solqaryn/Solqaryn/actions/runs/49398146298/artifacts/16811838007), 632 bytes, digest declarado sha256:2eb296265c027ecadc3ededa85041a0a0ee56abba0b4c5258eca7e8ac0907081; dictamen por logs y metadatos, no se afirma descarga del ZIP LIVE en este cierre.
- Se cierra la última brecha del lote 37 y el alcance 01–40; no se certifican por inferencia las 45 rutas restantes ni otros consumidores, métodos de valoración transaccional o procesos de QA ajenos a este lote. No se inicia 41. Se preservan los certificados anteriores. Cierre exclusivamente documental, sin cambios de aplicación, IAM, esquema o configuración; no repetir DDL, CI o LIVE. MAPA_ARQUITECTURA: SIN_CAMBIO. Reversión documental por revert.

Los apartados anteriores son históricos y no sustituyen este dictamen vigente.


### 2026-12-14 — QA, lote 37: candidato integral de aislamiento de costeo y migración V13
- Propiedad explícita `EmpresaId` de la política; el legado global `EmpresaConfiguracionId` permanece histórico y sin reasignación. El controlador y servicio exigen tenant autorizado y membresía; lectura, mutación, auditoría y cierre temporal se limitan al propietario. Primera política propia explícita; no se adopta la política global. Cierre anterior y alta nueva transaccionales, serializados por empresa.
- EF Core: filtro y guard de escritura, mapeo/snapshot, FK e índice único de vigencia, DDL aditivo `20261214140000_QaCosteoOwnership` idéntico al ensayo 49372784364 (salvo timeout acotado); bootstrap físico y arranque QA condicionados al esquema. Frontend valida propietario, admite vacío y verifica persistencia; pruebas de aislamiento y flujo inicial/temporal. Sin cambios a las demás certificaciones ni a IAM, DEV o PROD.
- Propietario autoriza migración QA. Workflow de una sola ejecución: CI causal exacto, generación EF/snapshot, respaldo cifrado fresco, restauración de 142 tablas, ensayo exacto y comprobación de huellas de todas las filas, publicación y verificación del respaldo, aplicación acotada sin reintento automático, verificación de origen. V13 sólo pasa de 121 a 122 migraciones si las comprobaciones son satisfactorias. No se ha declarado aplicada al publicar este candidato.
- Render QA observado con autoDeploy checksPass: LIVE se habilita después de terminar CI/migración y acreditar el despliegue, para evitar dependencia circular. Arnés LIVE preparado: A/B, RBAC, persistencia, responsive, reversión de accesos sintéticos y protección del legado. Recuperación: respaldo cifrado comprobado; no ejecutar rollback destructivo.
- Estado conservado: 104/150 rutas, 69.33%, 39/40 lotes, 54/54 prioritarias. Lote 37 pendiente de CI, aplicación y LIVE; ningún lote 41. MAPA_ARQUITECTURA: ACTUALIZADO.


## 1. Estilo arquitectónico

Solqaryn usa una arquitectura backend por capas, cercana a Clean Architecture pragmática:

`Domain <- Application <- Infrastructure`

`API` compone las dependencias y expone la aplicación por HTTP. Infrastructure implementa contratos definidos hacia Application/Domain. La dirección conceptual debe mantener las reglas de negocio independientes de detalles externos siempre que sea razonable.

El frontend Angular se organiza por funcionalidades con servicios compartidos y controles transversales en `core`.

## 2. Componentes principales

### Frontend Angular

Versión de framework vigente: **Angular 22.2.1** (Core/CLI/Material/CDK 22.2.1), migrada desde Angular 21 mediante `ng update` oficial major-a-major. Node 24.21.0, npm 11.19.0, TypeScript 6.0.3, RxJS 7.8.2, tslib 2.8.1 y Zone.js 0.16.3 completan el toolchain frontend. SOLQARYN conserva `provideZoneChangeDetection` y `zone.js` como polyfill; la migración a zoneless queda fuera de este cambio arquitectónico.

Responsabilidades:

- navegación y UX;
- formularios y validación de presentación;
- guards de sesión/permisos;
- consumo de API;
- representación de módulos ERP;
- lazy loading de componentes.

### ASP.NET Core API

Responsabilidades:

- endpoints REST;
- autenticación/autorización;
- validación;
- coordinación de casos de uso;
- middleware de errores/seguridad;
- rate limiting;
- health/readiness;
- composición DI.

### Application

Responsabilidades:

- casos de uso;
- servicios de aplicación;
- DTO y contratos;
- validadores;
- coordinación de reglas funcionales.

### Domain

Responsabilidades:

- entidades y conceptos del negocio;
- enums aún vigentes/transitorios;
- invariantes que no dependen de infraestructura.

### Infrastructure

Responsabilidades:

- EF Core/MySQL;
- repositorios;
- configuraciones de entidades;
- migraciones;
- Cloudinary;
- SMTP;
- QuestPDF;
- integraciones concretas.

## 3. Flujos

### Petición autenticada

`Browser -> Angular Route -> authGuard/permisoGuard -> Component -> Service HTTP -> Controller -> Application Service -> Repository -> MySQL`

La ocultación de botones/rutas en frontend es UX, no frontera de seguridad. El backend debe rechazar operaciones no autorizadas.

### Persistencia

`Application Service -> Repository/UnitOfWork -> AppDbContext -> MySQL`

Cuando una operación modifica inventario/finanzas/documentos relacionados, debe preservarse consistencia transaccional y trazabilidad.

### Archivos y documentos

- imágenes/documentos: adaptadores Cloudinary; `ImagenUploadSecurity` valida firma/MIME/extensión, dimensiones y recodifica JPG/PNG/WebP con SkiaSharp 4.152.1 antes del almacenamiento externo;
- factura PDF: QuestPDF; el logo se toma de la configuración tenant de empresa y, si falta/no es descargable, se deriva un monograma del nombre empresarial; no existe logo global de cliente ni fallback `AppSettings__LogoPublicUrl` en runtime Render;
- correo: SMTP; PROD autentica Outlook.com mediante OAuth2/Modern Auth y mantiene secretos/tokens fuera del repositorio;
- enlaces públicos de factura: token seguro, expiración/revocación según implementación vigente.

### Storefront público: read models ligeros

Las lecturas públicas de productos usan una vía de consulta específica, separada del CRUD administrativo:

`TiendaController -> ICatalogoPublicoService -> IProductoCatalogoPublicoRepository -> proyecciones EF/MySQL`

Reglas:

- listado público pagina y filtra server-side; no descarga todas las páginas al navegador;
- listado y destacados responden con `TiendaProductoResumenDto`: descripción acotada, una imagen principal y variantes mínimas sin galerías/color/talla ni grafos administrativos;
- detalle público mantiene el contrato rico y carga galería/variantes sólo para el producto solicitado;
- carrito/checkout/cuenta rehidratan únicamente IDs persistidos mediante `POST /tienda/productos/contexto`;
- el repositorio público proyecta únicamente campos comerciales necesarios y evita `ConIncludes()` del repositorio administrativo;
- inventario y promociones siguen resolviéndose desde sus autoridades existentes; no se crea una segunda fuente de verdad;
- `GET /tienda/bootstrap` consolida la carga inicial del storefront en un único request scope: identidad pública mínima + WhatsApp público resuelto + tema visual + hasta 6 categorías de navegación + hasta 4 destacados ligeros;
- `ITiendaBootstrapService` compone autoridades existentes de forma secuencial dentro del mismo scope HTTP; no paraleliza repositorios EF que comparten `DbContext`;
- Angular comparte la respuesta bootstrap con `shareReplay`, de modo que shell, identidad y portada no compiten por lecturas públicas duplicadas; `StorefrontIdentidadService` conserva además el observable en vuelo y `StorefrontService` comparte la lista de categorías entre rutas;
- el backend usa `IMemoryCache` in-process mediante `IPublicStoreCache`/`PublicStoreMemoryCache`; cada key incorpora tenant, segmento, generación y hash de parámetros;
- TTL públicos: identidad/tema/categorías 5 minutos, destacados 30 segundos y listados 15 segundos; detalle, contexto de carrito y checkout permanecen sin cache;
- la capa HTTP comprime respuestas JSON/text con Brotli/Gzip sobre HTTPS mediante Response Compression de ASP.NET Core;
- el backend aplica `private, no-store, max-age=0` como política por defecto y sólo permite cache HTTP público mediante `PublicHttpCacheAttribute` en GET anónimos explícitamente clasificados;
- perfiles HTTP públicos: identidad/tema/WhatsApp/categorías `max-age=120, s-maxage=300, stale-while-revalidate=600`; bootstrap `15/30/60` por incluir destacados; productos/listados/detalle `max-age=5, s-maxage=15, must-revalidate`;
- las respuestas públicas cacheables emiten ETag débil SHA-256 sobre el payload JSON y resuelven `If-None-Match` con `304 Not Modified`; `Vary: Accept-Encoding` preserva corrección con Brotli/Gzip;
- contexto de carrito, checkout, sesiones, endpoints autenticados, administración, documentos y errores permanecen fuera de cache público;
- Vercel conserva el SPA/CDN: bundles Angular hashados reciben `Cache-Control: public, max-age=31536000, immutable`; `/api/*` entra a un proxy server-side que preserva `Cache-Control`/ETag/Vary emitidos por el backend;
- la cache tiene lock por key contra stampede y generaciones para invalidación sin enumerar entradas;
- `AppDbContext.SaveChangesAsync` invalida generaciones tras escrituras de producto/variante/imágenes/stock, categoría, identidad/WhatsApp, tema, marca/modelo y descuentos relacionados;
- la partición tenant se resuelve a `empresa:{EmpresaId}` cuando la identidad pública puede vincularse inequívocamente a una empresa; ante ambigüedad se usa un namespace `public-config:{Id}` fail-safe, evitando mezclar particiones;
- esta cache es válida para la topología actual de una instancia por servicio; si el API escala horizontalmente a múltiples instancias, el contrato `IPublicStoreCache` debe migrarse a almacenamiento distribuido con invalidación compartida antes de confiar en coherencia cross-instance;
- los endpoints anteriores quedan disponibles como recovery/rutas específicas, no como camino feliz inicial;
- no hay migración ni duplicación de datos ni servicio externo/pagado.

### Baseline de rendimiento DEV

La observabilidad de rendimiento DEV es first-party y no requiere un proveedor pagado:

- `RequestObservabilityMiddleware` mide duración HTTP y emite el baseline estructurado;
- `DbQueryTimingInterceptor` agrega cantidad y duración de comandos EF/MySQL por request sin registrar SQL ni parámetros;
- `PerformanceBaselineService` mide TTFB, requests/bytes por pantalla y Web Vitals en el navegador DEV;
- `frontend/scripts/performance-bundle-baseline.mjs` mide bundles raw/gzip/Brotli;
- la instrumentación está desactivada por defecto fuera de DEV y no modifica autoridad de negocio, RBAC, tenancy ni datos.

### Validación HTTP / FluentValidation

Desde Fase 8, la API usa FluentValidation 12.1.1 con registro DI oficial y un filtro MVC asíncrono propio (`FluentValidationActionFilter`). `FluentValidation.AspNetCore` está retirado. El filtro ejecuta `IValidator<T>` con `RequestAborted` y reutiliza `InvalidModelStateResponseFactory`, preservando el contrato HTTP existente; las excepciones de negocio/servicio continúan bajo `ExceptionHandlingMiddleware`.

La familia IdentityModel queda alineada en 8.23.0 mientras JwtBearer permanece 10.0.12. Swashbuckle.AspNetCore 10.2.3 conserva Swagger/OpenAPI y Bearer. La sanitización de uploads usa SkiaSharp 4.152.1 + native assets Linux; SixLabors.ImageSharp 3.1.12 quedó retirado después de que los scanners NuGet comenzaron a reportar advisories high/moderate sobre esa versión.

En QA, por el aviso GHSA-jhxf-6qff-p2jg publicado el 2026-12-10, se fija explícitamente `Microsoft.Bcl.Cryptography` 10.0.16 en Infrastructure y se actualizan ambas imágenes de runtime ASP.NET Core a 10.0.16. El SDK 10.0.401 sigue fijado para compilación reproducible; no se cambia EF Core, IdentityModel, el provider Oracle, el esquema ni la arquitectura de capas. La actualización del runtime desplegado requiere aprobación causal y despliegue QA autorizado.

## 4. Patrones vigentes

- Dependency Injection.
- Repository.
- Unit of Work donde aplica.
- DTO/Service layer.
- FluentValidation.
- Soft-delete.
- Auditoría transversal.
- RBAC relacional.
- Lazy loading de rutas Angular.
- Expand-and-contract para migraciones legacy delicadas.

## 5. Seguridad

- JWT Bearer con issuer/audience/secret configurables.
- BCrypt para contraseñas.
- CORS por lista explícita.
- Rate limiting de login.
- Security headers.
- Separación estricta de DEV/QA/PROD.
- En QA (Staging), Render conecta exclusivamente a MySQL Hostinger por túnel SSH con host key fijada, usuario `solqaryn_render_qa_app`, base `solqaryn_qa` y TLS requerido; `EnvironmentDatabaseGuard` rechaza destinos ajenos. El usuario histórico definidor de triggers permanece bloqueado para login. El gate de GHA utiliza un comando fijo de solo lectura en Hostinger, con huella del esquema y cero escrituras; no usa el proveedor retirado. Las referencias históricas de DEV/PROD no son autoridad operativa QA.
- `RenderEnvironmentContractGuard` exige el mismo conjunto de 28 claves administradas en los tres servicios Render y valida constantes públicas compartidas sin comparar ni exponer secretos. Cloudinary, conexión, JWT, URLs/prefijos y refresh tokens pueden conservar valores propios del entorno.
- Secretos fuera del repositorio.
- SMTP OAuth2 en PROD usa access tokens efímeros obtenidos desde refresh token; no usa contraseña SMTP básica.
- `main` congelada durante el trabajo en `dev`.

RBAC debe basarse en relaciones persistentes y permisos explícitos, evitando bypasses implícitos por banderas administrativas.

## 6. Datos

Persistencia principal: MySQL mediante **EF Core 10.0.12** y Oracle **`MySql.EntityFrameworkCore` 10.0.9**.

Estado de la migración de versiones (2026-10-06): Fase 7 está integrada y certificada en `dev` sobre **`net10.0` + C# 14 + SDK 10.0.401 + runtime/ASP.NET 10.0.12 + EF Core/Design/CLI 10.0.12 + `MySql.EntityFrameworkCore` 10.0.9**. El runtime productivo de `dev` usa únicamente Oracle Connector/NET EF; Pomelo/MySqlConnector quedan fuera de los proyectos productivos y las 107 migraciones históricas Pomelo se conservan en un assembly de historia no cargado por runtime. El bootstrap de base nueva usa el contrato físico canónico certificado + `OracleBaseline`; no hace replay de la historia Pomelo. Docker build/runtime y GitHub Actions activos están alineados a .NET 10. La certificación post-merge exact-head usa `7013a55cd7491c3c79d6808df5db9ba0b8580f40`; no hubo promoción a `main`, QA o PROD.

Topología operacional vigente en Aiven:

- proyecto `solqaryn`;
- un único servicio MySQL Free `solqaryn-mysql`;
- base `solqaryn_dev` con usuario `solqaryn_dev_user` para DEV;
- base `solqaryn_qa` con usuario `solqaryn_qa_user` para QA;
- base `solqaryn_prod` con usuario `solqaryn_prod_user` para PROD;
- `avnadmin` reservado para administración;
- aislamiento DEV/QA/PROD lógico por base, usuario y GitHub Environment; los tres comparten el mismo servicio físico Aiven y el mismo endpoint/TLS corporativo.

Reglas:

- migraciones versionadas;
- no ejecutar migraciones productivas sin autorización;
- revisar operaciones destructivas;
- preferir migraciones aditivas durante transiciones;
- conservar historial cuando exista impacto contable/comercial;
- evitar eliminar físicamente catálogos referenciados por documentos históricos.

## 7. Fronteras del ERP

Orden rector:

`N0 saneamiento -> N1 inventario -> N2 compras -> N3 ventas -> N4 tesorería/CxC/CxP/contabilidad -> N5 BI -> N6 multiempresa -> N7 integraciones -> N8 production readiness -> N9 go-live/hypercare`

Los transversales T0–T12 aplican durante todo el roadmap.

## 8. Principios de cambio

1. Cambios pequeños antes que refactors globales.
2. No duplicar conceptos existentes.
3. No introducir una segunda vía de autorización, cálculo o persistencia sin razón arquitectónica documentada.
4. Preservar compatibilidad durante migraciones legacy.
5. Toda nueva dependencia transversal debe justificarse.
6. Toda modificación estructural debe actualizar `PROJECT_CONTEXT.md`, `PROJECT_INDEX.md`, este archivo y `ARCHITECTURE_CHANGELOG.md`.

## 9. Qué se considera cambio arquitectónico importante

Requiere renovar el mapa arquitectónico una vez si ocurre, por ejemplo:

- nuevo proyecto/capa principal;
- cambio de framework mayor con impacto real;
- reemplazo de EF Core/MySQL;
- rediseño de RBAC/autenticación;
- multiempresa con cambio de tenancy transversal;
- event bus/mensajería distribuida;
- nuevo gateway/BFF;
- partición en microservicios;
- incorporación de un módulo ERP mayor que introduzca nuevas fronteras de dominio;
- cambio fuerte de despliegue, observabilidad o seguridad transversal.

No requieren reescaneo completo: correcciones de UI, CRUD, validaciones puntuales, nuevos campos localizados, pequeños endpoints o refactors internos sin cambio de fronteras.


### Identidad técnica canónica SOLQARYN

- Assemblies, namespaces, proyectos, solución, artefactos de build y claves técnicas propias usan únicamente la identidad Solqaryn / SOLQARYN.
- El storefront público es un módulo tenant-neutral bajo frontend/src/app/features/storefront; las marcas comerciales y nombres de empresas se resuelven desde datos/configuración, nunca desde nombres de código.
- La ruta pública técnica canónica del storefront es /tienda; dominios y nombres comerciales pertenecen a configuración, no al source code.


### Aislamiento de entornos en Vercel

`/api/*` no selecciona backend por hostname. `environment-binding.js` usa `VERCEL_PROJECT_ID` —variable de sistema inmutable del deployment— como identidad primaria y mantiene una allowlist canónica de los tres proyectos autorizados: `prj_1Anhx5mWyXEBX89lWC24Py6JXe7A` -> DEV/Render DEV, `prj_BIjoIFQz2oSHCosjj7lcc5blck9E` -> QA/Render QA y `prj_si3ORH7lBhM4aSAYfYvXsbJT2lHA` -> PROD/Render PROD. `SOLQARYN_ENV`, `API_UPSTREAM`, `PUBLIC_ORIGIN` y `SEO_INDEXING_ENABLED`, si están definidos, sólo actúan como overrides de coherencia y deben coincidir exactamente con el binding canónico; nunca seleccionan otro entorno. Proyecto desconocido, override incompatible o cualquier cruce falla cerrado. Alias, preview o custom domain no alteran el entorno. QA usa el nuevo origen `https://solqarynqa-nu.vercel.app` y backend `https://solqaryn.onrender.com`; la publicación canónica debe salir únicamente de `qa`. No se autoriza el proyecto anterior.

## QA-FN-05 — Contrato de propiedad comercial QA (2026-11-26)

Se implementa de forma independiente sobre QA, no por merge de DEV. El manifiesto versionado `QaCommercialOwnershipV1` contiene 27 tablas (las 11 principales y 16 dependencias directas de facturación, stock y orígenes tipados de compra/inventario), 48 FKs compuestas y 15 claves de negocio con unicidad por empresa. La columna de EF `EmpresaId` es shadow, no es un campo editable de DTO; cada tabla tiene FK simple a Empresas e índice único EmpresaId/Id. La variante incluye clave EmpresaId/ProductoId/Id para referencias exactas. MySQL requiere que los índices referenciados sean únicos; las FKs compuestas se materializan físicamente, sin alternates EF anulables.

Las filas sin propietario se mantienen NULL y no aparecen en solicitudes con tenant; no se asigna un propietario por inferencia. La unicidad legacy conserva el bucket 0 en columna generada EmpresaUnicidad. No se borra ningún usuario, rol, permiso, membresía ni dato de negocio. Las altas HTTP asignan el dueño a partir del gate verificado; los cambios de registros existentes revalidan propiedad persistida, relaciones y almacén. La lectura usa filtro nombrado independiente del soft-delete. Locks SQL de las rutas auditadas incluyen el predicado del dueño. Contexto público resuelve la empresa de tienda por el resolvedor existente; factura pública limita la búsqueda inicial al ID del token y resuelve su dueño persistido; registro de tienda sólo puede crear cliente en ese ámbito. Contextos offline creados explícitamente para bootstrap/pruebas conservan compatibilidad con fixtures; contextos DI sin autoridad no ven registros propios.

Pendiente de evidencia antes de desplegar: compilación, snapshot, CI A/B real, restore cifrado y ensayo contra copia del QA actual, comprobación de invariantes IAM, adaptación del gate de fingerprint al delta exacto y validación autenticada post-migración. No es certificación de módulos indirectos aún no incorporados (otros catálogos, reportes, pedidos, devoluciones, finanzas, etc.). Rollback de migración por restore verificado; no se colapsan claves tenant.


### QA — galerías privadas de registros físicos 10–12

V9 aplicada y certificada (run 46342084051, 142 tablas/118 marcadores); tres tablas físicas por tipo con propiedad y nueve triggers, sin nuevas entidades EF rastreadas. La API incorpora rutas fijas de almacenes, ubicaciones-almacen y proveedores con GET/PUT/GET imagen, permisos Ver/Editar por módulo y empresa autorizada de ruta; una base común delega a Application y los adaptadores Infrastructure, incluido almacenamiento Cloudinary autenticado. Activación fail-closed mediante RegistroGaleria:Enabled y prefijo solqaryn_qa; por defecto inactiva. CI y pruebas autenticadas/privacidad real pendientes; UI no integrada. Sin cambios en arquitectura de capas ni en galerías de sucursales.


QA — Consumidores UI 10–12: componente compartido `shared/registro-galeria/RegistroGaleriaComponent` y cliente `RegistroGaleriaService` conectan exclusivamente almacenes, ubicaciones-almacen y proveedores a las rutas privadas V9 ya aprobadas en CI. Edición y consulta de solo lectura, contexto confirmado, blobs revocables y RBAC por módulo; no altera el contrato de sucursales. CI, desplegado Vercel y A/B real pendientes.

## QA — Proveedor privado de comprobantes (lote 21)

El componente temporal `API/Configuration/QaCompraDocumentoProviderProbe` acreditó en Render QA el protocolo `Infrastructure/Services/CloudinaryCompraDocumentoPrivado`, SHA 35427c2b21995a1ff8ce61e02d91f67352693280, deploy dep-dcdmmtgu01pc73b07mp0. Entrega privada real PDF/PNG, bytes SHA-256, rechazo anónimo y de otro scope sintético, retiro y ausencia posterior, cero escrituras comerciales. La activación quedó guardada como false; su invocación de arranque se retira y se conserva la clase como evidencia de pruebas.

El servicio existente ICompraDocumentoStorageService integra altas QA privadas sin fallback público, lectura y retiro autenticados. Las referencias históricas conservan sus guards y no se migran ni eliminan por inferencia. Sin cambios HTTP, de esquema ni de capas. CI, censo y LIVE del flujo de negocio son controles distintos del proveedor certificado. El rollback debe mantener lectura y retiro privados de referencias persistidas.

## QA — Finanzas: identidad del método de pago (lote 22)

El DTO de movimiento financiero conserva el nombre de presentación y agrega MetodoPagoCodigo como identidad del catálogo relacional. La resolución prioriza código activo y único; si un consumidor histórico envía un nombre, debe resolver de forma inequívoca en la empresa autorizada. Alta y anulación verifican la identidad de pago en el acuse y la lectura independiente. No se modifica esquema, tenancy ni capas; una futura idempotencia durable de altas/revisiones no se sustituye por coincidencia textual.

## QA — Finanzas: confirmación persistente en el esquema vigente (lote 22)

La API conserva sus rutas y el modelo físico instalado. Para altas manuales y revisiones con encabezado Idempotency-Key, se serializa la operación por empresa mediante bloqueo transaccional de su raíz y se registra la evidencia estricta de creación en RegistrosAuditoria, en la misma transacción del movimiento o revisión. La consulta exige autoridad de empresa, actor y operación, huella de la solicitud y referencia persistida; no se guardan claves en claro. No se reutilizan campos de negocio, no se agrega tabla, migración ni versión. Las entradas de creación financiera con clave deben conservarse; cualquier política futura de retención que las elimine invalidaría esta garantía. Clientes históricos sin clave mantienen el comportamiento anterior; la interfaz vigente conserva únicamente el UUID pendiente por empresa, actor y operación en sessionStorage. La garantía cubre el reintento con la misma clave, no solicitudes independientes con claves distintas. El bloqueo de empresa puede introducir espera breve de otras transacciones. Validación MySQL local y LIVE pendientes; rollback por revert sin cambios físicos.

## QA — Contabilidad sobre el esquema estandar (lote 20)

El esquema relacional existente se conserva sin migracion ni nueva version. Las lecturas HTTP privadas de cuentas, periodos y asientos requieren una unica evidencia de alta exitosa en RegistrosAuditoria con entidad, referencia, modulo, accion, motivo reservado, empresa y autoridad verificadas. Los detalles siguen al asiento; la configuracion por evento exige ambas cuentas propias. No se infiere propiedad de usuarios ni de membresias actuales. El coordinador contable usa IUnitOfWork y bloqueo transaccional de Empresas, revalida membresia y permiso, limita las escrituras del contexto y confirma la evidencia de cada alta antes de commit. La auditoria de creacion marcada debe conservarse indefinidamente; los registros anteriores sin evidencia exacta permanecen no asignados. La fuente polimorfica solo se acepta cuando su relacion empresarial esta demostrada. No se permite modificar asientos confirmados. Las claves fisicas globales permanecen globales: la API rechaza colisiones sin revelar la otra empresa; no representa unicidad natural independiente por tenant. No se desactiva ningun control de los lotes anteriores; el alcance de esta correccion no equivale a cierre integral del lote 20. Rollback por revert de codigo, no por DDL.

## QA — Diagnostico temporal de fotografia de perfil (lote 23)

QaPerfilProviderProbe en API/Configuration reutiliza el adaptador de fotografia real y la configuracion Cloudinary QA del runtime, sin copiar secretos. Solo admite activacion exacta de la propia revision y ventana temporal, en Render Staging y con migraciones deshabilitadas. Genera una imagen sintetica, valida namespace, entrega y metadata del proveedor; retira unicamente el locator devuelto por su propia alta y comprueba su ausencia mediante API administrativa. No crea endpoint, usuario, fila MySQL ni contrato comercial. La invocacion temporal permanece inactiva por defecto. Se exige CI previo y desactivacion posterior. Las regresiones InMemory y Angular acreditan un alcance separado, no una subida externa real. Rollback por revert del diagnostico y desactivacion de Diagnostics__CloudinaryCertificationOnStartup.


## QA — Titularidad contable V11

El candidato añade titularidad fisica a cuentas, periodos, asientos, detalles y configuraciones. Las cuatro claves naturales se delimitan mediante EmpresaUnicidad y se conservan las relaciones empresariales compuestas. La autoridad de escritura transaccional, permisos, auditoria de creacion y filtros privados del lote 20 permanecen vigentes; no se sustituye la evidencia de titularidad ni se infiere propiedad historica. La migracion se aplica exclusivamente mediante el procedimiento autorizado sobre QA, despues de respaldo y ensayo exactos, y antes de servir el runtime V11. La adopcion generica y la migracion automatica de arranque no aplican V11. El bootstrap descartable instala el contrato fisico y conserva las migraciones existentes. No cambia Angular, EF Core, el proveedor Oracle ni la version de producto.

## QA — Titularidad de cargas masivas V12

`CargasMasivas.EmpresaId` nullable, FK a `Empresas`, índice único `(EmpresaId, Id)` e índice natural único `(EmpresaUnicidad, Tipo, HashArchivo)` con ámbito generado. El agregado de errores está delimitado por la carga padre; lectura, validación, reutilización, progreso y confirmación exigen contexto y autoridad efectivos. No se infieren propietarios históricos. V12 aplicada en QA mediante 49132208414, con 142 tablas/121 migraciones, respaldo restaurado y conservación histórica. No autoaplicar ni revertir mediante Down. Se conserva Angular standalone, ASP.NET Core 10, EF Core 10 y MySQL Oracle.

## QA R2 integración candidata (2026-12-27 HN)
- Cinco adaptadores R2 bajo selección explícita QA Hostinger, entrega visual API mediante capacidad cifrada, plazo y referencia vigente; catálogo, logos, perfiles, comprobantes y galerías conservan ámbitos de propiedad. Variantes WebP acotadas en backend; bucket privado, sin transformación facturable de Cloudflare. Se han copiado y conciliado 10 objetos vigentes; dos referencias sin dueño acreditado excluidas por el propietario, un comprobante retirado históricamente no se copia. Sin instrucciones de borrado de objetos originales. NI ACTIVADA NI CERTIFICADA: CI, proveedor .NET real, reconciliación de última base, casos A/B, visual y corte aún pendientes. Ver [ADR](docs/adr/QA_R2_MEDIA_PRIVADO_CANDIDATO.md).

## QA Render/Vercel — base única y R2 privado (candidato)
[Contrato de coexistencia QA](docs/QA_RENDER_VERCEL_BASE_COMPARTIDA_R2.md). El servicio anterior permanece suspendido hasta verificar túnel, UUID, permisos, capacidad R2 y revisión real; no crea otra base. El contrato vigente de los demás entornos permanece intacto.

## QA COM-03 — autoridad de promociones y proyección pública (2026-12-28 HN)
El catálogo, las campañas de oferta/descuento/promoción y el checkout reciben exclusivamente precios y variantes vigentes del ERP. `DescuentoPrecioPolicy` comparte operaciones puras con `CalculoService` y `PromocionPublicaService`; no crea una nueva fuente de verdad. Los snapshots con precio/stock se leen por petición, sin caché de precios entre runtimes; identidad y categorías conservan su caché acotada por empresa. `CampanaPublicaService` sólo lee campañas publicadas vigentes del tenant del registro público verificado, sin autorizar acceso ERP ni escritura. La cotización comparte `ICheckoutTiendaService` inyectado, revalida exactamente variante y autoridad monetaria/fiscal, y limita vigencia por el descuento aplicable. No se cambia el esquema ni se reescriben documentos históricos. [ADR COM-03](docs/adr/QA_COM03_PROMOCIONES_PRECIO_PUBLICO.md).

## QA COM-04 — Temporada y liquidación
Colecciones 4/5 por empresa verificada, estado publicado y fecha UTC, orden prioridad/ID y límite sin duplicados. Manual con selección; automática acotada cuando existen referencias, sin ampliar una categoría inactiva. Stock variante operativa autoritativa y disponibilidad positiva; agotados, inactivos o sin fuente fuera. Precio único ERP COM-03, normal si no hay descuento real; sin alterar inventario. Portal conserva título táctil y muestra disponibilidad. [ADR](docs/adr/QA_COM04_TEMPORADA_LIQUIDACION.md). Validación real y cierre pendientes.

## QA AUD-06 — corrección causal de alta secundaria (30 dic 2026)

`AppDbContext.Moneda.VerificarCuentaSecundariaAsync` adquiere sólo lectura compartida actual (`FOR SHARE`) en MonedaEspecificaciones y Monedas. El candado exclusivo de ConfigEmpresas, la autorización por instancia, tenant, saldo inicial cero, unidad vigente y revisión permanecen. El usuario técnico no recibe UPDATE, DELETE ni privilegios adicionales de los catálogos. No cambia esquema ni historial.

Validación causal de la corrección: MySQL desechable 1/1, compilación estricta sin fallos, [run 52701120391](https://github.com/solqaryn/Solqaryn/actions/runs/52701120391), job 163100504188; digest de evidencia 180372fe9f20c15552c12966997d4dd3ec153bea4a540486215c1c118e3716a8. Despliegue exacto QA y prueba autenticada final pendientes.

## QA AUD-06 — evidencia funcional y presentación bancaria adaptable

La lógica de tesorería permanece en la API/ledger autorizado; se ajusta exclusivamente la representación Angular de cuentas: tabla semántica, etiquetas visibles de ficha a <=900px, caso Material tbody dentro del componente, controles institucionales y tooltip de cotización sobre el comando sin tapar resultado. El interruptor sin permiso conserva estado deshabilitado, no se concede acceso. Evidencia LIVE exacta 52702818809 y positiva aislada 52701264242, visual correctiva 52710788987, 8 vistas y 4 cotizaciones sin transferencia ni movimiento. Backend cdbc5132ba5b43c5555e81c059b652c852916534 validado; el frontend candidato 7b6b02ebc8be71a0ca56dc01c492e2ba3404c4d8 no altera lógica, API, datos ni permisos. Despliegue administrativo QA y cierre documental pendientes. [ADR](docs/adr/QA_AUD06_LIQUIDACION_MONETARIA.md).
