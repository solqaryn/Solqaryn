## QA AUD-06 — mapa causal de tesorería y documentos multimoneda (pendiente de certificación LIVE)

- Privilegios técnicos QA: lectura compartida actual en catálogo y raíz inmutable; bloqueos exclusivos sólo en empresa, cuentas, saldos y movimientos. El usuario técnico no recibe UPDATE/DELETE de catálogo o raíz.
- Dominio: `LiquidacionMonetariaOperacion.cs`, `LiquidacionMonetariaRegistro.cs` y `CuentaBancaria.cs`; reutilizan la unidad monetaria normalizada y el snapshot dirigido existente.
- Aplicación/API: `OperacionBancariaService`, `CuentaBancariaService`, `FacturaService`, `CuentaPorPagarService`, `ConciliacionBancariaService` y DTOs bajo `Application/DTOs`; `CuentaBancariaController` y `OperacionBancariaController`.
- Persistencia/seguridad: `MovimientoFinancieroRepository.{BaseBancaria,DocumentoFx,Liquidacion}.cs`, `MonedaCuentaBancariaService`, `AppDbContext.{Moneda,Liquidacion}.cs`, contratos MySQL AUD06 y migraciones aditivas 20261230052000/053000. Una raíz inmutable y patas del ledger existente, no segundo ledger. Base empresarial intacta; autorización, tasa y saldo actual bajo lock. Históricos no recotizados. Migración QA real y permisos mínimos acreditados bajo mantenimiento; activación y prueba LIVE pendientes.
- UI: cuentas bancarias y conciliación, pagos de factura, CxP, diálogo compartido de destino de tesorería y modelos FX. Cuatro direcciones acreditadas en MySQL descartable; no publicación de tasas sintéticas globales, actividad bancaria externa ni cambios de otros entornos. [ADR](docs/adr/QA_AUD06_LIQUIDACION_MONETARIA.md). Matriz V100 todavía 67/83.
- Migración QA real bajo mantenimiento aprobada: SQL d66ac54bbfc129c38bbe5612eab333c1e788dbf0ab026c1dae16932be92681e1, respaldo cifrado 0003ff17453a69a32f0afb26699c42cb8bfcdc845ba2bf6df9c72eb964631d96, resultado 14229377c28bcdbd5e0629d40278e967c041012b398e6f7dd5cb6806db06d2fe. 17/17 DDL; 208 tablas, 163 migraciones, 189 triggers, 206 huellas históricas intactas y 711 FKs sin huérfanos. Permisos mínimos comprobados, raíz vacía. Aún bajo mantenimiento; despliegue y autenticación LIVE pendientes.

## QA AUD-05 — mapa causal de reserva de comprobantes

- Backend: `CompraDocumentoService.cs`, `ICompraDocumentoReserva.cs`, `CompraDocumentoRepository.cs`, `CompraRepository.cs`, `CompraDocumentoConfiguration.cs`, `R2BusinessStorageAdapters.cs`; API `ComprasController.cs` conserva Ver/Editar/Exportar. Migración `20261230025000_QaCompraDocumentoReservaR2`, contrato físico y snapshot canónico; respaldo `tenant-backup-manifest.qa.json` y `TenantBackupAttachmentWriter.cs`. Angular `compra-detail.component`, `compra.service`, `compra.model`, contrato `detalle-operacion`. Pruebas: `QaAud05CompraDocumentoR2Tests`, `QaAud05R2UploadAckTests`, `QaAud05ReservaCompraMySqlTests`, `detalle-operacion-aud05.spec.ts`. Conciliación de candidato y SQL exacto (digest 256 d888dff45bb125d538ad8f79682bf56f9b006459f5198f50cdd71d3d574af602) en [CI](https://github.com/solqaryn/Solqaryn/actions/runs/52669206796), prueba de restauración/migración real QA: Ensayo aislado y migración real QA verificados: respaldo AES256 fa3bdd356e6a456f582360b0ec39adbfc09929b6619d410faf14606c8b6bcf1b; DDL d888dff45bb125d538ad8f79682bf56f9b006459f5198f50cdd71d3d574af602; resultado de ensayo 420886e82f9ad33093b9b6af4d751096f991d1e66e057013869cf3842abbd54d; resultado real 01cd6158402561d27fa9280ecf734faddaeb7ed4b716de4f954b1d5548519375. 207 tablas, 161 migraciones, 181 triggers, 206 huellas históricas iguales, 698 FKs sin huérfanos. Render QA reactivado en revisión 9e02cadc; antiguos runtimes VPS permanecen apagados sin reinicio. Cierre LIVE A/B, auditoría MySQL/R2, limpieza de tres cuentas/dos empresas/secreto/timer, y visual aislado 8 vistas aprobados. Vercel admin QA fac77671 READY; gate 52681981529 verde, matriz V100 67/83 certificados. [Acta AUD05](docs/evidencias/QA_AUD_05_ACTA_CIERRE_2026-12-29.md). Prueba LIVE 52678405336 y visual 52681415920 aprobadas; `compra-detail.component.scss` separa metadatos sin cambio de lógica.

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

## QA INT-02 — fuentes y contrato fiscal externo

- [Acta INT02](docs/evidencias/QA_INT_02_ACTA_DIFERIDO_2026-12-29.md) y [auditoría](docs/evidencias/QA_INT_02_AUDITORIA_2026-12-29.json): catálogo HN/GT/SV activo, cero perfiles fiscales vigentes publicados/asignados en QA; contrato interno exacto GEO09 no equivale a emisión externa. Diseño separa factura/estado fiscal, identidad, idempotencia/outbox, consulta y anulación, firma por contribuyente/tenant, privacidad y conciliación. Sin sandbox, credencial, proveedor ni homologación acreditados, no se implementa o certifica emisión externa. Cero emisión, compra o cambios de aplicación/otros entornos. Diferido autorizado, matriz 61/83 y cinco diferidos sólo tras gate; siguiente INT-03.

## QA INT-01 — registro de proveedores y evidencia

- [Acta INT01](docs/evidencias/QA_INT_01_ACTA_DIFERIDO_2026-12-29.md) y [registro](docs/evidencias/QA_INT_01_INVENTARIO_2026-12-29.json): nueve funciones/canales, alcance, identidad/consentimiento, proveedor, costo, sandbox y condición pendiente. Graph AUTH-04 preservado, canales efectivos ausentes, Meta 131031 y SMS sin acreditación; emisión fiscal, envío y banca externa sin acceso; Pagadito candidato sandbox gratuito, sólo FUT-01. No activación, compras, envío ni cambios de aplicación/otros entornos. Diferido autorizado por orden vigente, no certificado; matriz 61/83 tras gate, cuatro diferidos. Siguiente INT-02.

## QA PHY-12 — evidencia integral de bienes e historial

- [Acta PHY12](docs/evidencias/QA_PHY_12_ACTA_CIERRE_2026-12-29.md): 127 pares conciliados (110 nuevos en MySQL descartable, 220 positivos/220 negativos), recepción 2/1 con FIFO y tres series, cotizaciones borrador A/B, Caja, activos y contabilidad, 62 observaciones LIVE (51 distintas), 24 negativas, 22 capturas en 16 anchos. API/DB/Chromium en revisión exacta cd1d33a; cuentas, roles, medios, secreto e indicador temporal retirados, historial preservado. Sin cambios de aplicación ni otros entornos. Matriz V88 61/83 sólo tras gate exacto y readback. Siguiente INT-01.

## QA PHY-11 — certificación del contrato físico y medios privados

- [Acta PHY11](docs/evidencias/QA_PHY_11_ACTA_CIERRE_2026-12-29.md): respaldo cifrado, rollback exclusivo en copia aislada, ocho migraciones aplicadas en copia, 207 tablas, 160 migraciones, 179 triggers y 698 claves foráneas sin huérfanos. Contrato R2 por empresa/tipo y retención; sin cambios de aplicación ni datos activos. 84 pruebas iniciales y 4 recuperadas; matriz V87 60/83 solamente tras gate exacto y readback. Siguiente PHY-12.

## QA PHY-10 — integración historial de Caja y Activos (cierre QA)

- [Acta PHY10](docs/evidencias/QA_PHY_10_ACTA_CIERRE_2026-12-29.md): evidencia causal 3456/3456 backend, 33/33 historiales MySQL, 3/3 físicas, 3 sesiones, 8 denegaciones, 34 capturas finales, limpieza comprobada. Matriz V86 59/83 únicamente tras gate y readback; PHY-11 siguiente.
- `HistorialComercialRepository`/`HistorialComercialPatrimonio`, DTO y servicio RBAC con permisos adicionales, modal y botón Angular existente; Caja `CajaSesion`, `CajaMovimiento`; activos `ActivosFijosEventos`, contratos contables y documentos privados. [ADR](docs/adr/QA_PHY10_HISTORIAL_CAJA_ACTIVOS.md). No DDL.

## QA PHY-09 — historial de ubicación (cierre técnico acreditado; gate final)
- [Acta PHY09](docs/evidencias/QA_PHY_09_ACTA_CIERRE_2026-12-29.md), [ADR](docs/adr/QA_PHY09_HISTORIAL_UBICACION.md), control exacto MySQL 52567818758 y LIVE 52569908901. Sin DDL. Alcance explícito, autoridad de almacén y preservación de ubicación histórica. Gate y revisión antes de actualizar matriz.

## QA PHY-09 — historial de ubicación (candidato)
- `HistorialComercialRepository` usa la topología vigente del almacén autorizado, alcance explícito, lectura consistente, cabeceras únicas y paginado. `HistorialComercialDto`, servicio/API y modal Angular. [ADR](docs/adr/QA_PHY09_HISTORIAL_UBICACION.md). No DDL ni cambios de saldos; CI/LIVE pendientes.

## QA PHY-08 — historial de categoría (cierre técnico acreditado; gate final)
- [Acta PHY08](docs/evidencias/QA_PHY_08_ACTA_CIERRE_2026-12-29.md): LIVE 52561389040 SUCCESS, limpieza completa, snapshot Oracle recuperado 52563526712; matriz V84 tras gate exacto. En futuras migraciones verificar modelo y SQL antes de aplicar.

- `QaHistorialCategoriaPhysicalContract`, migración `20261229155000_QaHistorialCategoria`, `HistorialComercialRepository`/DTO/API actuales, modal Angular `historial-comercial`, manifiesto tenant y pruebas MySQL/servicio. 18 fuentes, tres modos, sin duplicación de cabeceras. [ADR](docs/adr/QA_PHY08_HISTORIAL_CATEGORIA.md). CI/DDL/QA real pendientes.

# PROJECT_INDEX — Solqaryn

## QA PHY-06 — ciclo patrimonial (candidato)
- Domain ActivoCicloPolicy; DTO ActivoCicloContracts; Application ActivoCicloService e IActivoCicloRepository; Infra ActivoFijoRepository con ledger/proyección y physical contract QaActivoCicloPhysicalContract; API ActivoCicloController; Angular ActivoCicloComponent dentro de /activos-fijos; RBAC módulo 38 acciones ConsultarHistorial, CambiarEstado, Confirmar sin grants; backup tenant. [ADR](docs/adr/QA_PHY06_CICLO_PATRIMONIAL.md). Pendiente CI, DDL, LIVE y cierre.

## QA PHY-05 — registro patrimonial (certificado)
- Dominio ActivoFijoPolicy; Application ActivoFijoService y ActivoDocumentoService; Infrastructure ActivoFijoRepository, ActivoDocumentoRepository, QaActivoFijoPhysicalContract, R2ActivoDocumentoStorage; API ActivosFijosController y ActivoDocumentosController, galería privada RegistroGaleria tipo ActivoFijo; UI standalone /activos-fijos, menú Patrimonio y módulo 38, sin grants automáticos. Backup manifest y escritor nuevos ámbitos. [ADR](docs/adr/QA_PHY05_REGISTRO_PATRIMONIAL.md). Certificado en QA Render/Vercel; sin producción.

## QA PHY-04 — expediente individual (candidato)
- Application `SerieExpedienteContracts`, `SerieExpedienteService`, `ITransferenciaSerieCustodia`; Infrastructure `SerieExpedienteRepository`, `TransferenciaSerieCustodia`, `QaSerieExpedientePhysicalContract`, `R2SerieExpedienteStorage`; API `SerieExpedienteController`; Angular `serie-expediente`, panel de trazabilidad y selección de unidades de transferencia. [ADR](docs/adr/QA_PHY04_EXPEDIENTE_SERIE.md). Respaldo manifest 199 tablas.

## QA PHY-03 — expediente privado de lote (candidato)
- Application: LoteExpedienteContracts/LoteExpedienteService; Infrastructure: LoteExpedienteRepository, QaLoteExpedientePhysicalContract y R2LoteExpedienteStorage; API LoteExpedienteController; Angular lote-expediente dentro de trazabilidad-variante-panel; respaldo manifest 198. [ADR](docs/adr/QA_PHY03_EXPEDIENTE_LOTE.md). Sin cambios en autoridad de inventario.

## QA PHY-01 — Caja física (certificado en QA)
- `Caja`, `CajaSesion`, `CajaService`, `CajaRepository`, `CajasController`, `QaCajaFisicaPhysicalContract`, migración `20261228234000_QaCajaFisica`, panel `features/caja`, prueba `QaPhy01CajaFisicaMySqlTests`. [ADR](docs/adr/QA_PHY01_CAJA_FISICA.md); [acta de cierre](docs/evidencias/QA_PHY_01_ACTA_CIERRE_2026-12-28.md).

## QA COM-02 — editor administrativo (candidato)
- API: CampanasVitrinaController (pagina/opciones); Application: CampanaVitrinaService, OpcionCampanaVitrinaDto, repositorio; Angular: features/vitrina-comercial (componente, modelo, servicio, pruebas), ruta privada y navegación RBAC. [ADR](docs/adr/QA_COM02_EDITOR_VITRINA_COMERCIAL.md). Sin cambio de esquema ni autoridad ERP; proyección pública queda para COM-03.

## QA COM-01 — contrato de vitrina comercial (certificado)
- Domain: `CampanaVitrina`, `CampanaVitrinaProducto`, `CampanaVitrinaCategoria`, `ModuloSistema.VitrinaComercial`. Application: DTO/policy/service/ICampanaVitrinaRepository; Infrastructure: EF, repositorio, verificador físico, migración/snapshot. API: `CampanasVitrinaController`. Pruebas dirigidas `QaCom01Vitrina*`. Ver [ADR](docs/adr/QA_COM01_CONTRATO_VITRINA_COMERCIAL.md). No cambia autoridad ERP/checkout ni activa planes; no incluye editor o exposición pública. [Acta certificada](docs/evidencias/QA_COM_01_ACTA_CIERRE_2026-12-28.md).

## QA VPS — acreditación de dominios propios mediante proxy DNS (2026-12-27 HN; candidato)
- Se incorpora prueba de corta duración generada por operador aislado, sólo para dominios gestionados explícitamente: titularidad TXT, destino real y TLS público/origen. La API y el reconciliador conservan la validación directa para los demás dominios y no reciben tokens ni permisos DNS. Se verifica identidad, desafío, IP, frescura y origen; el gateway excluye pruebas obsoletas. Sin cambios de esquema, de datos ni DNS. [Contrato](docs/QA_VPS_DOMINIOS_GESTIONADOS.md). MAPA_ARQUITECTURA: ACTUALIZADO. Matriz 33/83; certificación en QA pendiente.

## QA GEO-04

- [Contrato de documentos por país](docs/adr/QA_GEO_04_DOCUMENTOS_IDENTIDAD.md): normalización, catálogo, privacidad, consumidor fiscal y respaldo.


## 2026-12-25 Honduras — QA GEO-03, candidato

[ADR y alcance](docs/adr/QA_GEO_03_TELEFONIA_INTERNACIONAL.md). Reglas telefónicas, E.164, consumidores y privacidad; pruebas aisladas pendientes.

## 2026-12-25 Honduras — QA GEO-01, candidato

[ADR y alcance](docs/adr/QA_GEO_01_CATALOGO_MAESTRO.md). Países, fuentes y referencias internacionales normalizadas; autoridad de plataforma y lectura empresarial, CI aislado pendiente. GEO-11 integra y despliega el bloque.

- QA acceso administrativo neutral: [contrato candidato](docs/adr/QA_ACCESO_ADMINISTRATIVO_DIRECTO.md). Separación del ámbito global y la empresa sin selector, pendiente de certificación.

- [QA vitrina visual P6: certificación integral](docs/adr/QA_VITRINA_VISUAL_P6.md), certificado y cerrado en QA; [acta definitiva y evidencia](docs/evidencias/QA_VITRINA_VISUAL_P6_VALIDACION_2026-12-23.md).


- [Reconciliación visual P1–P5](docs/evidencias/QA_VITRINA_VISUAL_P1_P5_RECONCILIACION_2026-12-23.md): cinco puntos certificados y cerrados en QA, regresiones y despliegue cotejados.

- [QA vitrina visual P5: carga y calidad](docs/adr/QA_VITRINA_VISUAL_P5.md), certificado y cerrado en QA; [acta definitiva](docs/evidencias/QA_VITRINA_VISUAL_P5_VALIDACION_2026-12-23.md).

- [QA vitrina visual P4: tarjetas adaptables](docs/adr/QA_VITRINA_VISUAL_P4.md), certificado en QA. [Acta](docs/evidencias/QA_VITRINA_VISUAL_P4_VALIDACION_2026-12-23.md).

- [QA vitrina visual P3: carruseles públicos](docs/adr/QA_VITRINA_VISUAL_P3.md), certificado en QA; [acta](docs/evidencias/QA_VITRINA_VISUAL_P3_VALIDACION_2026-12-23.md).

- [QA vitrina visual P2: círculos e imágenes](docs/adr/QA_VITRINA_VISUAL_P2.md), certificado y cerrado en QA; [acta](docs/evidencias/QA_VITRINA_VISUAL_P2_VALIDACION_2026-12-23.md).

- [QA vitrina visual P1: portada de marca](docs/adr/QA_VITRINA_VISUAL_P1.md), certificado y cerrado en QA; [acta](docs/evidencias/QA_VITRINA_VISUAL_P1_CIERRE_2026-12-23.md).

- [QA P6: directorio y dirección canónica](docs/adr/QA_TIENDA_DIRECCION_P6.md), certificado en QA; [acta P6](docs/evidencias/QA_TIENDA_DIRECCION_P6_CIERRE_2026-12-23.md).

- [QA P5: acceso por dirección y rol efectivo](docs/adr/QA_TIENDA_DIRECCION_P5.md), certificado funcionalmente en QA; [acta P5](docs/evidencias/QA_TIENDA_DIRECCION_P5_CIERRE_2026-12-23.md).

- [QA P4: conexión pública con el ERP](docs/adr/QA_TIENDA_DIRECCION_P4.md), certificado en QA; [acta P4](docs/evidencias/QA_TIENDA_DIRECCION_P4_CIERRE_2026-12-23.md).

## 2026-12-23 Honduras — QA P3 recorrido público

[ADR P3](docs/adr/QA_TIENDA_DIRECCION_P3.md): frontend/server/public-journey*, frontend/public-qa/api, StorefrontVerifiedScope, PublicStoreAddressBinding y QaStorefrontCuentaTenant. CI dirigida y prueba LIVE aprobadas. Consulta el [acta P3](docs/evidencias/QA_TIENDA_DIRECCION_P3_CIERRE_2026-12-23.md) con las salvedades de entorno.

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


Índice operativo del repositorio. Su objetivo es llevar al equipo directamente al área correcta sin reindexar todo el proyecto.

## Lectura inicial mínima

Regla: navegar por estado y arquitectura vigentes. No abrir planes, fases o documentos no vigentes como requisito de trabajo salvo que el MAESTRO actual los cite expresamente.


1. `AGENTS.md` — reglas obligatorias y gate de identidad.
2. `PROJECT_CONTEXT.md` — contexto técnico base e identidad `SOLQARYN`.
3. `TASKS.md` — trabajo pendiente/vigente.
4. última entrada relevante de `CHANGELOG_AI.md` — continuidad entre agentes.
5. `PROJECT_INDEX.md` — localizar archivos.
6. `ARCHITECTURE.md` — solo cuando la tarea implique arquitectura, dependencias transversales o diseño.

No leer todos los documentos administrativos en cada tarea. Consultarlos solo cuando sean relevantes.

## Raíz

- `AGENTS.md`: reglas obligatorias para cualquier agente.
- `PROJECT_CONTEXT.md`: memoria técnica canónica e identidad inequívoca del proyecto.
- `PROJECT_INDEX.md`: este índice.
- `ARCHITECTURE.md`: arquitectura y patrones.
- `ARCHITECTURE_CHANGELOG.md`: registro breve de cambios que alteran el mapa técnico.
- `TASKS.md`: pendientes operativos.
- `CHANGELOG_AI.md`: bitácora/evidencia de cada changeset.
- `README.md`: introducción, stack y operación básica.
- `CONTRIBUTING.md`: flujo Git y criterios de contribución.
- `render.yaml`: configuración versionada relacionada con Render; tratar con cautela por separación de entornos.
- `docs/ENTORNOS_DEV_PROD.md`: fuente canónica para GitHub Environments y topología Aiven DEV/QA/PROD (`DEV`, `QA`, `PROD`, `solqaryn-mysql`, bases/usuarios aislados).
- `docs/RENDER_ENVIRONMENT_CONTRACT.md`: contrato exacto de 28 claves Render y diferencias permitidas entre DEV/QA/PROD.
- `docs/GITHUB_ENVIRONMENT_CONTRACT.md`: contrato de cardinalidad, ramas, variables/secrets y aislamiento Aiven para los tres GitHub Environments.
- `docs/DEV_CIERRE_TECNICO_PROMOCION.md`: evidencia del cierre DEV, rollback y precondiciones fail-closed para una futura promoción autorizada `dev -> main/PROD`; no es roadmap ni autorización productiva.

## Backend

`backend/Solqaryn.sln` — solución .NET.

### `backend/src/Domain`

Entidades, enums y elementos puros de dominio. No debe depender de Infrastructure ni API.

### `backend/src/Application`

Casos de uso, DTO, interfaces, servicios, validadores y contratos. Puede depender de Domain, no de detalles concretos de infraestructura.

### `backend/src/Infrastructure`

EF Core, `AppDbContext`, repositorios, configuraciones, migraciones, Cloudinary, SMTP, QuestPDF y demás adaptadores concretos.

### `backend/src/API`

Controladores, middleware, filtros, configuración HTTP, autenticación/autorización, DI y arranque. `Program.cs` es el composition root.

Performance DEV: `Observability/RequestPerformanceContext.cs`, `Observability/DbQueryTimingInterceptor.cs` y `Middleware/RequestObservabilityMiddleware.cs`; contrato y procedimiento en `docs/PERFORMANCE_BASELINE_DEV.md`.

Aislamiento Render/DB: `API/Configuration/EnvironmentDatabaseGuard.cs` valida en startup que Development/QA Staging/Production usen exclusivamente su base y usuario canónicos sobre el endpoint Aiven corporativo `:14402` con TLS requerido. `API/Configuration/RenderEnvironmentContractGuard.cs` exige exactamente las 28 claves Render administradas y valida el contrato compartido sin exponer secretos. Pruebas: `backend/tests/Solqaryn.Tests/API/EnvironmentDatabaseGuardTests.cs` y `RenderEnvironmentContractGuardTests.cs`. QA: nuevo binding por `VERCEL_PROJECT_ID` en `frontend/server/environment-binding.js`, validación cruzada en `frontend/scripts/validate-environment-routing.mjs` y certificación de los nuevos endpoints en `.github/workflows/qa-live-certification.yml`.

Factura PDF multiempresa: `backend/src/Infrastructure/Services/QuestPdfFacturaPerfilesService.cs` consume `FacturaDto.EmpresaLogoUrl` (derivado de `EmpresaConfiguracion.LogoUrl`) y usa monograma del nombre empresarial si el logo falta/falla; Render no necesita `AppSettings__LogoPublicUrl`.

Storefront de productos: `TiendaController.cs` expone `bootstrap`, listado/detalle/contexto. La carga inicial vive en `Application/Services/TiendaBootstrapService.cs` + `DTOs/TiendaBootstrapDto.cs`; listados/destacados usan `TiendaProductoResumenDto` + `ProductoCatalogoResumenReadModel.cs`, el detalle/contexto conservan `ProductoCatalogoPublicoDto`; la resolución pública de WhatsApp vive en `Infrastructure/Services/WhatsAppPublicoService.cs`; las proyecciones de catálogo EF viven en `Infrastructure/Repositories/ProductoCatalogoPublicoRepository.cs`. Cache pública: contratos `Application/Interfaces/IPublicStoreCache.cs` + `IPublicStoreTenantKeyProvider.cs`, implementación `Infrastructure/Services/PublicStoreMemoryCache.cs` + `PublicStoreTenantKeyProvider.cs`, invalidación transversal en `AppDbContext.SaveChangesAsync`. Transporte/cache HTTP: `API/Filters/PublicHttpCacheAttribute.cs` clasifica únicamente GET públicos, emite Cache-Control/ETag/304 y `Program.cs` configura Brotli/Gzip + no-store global; `frontend/vercel.json` gobierna immutable de bundles hashados y enruta `/api/*` al proxy local; `frontend/server/environment-binding.js` resuelve DEV/QA/PROD por `VERCEL_PROJECT_ID` canónico y valida cualquier override de entorno/upstream; `frontend/api/backend-proxy.js` preserva las políticas HTTP del backend.

### `backend/tests`

Pruebas backend. Ejecutar pruebas dirigidas para cambios localizados y suite completa en cierres/cambios transversales.

## Frontend

Stack vigente: Angular 22.2.1 + Angular Material/CDK 22.2.1 sobre Node 24.21.0, npm 11.19.0, TypeScript 6.0.3, RxJS 7.8.2, tslib 2.8.1 y Zone.js 0.16.3; la aplicación conserva change detection basada en Zone.js.

### `frontend/src/app/core`

Autenticación, guards, interceptores, modelos y utilidades transversales. El baseline browser DEV vive en `core/performance/performance-baseline.service.ts`.

### `frontend/src/app/features`

Pantallas/módulos funcionales: productos, variantes, catálogos, compras, ventas, facturas, inventario, finanzas, usuarios, roles, permisos, auditoría, etc.

El storefront Storefront usa `storefront.service.ts`: `obtenerBootstrap()` comparte/deduplica la carga inicial, `obtenerCategorias()` comparte la lista entre rutas y `storefront-identidad.service.ts` conserva el observable de identidad en vuelo; el catálogo continúa paginado y `obtenerProductosContexto` rehidrata únicamente referencias del carrito/cuenta, evitando descargas completas.

### `frontend/src/app/services`

Clientes HTTP y servicios compartidos.

### `frontend/src/app/app.routes.ts`

Mapa principal de rutas y permisos. Revisarlo únicamente cuando una tarea afecte navegación, lazy loading o autorización por ruta.

### `frontend/e2e`

Pruebas Playwright para flujos críticos.

## Documentación

### `docs/`

Documentación funcional, técnica y guías complementarias de estado vigente.

Administración colaborativa central:

- `docs/COLABORACION_IA.md`
- `docs/COLABORATIVO.md`
- `docs/ENTORNOS_DEV_PROD.md`

No cargar toda la carpeta `docs` por defecto. Abrir únicamente el documento asociado al punto en ejecución.

## Automatización local de colaboración

- `scripts/iniciar-sesion-ia.ps1`: gate read-only de identidad, rama, HEAD, divergencia y estado del checkout. Ejecutarlo al inicio de cada conversación/sesión local.
- `scripts/configurar-colaboracion.ps1`: configuración inicial/sincronización del flujo local y hooks.
- `.githooks/pre-commit`: bloquea commits locales si repo/rama son incorrectos o falta `CHANGELOG_AI.md` en el changeset.
- `.githooks/post-commit`: publica commits de `dev` solo si `origin` pertenece realmente a Solqaryn.

## CI

- `.github/workflows/`: CI y automatizaciones versionadas.
- Para cambios puramente administrativos/locales puede utilizarse `[skip ci]` bajo las condiciones estrictas de `AGENTS.md`.
- Los workflows y triggers solo deben modificarse con inspección dirigida; no desactivar validaciones funcionales para ahorrar tiempo.

## Regla de navegación dirigida

Para una tarea normal:

1. confirmar PROJECT_ID/repo/rama;
2. identificar módulo;
3. abrir archivo de entrada;
4. seguir únicamente imports/interfaces/repositorios/DTO directamente relacionados;
5. buscar símbolos concretos;
6. detener expansión cuando exista evidencia suficiente.

No listar recursivamente todo `backend`, `frontend` o `docs` salvo cambio estructural justificado.

## Índice de decisión para cambios frecuentes

| Petición | Abrir primero | Seguir solo si aplica |
| --- | --- | --- |
| Endpoint o contrato HTTP | `backend/src/API/Controllers/<Area>Controller.cs` | DTO, interfaz y servicio homónimos en `Application`; cliente en `frontend/src/app/services` |
| Regla de negocio | `backend/src/Application/Services/<Area>Service.cs` | interfaz/DTO/validator; entidad o enum en `Domain` |
| Tabla, relación o índice | entidad en `backend/src/Domain/Entities` + `backend/src/Infrastructure/Persistence/AppDbContext.cs` | `Persistence/Configurations`, `Migrations` y scripts SQL de `backend/scripts` |
| Consulta o persistencia | `backend/src/Infrastructure/Repositories/<Area>Repository.cs` | interfaz en `Application/Interfaces` y configuración EF correspondiente |
| Pantalla o formulario | `frontend/src/app/features/<area>` | servicio HTTP en `frontend/src/app/services` y modelos compartidos |
| Ruta, menú o permiso visual | `frontend/src/app/app.routes.ts` o `features/**/**.routes.ts` | `core/guards`, `core/navigation` y permiso del endpoint backend |
| Login, JWT o permisos | `AuthController.cs`, `Program.cs` y servicios Auth/RBAC | `core/auth`, `core/guards`, interceptor y pruebas de acceso |
| Imagen, PDF, correo o exportación | interfaz en `Application/Interfaces` | implementación en `Infrastructure/Services` y registro DI en `Program.cs` |
| Variable o entorno | `backend/src/API/appsettings*.json`, `frontend/src/environments`, `frontend/vercel.json`, `render.yaml` | `docs/ENTORNOS_DEV_PROD.md`; nunca copiar secretos |
| Prueba localizada | `backend/tests/Solqaryn.Tests` o `frontend/e2e` | workflow específico en `.github/workflows` |

## Puntos de entrada, API y datos

- Backend: `backend/src/API/Program.cs`; controladores bajo `backend/src/API/Controllers`. La mayoría declara una base con `[Route("...")]`; salud se expone directamente como `/health` y `/health/ready`.
- Frontend: `frontend/src/main.ts` -> `frontend/src/app/app.config.ts` -> `frontend/src/app/app.routes.ts`. Algunas áreas agregan rutas en archivos `*.routes.ts` dentro de su feature.
- Datos: `backend/src/Infrastructure/Persistence/AppDbContext.cs` y `Persistence/Configurations`. Existen migraciones en `backend/src/Infrastructure/Migrations` y `backend/src/Infrastructure/Persistence/Migrations`; inspeccionar ambas ubicaciones y no moverlas ni consolidarlas desde un cambio local.
- Dependencias: proyectos `backend/src/*/*.csproj`, solución `backend/Solqaryn.sln`, `frontend/package.json` y `frontend/angular.json`.

## Mapa operativo por capas

```text
Angular route/component
  -> frontend/src/app/services o core/services
  -> API Controller ([Route]/[Http*])
  -> Application Service + DTO/validator/interface
  -> Domain entity/enum/invariant
  -> Infrastructure Repository/Service
  -> AppDbContext + Configuration + MySQL
```

- Angular: `frontend/src/app/features`, `core`, `services` y `app.routes.ts`.
- API: `backend/src/API/Controllers`; composición, middleware y DI en `backend/src/API/Program.cs`.
- Application: `backend/src/Application/{Services,Interfaces,DTOs,Validators}`.
- Validación HTTP Fase 8: `backend/src/API/Filters/FluentValidationActionFilter.cs`; gate NuGet permanente: `.github/workflows/modernization-phase8-nuget.yml`.
- Domain: `backend/src/Domain/{Entities,Enums,Common}`.
- Infrastructure/DB: `backend/src/Infrastructure/{Repositories,Services,Persistence}` y las dos carpetas de migraciones indicadas arriba.
- Migración de versiones DB/.NET: `dev` ejecuta Fase 7 con `net10.0`, C# 14, SDK 10.0.401, runtime/ASP.NET 10.0.12, EF Core/Design/CLI 10.0.12, JwtBearer 10.0.12 y Oracle `MySql.EntityFrameworkCore` 10.0.9. El runtime usa `backend/src/Infrastructure.Migrations` como assembly de migraciones Oracle; `backend/src/Infrastructure.Migrations.History` conserva las 107 migraciones Pomelo únicamente como historia auditable. Bootstrap fresh: `backend/tools/Solqaryn.DatabaseBootstrap`; gate permanente: `.github/workflows/modernization-phase7-dotnet-ef.yml`; HEAD post-merge certificado: `7013a55cd7491c3c79d6808df5db9ba0b8580f40`. No hay promoción a `main`/QA/PROD.
- Integraciones: contratos en `Application/Interfaces`, adaptadores concretos en `Infrastructure/Services` y registro DI en `Program.cs` (Cloudinary, QuestPDF, SMTP y exportaciones).

## Mapa por dominio

Las rutas mostradas son bases de navegación/API. Para una operación concreta, abrir el archivo citado y localizar su `[Http*]`, DTO o método; no cargar el dominio completo.

| Dominio | Angular / ruta | API y Application | Domain, Infrastructure y migraciones ancla |
| --- | --- | --- | --- |
| Autenticación | `features/login`; `/login`; `core/auth`, `core/guards`, `core/interceptors` | `AuthController` (`auth`); `AuthService`; `IJwtService` | `Usuario`; `UsuarioRepository`; `Infrastructure/Services/JwtService.cs`; `20260720101639_Fases18SesionConfigPermisosCalculos` |
| Usuarios | `features/usuarios`; `/usuarios` | `UsuariosController` (`usuarios`); `UsuarioService` | `Usuario`; `UsuarioRepository`; migraciones `Fase1UsuariosCategoriasImagenes` y `Fases11_17TemaFacturasUsuarios` |
| Roles y permisos | `features/roles`, `features/permisos`; `/roles`, `/permisos` | `RolesController`, `PermisosController`; `RolService`, `PermisoService`, `PermisoCatalogoService` | `Rol`, `Permiso`, `RolPermiso`; repositorios homónimos; `AddRolPermisos`, `Fases1_10RolesDescuentosImpuestos`, `N0_4_ConsolidarRbacRelacional` |
| Productos, categorías e imágenes | `features/productos`, `categorias`, `catalogos-producto`; `/productos`, `/categorias`, `/marcas`, `/modelos`, `/tallas`, `/colores` | `ProductosController`, `ProductoVariantesController`, `CategoriasController` y controladores de catálogo; servicios `Producto*`, `CategoriaService`, `CatalogoProductoService` | `Producto`, `ProductoVariante`, `ProductoImagen`, `Categoria`; repositorios homónimos; adaptadores Cloudinary; migraciones `CatalogosProductoYCategoriaSoftDelete`, `M1NormalizarMaestrosProducto`, `M2VariantesMultidimensionales`, `M2ImagenesPorVariante`, `N0_2_*`, `N0_3_*` |
| Proveedores | `features/proveedores`; `/proveedores` | `ProveedoresController` (`proveedores`); `ProveedorService` | `Proveedor`; `ProveedorRepository`; `20260711022435_AddProveedores` y migraciones N2 de evaluación/documentos cuando aplique |
| Clientes | `features/clientes`, `tipo-clientes`; `/clientes`, `/tipo-clientes` | `ClientesController`, `TipoClientesController`; `ClienteService`, `TipoClienteService` | `Cliente`, `TipoCliente`; repositorios homónimos; `AddClientes`, `AddTipoCliente`, `AddTipoClientePredeterminadoUnico` |
| Compras | `features/compras`, `solicitudes-compra`, `ordenes-compra`, `recepciones-compra`; rutas `/compras`, `/solicitudes-compra`, `/ordenes-compra`, `/recepciones-compra` | controladores `Compras`, `SolicitudesCompra`, `OrdenesCompra`, `RecepcionesCompra`, `FacturasProveedor`, `DevolucionesProveedor`, `NotasCreditoProveedor`; servicios homónimos y `ThreeWayMatchService` | entidades/repositorios `Compra*`, `SolicitudCompra*`, `OrdenCompra*`, `RecepcionCompra*`, `FacturaProveedor*`; migraciones `Fase2MovimientosCompras`, `N2_1_*` a `N2_9_*` repartidas entre ambas carpetas históricas |
| Ventas y facturas | `features/ventas`, `facturas`, `cotizaciones`, `pedidos-venta`; `/ventas`, `/facturas/:id`, rutas feature de cotizaciones/pedidos | `VentasController` (`ventas`), `FacturasController` (`facturas`), `CotizacionesController`, `PedidosVentaController`; `VentaService`, `FacturaService`, `CotizacionService`, `PedidoVentaService` | entidades/repositorios homónimos; `QuestPdfFacturaService`; migraciones `Fase3Fase4VentasFacturacionFinanzas`, `Fase8FacturacionPagosCostosEnvioVariantes`, `N3_1_CotizacionPersistencia`, `N3_2_PedidoVentaPersistencia`, `N3_3_C_PedidoVentaReservaInventario` |
| Inventario | `features/inventario`, `almacenes`, `sucursales`, `ubicaciones-almacen`; `/inventario/*` y rutas feature | controladores `AjustesInventario`, `MovimientosInventario`, `ExistenciasVariante`, `ReservasInventario`, `TransferenciasInventario`, `ConteosInventario`, `CosteoInventario`, `Almacenes`, `Sucursales`, `UbicacionesAlmacen`; servicios homónimos | entidades/repositorios de existencia, movimiento, ajuste, reserva, transferencia, conteo, costo y ubicación; migraciones `N0_6_*`, `N0_7_*`, `N1_1_*` a `N1_10_*` |
| Galerías de sucursales (QA, punto 9 certificado) | `features/sucursales/sucursal-galeria.component`, formulario, consulta privada y servicio HTTP; patrón visual compartido `styles/_gallery-standard.scss` y `shared/galeria-lectura` (mejora de Sucursales certificada por 46326077732; revisión visual de galerías y consumidores cerrada por 46328213248/46328213272/46328213206, 91/91 browser; [cierre de estandarización visual QA](docs/evidencias/QA_ESTANDAR_VISUAL_GALERIAS_2026-11-29.md)) | `SucursalGaleriaController`, `SucursalGaleriaService`, DTO y puertos, DI registrada; flag true desplegado; GET/PUT/stream autenticados certificados | `SucursalGaleriaRepository`, `CloudinarySucursalGaleriaStorage`, V8 y snapshot; 9.1–9.6 certificadas; V8 aplicada, despliegues sincronizados, privacidad real, recorrido A/B y limpieza de fixtures acreditados. [Certificación final](docs/evidencias/QA_GALERIAS_SUCURSALES_CERTIFICACION_FINAL_2026-11-29.md). [Implementación](docs/evidencias/QA_GALERIAS_SUCURSALES_IMPLEMENTACION_2026-11-29.md) |
| Finanzas | `features/finanzas`; `/finanzas` y ruta feature `/cuentas-por-pagar` | `FinanzasController` (`finanzas`), `CuentasPorPagarController` (`cuentas-por-pagar`); `FinanzasService`, `CuentaPorPagarService` | `MovimientoFinanciero`, `RevisionFinanciera`, `CuentaPorPagar`; repositorios correspondientes; `IFinanzasRegistroAtomico` / `FinanzasRegistroAtomico` integra la creación y evidencia estricta de `RegistroAuditoria` sin delta físico; `Fase3Fase4VentasFacturacionFinanzas`, `N2_8_CuentasPorPagarPersistencia` |
| Descuentos e impuestos | `features/descuentos`, `impuestos`; `/descuentos`, `/impuestos` | `DescuentosController`, `ImpuestosController`; `DescuentoService`, `ImpuestoService` | `Descuento`, `Impuesto`; repositorios homónimos; `Fases1_10RolesDescuentosImpuestos` |
| Auditoría | `features/auditoria`; `/auditoria` | `AuditoriaController` (`auditoria`); `AuditoriaService` | `RegistroAuditoria`; `AuditoriaRepository`; `Fase9AuditoriaCentralizada` |
| Configuración | `features/configuracion`; `/configuracion` | `EmpresaConfiguracionController` (`empresa-configuracion`); `EmpresaConfiguracionService` | `EmpresaConfiguracion`; repositorio homónimo; migraciones transversales `Fases18SesionConfigPermisosCalculos` y `M12AutomatizacionTransversal` |
| Tema visual | configuración y servicios `tema-visual.service.ts`, `theme-applier.service.ts`; entrada desde `/configuracion` | `TemaVisualController` (`tema-visual`); `TemaVisualService` | `TemaVisual`; `TemaVisualRepository`; `Fases11_17TemaFacturasUsuarios` |
| Perfil | `features/perfil`; `/perfil` | `PerfilController` (`perfil`); `PerfilService` | usa `Usuario` y almacenamiento de imagen mediante `IPerfilImagenStorageService`/`CloudinaryPerfilImagenStorageService`; `Fase6SeguridadFacturacionPerfil` |

Los nombres de migración son anclas de búsqueda, no una lista exhaustiva ni autorización para aplicarlas. Confirmar siempre `AppDbContextModelSnapshot` y referencias al símbolo afectado.

## Flujos transversales

- Sesión y permiso: route guard/interceptor -> `AuthController` o controlador funcional -> autorización/servicio -> auditoría.
- Escritura transaccional: componente -> servicio HTTP -> controlador -> servicio Application -> repositorio/`IUnitOfWork` -> `AppDbContext`.
- Inventario comercial: compra/recepción o venta/pedido -> servicio funcional -> existencia/reserva/kardex -> movimiento y trazabilidad; revisar ambos dominios solo si el cambio cruza esa frontera.
- Facturación: venta/documento -> `FacturaService` -> repositorios -> QuestPDF; correo y enlaces públicos pasan por sus interfaces/adaptadores.
- Multimedia: UI multipart -> controlador/servicio -> interfaz de almacenamiento -> Cloudinary; las reglas de entorno permanecen en `docs/ENTORNOS_DEV_PROD.md`.
- Errores y observabilidad: `Program.cs` -> `CorrelationIdMiddleware` -> `ExceptionHandlingMiddleware`; filtros y health checks viven en API.

## Alcance: qué no volver a inspeccionar

Ante un cambio local no volver a leer toda la solución, todos los controladores, todas las migraciones, todo `docs` ni todos los tests. Abrir solo la fila del dominio, el punto de entrada y sus dependencias directas. Ampliar el alcance únicamente si:

- cambia un contrato compartido entre Angular y API;
- cambia entidad, relación, transacción o migración;
- afecta autenticación, permisos, auditoría, configuración o integración transversal;
- el símbolo aparece en varios dominios o la documentación contradice el código;
- el cambio es arquitectónico según `ARCHITECTURE.md`.

Para CSS, texto, validación de formulario o CRUD localizado, no inspeccionar migraciones ni dominios vecinos sin evidencia de dependencia. Para un endpoint localizado, no recorrer todos los controladores: seguir Controller -> DTO/Service -> Interface/Repository -> Entity/Configuration -> prueba dirigida.

## Comandos verificados

Desde `backend`:

```powershell
dotnet restore Solqaryn.sln
dotnet build Solqaryn.sln --configuration Release
dotnet test Solqaryn.sln --configuration Release
dotnet run --project src/API/Solqaryn.API.csproj
```

Desde `frontend`:

```powershell
npm ci
npm start
npm run lint
npm run build:prod
npm test
npx playwright test
```

Los scripts `start`, `lint`, `build:prod` y `test` existen en `frontend/package.json`; Playwright está declarado y `frontend/playwright.config.ts` existe.

## Convención de mantenimiento

Cuando cambie una capa, módulo, integración, ruta/API, modelo de datos o comando:

1. actualizar la fila o sección afectada de este mapa;
2. actualizar `PROJECT_CONTEXT.md` o `ARCHITECTURE.md` solo si cambia la realidad transversal;
3. agregar una entrada fechada a `ARCHITECTURE_CHANGELOG.md` con alcance, rutas y verificación;
4. registrar el changeset normal en `CHANGELOG_AI.md`.

No registrar en el changelog arquitectónico correcciones internas que no cambien este mapa.

Sanitización de imágenes: `backend/src/Infrastructure/Services/ImagenUploadSecurity.cs` usa SkiaSharp 4.152.1 para validar y recodificar JPG/PNG/WebP antes de Cloudinary; conserva límites de tamaño/dimensiones y no confía en MIME/extensión del cliente.

## QA — propiedad comercial

- `backend/src/Infrastructure/Persistence/QaCommercialOwnershipV1.cs`: contrato físico inmutable y verificación de índices/FKs.
- `backend/src/Infrastructure/Persistence/QaCommercialOwnershipModel.cs`: mapeo, filtros y guard de escrituras.
- `backend/src/Infrastructure.Migrations/Migrations/20261126170000_QaCommercialOwnershipV1.cs`: migración independiente de QA.
- `backend/tests/Solqaryn.Tests/QaCommercialOwnershipMySqlTests.cs`: aislamiento A/B, claves y relaciones físicas.
- `.github/workflows/qa-fn-05-commercial-ownership.yml`: validación dirigida en MySQL descartable.

## QA-FN-05: evidencia del checkout comercial durable

- `docs/evidencias/QA_FN_05_CHECKOUT_PEDIDO_CERTIFICACION_2026-11-28.md`: cierre de los cinco controles QA, migración, despliegues, pedido real, limpieza y límites.
- `.github/qa/qa-fn-05-pedido-real-live.py` y `.github/workflows/qa-fn-05-pedido-real-live.yml`: prueba y recuperación QA de una sola ejecución; no relanzar mutaciones sin nuevo procedimiento autorizado.

## QA-FN-05: fiscalidad del checkout público

- `backend/src/Application/Services/CheckoutTiendaService.cs` y `CalculoService.cs`: cálculo fiscal canónico del precio público sin duplicar descuentos; `backend/src/Domain/ValueObjects/FiscalCheckoutSnapshot.cs`: desglose persistido en JSON V6.
- `backend/tests/Solqaryn.Tests/QaCheckoutPublicFiscalTests.cs` y `QaCheckoutPedidoMySqlTests.cs`: cálculo, históricos, MySQL y aislamiento.
- `.github/qa/qa-fn-05-checkout-fiscal-live.py` y `.github/workflows/qa-fn-05-checkout-fiscal-live.yml`: ensayo real de ejecución única, con limpieza verificada; no relanzar mutaciones sin autorización y nuevo procedimiento.
- `docs/evidencias/QA_FN_05_PUNTO_08_FISCAL_CHECKOUT_CERTIFICACION_2026-11-28.md`: certificado técnico y operativo del punto 8.


### Galerías privadas de registros físicos (QA, puntos 10–12; CERTIFICADAS)

- Domain: `RegistroGaleriaClave` / `RegistroGaleriaEstado`; Application: `IRegistroGaleriaService`, `RegistroGaleriaService`, DTO y puertos; Infrastructure: `RegistroGaleriaPropiedad`, `RegistroGaleriaRepository`, `CloudinaryRegistroGaleriaStorage`. DI registrada en Program; almacenamiento privado y pertenencia por tipo/empresa.
- Migración Oracle `20261129200500_QaRegistroGaleriaV9` aplicada y [certificada](docs/evidencias/QA_GALERIAS_REGISTROS_V9_APLICACION_CERTIFICACION_2026-11-29.md); contrato `QaRegistroGaleriaSchema.SentenciasV9` y verificador read-only `.github/qa/qa_v9_schema.py`.
- `RegistroGaleriaControllers.cs`: rutas fijas de almacenes, ubicaciones-almacen y proveedores; GET/PUT multipart/GET imagen, RBAC por módulo, empresa de ruta y flag `RegistroGaleria:Enabled` false por defecto, habilitado en QA.
- `frontend/src/app/shared/registro-galeria/`, `frontend/src/app/services/registro-galeria.service.ts`, formularios y listados de los tres módulos, editor y detalle privado de solo lectura; `frontend/e2e/registros-galeria.spec.ts` y pruebas unitarias.
- CI causal, prueba API/Cloudinary A/B, reconciliación y navegador real 46351226823 SUCCESS. [Certificado final 10–12](docs/evidencias/QA_GALERIAS_REGISTROS_10_12_CERTIFICACION_FINAL_2026-11-29.md); [seguimiento histórico 10–14](docs/evidencias/QA_GALERIAS_REGISTROS_10_14_2026-11-29.md). No modificar Sucursales. [Evaluación 13 cerrada](docs/evidencias/QA_GALERIAS_OTROS_REGISTROS_PUNTO_13_EVALUACION_FINAL_2026-11-29.md): sin nuevas galerías justificadas. Punto 14 certificado y cerrado en QA.

### Historial comercial por registro (QA, punto 14 CERTIFICADO)

- `HistorialComercialController`, `HistorialComercialService`, `IHistorialComercialRepository`, `HistorialComercialRepository`, `HistorialComercialDto`: catálogo de fuentes y páginas GET privadas por registro y empresa; sin nuevo modelo persistente.
- `frontend/src/app/shared/historial-comercial/`, `frontend/src/app/services/historial-comercial.service.ts`: consulta desde ocho tipos, filtros y origen documental.
- `HistorialComercialTests`, `HistorialComercialMySqlTests`, `historial-comercial.spec.ts`, `.github/workflows/qa-historial-comercial.yml`: verificación causal aprobada. Prueba real 46357282025 (evidencia parcial) y correctivo 46358509130 SUCCESS, 16/16 escenarios acumulados, readback y limpieza. [Certificado integral](docs/evidencias/QA_HISTORIAL_COMERCIAL_PUNTO_14_2026-11-29.md).

## QA — Lote 29 Cargas masivas V12

Ruta `/cargas-masivas`; `CargasMasivasController`, `ICargaMasivaService`, `CargaMasivaService`, agregado `CargaMasiva` y errores; `QaCargaMasivaOwnershipV12`, `QaCommercialOwnershipModel`, `CanonicalMySqlPhysicalContract`, snapshot Oracle y migración `20261213140000_QaCargaMasivaOwnershipV12`; pruebas `QaCargaMasivaOwnershipV12Tests`. Titularidad física V12 aplicada y verificada, integración causal y LIVE pendientes.

## QA R2 integración candidata (2026-12-27 HN)
- Cinco adaptadores R2 bajo selección explícita QA Hostinger, entrega visual API mediante capacidad cifrada, plazo y referencia vigente; catálogo, logos, perfiles, comprobantes y galerías conservan ámbitos de propiedad. Variantes WebP acotadas en backend; bucket privado, sin transformación facturable de Cloudflare. Se han copiado y conciliado 10 objetos vigentes; dos referencias sin dueño acreditado excluidas por el propietario, un comprobante retirado históricamente no se copia. Sin instrucciones de borrado de objetos originales. NI ACTIVADA NI CERTIFICADA: CI, proveedor .NET real, reconciliación de última base, casos A/B, visual y corte aún pendientes. Ver [ADR](docs/adr/QA_R2_MEDIA_PRIVADO_CANDIDATO.md).

## QA — COM-03 autoridad de promociones (candidato)
- `backend/src/Application/Services/DescuentoPrecioPolicy.cs`, `CalculoService.cs`, `PromocionPublicaService.cs`: orden y cálculo compartidos, elegibilidad anónima fail-closed.
- `CampanaPublicaService.cs`, `ICampanaPublicaRepository.cs`, `CampanaVitrinaRepository.cs`, `TiendaBootstrapService.cs`: proyección de campañas propias vigentes tipos Oferta, Descuento y Promocion; no modifica catálogo.
- `CatalogoPublicoService.cs`, `PublicHttpCacheAttribute.cs`, `CheckoutTiendaService.cs`, `TiendaController.cs`: precios frescos, fiscal/moneda inyectados, expiración y snapshot.
- `frontend/src/app/features/storefront/storefront.component.{ts,html,scss}` y modelos: sección accesible y precio real con reducción sólo acreditada.
- `QaCom03CampanaPublicaTests`, `COM03_Catalogo_Cotizacion_Cambio_Regla_Conflicto_FacturaSnapshot_A_B`, `COM03_CodigoPrivado_ClienteYLimitesConservanAutoridadERP`, controles causales; `.github/workflows/qa-com03-price-directed.yml` (sin alteración de presupuesto). [ADR](docs/adr/QA_COM03_PROMOCIONES_PRECIO_PUBLICO.md).

## QA COM-04 — Temporada y liquidación
Colecciones 4/5 por empresa verificada, estado publicado y fecha UTC, orden prioridad/ID y límite sin duplicados. Manual con selección; automática acotada cuando existen referencias, sin ampliar una categoría inactiva. Stock variante operativa autoritativa y disponibilidad positiva; agotados, inactivos o sin fuente fuera. Precio único ERP COM-03, normal si no hay descuento real; sin alterar inventario. Portal conserva título táctil y muestra disponibilidad. [ADR](docs/adr/QA_COM04_TEMPORADA_LIQUIDACION.md). Validación real y cierre pendientes.

## QA AUD-06 — alta con catálogo de sólo lectura
- `backend/src/Infrastructure/Persistence/AppDbContext.Moneda.cs`: dos candados compartidos del catálogo; control de tenant y bloqueo exclusivo de configuración no modificados.
- `QaAud06TransferenciaFxMySqlTests.AUD06_transferencia_multimoneda_AB_saldo_reintento_reversion`: credencial MySQL restrictiva también durante alta base y secundaria, no sólo durante transferencia. [ADR AUD-06](docs/adr/QA_AUD06_LIQUIDACION_MONETARIA.md).

Validación causal de la corrección: MySQL desechable 1/1, compilación estricta sin fallos, [run 52701120391](https://github.com/solqaryn/Solqaryn/actions/runs/52701120391), job 163100504188; digest de evidencia 180372fe9f20c15552c12966997d4dd3ec153bea4a540486215c1c118e3716a8. Despliegue exacto QA y prueba autenticada final pendientes.

## QA AUD-06 — representación monetaria accesible

- `frontend/src/app/features/cuentas-bancarias/cuentas-bancarias.component.html` y `.scss`: encabezado semántico sin duplicar controles, fichas móviles etiquetadas, tbody Material acotado al host, acciones de 48px y tooltip arriba. No cambia TS, autorizaciones ni persistencia.
- `.github/qa/qa-aud06/visual-readonly.cjs`: 320/390/768/1280 A/B, 4 cotizaciones, no transferencias, 12 capturas, comprobación de foco, iconos reales, cierre y eliminación MySQL descartable. [run 52710788987](https://github.com/solqaryn/Solqaryn/actions/runs/52710788987). Manifiesto V3 de 63 fuentes, conserva V1/V2. Publicación QA y acta final pendientes.
