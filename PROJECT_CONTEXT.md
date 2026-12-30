## QA AUD-06 — candidato integral de liquidación monetaria interna (sin cierre aún)

- Ensayo Hostinger restaurado y aislado aprobado: SQL exacto d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, 208/163/189, 206 huellas históricas, 13 FKs restrictivas nuevas, cero huérfanos y retorno a base previa. La cuenta técnica existente es de sólo lectura en catálogo; se usa FOR SHARE en catálogo/raíz, sin permisos de modificación. Prueba causal con cuenta limitada 3/3 PASS (52694088155/163077576576), sin alterar el DDL exacto.
- Brecha causal: el histórico 182/182 IDs de tesorería no acreditó cuatro direcciones FX; la cotización existente era sólo vista previa, la cuenta/cobro exigía unidad base y el repositorio mezclaba monto de documento y cuenta. Se integra cuenta secundaria normalizada, snapshot exacto, liquidación/patas nativas, saldo, conciliación, idempotencia y reversión sin recotizar; una moneda contable de empresa, no ledger paralelo.
- Evidencia dirigida de candidato: transferencia y concurrencia bancaria 52690822547/163066933753, documentos/recibo 52690249344/163065046008, grupos UI 85 y 46 (solapados, no sumar como únicos); 4 direcciones USD↔HNL/GTQ en MySQL descartable. No son evidencia del despliegue vivo. El catálogo compartido QA no tiene esos pares publicados; las cifras de prueba nunca se publicarán como tasas globales. No movimientos bancarios externos.
- Control de modelo/regresión 3541 únicos reconciliados causalmente, respaldo/ensayo y migración real aprobados. Pendientes SHA servido y prueba autenticada/limpieza; matriz V100 67/83, 9 diferidos, 7 activos. [ADR AUD-06](docs/adr/QA_AUD06_LIQUIDACION_MONETARIA.md).
- Migración QA real bajo mantenimiento aprobada: SQL d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, respaldo cifrado 0003ff17453a69a32f0afb26699c42cb8bfcdc845ba2bf6df9c72eb964631d96, resultado 14229377c28bcdbd5e0629d40278e967c041012b398e6f7dd5cb6806db06d2fe. 17/17 DDL; 208 tablas, 163 migraciones, 189 triggers, 206 huellas históricas intactas y 711 FKs sin huérfanos. Permisos mínimos comprobados, raíz vacía. Aún bajo mantenimiento; despliegue y autenticación LIVE pendientes.

## QA AUD-05 — reserva durable de comprobantes privados de compras

- Corrección causal de un riesgo de consistencia (no fuga detectada): reservar fila propia y clave/huella antes de R2; confirmar carga y auditoría estricta en transacción bajo lock, retiro 2→3 sólo tras ausencia física. Esquema histórico preservado (estado confirmado predeterminado, token/huella nulos); respaldo tenant omite cargas/retiros pendientes, tokens y localizadores. Lector sólo documento de su propia compra y sin permisos de descarga/escritura. Candidato aislado 21 pruebas backend únicas, 3 UI, lint/build, snapshot sin cambios y SQL exacto. Gate candidato 52669206796 / 162996085621, fuente 25/25. Evidencia de restauración/migración QA: Ensayo aislado y migración real QA verificados: respaldo AES256 fa3bdd356e6a456f582360b0ec39adbfc09929b6619d410faf14606c8b6bcf1b; DDL d888dff45bb125d538ad8f79682bf56f9b006459f5198f50cdd71d3d574af602; resultado de ensayo 420886e82f9ad33093b9b6af4d751096f991d1e66e057013869cf3842abbd54d; resultado real 01cd6158402561d27fa9280ecf734faddaeb7ed4b716de4f954b1d5548519375. 207 tablas, 161 migraciones, 181 triggers, 206 huellas históricas iguales, 698 FKs sin huérfanos. Render QA reactivado en revisión 9e02cadc; antiguos runtimes VPS permanecen apagados sin reinicio. Cierre LIVE A/B, auditoría MySQL/R2, limpieza de tres cuentas/dos empresas/secreto/timer, y visual aislado 8 vistas aprobados. Vercel admin QA fac77671 READY; gate 52681981529 verde, matriz V100 67/83 certificados. [Acta AUD05](docs/evidencias/QA_AUD_05_ACTA_CIERRE_2026-12-29.md). **AUD-05 certificado en el alcance residual; siguiente AUD-06.** No producción, DNS ni otro entorno.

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

## QA INT-02 — emisión externa no acreditada

- [Acta INT02](docs/evidencias/QA_INT_02_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_02_AUDITORIA_2026-12-29.json): catálogo HN/GT/SV activo, cero perfiles fiscales vigentes publicados/asignados en QA; contrato interno exacto GEO09 no equivale a emisión externa. Diseño separa factura/estado fiscal, identidad, idempotencia/outbox, consulta y anulación, firma por contribuyente/tenant, privacidad y conciliación. Sin sandbox, credencial, proveedor ni homologación acreditados, no se implementa o certifica emisión externa. Cero emisión, compra o cambios de aplicación/otros entornos. Diferido autorizado, matriz 61/83 y cinco diferidos sólo tras gate; siguiente INT-03.

## QA INT-01 — inventario y diferimiento autorizado

- [Acta INT01](docs/evidencias/QA_INT_01_ACTA_DIFERIDO_2026-12-29.md) y [registro](docs/evidencias/QA_INT_01_INVENTARIO_2026-12-29.json): nueve funciones/canales, alcance, identidad/consentimiento, proveedor, costo, sandbox y condición pendiente. Graph AUTH-04 preservado, canales efectivos ausentes, Meta 131031 y SMS sin acreditación; emisión fiscal, envío y banca externa sin acceso; Pagadito candidato sandbox gratuito, sólo FUT-01. No activación, compras, envío ni cambios de aplicación/otros entornos. Diferido autorizado por orden vigente, no certificado; matriz 61/83 tras gate, cuatro diferidos. Siguiente INT-02.

## QA PHY-12 — conciliación de bienes, Caja e historial

- [Acta PHY12](docs/evidencias/QA_PHY_12_ACTA_CIERRE_2026-12-29.md): 127 pares conciliados (110 nuevos en MySQL descartable, 220 positivos/220 negativos), recepción 2/1 con FIFO y tres series, cotizaciones borrador A/B, Caja, activos y contabilidad, 62 observaciones LIVE (51 distintas), 24 negativas, 22 capturas en 16 anchos. API/DB/Chromium en revisión exacta cd1d33a; cuentas, roles, medios, secreto e indicador temporal retirados, historial preservado. Sin cambios de aplicación ni otros entornos. Matriz V88 61/83 sólo tras gate exacto y readback. Siguiente INT-01.

## QA PHY-11 — restauración, retención y privacidad

- [Acta PHY11](docs/evidencias/QA_PHY_11_ACTA_CIERRE_2026-12-29.md): respaldo cifrado, rollback exclusivo en copia aislada, ocho migraciones aplicadas en copia, 207 tablas, 160 migraciones, 179 triggers y 698 claves foráneas sin huérfanos. Contrato R2 por empresa/tipo y retención; sin cambios de aplicación ni datos activos. 84 pruebas iniciales y 4 recuperadas; matriz V87 60/83 solamente tras gate exacto y readback. Siguiente PHY-12.

## QA PHY-10 — historial Caja y Activos (cierre QA)
- Matriz V85 58/83; PHY09 [acta](docs/evidencias/QA_PHY_09_ACTA_CIERRE_2026-12-29.md), conciliación y visual 52573160746 PASS. PHY10 conserva ocho historiales, agrega dos maestros y fuentes separadas con autoridad maestro/documento y privacidad. [ADR](docs/adr/QA_PHY10_HISTORIAL_CAJA_ACTIVOS.md). [Acta PHY10](docs/evidencias/QA_PHY_10_ACTA_CIERRE_2026-12-29.md) evidencia completa; matriz a actualizar únicamente tras gate exacto. Siguiente PHY-11.

## QA PHY-09 — alcance jerárquico de ubicación (cierre técnico acreditado; gate final)
- [Acta PHY09](docs/evidencias/QA_PHY_09_ACTA_CIERRE_2026-12-29.md): LIVE 52569908901 SUCCESS, MySQL 25/25, backend 3448/3448 y frontend verde. Cuentas, permisos y secreto temporal retirados. Matriz V85 58/83 únicamente tras gate y revisión; PHY10 siguiente.

## QA PHY-09 — alcance jerárquico de ubicación (candidato)
- Matriz V84 57/83; PHY08 [acta](docs/evidencias/QA_PHY_08_ACTA_CIERRE_2026-12-29.md), gate 52564978341 SUCCESS. PHY09 ubicación exacta por defecto y raíz+descendientes vigentes con autorización maestro/almacén/fuente; sin DDL. [ADR](docs/adr/QA_PHY09_HISTORIAL_UBICACION.md). CI y prueba real pendientes.

## QA PHY-08 — clasificación histórica de categoría (cierre técnico acreditado; gate final)
- [Acta PHY08](docs/evidencias/QA_PHY_08_ACTA_CIERRE_2026-12-29.md): LIVE 52561389040 SUCCESS, limpieza completa, snapshot Oracle recuperado 52563526712; matriz V84 tras gate exacto. En futuras migraciones verificar modelo y SQL antes de aplicar.

- Matriz V83: 56/83 certificados; PHY07 [acta](docs/evidencias/QA_PHY_07_ACTA_CIERRE_2026-12-29.md), cierre 52555125021 PASS. PHY08 conserva asociación actual P14, registra clasificación al origen en 18 fuentes y distingue legado no determinable. CI, ensayo exacto, LIVE y cierre pendientes. [ADR](docs/adr/QA_PHY08_HISTORIAL_CATEGORIA.md).

# PROJECT_CONTEXT — SOLQARYN

## QA PHY-06 — ciclo de vida y mantenimiento (candidato)
- Matriz V81: 54/83; PHY05 certificado mediante [acta](docs/evidencias/QA_PHY_05_ACTA_CIERRE_2026-12-29.md) y gate 52516648286. PHY06 incorpora eventos inmutables, proyección, asignación, traslado, inspección, garantía, reparación, mantenimiento, disposición y alertas, sin contabilidad ni operaciones externas. [ADR](docs/adr/QA_PHY06_CICLO_PATRIMONIAL.md). CI, esquema ensayado y LIVE pendientes.

## QA PHY-05 — registro patrimonial (certificado)
- Matriz V81: 54/83, PHY04 certificado por [acta](docs/evidencias/QA_PHY_04_ACTA_CIERRE_2026-12-29.md). PHY05 registra activos fijos independientes de mercancía e insumo, categorías dinámicas, adquisición, custodia y archivos privados. [ADR](docs/adr/QA_PHY05_REGISTRO_PATRIMONIAL.md). Certificado por acta PHY05 y gate 52516648286; no producción.

## QA PHY-04 — expediente individual (candidato)
- Matriz oficial 52/83; PHY-03 certificado por [acta](docs/evidencias/QA_PHY_03_ACTA_CIERRE_2026-12-28.md). PHY-04 amplía evidencia individual, custodia, transferencia explícita, permisos y respaldo privado. CI y prueba real pendientes; no producción. [ADR](docs/adr/QA_PHY04_EXPEDIENTE_SERIE.md).

## QA PHY-03 — expediente privado de lote (candidato)
- Contrato de evidencia ligado a lote/variante/partida/evento, recepción de origen, actor y UTC, retención mínima explícita e historial inmutable; storage R2 privado y permisos de la fuente. No se modifica saldo, Kardex ni galería comercial. [ADR](docs/adr/QA_PHY03_EXPEDIENTE_LOTE.md). CI/ensayo/LIVE pendientes. Matriz oficial 51/83, producción intacta.

## QA PHY-01 — Caja física (certificado en QA, 2026-12-28 HN)
- PHY-01 certificado; avance de la matriz 49→50/83. Caja existente ampliada, identidad física y snapshot; migración aditiva aplicada en QA tras respaldo y ensayo. [Acta](docs/evidencias/QA_PHY_01_ACTA_CIERRE_2026-12-28.md). [ADR](docs/adr/QA_PHY01_CAJA_FISICA.md). Producción intacta.

## QA COM-02 editor de vitrina (2026-12-28 HN)
- COM-01 certificado, 42/83 puntos de la matriz. [Contrato](docs/evidencias/QA_COM_01_ACTA_CIERRE_2026-12-28.md). COM-02 añade sólo editor privado y búsqueda/paginación de referencias propias; no toca motor de precios, base física ni publicación pública. [ADR](docs/adr/QA_COM02_EDITOR_VITRINA_COMERCIAL.md). LIVE pendiente; producción intacta.

## QA VPS — dominio propio gestionado (2026-12-27 HN; candidato)
- [Prueba DNS/TLS independiente y política de expiración](docs/QA_VPS_DOMINIOS_GESTIONADOS.md). Operador aislado; ninguna credencial DNS en API; el origen y el dominio deben coincidir. Sin cambios de esquema ni DNS, validación dirigida pendiente.


## QA GEO-04 (candidato aislado)

Catálogo documentado en [ADR GEO-04](docs/adr/QA_GEO_04_DOCUMENTOS_IDENTIDAD.md). El dato protegido es del propietario y no del catálogo; no publicar datos ni aplicar DDL hasta GEO-11.


QA GEO-03 candidato aislado: [contrato](docs/adr/QA_GEO_03_TELEFONIA_INTERNACIONAL.md). Gestión de reglas por país/prefijo, teléfonos explícitos y datos históricos preservados. Integración física posterior en GEO-11.

- QA acceso administrativo neutral: [contrato candidato](docs/adr/QA_ACCESO_ADMINISTRATIVO_DIRECTO.md). Separación del ámbito global y la empresa sin selector, pendiente de certificación.

QA vitrina visual P1–P6 certificados y cerrados. [Acta integral P6](docs/evidencias/QA_VITRINA_VISUAL_P6_VALIDACION_2026-12-23.md): cuatro entradas de dos empresas, 432 controles responsive (384 únicos), 32 ciclos de galería, rendimiento, carrito aislado y ERP con rol efectivo; restauración y retiro del secreto sintético verificados. Cierre administrativo el 24 de diciembre de 2026 (Honduras). Sin cambios en producción, DNS o matriz.


QA vitrina visual P1–P5 certificados y cerrados. [Reconciliación final](docs/evidencias/QA_VITRINA_VISUAL_P1_P5_RECONCILIACION_2026-12-23.md): cinco actas, cinco LIVE y CI integral de cada punto cotejados; versión de aplicación equivalente al último candidato causal y tres direcciones en el despliegue público correcto. P1 [portada](docs/evidencias/QA_VITRINA_VISUAL_P1_CIERRE_2026-12-23.md) y P2 [círculos e imágenes](docs/evidencias/QA_VITRINA_VISUAL_P2_VALIDACION_2026-12-23.md) conservados por regresión. Producción fuera de alcance.

QA vitrina visual P5 certificado y cerrado: diagnóstico de datos reales sin fixtures, errores de categorías/destacados independientes, reintento, imágenes y teclado; [contrato](docs/adr/QA_VITRINA_VISUAL_P5.md) y [acta definitiva](docs/evidencias/QA_VITRINA_VISUAL_P5_VALIDACION_2026-12-23.md). Pruebas causales, integrales, 16 anchos y LIVE aprobados; QA restaurado.

QA vitrina visual P4 certificado y cerrado: tarjetas adaptables, jerarquía foto/nombre/precio, hover y respuesta táctil; [contrato](docs/adr/QA_VITRINA_VISUAL_P4.md). P3 visual certificado en QA: [acta](docs/evidencias/QA_VITRINA_VISUAL_P3_VALIDACION_2026-12-23.md). Validaciones causal, LIVE, restauración y barrido integral P4 aprobados. [Acta](docs/evidencias/QA_VITRINA_VISUAL_P4_VALIDACION_2026-12-23.md).

QA P6 certificado: búsqueda empresarial publicada, principal canónica y enlaces compartibles; [ADR P6](docs/adr/QA_TIENDA_DIRECCION_P6.md). [Acta P6](docs/evidencias/QA_TIENDA_DIRECCION_P6_CIERRE_2026-12-23.md).

QA P5 certificado funcionalmente: acceso por dirección sin selector, identificación inequívoca y rol vigente. [ADR P5](docs/adr/QA_TIENDA_DIRECCION_P5.md), [acta](docs/evidencias/QA_TIENDA_DIRECCION_P5_CIERRE_2026-12-23.md).

QA P4 certificado: conexión ERP y aislamiento por empresa estable, alias de producto por nombre inequívoco, caché con todos sus filtros. Ver [contrato P4](docs/adr/QA_TIENDA_DIRECCION_P4.md). Sin cambios de esquema. [Acta P4](docs/evidencias/QA_TIENDA_DIRECCION_P4_CIERRE_2026-12-23.md).

## 2026-12-23 Honduras — QA P3 certificado

Trabajo exclusivamente QA: recorrido público dinámico en los tres modos, preservando P1/P2 y frontera privada; migración de cuenta por empresa ensayada y aplicada en QA; pruebas LIVE aprobadas. [ADR P3](docs/adr/QA_TIENDA_DIRECCION_P3.md). Consulta el [acta P3](docs/evidencias/QA_TIENDA_DIRECCION_P3_CIERRE_2026-12-23.md) con las salvedades de entorno.

## QA-FN-05 (fila 2): certificado y cerrado en QA

Estado vigente en el alcance funcional autorizado: **certificado y cerrado**, incluido el cierre documental del punto 2. Consultar el [certificado definitivo del 29 de noviembre de 2026](docs/evidencias/QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md) y el [registro de QA](docs/QA_UI_CONTINUIDAD_2026-11-25.md#estado-vigente-de-qa-fn-05-fila-2). Los estados parciales de comprobantes o planes previos son históricos. Las exclusiones y las ampliaciones de cobertura no son bloqueos de esta fila.

## 2026-12-15 Honduras — Lote 49 CERTIFICADO; cierre integral 01–49

**Dictamen vigente: 122/150 rutas CERTIFICADAS (81,33 %), 28 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–49: 49/49 CERTIFICADOS.**

- Se certifican exclusivamente las dos rutas independientes `/ordenes-compra/nueva` y `/ordenes-compra/1/editar`, por evidencia complementaria: persistencia comercial real en API/MySQL descartables y comportamiento del frontend desplegado en QA, sin escritura comercial LIVE. Se conservan las 120 rutas anteriores.
- SHA causal aplicativo `3cedd1300463669d6f9c249f6ce98fa3753f1d83`: [49615317639](https://github.com/solqaryn/Solqaryn/actions/runs/49615317639) SUCCESS, job 152795535000, 29/29 unitarias, 4/4 Chromium reales; persistencia alta/edición, lectura posterior, recuperación y aislamiento A/B; JUnit 16915592629, SHA-256 4de3dc417436c49c8137f4f87c703820106a21a448fefa1eb95148e88d840d69 validado por gate causal. [49615318013](https://github.com/solqaryn/Solqaryn/actions/runs/49615318013) SUCCESS, 10/10 jobs efectivos, Scope Lock, CI, seguridad, smoke y QA_REQUIRED_CLOSURE=PASS. Cuatro ZIP responsive descargados y verificados por SHA-256 contra metadatos GitHub: 16920571342, 16919283418, 16919256812, 16918713378; 2400/2400 PASS, 150 rutas × 16 anchos y 32/32 de estas dos rutas, SHA causal exacto.
- LIVE [49633702708](https://github.com/solqaryn/Solqaryn/actions/runs/49633702708) SUCCESS, job 152861473305, QA49_LIVE_COMPLEMENT=PASS, SHA `e4d65fd0749b9c6777dd5a54ae3241f1f1904921`, backend efectivo causal `3cedd1300463669d6f9c249f6ce98fa3753f1d83`. Artefacto 16922694062 descargado, SHA-256 12a47c45a914dc106548a88187ceeb6fdff0f673fb089a0bc6e1a7abf06d95af verificado. 14/14 controles, 16+16 anchos, autenticación/autoridad de empresa, catálogos reales, recuperación, 404 auténtico, validación/variantes/totales de alta y edición, hidratación, rechazo de guardado, reintento/idempotencia, no borrador, logout. 7 lecturas auténticas, 3 guardados simulados interceptados, 0 escrituras comerciales. La empresa designada no tenía borrador auténtico (authenticDraft=false, populationMode=browser-fixtures-only); la población positiva LIVE fue controlada mediante respuestas interceptadas. No se afirma lectura poblada auténtica ni persistencia LIVE. La escritura real y el readback se acreditan en E2E local causal.
- Intento LIVE inicial 49633436730 falló únicamente por nomenclatura del marcador Scope Lock, antes de autenticación. Corrección `e4d65fd` mantuvo controles, verificó equivalencia aplicativo/gobierno y evitó repetir CI aprobado. Se preservan las evidencias previas, incluido el alcance de listado, envío y aprobación ya acreditado. MAPA_ARQUITECTURA: SIN_CAMBIO. Cierre documental sin cambios aplicativo, datos, schema, IAM, infraestructura ni automatizaciones; rollback por revert. Lote 50 es el siguiente, sin certificación anticipada.

## 2026-12-15 Honduras — Lote 49: CI y persistencia local aprobados; LIVE residual

**Dictamen sin incremento: 120/150 rutas CERTIFICADAS, 30 NO CERTIFICADAS. Lotes 01–48 conservados; 49 pendiente de evidencia LIVE.**

- SHA `3cedd1300463669d6f9c249f6ce98fa3753f1d83`: [49615317639](https://github.com/solqaryn/Solqaryn/actions/runs/49615317639) SUCCESS (29/29 unitarias, 4/4 Chromium con API y MySQL descartables, JUnit 16915592629 SHA-256 4de3dc417436c49c8137f4f87c703820106a21a448fefa1eb95148e88d840d69); [49615318013](https://github.com/solqaryn/Solqaryn/actions/runs/49615318013) SUCCESS, 10/10 jobs efectivos, Scope Lock, CI, sweep y smoke. Se preserva la validación causal sin repetirla.
- Se añade únicamente un workflow puntual de LIVE para alta y edición de órdenes, con identidad efectiva por capa antes/después, autenticación y autoridad de empresa designada, catálogos reales y recuperación, 404 auténtico, inventario de borradores y lectura de un borrador real si existe. Los casos poblados controlados de navegador, variantes, totales, bloqueo/rechazo de guardado y reintento, idempotencia, no borrador y 16 anchos por ruta se ejercitan contra el frontend desplegado con respuestas sintéticas exclusivamente interceptadas. No se permite enviar POST/PUT comerciales; no se confunden esas respuestas con persistencia LIVE. La escritura real se acredita únicamente por el E2E local causal. Si no existe borrador real, el artefacto distingue esa ausencia; no se declara escritura ni población auténtica por inferencia.
- Sin cambio de código aplicativo, schema, IAM, infraestructura, CI coordinado, datos de negocio o automatizaciones DEV. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert. La matriz conserva sus estados hasta comprobar la evidencia nueva.

## 2026-12-15 Honduras — Lote 48 CERTIFICADO; cierre integral 01–48

**Dictamen vigente: 120/150 rutas CERTIFICADAS (80 %), 30 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–48: 48/48 CERTIFICADOS.**

- Se certifica exclusivamente `/cuentas-bancarias`, preservando las 119 rutas previamente certificadas. CI causal [49598472814](https://github.com/solqaryn/Solqaryn/actions/runs/49598472814), SHA `12fc34a2f0073cf3024c4b6ecc53360d55ea9af1`: SUCCESS, 10/10 jobs efectivos, 53/53 regresiones bancarias/conciliación, 72 E2E, 99 visuales y 2400/2400 resultados responsive globales (16/16 ruta bancaria). Scope Lock, seguridad, aislamiento y equivalencia del árbol aplicativo acreditados; no se repite CI aprobado.
- LIVE de lectura [49608052982](https://github.com/solqaryn/Solqaryn/actions/runs/49608052982), SHA `77bc5bb954b30b049bfb114e133daef76f464d30`: SUCCESS, nueve controles, paginación 50/25/50, filtros, recuperación de transporte, 16 resoluciones, autenticación/salida, once lecturas, cero escrituras comerciales. Artefacto 16910684780 SHA-256 `82745200ef0c662de7084043f3869041125a021d79af664e66683f69b2ed02b1` verificado. La ausencia inicial de registros se cubrió sin reclasificar pruebas anteriores.
- LIVE poblado [49611892496](https://github.com/solqaryn/Solqaryn/actions/runs/49611892496), [job 152783174578](https://github.com/solqaryn/Solqaryn/actions/runs/49611892496/job/152783174578), intento 1, SHA `606940bde64fe1c8d040666aface98fb95e82537`: SUCCESS. Identidad backend `1273d0facb828f6ddd3f9eeba54342d8e01ba324`, frontend `606940bde64fe1c8d040666aface98fb95e82537`. TENANT_AUTHORITY, SYNTHETIC_ACCOUNTS, POPULATED_LIST, DETAIL, EDIT_PERSISTED, RECONCILIATION_FORMS, POPULATED_PAGINATION, POPULATED_RESPONSIVE, LOGOUT, limpieza e identidad final PASS. Once altas autenticadas de saldo cero, una edición persistida, navegación 10+1 y retorno, cinco lecturas de listado y 16 comprobaciones responsive pobladas; cero escrituras imprevistas. Los formularios de importación y coincidencia se comprobaron sin registrar movimientos ni asientos financieros nuevos. Cobertura funcional bancaria A/B histórica [46161142966](https://github.com/solqaryn/Solqaryn/actions/runs/46161142966) conserva su alcance original de importación, matches, cierre, transferencias, ajustes, idempotencia y aislamiento; no se declara una nueva ejecución de dichas operaciones.
- Artefacto [16913732864](https://github.com/solqaryn/Solqaryn/actions/runs/49611892496/artifacts/16913732864) descargado y verificado por SHA-256 `313237b1e706afbc591ad23fd927b9c0f06cf47ce6815c509eb94107f2d05e33`, tres JSON concordantes: result=PASS, bankMode=fixture, cleaned=true, removed=11, creationAudits=11, editAudit=1, auditComplete=true, auditPreserved=true, preexistingPreserved=true. Se retiraron las once cuentas y el banco sintético de la ejecución, sin residuos ni alteración de datos preexistentes; las doce auditorías auténticas permanecen. QA48_POPULATED_LIVE_CERTIFICATION=PASS.
- Cierre documental sobre evidencia real. Sin cambio aplicativo, API, IAM, esquema, infraestructura, coordinador o seis automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback documental por revert. Siguiente lote: 49, pendiente de publicación/validación propia. QA-UI-01 integral continúa NO CERTIFICADO.

## 2026-12-15 Honduras — Lote 47 CERTIFICADO; cierre integral 01–47

**Dictamen vigente: 119/150 rutas CERTIFICADAS (79,33 %), 31 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–47: 47/47 CERTIFICADOS.**

- Se certifican exclusivamente `/estados-financieros` y `/centro-reportes/financieros`; se preservan las 117 rutas previamente certificadas. CI causal [49543408167](https://github.com/solqaryn/Solqaryn/actions/runs/49543408167), SHA `e484c6a6e0d8715205fa13a06f2ce4af4ff3cb0b`: SUCCESS, regresión financiera 16/16, backend 2839/2839, E2E 72, visuales 99, responsive 612/612. Equivalencia causal del árbol aplicativo y Scope Lock comprobados por LIVE.
- LIVE [49564113527](https://github.com/solqaryn/Solqaryn/actions/runs/49564113527), [job 152611503865](https://github.com/solqaryn/Solqaryn/actions/runs/49564113527/job/152611503865): SUCCESS, SHA `1999487318976380f96a9687f00c01c550ce8f02`; backend causal `e484c6a6e0d8715205fa13a06f2ce4af4ff3cb0b`, frontend `1999487318976380f96a9687f00c01c550ce8f02`. ANONYMOUS, TENANT_PERMISSION, RANGE_REPORTS, RESPONSIVE, PERIOD_REPORTS, TRANSPORT_RECOVERY, STALE_CANCEL, LOGOUT, identidad inicial/final y LIVE_CERTIFICATION: PASS. Doce informes por rango, dos por período, 32 comprobaciones responsive, cero escrituras comerciales.
- Artefacto [16890564166](https://github.com/solqaryn/Solqaryn/actions/runs/49564113527/artifacts/16890564166) descargado y verificado: SHA-256 `c69ad8114ea7209e205d19357f03f2e2673c11805589392599d40c107cf6afb4`; JSON PASS, fixtureWrites=2, createAudit=1, closeAudit=1, closedConfirmed=true, cleaned=true, auditPreserved=true. El período sintético fue creado/cerrado mediante API contable autenticada; se retiró exclusivamente su fila sintética, conservando auditoría genuina y huella de períodos preexistentes. No se relajaron filtros de titularidad ni permisos.
- Causa raíz de fallos previos: el filtro contable exige evidencia de creación auténtica vinculada a la empresa y autoridad de membresía; una fila SQL por sí sola no era suficiente. Se preservó la corrección concurrente aprobada y no se repitió CI causal equivalente. Cierre documental sin cambios aplicativos, de esquema, IAM, infraestructura o automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback documental por revert. Siguiente: lote 48, pendiente de su propia validación.

## 2026-12-15 Honduras — Lote 47: recuperacion de CI y refinamiento causal

- CI [49538278303](https://github.com/solqaryn/Solqaryn/actions/runs/49538278303), intento 1, SHA `05e2f9d5d735109f0a4481a3e9fed213e6d505e0`: FAILURE global. Plan, Scope Lock/higiene, frontend, backend (2839/2839), smoke y tres grupos responsive SUCCESS (153/153 cada uno). Grupo 412,414,430,480 [job 152520497712](https://github.com/solqaryn/Solqaryn/actions/runs/49538278303/job/152520497712): 152 PASS, un timeout de 300 s en `page.setViewportSize` de la fase final Kardex del escenario histórico de transferencias/conteos/reservas del lote 10, línea 5742. No hubo aserción de geometría fallida en ese caso; el resto del escenario y su duración habitual de 49,2–53,7 s en los otros grupos no prueban la causa interna del bloqueo del navegador.
- Mitigación preventiva estrictamente QA: sólo el barrido integral de 412,414,430,480 se ejecuta con un worker; los otros tres conservan dos. No se elimina ninguna prueba, aserción, timeout ni gate; no hay reintentos automáticos de escrituras. Se integran en el mismo changeset los filtros UTC completos y el paso de regresión financiera no condicionado preparados en `d84c9655dd1ce19c5751febc50d63f280c64e528`. El CI del nuevo SHA debe acreditar el runtime modificado y la recuperación del grupo fallido. Las evidencias históricas se conservan; no se reclasifica el fallo anterior como éxito ni se reabre el lote 10 por inferencia.
- Lote 47 NO CERTIFICADO hasta CI causal y LIVE de ambas rutas; lote 48 permanece candidato no integrado. Matriz 117/150 y 46 lotes certificados intactos. Sin cambios de backend, datos, IAM, infraestructura, coordinador QA, DEV/MAIN/PROD, R1 o seis automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

## 2026-12-15 Honduras — Lote 46 CERTIFICADO; cierre integral 01–46

**Dictamen vigente: 117/150 rutas CERTIFICADAS (78 %), 33 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–46: 46/46 CERTIFICADOS.**

- Se cierra exclusivamente `/`, preservando las 116 rutas ya certificadas. CI causal [49465592668](https://github.com/solqaryn/Solqaryn/actions/runs/49465592668) SUCCESS y LIVE 45 [49536320598](https://github.com/solqaryn/Solqaryn/actions/runs/49536320598) SUCCESS; equivalencia exacta del árbol aplicativo, Scope Lock y cierre previo acreditados. No se repiten suites equivalentes.
- LIVE [49537355342](https://github.com/solqaryn/Solqaryn/actions/runs/49537355342), [job 152517062178](https://github.com/solqaryn/Solqaryn/actions/runs/49537355342/job/152517062178), SUCCESS, SHA `ab110aa0d729bf94366b14820a3919ce5c981169`. Identidad QA estable backend `433eae1c54524e466caa3067f4ae6135f5b1ba18`, frontend `ab110aa0d729bf94366b14820a3919ce5c981169`. QA_LOTE46_CAUSAL_EQUIVALENCE, QA_LOTE46_IDENTITY, ANONYMOUS_REDIRECT, RESPONSIVE, ROOT_LOGIN, REVALIDATION_FAIL_CLOSED, REVALIDATION_RECOVERY, AUTHENTICATED_REDIRECT, LOGOUT_ROOT y LIVE_CERTIFICATION: PASS. Siete controles de navegador, 16 anchos, cero escrituras comerciales.
- Artefacto [16878900784](https://github.com/solqaryn/Solqaryn/actions/runs/49537355342/artifacts/16878900784) descargado y verificado: SHA-256 `c34917e4e60c755ccd98feddef5b347b740e0da74ae806f9825c0ee0406ee00e`, JSON coincidente, resultado PASS. Revalidación de membresía/permiso, fallo cerrado y recuperación, redirección autenticada y logout desde raíz comprobados; no se afirma revocación JWT server-side ni escritura LIVE.
- Cierre exclusivamente documental. Sin cambio de runtime, API, IAM, esquema, datos, infraestructura ni coordinación DEV. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert. QA-UI-01 integral continúa NO CERTIFICADO; QA-UI-02 sin iniciar.

## 2026-12-15 Honduras — Lote 45 CERTIFICADO; cierre integral 01–45

**Dictamen vigente: 116/150 rutas CERTIFICADAS (77,33 %), 34 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–45: 45/45 CERTIFICADOS.**

- Se cierra exclusivamente `/login`, conservando las 115 rutas anteriores. CI [49465592668](https://github.com/solqaryn/Solqaryn/actions/runs/49465592668) SUCCESS, intento 1, SHA `6ccee4c93046c40b6b4a64e3ca1b3509618e1034`: nueve jobs activos aprobados. Job frontend 152273287744: 92/92 pruebas dirigidas de rutas/autenticación (seis archivos), incluidas autoridad, concurrencia, sesión y contexto; 72 E2E y 99 visuales adicionales; lint, auditorías, compilación y routing PASS. Job backend 152273287772: 2839/2839, cero fallos u omitidas; cuatro barridos responsive (16 anchos), smoke, higiene y Scope Lock aprobados.
- LIVE [49536320598](https://github.com/solqaryn/Solqaryn/actions/runs/49536320598), [job 152513431941](https://github.com/solqaryn/Solqaryn/actions/runs/49536320598/job/152513431941), intento 1 SUCCESS, SHA `00d6077c5813c560e6d21e06285ef47bb176ef07`. Scope Lock, QA_LOTE45_CAUSAL_EQUIVALENCE, QA_LOTE45_IDENTITY, QA_LOTE45_ANONYMOUS, QA_LOTE45_RESPONSIVE, QA_LOTE45_INVALID, QA_LOTE45_TRANSPORT_RECOVERY, QA_LOTE45_VALID, QA_LOTE45_TENANT_PERMISSIONS, QA_LOTE45_CLIENT_EXPIRY, QA_LOTE45_LOGOUT y QA_LOTE45_LIVE_CERTIFICATION = PASS. Identidad estable antes/después: backend `6ccee4c93046c40b6b4a64e3ca1b3509618e1034`, frontend `00d6077c5813c560e6d21e06285ef47bb176ef07`; equivalencia exacta del árbol aplicativo con CI. Se recuperó la ejecución 49536130806, detenida antes de navegador por higiene documental, sin relajar el gate.
- Artefacto [16876724416](https://github.com/solqaryn/Solqaryn/actions/runs/49536320598/artifacts/16876724416), ZIP de 376 bytes descargado y SHA-256 recalculado `31e029d6bb0f793a8d7afd69c3e84ba2b9ac5f56f0e6f0cbbd9a3bb5177d89b2`, coincide con GitHub. JSON único: ocho checks PASS, widths=16, writes=0, result=PASS, backend/frontend/SHA coincidentes. Usuario QA designado, rechazo de credenciales sintéticas inválidas, aborto de transporte controlado y reintento real, verificación server-side de membresía y permisos, caducidad del cliente controlada en contexto desechable, salida por UI y denegación posterior de ruta protegida. No se afirma revocación de JWT en servidor ni caducidad natural; no se ejecutan escrituras comerciales ni cambios de esquema/IAM.
- Cierre exclusivamente documental, equivalente al código y arnés probados; sin cambios de runtime, workflows existentes, RBAC, datos, infraestructura ni automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert documental. Siguiente lote 46: `/` (redirección raíz), pendiente de validación propia; no se certifica aquí.

## 2026-12-14 Honduras — Lote 44 CERTIFICADO; cierre integral 01–44

**Dictamen vigente: 115/150 rutas CERTIFICADAS (76,67 %), 35 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–44: 44/44 CERTIFICADOS.**

- Se cierran exclusivamente `/tienda/cuenta` y `/tienda/pedido/1` (patrón dinámico, comprobado con referencia ERP real del fixture), conservando las 113 rutas anteriores. CI [49460687925](https://github.com/solqaryn/Solqaryn/actions/runs/49460687925) SUCCESS, SHA `59350a6320f5f216a03cd745cc2c422fc53214d0`, nueve jobs activos aprobados; frontend job 152256822275: 72 E2E, incluida la regresión de cuenta autenticada con textos extensos en 16 anchos, y 99 visuales adicionales. Scope Lock, lint, build, backend, responsive y smoke aprobados.
- LIVE [49463862421](https://github.com/solqaryn/Solqaryn/actions/runs/49463862421), [job 152267344771](https://github.com/solqaryn/Solqaryn/actions/runs/49463862421/job/152267344771), SHA `2fddc54ff2d733ce0e77cb7e02687e31bb1cc236`, intento 1 SUCCESS. Logs: QA_LOTE44_FIXTURE_SCOPE_SELFTEST, QA_LOTE44_CAUSAL_EQUIVALENCE, QA_LOTE44_INNODB_GUARD, QA_LOTE44_FIXTURE_CREATED, QA_LOTE44_AUTHENTICATED_ISOLATION, QA_LOTE44_ACCOUNT_HISTORY, QA_LOTE44_BROWSER, QA_LOTE44_STOCK_AND_LOGOUT, QA_LOTE44_FIXTURE_DB_CLEANUP, QA_LOTE44_PUBLIC_CLEANUP y QA_LOTE44_LIVE_CERTIFICATION = PASS. Artefacto [16843509719](https://github.com/solqaryn/Solqaryn/actions/runs/49463862421/artifacts/16843509719), ZIP descargado y digest recalculado `sha256:ed083f7efaac70f18a98d20c5493275b074664881e3b97c17788bec983d96433`, coincide con GitHub. JSON: seis checks PASS (anonymous, accountHistory, receipt, reorder, isolation, logout), stage=complete, widths=16, writes=0, result=PASS, cleanup=PASS, nonFixturePreservation=PASS, journal cleaned=true. Backend `59350a6320f5f216a03cd745cc2c422fc53214d0`, frontend `2fddc54ff2d733ce0e77cb7e02687e31bb1cc236`, equivalencia causal y estabilidad acreditadas. Huella de preexistentes `936909bc7b48a7346f4c3d18b8fda22c7da8ce4adb72daf377a87b632832a207` coincide en ambos JSON.
- Se acredita borrador histórico sintético, no compra comercial positiva: sin pago, reserva ni proveedor externo; sin escrituras comerciales del navegador. Eliminación física y pública exclusiva de fixtures y limpieza independiente aprobadas. Cierre documental sin cambios de runtime, RBAC, esquema, IAM, workflows ni infraestructura. MAPA_ARQUITECTURA: SIN_CAMBIO; rollback por revert documental. Siguiente lote 45 `/login`, sujeto a su CI y LIVE, no certificado aquí.

## 2026-12-14 Honduras — Lote 43 CERTIFICADO; cierre integral 01–43

**Dictamen vigente: 113/150 rutas CERTIFICADAS (75,33 %), 37 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–43: 43/43 CERTIFICADOS.**

- Se cierran exclusivamente `/tienda/carrito` y `/tienda/checkout`, preservando las 111 rutas anteriores. CI [49432071419](https://github.com/solqaryn/Solqaryn/actions/runs/49432071419) SUCCESS, intento 1, SHA `e49a3cff88367869d3d3bc7999f33486e8d18878`: backend 2839/2839, 65 E2E storefront y 99 visuales adicionales, 16 anchos, smoke, higiene y Scope Lock. Regresiones de 101 referencias y 51 líneas aprobadas.
- LIVE [49443400086](https://github.com/solqaryn/Solqaryn/actions/runs/49443400086), [job 152198255284](https://github.com/solqaryn/Solqaryn/actions/runs/49443400086/job/152198255284), SHA `90311a012fd558e1a1583a6acf7a932888bcdc6e`, intento 1 SUCCESS; todos los pasos aprobados. Marcadores QA_LOTE43_FIXTURE_SCOPE_SELFTEST, QA_LOTE43_CAUSAL_EQUIVALENCE, QA_LOTE43_INNODB_GUARD, QA_LOTE43_FIXTURE_CREATED, QA_LOTE43_API_LIMITS_AND_ISOLATION, QA_LOTE43_PUBLIC_IDENTITY_AND_EMPTY, QA_LOTE43_CART_RECOVERY, QA_LOTE43_CART_CHECKOUT_BROWSER, QA_LOTE43_STOCK_PRESERVED, QA_LOTE43_FIXTURE_DB_CLEANUP, QA_LOTE43_PUBLIC_CLEANUP, QA_LOTE43_LIVE_CERTIFICATION = PASS. Contrato público, estado vacío, fallo/reintento de contexto y cotización, referencias conservadas, precios/stock autoritativos, límites 100/50, aislamiento, desglose fiscal y responsive en 16 anchos con cero escrituras comerciales del navegador. Guard InnoDB, preservación de stock y datos ajenos, limpieza física y pública exclusiva e independiente SUCCESS. [Artefacto 16833444279](https://github.com/solqaryn/Solqaryn/actions/runs/49443400086/artifacts/16833444279), digest declarado sha256:adf429f2af95e78461a9f209ba2d1dcfd4f11d7513de784988d4043912184225; logs y metadatos verificados, ZIP no rehash.
- No se realizaron pedidos, reservas, pagos ni conexiones a proveedores LIVE; estos controles no se presentan como compras positivas LIVE. CI causal y equivalencia del árbol funcional acreditados. Cierre documental sin cambios de runtime, seguridad, esquema, IAM, workflows ni infraestructura. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert documental. Siguiente lote 44: cuenta y detalle de pedido, pendientes de su CI y LIVE.

## 2026-12-14 Honduras — Lote 42 CERTIFICADO; cierre integral 01–42

**Dictamen vigente: 111/150 rutas CERTIFICADAS (74 %), 39 NO CERTIFICADAS; 54/54 prioritarias. Lotes 01–42: 42/42 CERTIFICADOS.**

- Se cierran exclusivamente `/tienda` y `/tienda/producto/demo` (patrón dinámico), conservando las 109 rutas anteriores. CI [49424791584](https://github.com/solqaryn/Solqaryn/actions/runs/49424791584) SUCCESS, intento 1, SHA `9d8e20f5d49f01ae2eda6f0e469efd84a6339051`: Scope Lock, backend, frontend (46 E2E storefront, tres regresiones nuevas, 102 visuales restantes), barrido en cuatro grupos y smoke aprobados.
- LIVE [49429153813](https://github.com/solqaryn/Solqaryn/actions/runs/49429153813), [job 152149422130](https://github.com/solqaryn/Solqaryn/actions/runs/49429153813/job/152149422130), SHA `4bcf41207036f69bb36d26abbd52c1ce9b48e548`, intento 1 SUCCESS. Todos los pasos aprobados; marcadores QA_LOTE42_FIXTURE_SCOPE_SELFTEST, QA_LOTE42_CAUSAL_EQUIVALENCE, QA_LOTE42_INNODB_GUARD, QA_LOTE42_FIXTURE_CREATED, QA_LOTE42_PUBLIC_POPULATED_BROWSER, QA_LOTE42_FIXTURE_DB_CLEANUP, QA_LOTE42_PUBLIC_CLEANUP y QA_LOTE42_LIVE_CERTIFICATION = PASS. Portada poblada, navegación, detalle, 404 real, recuperación de transporte, aislamiento, 16 anchos, identidad causal estable, preservación de datos preexistentes y retirada exclusiva de fixtures acreditados por el arnés. Limpieza independiente SUCCESS. [Artefacto 16827604296](https://github.com/solqaryn/Solqaryn/actions/runs/49429153813/artifacts/16827604296), digest declarado sha256:ab29130ad9cd81c9f775bbd7e733d6a2314b907728669080b4e140505bd253fb; se verificaron logs y metadatos, no se recalculó el ZIP.
- Favoritos autenticados y concurrencia acreditados en CI, no como mutación LIVE. No se efectuaron compras, escrituras HTTP comerciales ni conexiones a proveedores. Cierre documental exclusivamente, equivalente al árbol probado; sin cambio de runtime, workflows, esquema, IAM ni infraestructura. MAPA_ARQUITECTURA: SIN_CAMBIO. Revert documental como rollback. Siguiente lote 43: carrito y checkout, sujeto a validaciones de su alcance; no se certifican aquí.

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


> Contexto técnico canónico de estado actual. Este archivo describe únicamente la realidad vigente necesaria para trabajar sobre SOLQARYN.

## 1. Identidad y repositorio

- PROJECT_ID: `SOLQARYN`
- PROJECT_SCOPE_LOCK: `STRICT`
- `PROJECT_SCOPE_LOCK=STRICT`
- Plataforma: SOLQARYN.
- Repositorio: `solqaryn/Solqaryn`.
- Rama ordinaria de trabajo: `dev`.
- Rama productiva: `main`; cualquier cambio requiere autorización explícita vigente.
- GitHub Environments canónicos: `DEV`, `QA` y `PROD`.
- Identidad corporativa operativa: `solqaryn.platform@outlook.com`.
- Las empresas cliente/tenants no definen la identidad técnica ni operativa de SOLQARYN.
- El árbol versionado vigente aplica un gate repository-wide que rechaza cualquier identificador de plataforma retirado y la terminología inglesa heredada del dominio de inventario; no existe una identidad paralela a SOLQARYN.
- `Inventario` permanece como módulo funcional ERP legítimo en español. Sus rutas administrativas canónicas viven bajo `/inventario/...`; no existe un wrapper `/app/inventario/...` ni un store/plataforma legacy separado.

## 2. Regla de estado vivo

Antes de actuar:

1. leer `docs/VAEP_AUTHORITY.md`;
2. releer HEAD vivo de `dev`;
3. consultar sólo el estado operativo necesario para la tarea;
4. validar dependencias técnicas reales del scope;
5. usar CI/tests/readbacks causales cuando corresponda.

Ningún plan, fila, gate, fase o secuencia que no esté incorporado al MAESTRO vigente puede condicionar trabajo nuevo.

## 3. Arquitectura vigente

SOLQARYN es una plataforma empresarial multiempresa.

- Frontend: Angular 22.2.1 standalone, Signals y Angular Material/CDK 22.2.1. Toolchain frontend vigente: Node.js 24.21.0 LTS + npm 11.19.0 + TypeScript 6.0.3 + RxJS 7.8.2 + tslib 2.8.1 + Zone.js 0.16.3; `provideZoneChangeDetection` y el polyfill `zone.js` permanecen activos, sin conversión a zoneless. CI usa patches exactos y Vercel se gobierna por `engines.node=24.x`.
- Identidad técnica de código: namespaces/assemblies/proyectos usan Solqaryn.*; el storefront fuente es tenant-neutral y vive bajo features/storefront.
- Backend: ASP.NET Core 10 Web API sobre `net10.0`, C# 14 y SDK 10.0.401. En rama QA, los Dockerfiles fijan runtime/ASP.NET 10.0.16 y la capa Infrastructure fija `Microsoft.Bcl.Cryptography` 10.0.16 por GHSA-jhxf-6qff-p2jg (parche de seguridad del 2026-12-10); no altera el contrato del provider, EF Core ni el esquema. La evidencia histórica de DEV se conserva sin atribuirle este cambio.
- Capas: Domain <- Application <- Infrastructure; API compone y expone.
- Persistencia: MySQL con EF Core 10.0.12 y Oracle `MySql.EntityFrameworkCore` 10.0.9.
- Migración de versiones: Fase 7 está integrada y certificada en `dev`. El toolchain canónico es SDK 10.0.401, runtime/ASP.NET 10.0.12, `net10.0`, C# 14, EF Core/Design/CLI 10.0.12, JwtBearer 10.0.12 y provider Oracle `MySql.EntityFrameworkCore` 10.0.9. Los proyectos productivos no referencian Pomelo ni MySqlConnector; las 107 migraciones históricas Pomelo se preservan fuera del runtime para auditoría/rollback histórico, mientras las migraciones activas usan el assembly Oracle y `OracleBaseline`. El bootstrap fresh produce 136 tablas, `pending-model=0`, y CI conserva los contratos 1062/1205/1213, tenancy fail-closed y la integración MySQL. HEAD post-merge certificado: `7013a55cd7491c3c79d6808df5db9ba0b8580f40`. No se ha promovido Fase 7 a `main`, QA ni PROD.
- Fase 8 NuGet: FluentValidation 12.1.1 + DI oficial con filtro async propio; FluentValidation.AspNetCore retirado; BCrypt.Net-Next 4.2.0; Swashbuckle.AspNetCore 10.2.3; CloudinaryDotNet 1.29.3; ClosedXML 0.105.1; IdentityModel 8.23.0 alineado; SkiaSharp 4.152.1 como sanitizador de imágenes; ImageSharp 3.1.12 retirado por advisories NuGet; caching/JSON siguen resueltos por .NET 10 sin PackageReference redundante.
- Fase 10 tooling de pruebas .NET 10: `Microsoft.NET.Test.Sdk 18.10.1` y `Moq 4.21.0`; `Microsoft.EntityFrameworkCore.InMemory` y `.Sqlite` conservan `10.0.12` en consonancia con EF Core productivo `10.0.12`; `xunit 2.8.1` y `xunit.runner.visualstudio 2.8.2` permanecen en v2. Gate dedicado `modernization-phase10-testing-net.yml`; la evaluación de xUnit v3 se separa de este cambio. Solo test/CI, no runtime, provider ni esquema productivo.
- Seguridad: JWT, BCrypt, RBAC relacional, auditoría, CORS explícito, rate limiting y security headers.
- Integraciones vigentes: Cloudinary, QuestPDF y SMTP; DEV, QA y PROD usan Outlook.com con OAuth2/Modern Auth para `solqaryn.platform@outlook.com`.
- Facturas PDF: el branding visual se resuelve por empresa/tenant (`EmpresaConfiguracion.LogoUrl`); si no existe logo válido, QuestPDF usa un monograma derivado de `EmpresaNombre`. No existe fallback global `AppSettings__LogoPublicUrl` en Render ni branding fijo de un cliente.
- E2E/browser: Playwright/Chromium.
- Baseline de rendimiento DEV first-party: duración API, cantidad/tiempo de queries MySQL, TTFB/requests/bytes por pantalla, LCP/INP/CLS y tamaños de bundles; no requiere un servicio de observabilidad pagado.
- Storefront público de productos: read path dedicado con proyecciones ligeras, paginación/filtros server-side y contexto de carrito por IDs; `GET /tienda/productos` y destacados usan `TiendaProductoResumenDto` con imagen principal y variantes mínimas, mientras el DTO rico con galería queda reservado al detalle/contexto acotado; las lecturas públicas ya no materializan el catálogo administrativo completo.
- Bootstrap storefront: `GET /tienda/bootstrap` es la carga inicial canónica y pequeña para identidad pública, WhatsApp, tema, hasta 6 categorías de navegación y 4 destacados; Angular deduplica consumidores concurrentes y reserva las lecturas públicas separadas para recovery o pantallas específicas.
- Cache storefront: Angular comparte identidad en vuelo y categorías entre rutas; backend usa `IMemoryCache` tenant-aware con invalidación generacional. TTL vigentes: identidad/tema/categorías 5 min, destacados 30 s y listados 15 s. Detalle/contexto/checkout no se cachean. Si Render/API pasa a múltiples instancias simultáneas, esta implementación local debe sustituirse por una cache distribuida con invalidación compartida antes de asumir coherencia cross-instance.
- Cache HTTP storefront: ASP.NET comprime JSON/text con Brotli/Gzip y usa `no-store` por defecto. Sólo GET públicos allowlisted emiten `Cache-Control` público + ETag/304: identidad/categorías con TTL moderado y SWR, bootstrap corto por contener destacados, productos con TTL corto/must-revalidate. Vercel marca bundles Angular hashados como immutable por un año; el proxy server-side preserva `Cache-Control`/ETag/Vary emitidos por el backend. Sesión, contexto, checkout y administración nunca son cache público.
- La autorización del backend es la autoridad; la UI nunca sustituye controles de seguridad.
- Tenancy, integridad transaccional y trazabilidad deben preservarse en cambios de negocio.

Consultar `ARCHITECTURE.md` para cambios estructurales y `PROJECT_INDEX.md` para navegación dirigida.

## 4. Infraestructura canónica

### GitHub
- Repositorio: `solqaryn/Solqaryn`.
- Trabajo: `dev`.
- Environments: `DEV`, `QA` y `PROD`.

### Render
- Servicio DEV: `solqaryn-api-dev`.
- Nuevo servicio QA autorizado: `Solqaryn` (`srv-dc3390c0916s73fi7q30`), rama `qa`; Auto-Deploy Off durante homologación.
- Servicio PROD: `solqaryn-api-prod`.
- Estado de compute actual: DEV, QA y PROD están en Render `free`. DEV/QA pueden aceptar cold starts para ahorro; PROD no se considera backend comercial `always-on` mientras permanezca Free. Está prohibido usar keep-alive artificial como sustituto de un plan always-on; cualquier upgrade productivo requiere autorización explícita de gasto.
- Health de plataforma Render: `/health` (liveness rápida). `/health/ready` se conserva para readiness/diagnóstico de dependencias como MySQL, pero no como probe de despliegue.
- SMTP DEV, QA y PROD: `smtp-mail.outlook.com:587` + STARTTLS + OAuth2/Modern Auth con identidad `solqaryn.platform@outlook.com`.
- DEV, QA y PROD no provisionan contraseña SMTP ni client secret OAuth2; cada entorno mantiene su propio refresh token en Render.
- Contrato Render canónico: 28 claves idénticas por nombre en DEV, QA y PROD; sólo cambian valores dependientes del entorno. Inventario y justificación: `docs/RENDER_ENVIRONMENT_CONTRACT.md`.
- En QA (Staging), `EnvironmentDatabaseGuard` exige el túnel SSH de Hostinger con TLS, `solqaryn_qa` y el usuario dedicado `solqaryn_render_qa_app`. El workflow QA de esquema verifica Hostinger por una operación fija de solo lectura, sin consultar el servicio retirado. No se usan las configuraciones históricas de DEV/PROD en QA.
- `RenderEnvironmentContractGuard` valida en cada arranque Render las 28 claves administradas: mismo conjunto de nombres en DEV/QA/PROD, valores obligatorios no vacíos y constantes públicas compartidas coherentes; los secretos y las identidades propias del entorno pueden diferir. El runtime sólo registra conteo y fingerprints no sensibles.

### Binding Vercel -> API

- El backend de un deployment no se decide por hostname ni alias.
- `frontend/server/environment-binding.js` usa `VERCEL_PROJECT_ID` como identidad primaria del deployment y sólo reconoce los tres proyectos autorizados.
- Proyecto `prj_1Anhx5mWyXEBX89lWC24Py6JXe7A` resuelve exclusivamente DEV -> `solqaryn-api-dev-fxx8.onrender.com`; `prj_BIjoIFQz2oSHCosjj7lcc5blck9E` resuelve exclusivamente QA -> `solqaryn.onrender.com`; `prj_si3ORH7lBhM4aSAYfYvXsbJT2lHA` resuelve exclusivamente PROD -> `solqaryn-api-prod.onrender.com`.
- `SOLQARYN_ENV`, `API_UPSTREAM`, `PUBLIC_ORIGIN` y `SEO_INDEXING_ENABLED` son controles opcionales de coherencia: si existen, deben coincidir con el proyecto canónico o el runtime falla cerrado.
- `frontend/api/backend-proxy.js` es la frontera server-side de `/api/*`; alias, previews y custom domains no cambian el upstream.
- Un `VERCEL_PROJECT_ID` desconocido jamás obtiene fallback DEV/PROD.

### Vercel
- Proyecto DEV activo: `solqaryn-dev`.
- Nuevo proyecto QA: `solqaryn_qa` (nuevo proyecto del equipo SOLQARYN, cuenta personal autorizada exclusivamente para QA), dominio `https://solqarynqa-nu.vercel.app`. Despliegue inicial observado desde `qa`; falta confirmar Production Branch `qa` y certificar runtime.
- Proyecto PROD corporativo activo: `solqaryn-prod`.
- PROD fue certificado sobre la rama `main` y permanece operativo mediante el alias administrado `https://solqaryn-prod.vercel.app`.
- No se reutiliza infraestructura legacy como fallback. El nuevo proyecto personal está autorizado exclusivamente para QA; DEV y PROD mantienen sus identidades.

### Infraestructura MySQL anterior (histórica, no vigente para QA)
- Proyecto: `solqaryn`.
- Servicio MySQL: `solqaryn-mysql`.
- **MySQL Aiven: 8.4.8 aprobada por el propietario el 2026-10-10; congelada sin upgrade ni maintenance-start**. La Fase 1 prueba la versión real vía `SELECT VERSION()` y falla si difiere; En aquel estado las tres bases compartían ese servidor; QA fue migrado posteriormente a Hostinger y no usa este destino. MySQL 8.4 de Docker en CI es efímero e independiente del servicio Aiven.
- Bases: `solqaryn_dev`, `solqaryn_qa` y `solqaryn_prod`.
- Usuarios de aplicación separados por entorno: `solqaryn_dev_user`, `solqaryn_qa_user`, `solqaryn_prod_user`.

### Cloudflare
- La cuenta/DNS corporativos pertenecen a SOLQARYN.
- `solqaryn.com` está delegado correctamente a Cloudflare.
- DEV y PROD continúan usando las URLs administradas actuales mientras el cutover del dominio personalizado permanezca aplazado.
- El cutover DNS hacia PROD es una decisión deliberadamente diferida y no bloquea el estado productivo certificado.

### Cierre técnico DEV / futura promoción

- El contrato de evidencia, rollback y precondiciones para una futura promoción vive en `docs/DEV_CIERRE_TECNICO_PROMOCION.md`.
- Ese runbook no autoriza `main`/PROD ni modifica el Plan Maestro; cualquier promoción requiere autorización explícita nueva y certificación exact-head.
- La promoción nunca puede resolver PROD mediante infraestructura DEV ni reintroducir fallback por hostname/alias.

## 5. Estado de legado y migración histórica

- La migración histórica del tenant inicial hacia PROD ya fue ejecutada y certificada; el respaldo verificado se utilizó como fuente controlada de migración.
- Ningún deployment, proyecto, servicio, cuenta personal, repositorio, dominio o variable legacy se considera dependencia de SOLQARYN.
- La infraestructura legacy retirada no se consulta ni se reactiva como fallback.
- Los tenants/empresas cliente permanecen como datos de negocio dentro de SOLQARYN y nunca como identidad del código, rutas, proyectos o infraestructura.
- El estado productivo vigente se sostiene exclusivamente sobre la infraestructura corporativa certificada de SOLQARYN.

## 6. Dominios funcionales

Áreas principales:

- empresas y configuración empresarial;
- autenticación, usuarios, roles y permisos;
- productos, variantes, catálogos e imágenes;
- inventario, almacenes, ubicaciones, reservas y movimientos;
- compras, proveedores y cuentas por pagar;
- ventas, clientes, cotizaciones, pedidos y facturación;
- finanzas;
- descuentos e impuestos;
- auditoría;
- reportes;
- tienda pública de empresas cliente;
- automatizaciones de operación y control.

## 7. Invariantes

- No exponer secretos.
- No mezclar datos entre empresas.
- No confiar en permisos visuales como sustituto del backend.
- Migraciones y cambios de datos deben ser explícitos, verificables y recuperables.
- No force-push.
- Revalidar HEAD antes de publicar.
- Cambios en `main`, PROD o infraestructura productiva requieren autorización explícita vigente.

## 8. Plan maestro vigente

Existe **un solo Plan Maestro vivo** para roadmap y arquitectura objetivo:

- Google Doc nativo: `PLAN MAESTRO SOLQARYN`.
- ID: `1YdQlNJ312HuziyKb9E-GEt55dcgSmuFGgfsHxyzPUaw`.
- No existen V1/V2/V3/V5 ni roadmaps paralelos con autoridad ejecutable.
- Cualquier cambio aprobado de alcance, arquitectura objetivo, programa u objetivo SQ modifica ese mismo documento.
- `Notas SOLQARYN_DEV.docx` (ID `1WlqyRz09P7jARAg948Plg2UDKbKLSndT`) es exclusivamente una bandeja de observaciones; no es ejecutable hasta que el propietario apruebe su incorporación al Plan Maestro.

Contrato operativo y superficie administrativa:

- `docs/VAEP_AUTHORITY.md` es el contrato operativo de VAEP; no crea roadmap.
- Google Doc operativo auxiliar `SOLQARYN - AUTORIDAD OPERATIVA VAEP`: ID `1frrmekon0pBTrLcXk0yUZSJa4uISjEzrwrni3ja5y38`.
- Google Sheet `SOLQARYN - PLAN MAESTRO DE AUTOMATIZACIONES`: ID `1gcVyCoyhLU0jFMwRtf0s5_x8FSnfBs38ojml1QF7Xwk`.
- El Sheet fue rebasado al Plan Maestro actual: `SQ-000..SQ-353`; COLA, PLAN_MAESTRO y BITACORA históricos fueron retirados de la superficie viva.
- `PLAN_MAESTRO`, `COLA`, `BITACORA`, `DASHBOARD`, `CONFIG`, `LEYENDA`, `TAREAS_PROGRAMADAS`, `CONTROL_TOWER`, `AUTOMATIZACIONES` y `TAREAS_DE_SUPERVISION` son superficies administrativas derivadas.
- Fuentes técnicas ocultas: `_MASTER_SOURCE`, `_RUNTIME_SOURCE`, `_AUTOMATION_SOURCE`, `_EVENTS_SOURCE`.
- CURRENT_STATE_ONLY: planes, fases, filas, parents, queues, gates y receipts históricos no condicionan ejecución nueva.
- Estados únicos: `PENDIENTE`, `EN_PROGRESO`, `VALIDANDO`, `LISTO`, `BLOQUEADO`, `CANCELADO`.
- Las diez automatizaciones canónicas usan slots `:00,:05,:12,:17,:24,:29,:36,:41,:48,:53` y permanecen **PAUSADAS (0/10 habilitadas)** hasta autorización explícita del propietario.
- Responsabilidad operativa: Javier Mejía controla las cinco Primary `:00/:12/:24/:36/:48`; Alex Morales controla las cinco Supervisor `:05/:17/:29/:41/:53`.
- IDs Primary/Javier: `:00=6aa15346f5408191bdd9043fd26ff7aa`, `:12=6aa1534deee481918280def1343adcfa`, `:24=6abd70e42cb4819190b3b28916dc9dbb`, `:36=6aa1535a51508191a610e6cdb90a2a4d`, `:48=6aa1535f8cd48191b73e10f17843372a`.
- IDs Supervisor/Alex: `:05=6abd62255ae88191a2dba6e1b00d3b4d`, `:17=6abd6235e100819195785fc76a44a8e0`, `:29=6abd6241c3e48191a8856ed7b0f42c5c`, `:41=6abd624e5e108191bef6bb879559328c`, `:53=6abd625b397c8191a49904227946a20f`.
- Las cinco Supervisor antiguas que existían en la cuenta de Javier quedaron retiradas e inactivas; no deben reactivarse.
- Las automatizaciones escriben estado únicamente en fuentes técnicas autorizadas y ejecutan readback; las vistas visibles no son superficies de escritura de runtime.
- Los backups de Drive conservan historia únicamente como respaldo; no poseen autoridad operativa.
- Queda prohibido usar cuentas personales, repositorios retirados, ramas legacy o infraestructura legacy como fallback.

La implementación existente puede ser reutilizada, extendida, refactorizada o reemplazada cuando el objetivo vigente lo requiera, siempre preservando seguridad, RBAC, tenancy, integridad de datos, trazabilidad, revisión, rollback y las autorizaciones explícitas requeridas para `main`/PROD.

## QA-FN-05: propiedad comercial QA

Implementación independiente de la rama QA: modelo EF y migración Oracle `20261126170000_QaCommercialOwnershipV1` (27 tablas, 48 relaciones tenant y 15 claves de negocio). Dueños legacy NULL quedan invisibles al tenant; no hay borrado ni cambios IAM. La promoción y certificación requieren evidencia de CI y restore. DEV conserva su arquitectura y no se modifica.

## QA-FN-05: checkout comercial durable certificado (2026-11-28)

En QA, V6 `20261128183000_QaCheckoutPedidoV6` aplicada y verificada (historial EF 115). Checkout público registra PedidoVenta en Borrador con snapshot de importes/envío, idempotencia, recibo protegido y lectura ERP aislada por empresa. Evidencia API, MySQL, A/B y limpieza: run 46181529540 (etapas funcionales PASS) y 46182209196 SUCCESS. Render/Vercel operativos con equivalencia funcional. Cinco controles cerrados en [la certificación](docs/evidencias/QA_FN_05_CHECKOUT_PEDIDO_CERTIFICACION_2026-11-28.md). No implica cobro real, confirmación, reserva, factura ni cierre integral QA-FN-05. DEV y MAIN sin cambios.

## QA-FN-05 punto 8: descuentos e impuestos certificados (2026-11-28)

En QA el checkout reutiliza el motor tributario del ERP con precios base y vigentes de promociones públicas, conserva el desglose fiscal versionado en el JSON V6 y revalida su huella y total antes de crear. Impuestos incluidos informativos y adicionales sumados; el recibo y ERP leen el snapshot inmutable. Evidencia causal: cinco gates sobre 041cff08 y run 46185189673 SUCCESS, pedido sintético 4, aislamiento A/B, cambio de tasa sin alterar históricos y limpieza completa. [Certificación del punto 8](docs/evidencias/QA_FN_05_PUNTO_08_FISCAL_CHECKOUT_CERTIFICACION_2026-11-28.md). No implica exención automática, emisión de factura ni cobro. Sin cambios a puntos 10/12, DEV o MAIN.


QA 2026-11-29: V9 de galerías de almacenes, ubicaciones y proveedores aplicada y readback certificado (46342084051); respaldo 15343100313. 142 tablas/118 migraciones, nueve triggers; datos históricos e IAM preservados. API privada por tipo y empresa, flag habilitado en Render QA, editor y consulta privada desplegados en Vercel QA. Gates causales, API/Cloudinary A/B, reconciliación y seis escenarios reales de escritorio/móvil 46351226823 SUCCESS. Render LIVE y Vercel READY confirmados. **Puntos 10–12 CERTIFICADOS** exclusivamente en QA, [evidencia integral](docs/evidencias/QA_GALERIAS_REGISTROS_10_12_CERTIFICACION_FINAL_2026-11-29.md). Punto 13: evaluación definitiva cerrada, sin ampliación justificada; [informe](docs/evidencias/QA_GALERIAS_OTROS_REGISTROS_PUNTO_13_EVALUACION_FINAL_2026-11-29.md). Punto 14 CERTIFICADO: historial comercial de ocho registros, 26 fuentes, 238 consultas autenticadas y 16/16 escenarios visuales acumulados, RBAC y aislamiento A/B, readback y revocación/cierre. Gate correctivo 46358509130 SUCCESS; Render LIVE y Vercel READY con código equivalente. [Certificado integral](docs/evidencias/QA_HISTORIAL_COMERCIAL_PUNTO_14_2026-11-29.md). Bloque 9–14 cerrado en el alcance acreditado.

## QA — Finanzas: confirmación persistente en el esquema vigente (lote 22)

La API conserva sus rutas y el modelo físico instalado. Para altas manuales y revisiones con encabezado Idempotency-Key, se serializa la operación por empresa mediante bloqueo transaccional de su raíz y se registra la evidencia estricta de creación en RegistrosAuditoria, en la misma transacción del movimiento o revisión. La consulta exige autoridad de empresa, actor y operación, huella de la solicitud y referencia persistida; no se guardan claves en claro. No se reutilizan campos de negocio, no se agrega tabla, migración ni versión. Las entradas de creación financiera con clave deben conservarse; cualquier política futura de retención que las elimine invalidaría esta garantía. Clientes históricos sin clave mantienen el comportamiento anterior; la interfaz vigente conserva únicamente el UUID pendiente por empresa, actor y operación en sessionStorage. La garantía cubre el reintento con la misma clave, no solicitudes independientes con claves distintas. El bloqueo de empresa puede introducir espera breve de otras transacciones. Validación MySQL local y LIVE pendientes; rollback por revert sin cambios físicos.

## QA — Estado físico V12

V12 `20261213140000_QaCargaMasivaOwnershipV12` aplicada exclusivamente a `solqaryn_qa` en 49132208414. 142 tablas/121 migraciones, datos históricos e IAM preservados. Respaldo cifrado recuperable 16683752447. Se integran los diez blobs aprobados de d1fdf048; CI causal, despliegue y LIVE pendientes. No repetir V12. QA permanece en mantenimiento hasta reapertura coordinada del nuevo runtime.

## QA R2 integración candidata (2026-12-27 HN)
- Cinco adaptadores R2 bajo selección explícita QA Hostinger, entrega visual API mediante capacidad cifrada, plazo y referencia vigente; catálogo, logos, perfiles, comprobantes y galerías conservan ámbitos de propiedad. Variantes WebP acotadas en backend; bucket privado, sin transformación facturable de Cloudflare. Se han copiado y conciliado 10 objetos vigentes; dos referencias sin dueño acreditado excluidas por el propietario, un comprobante retirado históricamente no se copia. Sin instrucciones de borrado de objetos originales. NI ACTIVADA NI CERTIFICADA: CI, proveedor .NET real, reconciliación de última base, casos A/B, visual y corte aún pendientes. Ver [ADR](docs/adr/QA_R2_MEDIA_PRIVADO_CANDIDATO.md).

## QA COM-03 — candidato ofertas, descuentos y promociones
La publicación comercial es una proyección, no una autoridad monetaria. Sólo se muestra un precio tachado cuando la regla general vigente del ERP produce una reducción real reproducible y positiva de la variante. Cupones, elegibilidad privada, aprobación y límites contingentes permanecen en su autoridad ERP; no se publican como tarifa universal ni se prometen cupos sin reserva. Checkout recalcula en servidor, rechaza discrepancias antes de crear pedidos y conserva el snapshot fiscal aceptado al facturar. No se modifica la DB ni los contratos de COM-04/05. Evidencia dirigida acumulada y LIVE pendiente de verificación. [ADR](docs/adr/QA_COM03_PROMOCIONES_PRECIO_PUBLICO.md).

## QA COM-04 — Temporada y liquidación
Colecciones 4/5 por empresa verificada, estado publicado y fecha UTC, orden prioridad/ID y límite sin duplicados. Manual con selección; automática acotada cuando existen referencias, sin ampliar una categoría inactiva. Stock variante operativa autoritativa y disponibilidad positiva; agotados, inactivos o sin fuente fuera. Precio único ERP COM-03, normal si no hay descuento real; sin alterar inventario. Portal conserva título táctil y muestra disponibilidad. [ADR](docs/adr/QA_COM04_TEMPORADA_LIQUIDACION.md). Validación real y cierre pendientes.

## QA AUD-06 — control de alta bancaria secundaria

Ejecución LIVE de QA exacta identificó una exigencia incorrecta de UPDATE en MonedaEspecificaciones y Monedas cuando el usuario técnico tenía sólo SELECT. Corrección de dos lecturas compartidas, sin elevar privilegios, sin DDL, sin tasas sintéticas globales. Tres accesos verificados; se archivó el primer fixture y se retiró su secreto. AUD-06 sigue en validación hasta pruebas completas A/B, reversión, conciliación, FX y acta.

Validación causal de la corrección: MySQL desechable 1/1, compilación estricta sin fallos, [run 52701120391](https://github.com/solqaryn/Solqaryn/actions/runs/52701120391), job 163100504188; digest de evidencia 180372fe9f20c15552c12966997d4dd3ec153bea4a540486215c1c118e3716a8. Despliegue exacto QA y prueba autenticada final pendientes.

## QA AUD-06 — estado de validación funcional y ajuste visual

LIVE 52702818809: 3 sesiones, 6 cuentas sintéticas, 35 negativas, 2 transferencias/reintentos/reversiones/conciliaciones y cuatro protecciones de período. MySQL comprobó 43/7/0 en cada moneda base, ocho patas históricas, cero FX sin tasa; cuentas, actores, permisos, empresas, banco, temporizador y secreto QA temporal retirados. Prueba FX positiva aislada 52701264242: 4 direcciones, 4 reintentos, 4 raíces y 8 patas SQL, tasas exclusivamente sintéticas. Revisión visual detectó tabla móvil y tooltip; la corrección sólo HTML/SCSS pasó 38 pruebas unitarias, compilación, 52710788987 visual exacto y 12 capturas. No pagos reales, otros entornos ni producción. V100 67/83 hasta despliegue administrativo QA y cierre documental.
