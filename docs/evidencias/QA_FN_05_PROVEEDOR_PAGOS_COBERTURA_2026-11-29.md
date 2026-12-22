# QA-FN-05 — Punto 1.2: cobertura y límites del proveedor de pagos de prueba

Fecha: 2026-11-29. Rama exclusiva qa, repositorio solqaryn/Solqaryn, modo QA_MANUAL_OWNER autorizado. **Estado vigente: PUNTO 1.2 CERTIFICADO Y CERRADO — alternativa A autorizada expresamente por el propietario.** Cobro interno ERP y cobertura técnica simulada acreditados, tarjeta externa deshabilitada. Sandbox externo auténtico: NO CERTIFICADO, excluido deliberadamente hasta futura implementación autorizada. El dictamen de cierre se registra en la sección 7; las secciones 1–6 conservan la evidencia de la delimitación previa. Este comprobante cerró solo el punto 1.2 en su fecha; el cierre general posterior consta en el [certificado definitivo de QA-FN-05 del 29 de noviembre de 2026](./QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md).

## 1. Identidad y causalidad

HEAD inspeccionado: `f9f0857816e5c859814b80ee101fd568fe3879fa`. Skill QA instalada y canónica coinciden (blob 3238ca846e153edcc2b6ab23eb2fb8190bc916a8). AGENTS.md identifica QA manual, Scope Lock estricto. Angular 22.2.1, Zone 0.16.3, net10.0, EF Core 10.0.12 y proveedor Oracle 10.0.9 comprobados. Gate QA 46263109640/job 141346988717 sobre SHA 049c11c866c4ff7f9113957d8697960505ef743a, marcador SOLQARYN PROJECT SCOPE GATE OK en log. El HEAD está tres commits por delante, sin divergencia: sólo AGENTS.md, CHANGELOG_AI.md y los comprobantes documentales de Node24 y consolidación. El validador mantiene blob e003275cec569cb44ea1fc5057d4ce692f21283b y se revisaron los documentos modificados por patrones de identidad retirados, sin infracciones. Se acredita continuidad documental del control anterior, no se afirma una nueva ejecución integral del gate. Ver [consolidación causal 1.1](./QA_FN_05_CONSOLIDACION_CAUSAL_2026-11-29.md). No se modifica la gobernanza ni se consulta DEV para sustituir evidencia QA.

## 2. Estado de implementación comprobado en el HEAD

- Frontend: frontend/src/app/features/storefront/storefront.config.ts (blob a75cb79c49f4eff7a2e6b81e646152b106ee1ce6) declara literalmente endpointCheckoutTarjeta: null y origenesCheckoutPermitidos: []. En entorno real el componente presenta Tarjeta no disponible, botón deshabilitado, aviso y ausencia de captura de credenciales de tarjeta. La opción de demostración local no realiza pago externo. El servicio exige endpoint relativo bajo tienda/ y rechaza rutas externas o traversal; el helper de redirección exige HTTPS y origen incluido en allowlist. El recibo de redirección no acredita liquidación ni cobro.
- Backend: backend/src/API/Controllers/PagosOnlineController.cs (blob 94747d4bd52ee7dab7524a75c43b59bc978c8720) ofrece iniciar, consultar y listar bajo autenticación y permisos de Facturación. Usa el puerto IPagoOnlineProvider y puede tener lista de proveedores vacía por diseño. backend/src/API/Program.cs (blob e9e8075a81977ef4e53f4033f18668057592184d) no registra una implementación concreta de ese puerto; se inspeccionó la composición DI. PagoOnlineService (blob 5f26630c7eb1222359f7ff6da60c4d3c85d8b48f) rechaza proveedor no configurado antes de crear un intento. Exige monto positivo con dos decimales como máximo, saldo suficiente, moneda de factura, alcance y clave de idempotencia; valida la respuesta HTTPS, guarda referencia opaca y sanitiza error externo.
- Se inspeccionaron TiendaController y TiendaCuentaController.Checkout: existen validación pública y alta/consulta de pedido ERP, no endpoint público de sesión de tarjeta en esos controladores. No se ha conectado el checkout de tarjeta al flujo de pedido y factura ni a confirmaciones/webhooks/liquidación de un proveedor externo.
- appsettings.json, appsettings.Staging.json y render.yaml revisados por contrato/nombres de configuración sin publicar valores secretos; no hay sección de proveedor de pagos identificada. La conclusión es sobre composición y código desplegado equivalente; no se inventaria ni se accede a valores de secretos de las cuentas.
- El proveedor denominado provider-test en N78DPagoOnlineServiceTests.cs es un Mock de Moq y devuelve una referencia/URL de dominio example.test o una excepción simulada. No es un proveedor contratado, una cuenta sandbox ni una operación de red. No se selecciona una marca comercial por inferencia.

## 3. Matriz de cobertura técnica

| Caso | Evidencia observada |
|---|---|
| Inicio simulado con proveedor e idempotencia | N78DPagoOnlineServiceTests.IniciarAsync_MismaClave_ReutilizaPagoSinInvocarDosVecesAlProveedor: replay mismo pago, una invocación y hash de 64 caracteres. |
| Error del proveedor | IniciarAsync_FalloProveedor_PersisteCodigoSeguroSinFiltrarErrorExterno: Fallido, PROVIDER_INIT_FAILED, detalle externo no expuesto. |
| Redirección insegura devuelta por proveedor | IniciarAsync_UrlHttpProveedor_RechazaCheckoutNoSeguro: rechaza HTTP, no guarda URL de pago, estado Fallido. |
| Proveedor ausente y datos sensibles | IniciarAsync_ProveedorNoConfigurado_NoCreaIntentoNiAlmacenaDatosDeTarjeta: sin intento nuevo; propiedades de la entidad excluyen PAN/CVV/CardNumber. |
| Replay con datos distintos | IniciarAsync_RechazaReplayConPayloadDistinto, tres casos: factura, monto o moneda distintos; cero nuevas escrituras e invocaciones al mock. |
| Precisión monetaria | IniciarAsync_RechazaFraccionesInferioresAlCentavo: rechaza 1.001 antes de acceso al repositorio. |
| Frontera multiempresa | QaCheckoutPagoOnlineTenantTests.PagosOnline_NoAceptaEmpresaDistintaALaAutorizadaPorRBAC: rechaza inicio, lectura y listado de empresa ajena con scope autorizado distinto, sin llamar repositorio de facturas ni servicio de membresía. Usa InMemory y mocks, no prueba HTTP desplegada. |
| Botón de tarjeta sin proveedor | frontend/e2e/storefront-fase6.spec.ts, caso de revalidación server-side, aserción explícita Tarjeta no disponible deshabilitado. |
| Contrato de seguridad público | frontend/scripts/validate-storefront-fase6.mjs y validate-storefront-transversal.mjs: configuración cerrada, HTTPS/allowlist, endpoint relativo tienda/, ausencia de inputs PAN/CVV/PIN, privacidad. |
| Seguridad de canal en navegador desplegado | QA_V3_UI_CHECKOUT_CHANNEL_SAFETY_MOBILE y QA_V3_UI_CHECKOUT_CHANNEL_SAFETY_DESKTOP=PASS, en sus logs históricos. |

Los ocho casos de N78D (cinco Fact y una Theory de tres entradas) y el caso de tenant están definidos sin categoría Integration; el run general emplea Category!=Integration. Se acredita inclusión por código y filtro, y aprobación global sin omitidas; no se afirma haber inspeccionado cada entrada del TRX ni haber ejecutado un nuevo run dirigido. No se confunde prueba con mocks o InMemory con una transacción remota.

## 4. Evidencia GitHub Actions comprobada

- [Run 46263109640](https://github.com/solqaryn/Solqaryn/actions/runs/46263109640), SHA 049c11c866c4ff7f9113957d8697960505ef743a. Job backend 141346988830: dotnet test Solqaryn.sln --configuration Release --no-build --filter "Category!=Integration"; log Passed 2556, Failed 0, Skipped 0. Artifact qa-backend-tests ID 15311296219 disponible y no expirado al revisar; el total de pruebas se verificó en log, no se extrajo el TRX individual.
- Mismo run, job frontend 141346988849: log de lint "Fase 6 — checkout/pedido ... tarjeta fail-closed ... aprobados", reglas transversales aprobadas, caso de storefront-fase6.spec.ts:311 aprobado y total 77/77 Chromium. Se cotejó la aserción de tarjeta deshabilitada del archivo vigente. API del caso de navegador local interceptada; no es pasarela externa.
- [Run 46019247592](https://github.com/solqaryn/Solqaryn/actions/runs/46019247592), job 140574278095, SHA e4add6fdcc0258bda4225889df993d546fd19e9b: marcador de seguridad móvil PASS. El job completo falló posteriormente en recotización de escritorio, no se contabiliza como éxito global.
- [Run 46022223048](https://github.com/solqaryn/Solqaryn/actions/runs/46022223048), job 140584469500, SHA 180fe8ed81d816278a24087ee73a436244e0e0eb: seguridad de canal escritorio PASS y certificación dirigida aprobada. Prueba de bloqueo no equivale a un pago real.
- No se repite [la operación comercial integral 46261570384](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), previamente certificada con cobros internos ERP y sin cargos externos. Su evidencia no puede usarse como certificación de una pasarela.

## 5. Plataformas y despliegues personales QA

- Render personal, servicio srv-dc3390c0916s73fi7q30, workspace QA tea-dc32ubgm7kps73cvkoi0: dep-dc5r9hd6e07s73br1e20 LIVE, SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a. El punto 1.1 acredita equivalencia de código funcional con 56ddad52; el nuevo HEAD f9f08578 únicamente agrega aquel comprobante y CHANGELOG_AI.md. No hay cambio funcional que habilite proveedor.
- Vercel personal, proyecto prj_BIjoIFQz2oSHCosjj7lcc5blck9E: dpl_F71cwxkpmp5XQ5395LrydqqkXPuN READY, rama qa y SHA f9f0857816e5c859814b80ee101fd568fe3879fa verificados. El target de Vercel es publicación del propio proyecto QA, no MAIN/PROD de SOLQARYN.
- No se emite cargo, pedido adicional, mensaje, nueva escritura en Aiven, webhook ni solicitud a pasarela; no se modifica configuración de infraestructura. Este changeset agrega evidencia y bitácora, no despliega manualmente ni altera controles. Un build automático de Vercel por cambios documentales puede ocurrir sin modificación funcional.

## 6. Dictamen previo y criterio de cierre (decisión resuelta en sección 7)

La cobertura existente de simulación y el comportamiento seguro cuando no hay proveedor quedan acreditados y delimitados. No hay base para declarar autenticación, creación de sesión, aprobación/rechazo/cancelación, confirmación firmada, recuperación, liquidación o conciliación de un sandbox externo reales. No se promete ausencia de duplicidad de cargos externos a través de reintentos, múltiples instancias o pérdida de respuesta; el test de una invocación al mock no demuestra esas garantías. No se deben inferir credenciales, URLs, contratos comerciales, selección de proveedor, ni autorizar cargos reales.

Decisión necesaria si se exige cierre integral del punto 1.2: el propietario puede aceptar expresamente que la certificación QA-FN-05 se limita a cobro interno y simulación del contrato, manteniendo pasarela externa deshabilitada y fuera de la certificación; o identificar y autorizar un proveedor sandbox específico. En este último caso se debe diseñar e implementar el adaptador y contrato correspondiente, aislamiento tenant, claves de prueba gestionadas server-side, verificación de sesión y webhook, idempotencia duradera, reconciliación de estado e importes, pruebas auténticas de sandbox y rechazo/cancelación sin cargos reales. No solicitar secretos en el chat. No se incorpora una dependencia de otro proveedor sin esa decisión.

**Alcance:** exclusivamente punto 1.2. No se reabre 1.1 ni se ejecuta cierre documental general de QA-FN-05, ni se modifica registro activo, código, tests, schema, IAM, datos, secrets, workflows, Skills, automatizaciones, DEV o MAIN. Rollback documental mediante revert ordinario en qa. MAPA_ARQUITECTURA: SIN_CAMBIO.

## 7. Certificación definitiva del punto 1.2 — alternativa A autorizada

Fecha: 2026-11-29. El propietario acepta expresamente la alternativa A: certificar el cobro interno ERP y la cobertura del proveedor simulado, manteniendo la pasarela externa deshabilitada para una futura implementación autorizada. Queda resuelta la decisión registrada en la sección 6. **PUNTO 1.2 CERTIFICADO Y CERRADO en el alcance autorizado.** La exclusión de la pasarela externa es deliberada, no una prueba aprobada de sandbox real. Este dictamen no ejecuta el cierre documental general de QA-FN-05.

### Análisis, diseño y desarrollo

- El diseño existente separa el cobro interno ERP, el puerto IPagoOnlineProvider y el checkout público de tarjeta. Las simulaciones de proveedor sólo viven en pruebas; no se instala ni registra un proveedor ficticio en el runtime de QA. Se preserva el cierre seguro en ausencia de integración.
- Revisión de las implementaciones y pruebas descritas en las secciones 2–4: los criterios de la alternativa A ya están implementados. No se identificó un cambio funcional necesario para ese alcance. Se conserva código, interfaces, DTO, rutas, capas, permisos, persistencia, transacciones, datos de tarjeta, gestión de secretos y observabilidad; no se agrega un camino paralelo, ni se cambia arquitectura o dependencia. La decisión de no reprogramar evita introducir regresiones y repetir un desarrollo aprobado.
- Se revalida el código de configuración: endpointCheckoutTarjeta nulo y allowlist vacía, botón Tarjeta no disponible deshabilitado y ninguna implementación concreta registrada en Program.cs. Se verifican los cinco Fact y los tres casos de Theory de N78DPagoOnlineServiceTests (blob 469e8165d1a466b672513aa440da33a2973aeafb), y el Fact de denegación multiempresa (blob 726ab4bfc0596d0bebc1f1056aa6ceb032ff72a8), incluidos por el filtro no Integration del CI. No se declara extracción de resultados individuales del TRX ni ejecución nueva.

### Verificación causal final

HEAD examinado: 9c73b681167926b5a30d445c5c26dcc8b1c8f0e9. La Skill instalada coincide con la canónica QA y las versiones de stack permanecen intactas. El SHA técnico 049c11c866c4ff7f9113957d8697960505ef743a es ancestro del HEAD (4 commits, 0 divergentes, 5 archivos cambiados, todos documentales). Validador de Scope Lock sin cambio: blob e003275cec569cb44ea1fc5057d4ce692f21283b. Documentos del delta inspeccionados sin patrones de identidad retirados. AGENTS.md mantiene el modo QA y PROJECT_SCOPE_LOCK=STRICT. Se acredita equivalencia documental del gate 46263109640/job 141346988717, no una nueva ejecución integral.

| Evidencia | Resultado revalidado |
|---|---|
| [CI 46263109640](https://github.com/solqaryn/Solqaryn/actions/runs/46263109640), jobs 141346988830 y 141346988849 | Backend 2556/2556, 0 fallos y 0 omitidas; Chromium 77/77; marcador de tarjeta fail-closed y caso storefront-fase6.spec.ts:311 comprobados en log. |
| [Cobro interno ERP 46256563257](https://github.com/solqaryn/Solqaryn/actions/runs/46256563257), job 141326398738 | QA12_COBROS_LIVE_FUNCTIONAL_CERTIFICATE=PASS y QA12_FIXTURE_IAM_REVOKED_AUDIT_RETAINED=PASS. SHA 9eff53ca175edba5c4b581d54d97b72e95928677: 15 commits, 17 archivos, sin cambios posteriores de aplicación. |
| [Recorrido integral 46261570384](https://github.com/solqaryn/Solqaryn/actions/runs/46261570384), job 141342224036 | QA_INT_AIVEN_CHAIN=PASS y QA_CHECKOUT_PEDIDO_COBRO_INTEGRAL_LIVE_CERTIFICATE=PASS; dos cobros internos, total HNL 244.25, saldo cero, persistencia y auditoría. SHA 47c8db86c1f6f86cd2e7751de8a5af86fc90fd78: 6 commits, 12 archivos, exclusivamente workflows y documentos. |
| Render personal QA | dep-dc5r9hd6e07s73br1e20 LIVE; SHA 85752167993bdaca54b9c0d40dbcd56ca0eeab5a; 17 commits, 21 archivos hasta HEAD, únicamente pruebas, arneses QA, workflows y documentos; sin cambio funcional desplegable. |
| Vercel personal QA | dpl_HXj8zWeyxTYo5E2GHJHk46XPi9CM READY, rama qa, SHA 9c73b681167926b5a30d445c5c26dcc8b1c8f0e9. |

Los resultados corresponden a pruebas anteriores, revalidadas mediante logs y equivalencia de código. No se realizan nuevos cobros, migraciones, escrituras en base, llamadas a pasarela, emisión de mensajes ni despliegues manuales. No se afirma certificación de un sandbox real ni se amplía la autorización a MAIN/PROD.

### Estado de cierre

- Punto 1.1: conserva su certificación causal.
- Punto 1.2: CERTIFICADO Y CERRADO, alternativa A; sin pendientes internos en este alcance.
- Pasarela externa: implementación futura expresamente excluida de la certificación actual, permanece deshabilitada. Cualquier activación requiere nuevo alcance autorizado, adaptador real, credenciales sandbox seguras, idempotencia duradera y confirmación/conciliación verificadas.
- Punto 2: no formó parte de esta intervención histórica. Posteriormente se publicó y cerró en el [certificado definitivo de QA-FN-05 del 29 de noviembre de 2026](./QA_FN_05_CERTIFICACION_DEFINITIVA_2026-11-29.md); no es un pendiente vigente.

Únicamente se actualizan este comprobante y CHANGELOG_AI.md. No se cambia código de aplicación, pruebas, esquema, datos, IAM, secretos, Skills, automatizaciones, workflows, configuración Render/Vercel, DEV o MAIN. La publicación puede provocar un build automático de Vercel por el cambio documental. Rollback por revert ordinario de este changeset exclusivamente en qa. MAPA_ARQUITECTURA: SIN_CAMBIO.
