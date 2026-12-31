## 2026-12-31 — AUTH-10 verificación privada mediante cola efímera y trabajador existente

## QA AUTH-10 — entrega privada de verificación de contacto

Candidato QA inactivo hasta configuración, migración y autorización del propietario. La solicitud autenticada conserva reautenticación, consentimiento y lock del titular; valida y reserva el desafío, y cifra sus seis dígitos con AAD de entrega que no puede servir como destino ni como HMAC. Se usa una tabla privada `VerificacionContactoCorreoOutbox` con dueño XOR, claves externas compuestas al desafío, exclusión de respaldo empresarial y cancelación terminal. La API sólo encola en la transacción de identidad; nunca lee credenciales Graph ni transmite un correo.

El mismo trabajador privado de seguridad procesa verificación separadamente del motor de restablecimiento, reutilizando `IRecuperacionOutbox`, política de lease y transporte Graph send-only. Descubrimiento de IDs sin prueba ni destinatario, lock de dueño/sesión/desafío/entrega, autoridad exclusiva exacta, revalidación inmediatamente antes de enviar, TTL, consentimiento y sesión vigente. La guarda EF sólo permite modificar campos de entrega y prohíbe cambios a desafío, contacto o datos de negocio; envío incierto nunca se relanza a ciegas. El modo temporal conserva los titulares exactos, vencimiento y buzón dedicado. No se agrega listener, otro contenedor, nuevo proveedor, identidad permanente ni servicio público. La verificación sigue requiriendo el comprobante correcto en la sesión autenticada; aceptación Graph no equivale a entrega acreditada.

Referencia [ADR](docs/adr/QA_AUTH_10_VERIFICACION_CONTACTO_CORREO_PRIVADO.md). La migración se ensayó sólo en MySQL descartable, y el despliegue/credenciales/autoridad real continúan pendientes. No se toca producción.

## QA PHY-05 — 2026-12-29 HN (candidato)
- [ADR](docs/adr/QA_PHY05_REGISTRO_PATRIMONIAL.md): agregado patrimonial, módulos/planes/permisos, rutas privadas, vínculos de propiedad y anexos; no duplicar stock. MAPA_ARQUITECTURA: ACTUALIZADO. Compilación, ensayos DDL, despliegue QA y prueba real pendientes.

## QA PHY-01 — 2026-12-28 HN (certificado en QA)
- [ADR](docs/adr/QA_PHY01_CAJA_FISICA.md): identidad física de Caja, permisos, auditabilidad, restricciones y snapshot no retroactivo. MAPA_ARQUITECTURA: ACTUALIZADO. Pruebas dirigidas, migración ensayada/aplicada y QA real A/B aprobadas; auditoría y limpieza verificadas.

## QA COM-01 — 2026-12-28 HN (candidato)
- [Contrato de vitrina comercial](docs/adr/QA_COM01_CONTRATO_VITRINA_COMERCIAL.md): tres relaciones tenant, seis tipos, vigencia, RBAC y auditoría. Sin nueva autoridad de precio ni publicación automática. MAPA_ARQUITECTURA: ACTUALIZADO.

## QA VPS — dominio propio gestionado (2026-12-27 HN; candidato)
- [Prueba DNS/TLS independiente y política de expiración](docs/QA_VPS_DOMINIOS_GESTIONADOS.md). Operador aislado; ninguna credencial DNS en API; el origen y el dominio deben coincidir. Sin cambios de esquema ni DNS, validación dirigida pendiente.

## QA AUTH-07 — 2026-12-26 Honduras
- Entrada pública y privada de recuperación reutilizan motor, nuevo consumo transaccional de sesión y credencial versionada; sin cambio físico de esquema ni activación de proveedores. [ADR](docs/adr/QA_AUTH_07_INTERFACES_RECUPERACION.md).

## QA AUTH-06 — 2026-12-26 Honduras
- Transporte SMS privado separado, reutiliza outbox/HMAC y autoridad de canal; sin migraciones ni cambios de interfaz. Activación posterior a validación real, ningún cargo ni fallback.

## QA AUTH-05 — 2026-12-26 Honduras

Candidato de entrega privada de recuperación por WhatsApp Business Cloud API: trabajador separado de correo y comercio, credenciales por ámbito, plantilla de autenticación y OTP sin datos adicionales, concesiones mínimas y cierre ante incertidumbre. Sin cambio de esquema ni frontend. [ADR](docs/adr/QA_AUTH_05_TRANSPORTE_WHATSAPP.md); pendiente certificación CI y recepción real en sandbox autorizado.

## 2026-12-23 Honduras — QA P3 certificado

## QA AUTH-04 — 2026-12-26 Honduras

Candidato de transporte privado de recuperación: MailKit TLS y OAuth2 reutilizados, remitente separado y operación única, trabajador Hostinger sin HTTP, cuenta mínima y lease de outbox. No se modifica esquema ni frontend. [ADR](docs/adr/QA_AUTH_04_TRANSPORTE_CORREO.md); pendiente CI, recepción efectiva y despliegue compatible AUTH-10.

## QA P6 — 2026-12-23 Honduras

Certificado directorio y canónica pública por empresa resuelta; QA noindex. [ADR P6](docs/adr/QA_TIENDA_DIRECCION_P6.md). [Acta P6](docs/evidencias/QA_TIENDA_DIRECCION_P6_CIERRE_2026-12-23.md).

## QA P5 — 2026-12-23 Honduras

Acceso único y frontera de sesión personal por empresa aprobados en LIVE QA (4 recorridos); cierre administrativo confirmado: secretos efímeros retirados. [ADR P5](docs/adr/QA_TIENDA_DIRECCION_P5.md).

## QA P4 — 2026-12-23 Honduras

Certificado en QA: partición por identidad empresarial estable, caché con filtros completos y ERP único; [ADR P4](docs/adr/QA_TIENDA_DIRECCION_P4.md). Sin migración. [Acta P4](docs/evidencias/QA_TIENDA_DIRECCION_P4_CIERRE_2026-12-23.md).

Separación pública mantiene ERP privado; se añaden navegación por empresa, BFF cerrado, autoridad de publicación en API y FK física de cuenta por tenant. [ADR P3](docs/adr/QA_TIENDA_DIRECCION_P3.md). Consulta el [acta P3](docs/evidencias/QA_TIENDA_DIRECCION_P3_CIERRE_2026-12-23.md) con las salvedades de entorno.

## QA punto 14 — Historial comercial por registro (2026-11-29)

Read model en Application/Infrastructure y endpoints GET autenticados con empresa explícita y autorización por maestro y fuente. DTO sin nuevas tablas; UI de consulta institucional. Se mantiene modelo de propiedad comercial y se deriva pertenencia únicamente desde FKs acreditadas. Ver PROJECT_INDEX y evidencia de punto 14. Certificación integral QA cerrada: CI causal, 238 consultas autenticadas, 16/16 escenarios acumulados y verificación final de integridad y limpieza (46358509130 SUCCESS). Sin cambios adicionales de arquitectura.

## QA-FN-05 — Contrato de propiedad comercial QA (2026-11-26)

Se implementa de forma independiente sobre QA, no por merge de DEV. El manifiesto versionado `QaCommercialOwnershipV1` contiene 27 tablas (las 11 principales y 16 dependencias directas de facturación, stock y orígenes tipados de compra/inventario), 48 FKs compuestas y 15 claves de negocio con unicidad por empresa. La columna de EF `EmpresaId` es shadow, no es un campo editable de DTO; cada tabla tiene FK simple a Empresas e índice único EmpresaId/Id. La variante incluye clave EmpresaId/ProductoId/Id para referencias exactas. MySQL requiere que los índices referenciados sean únicos; las FKs compuestas se materializan físicamente, sin alternates EF anulables.

Las filas sin propietario se mantienen NULL y no aparecen en solicitudes con tenant; no se asigna un propietario por inferencia. La unicidad legacy conserva el bucket 0 en columna generada EmpresaUnicidad. No se borra ningún usuario, rol, permiso, membresía ni dato de negocio. Las altas HTTP asignan el dueño a partir del gate verificado; los cambios de registros existentes revalidan propiedad persistida, relaciones y almacén. La lectura usa filtro nombrado independiente del soft-delete. Locks SQL de las rutas auditadas incluyen el predicado del dueño. Contexto público resuelve la empresa de tienda por el resolvedor existente; factura pública limita la búsqueda inicial al ID del token y resuelve su dueño persistido; registro de tienda sólo puede crear cliente en ese ámbito. Contextos offline creados explícitamente para bootstrap/pruebas conservan compatibilidad con fixtures; contextos DI sin autoridad no ven registros propios.

Pendiente de evidencia antes de desplegar: compilación, snapshot, CI A/B real, restore cifrado y ensayo contra copia del QA actual, comprobación de invariantes IAM, adaptación del gate de fingerprint al delta exacto y validación autenticada post-migración. No es certificación de módulos indirectos aún no incorporados (otros catálogos, reportes, pedidos, devoluciones, finanzas, etc.). Rollback de migración por restore verificado; no se colapsan claves tenant.

## 2026-11-25 — QA: homologación de nuevas identidades de alojamiento

- QA se vincula al nuevo proyecto autorizado `prj_BIjoIFQz2oSHCosjj7lcc5blck9E`, origen `https://solqarynqa-nu.vercel.app` y API `https://solqaryn.onrender.com`; se reemplaza la identidad anterior exclusivamente en qa. No se amplía la allowlist ni se relajan controles.
- Se preservan los 28 nombres de variables, noindex, los pins de CI y el aislamiento MySQL/JWT. DEV y PROD sin cambios de infraestructura. Production Branch QA, CORS y readiness real quedan pendientes de confirmación; no se activa Auto-Deploy.

## 2026-10-07 — Hotfix de sanitización de imágenes

- SixLabors.ImageSharp 3.1.12 se retira después de que los scanners NuGet comenzaron a reportar advisories high/moderate sobre esa versión.
- `ImagenUploadSecurity` migra a SkiaSharp 4.152.1 + native assets Linux, preservando JPG/PNG/WebP, firma/MIME/extensión, 10 MB, 4096 px, 16 MP y re-encode desde píxeles.
- No cambian persistencia, auth/RBAC, tenancy, QuestPDF, Cloudinary ni entornos.
- Los gates de Fase 7/Fase 8 continúan fail-closed ante vulnerabilidades conocidas.

## 2026-10-07 — Fase 8 NuGet y validación async

- FluentValidation 12.1.1 reemplaza la integración ASP.NET deprecada por DI oficial + `FluentValidationActionFilter` asíncrono, preservando ModelState y cancellation.
- Swashbuckle.AspNetCore 10.2.3 mantiene OpenAPI/Bearer y se corrige el contrato `IFormFile` para el generador sin cambiar el binding multipart.
- IdentityModel se alinea en 8.23.0; BCrypt.Net-Next 4.2.0, CloudinaryDotNet 1.29.3 y ClosedXML 0.105.1 quedan modernizados.
- ImageSharp permanece 3.1.12 por la nueva exigencia de licencia de build de la major 4; no se introduce un secreto/licencia ni gasto nuevo.
- Caching y JSON continúan bajo el shared framework .NET 10, sin referencias directas redundantes. Sin cambios de DB, provider, migraciones, main, QA o PROD.

## 2026-10-06 — Reconciliación post-merge Fase 7 DEV

- Fase 7 integrada mediante PR #3552 y certificada sobre el HEAD post-merge `7013a55cd7491c3c79d6808df5db9ba0b8580f40`.
- Runs post-merge: Fase 7 `37540172636` PASS; Fase 6 `37540172761` PASS; DEV CI `37540172730` PASS; aceptación `37540172606` 100/100; Fase 4 `37540172583` PASS; Fase 5 `37540172750` PASS.
- Estado canónico: `net10.0`, C# 14, SDK 10.0.401, runtime/ASP.NET 10.0.12, EF Core/Design/CLI 10.0.12, JwtBearer 10.0.12 y Oracle `MySql.EntityFrameworkCore` 10.0.9.
- Provider productivo único: Oracle. Las 107 migraciones Pomelo permanecen sólo como historia auditable; Oracle no las reproduce.
- El follow-up de cierre corrige N2.3 para `SslMode=Disabled` y reconcilia evidencia/documentación vigente.

## 2026-10-06 — Fase 7 .NET 10 / EF Core 10 / Oracle

- Backend retargeteado a `net10.0` y C# 14 con SDK 10.0.401 y runtime/ASP.NET 10.0.12.
- EF Core/Design/CLI quedan coherentes en 10.0.12; JwtBearer queda en 10.0.12; el provider productivo único es Oracle `MySql.EntityFrameworkCore` 10.0.9.
- Pomelo/MySqlConnector se retiran del runtime productivo. Las 107 migraciones históricas se conservan en un assembly separado de historia y no se reproducen con Oracle.
- La cadena activa de migraciones usa `Solqaryn.Infrastructure.Migrations` + `OracleBaseline`; el bootstrap fresh materializa el contrato físico canónico, valida 136 tablas y exige `has-pending-model-changes=0`.
- Docker usa SDK 10.0.401 y ASP.NET 10.0.12; los workflows operativos de backend quedan alineados a .NET 10. Los probes históricos explícitos de Fase 6 conservan sus versiones antiguas sólo para reproducibilidad histórica.
- Gate Fase 7 valida build, 2388 unitarios, integración Oracle/MySQL, tenancy fail-closed, auditoría de vulnerabilidades NuGet y smoke Docker con `/health` + `/health/ready`.
- Alcance: Fase 7 integrada en `dev`; sin promoción a `main`, QA ni PROD.

## 2026-10-05 — Reconciliación arquitectónica del exact-head vigente

- Los documentos canónicos vuelven a alinearse con el HEAD actual `425f9cab0ed291401c081d7946289875eb11e798`; Fase 6 exact-head `37330696772` terminó `success`, `FASE_6_MYSQL_EF_PROVIDER=PASS`, `P0=0`, `P1=0`, `PHASE7_EXECUTED=false`.
- El runtime/provider productivo sigue net8.0 + EF8/Pomelo 8.0.2; el candidato aislado queda fijado como SDK 10.0.401/runtime 10.0.12 y EF/Design/CLI 10.0.12 + Oracle Connector/NET EF 10.0.9, usando baseline/adopción separado y sin reproducir las 107 migraciones Pomelo.
- No hubo retarget productivo ni inicio de Fase 7. Evidencia: `docs/evidencias/modernizacion/PUNTO_27_DOCUMENTACION_ARQUITECTONICA_2026-10-05.md`.

## 2026-10-05 — Cierre formal de Fase 6 (STOP → PASS)

- Gate exact-head `37268035079` sobre `877af434ee15c8fd3a08f974bf58a62c91c03179`: todos los jobs `success`; `FASE_6_MYSQL_EF_PROVIDER=PASS`, `P0=0`, `P1=0`, `TARGETFRAMEWORK_CHANGE=ALLOWED_AFTER_PHASE6_CLOSE` y `PHASE7_EXECUTED=false`.
- Aceptación integral DEV `37268035136`, Fase 5 `37268035072`, Scope Lock `37268035185` y VAEP admission `37268035138` pasaron en el mismo HEAD.
- Se conserva el runtime net8/EF8/Pomelo hasta que se inicie Fase 7 por decisión separada. El cambio de estado no autoriza ni ejecuta retarget productivo, QA, `main` o PROD.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_30_FASE6_STOP_A_PASS_2026-10-05.md`.

## 2026-10-05 — Punto 27: documentación arquitectónica reconciliada

- `ARCHITECTURE.md`, `PROJECT_CONTEXT.md` y `PROJECT_INDEX.md` identifican el mismo estado: runtime `net8.0`/EF Core 8/Pomelo 8; ruta futura certificada Oracle EF Core 10/net10 aislada; Fase 7 no ejecutada.
- La referencia vigente de Fase 6 es el run `37268913820` sobre el HEAD `2d84babb2863cbaadf0e201b9ff03ed113ecd476`; las referencias antiguas quedan como historia, no como certificación actual.
- Evidencia: `docs/evidencias/modernizacion/PUNTO_27_DOCUMENTACION_ARQUITECTONICA_2026-10-05.md`.

## 2026-10-05 — Reconciliación del cierre de Fase 6/provider

- El gate compuesto exact-head `37264684835`, sobre `d3a408487...`, certificó Fase 6 `PASS`; el workflow confirmó un único provider productivo Pomelo 8.0.2 y la suite MySQL 8.4 pasó 28/28.
- La ruta candidata net10.0 + EF Core 10.0.12 + `MySql.EntityFrameworkCore` 10.0.9 pasó en lanes aisladas. La ruta de migración/adopción Oracle no hace replay de las 107 migraciones Pomelo: parte del baseline SQL canónico y conserva un marcador de adopción; el rollback certificado vuelve a Pomelo sin alterar esquema ni datos.
- El runtime continúa net8.0 + EF Core 8/Pomelo. Fase 7 no se ejecutó; este cierre no cambia `.csproj` productivos ni autoriza despliegues.
- La entrada del 2026-10-04 que reporta `STOP` es una fotografía histórica previa a la resolución de la discrepancia de concurrencia; no representa el resultado vigente.

## 2026-10-04 — Gate arquitectónico MySQL/EF previo a net10

- El provider autoritativo vigente permanece Pomelo 8.0.2 / MySqlConnector 2.3.7 sobre EF Core 8.0.2 y net8.0; su baseline MySQL queda certificado con migraciones, SQL, semántica relacional, integración y aislamiento tenant.
- Oracle Connector/NET no es intercambiable sin migración arquitectónica: el historial Pomelo no reconstruye correctamente una base vacía y las excepciones cambian de MySqlConnector.MySqlException a MySql.Data.MySqlClient.MySqlException, rompiendo retry/traducciones existentes.
- Cambiar sólo TargetFramework a net10 queda prohibido: EF8 reproduce TypeLoadException en LINQ aunque la solución compile.
- La modernización net10 exige una lane EF/provider soportada y probada como unidad; hasta entonces el gate emite STOP y no altera runtime productivo.
- No se modifica QA, main, PROD, Aiven real ni ningún .csproj productivo.

## 2026-10-04 — Tooling frontend Fase 5

- Playwright Test pasa de 1.62.1 a 1.63.0.
- Vitest pasa de 4.1.11 a 5.0.3 sobre el target canónico `@angular/build:unit-test`.
- jsdom pasa de 29.1.1 a 30.0.1 exactamente según el alcance autorizado.
- html5-qrcode se conserva exactamente en 2.3.8; su mantenibilidad futura queda como deuda no bloqueante y no se sustituye en esta fase.
- Se preservan Angular 22.2.1, TypeScript 6.0.3, RxJS 7.8.2, tslib 2.8.1, Zone.js 0.16.3, Node 24.21.0 y npm 11.19.0.
- Alcance exclusivo dev; QA, main y PROD no se modifican.

## 2026-10-03 — Angular 21 → 22.2.1

- Frontend migrado major-a-major mediante `ng update` oficial: Angular Core/CLI 22.2.1.
- Angular Material/CDK migrados mediante schematics oficiales a 22.2.1.
- Matriz fijada exactamente a TypeScript 6.0.3, RxJS 7.8.2, tslib 2.8.1 y Zone.js 0.16.3; Node 24.21.0 y npm 11.19.0 se preservan.
- Se mantienen `@angular/build:application`, `@angular/build:dev-server` y `@angular/build:unit-test` con Vitest 4.1.11.
- No se adopta zoneless: `zone.js` permanece en polyfills y `provideZoneChangeDetection({ eventCoalescing: true })` sigue siendo explícito.
- Los schematics oficiales preservaron semántica existente mediante `ChangeDetectionStrategy.Eager`, `withXhr()` y ajustes de safe-navigation donde Angular 22 lo requirió.
- Run causal de migración: `37146078214` — SUCCESS; antes del push pasaron reinstalación limpia, 58/58 archivos + 217/217 unit tests, lint/contratos, audit productivo high+ y build configuration production sin deploy.
- Alcance exclusivo `dev`; QA, `main`, PROD, datos, secretos e infraestructura productiva no fueron modificados.

## 2026-10-03 — Angular 20 → 21

- Frontend migrado major-a-major mediante `ng update` oficial: Angular Core 21.2.25 / CLI 21.2.24.
- Angular Material/CDK migrados mediante schematics oficiales a 21.2.14.
- TypeScript queda en 5.9.3; Node 24.21.0 y npm 11.19.0 se preservan.
- `@angular/build` 21.2.24 + Vitest 4.1.11 soportan el target unit-test; build y dev-server quedan alineados a `@angular/build:application` / `@angular/build:dev-server` para evitar mezcla de familias de builders.
- La migración automática actualizó plantillas/control-flow y código compatible; no cambia backend, API, datos, RBAC, tenancy ni infraestructura productiva.
- Run causal de publicación: `37141861945` — SUCCESS antes de push.

## 2026-10-01 — Branding de factura tenant-owned y retiro del fallback global

- QuestPDF deja de consultar `AppSettings:LogoPublicUrl` como fallback global.
- La autoridad del logo de factura es `EmpresaConfiguracion.LogoUrl` propagada como `FacturaDto.EmpresaLogoUrl`.
- Si no existe logo válido o la descarga falla, se genera un monograma a partir del nombre de la empresa; se retira el monograma fijo de cliente.
- Esto elimina una dependencia de configuración global incompatible con multiempresa y mantiene `AppSettings__LogoPublicUrl` fuera del contrato Render.
- SMTP conserva su contrato OAuth2 actual; pruebas dirigidas validan que las claves legacy retiradas no son necesarias para configuración desplegada.

## 2026-10-01 — Paridad fail-closed DEV/QA/PROD en Render, GitHub y Aiven

- `RenderEnvironmentContractGuard` valida en startup exactamente 28 claves Render administradas, sin exponer valores, y mantiene separadas las identidades/secretos propios de DEV, QA y PROD.
- `EnvironmentDatabaseGuard` amplía la frontera de datos a los tres entornos y exige endpoint Aiven corporativo, puerto `14402` y `SslMode=Required` además de la pareja base/usuario.
- Se añade `Environment infrastructure parity` para certificar por GitHub Environment la estructura 4 variables + 3 secretos, binding MySQL, mínimo privilegio, denegación cross-env, token Aiven y passphrase de backup.
- QA demostró el contrato Render exacto en runtime; DEV detectó y bloqueó ocho variables legacy antes de reemplazar la instancia sana, dejando la limpieza como deuda de control-plane explícita.
- La topología Vercel queda definida como tres proyectos corporativos con binding por `VERCEL_PROJECT_ID`; QA requiere que su Production Branch canónico sea `qa`.
- No se introducen datos, migraciones ni servicios pagos.

## 2026-10-01 — Vercel runtime binding por identidad de proyecto

- `frontend/server/environment-binding.js` deja de depender de variables manuales como requisito primario y usa `VERCEL_PROJECT_ID` como identidad inmutable del deployment.
- Sólo los project IDs corporativos DEV y PROD están allowlisted; cada uno resuelve un único API upstream, public origin y política SEO.
- Variables explícitas, si existen, se validan como overrides de coherencia; cualquier contradicción, project ID desconocido o intento de cruce falla cerrado.
- Se conserva la prohibición de seleccionar backend por hostname/alias y no se introduce fallback entre entornos.
- Sin datos, migraciones, secretos ni servicios pagos.

## 2026-09-30 — Guard fail-closed Render → MySQL por entorno

- Se incorpora `EnvironmentDatabaseGuard` en el arranque de API cuando `RENDER=true`.
- `Development` sólo admite `solqaryn_dev` con `solqaryn_dev_user`; `Production` sólo `solqaryn_prod` con `solqaryn_prod_user`.
- Base cruzada, usuario cruzado, cadena incompleta o entorno ambiguo/no canónico abortan startup antes de registrar/usar `AppDbContext`.
- El guard se valida con pruebas negativas y deja preparado el mismo código para una futura promoción autorizada a PROD sin modificar infraestructura productiva ahora.
- Sin migraciones, escrituras de datos, cambios en `main`, secretos ni servicios pagos.

# ARCHITECTURE_CHANGELOG — Solqaryn

## 2026-09-30 — Binding Vercel/API fail-closed por proyecto

- Se elimina la selección de backend mediante hostname y el fallback genérico hacia DEV.
- `/api/*` usa un proxy server-side local y `environment-binding.js` exige `SOLQARYN_ENV` + `API_UPSTREAM` coherentes.
- DEV sólo admite Render DEV y PROD sólo Render PROD; alias/custom domain no seleccionan entorno.
- SEO/canonical usa `PUBLIC_ORIGIN` + `SEO_INDEXING_ENABLED`; un entorno desconocido o cruzado falla cerrado.
- Sin cambios en main/PROD, datos, migraciones ni servicios pagos.

## 2026-09-29 — Cache HTTP + ETag + compresión del storefront

- ASP.NET Core habilita Brotli/Gzip para JSON/text sobre HTTPS.
- Toda respuesta backend parte de `private, no-store, max-age=0`; sólo GET públicos allowlisted usan `PublicHttpCacheAttribute`.
- Identidad/tema/WhatsApp/categorías: `max-age=120, s-maxage=300, stale-while-revalidate=600`.
- Bootstrap: `max-age=15, s-maxage=30, stale-while-revalidate=60` por incluir destacados.
- Productos/listados/detalle: `max-age=5, s-maxage=15, must-revalidate`.
- Respuestas públicas cacheables emiten ETag débil SHA-256 y resuelven `If-None-Match` con 304; `Vary: Accept-Encoding` preserva equivalencia con compresión.
- Contexto de carrito, checkout, sesión, administración, documentos y errores permanecen fuera de cache público.
- Vercel marca bundles Angular hashados como immutable por un año y habilita caching de rewrites API sólo para respetar el `Cache-Control` upstream.
- Sin persistencia nueva, migraciones, secretos ni servicios pagos.

## 2026-09-29 — Cache público tenant-aware en dos niveles

- Angular conserva el observable de identidad en vuelo y comparte la lista de categorías entre rutas mediante replay, evitando solicitudes concurrentes duplicadas.
- El backend incorpora `IPublicStoreCache` con `PublicStoreMemoryCache` sobre `IMemoryCache`; las claves incluyen tenant, segmento, generación y hash de parámetros.
- TTL: identidad/tema/categorías 5 min; destacados 30 s; listados 15 s. Detalle, contexto de carrito y checkout permanecen fuera de cache.
- La cache usa lock por key contra stampede y generaciones para invalidación.
- `AppDbContext.SaveChangesAsync` invalida después de escrituras relevantes de producto/variante/imágenes/stock, categorías, identidad/WhatsApp, tema, marca/modelo y descuentos.
- La partición tenant usa `empresa:{id}` cuando la identidad pública se resuelve inequívocamente; ante ambigüedad usa `public-config:{id}` fail-safe.
- Topología vigente: cache in-process por instancia. Un escalado horizontal futuro exige implementación distribuida e invalidación compartida antes de asumir coherencia entre instancias.
- Sin migraciones, persistencia nueva, secretos, PROD, `main` ni servicio pagado.

## 2026-09-29 — Bootstrap único del storefront público

- Se incorpora `GET /tienda/bootstrap` como carga inicial canónica de identidad pública mínima, WhatsApp público resuelto, tema visual, hasta 6 categorías de navegación y hasta 4 destacados ligeros.
- La composición vive en `ITiendaBootstrapService`/`TiendaBootstrapService` y reutiliza autoridades existentes; no crea persistencia ni fuente de verdad paralela.
- El bootstrap resuelve WhatsApp mediante `IWhatsAppPublicoService`/`WhatsAppPublicoService`, preservando las reglas públicas vigentes y sin exponer referencias de secretos.
- Angular comparte el bootstrap entre consumidores concurrentes mediante `shareReplay`; identidad, tema y portada ya no generan el stampede de requests en el camino feliz.
- Los endpoints públicos previos permanecen disponibles para recovery y pantallas específicas.
- Sin migraciones, PROD, `main` ni servicio externo/pagado.

## 2026-09-29 — Separación resumen público vs detalle rico

- `GET /tienda/productos` y `/tienda/productos/destacados` pasan a `TiendaProductoResumenDto` + `ProductoCatalogoResumenReadModel`.
- El resumen conserva identidad, categoría, precio/oferta, disponibilidad, imagen principal y variantes mínimas; elimina galerías de variantes, color/talla y descripción completa del payload de listado.
- `GET /tienda/productos/{slug}` conserva el DTO rico y es la única lectura general que carga la galería completa del producto.
- `POST /tienda/productos/contexto` conserva el contrato rico acotado a IDs persistidos para rehidratación de carrito/cuenta.
- No hay migraciones, nueva persistencia, nueva fuente de verdad ni servicio externo/pagado.

## 2026-09-29 — Read path público ligero para catálogo/storefront

- Se separó la consulta pública de productos del repositorio administrativo con includes completos.
- Nueva vía: `ICatalogoPublicoService` + `IProductoCatalogoPublicoRepository` + proyecciones específicas.
- `GET /tienda/productos` pagina y filtra server-side; detalle carga galerías sólo para un producto.
- `POST /tienda/productos/contexto` rehidrata únicamente los IDs persistidos de carrito/cuenta.
- Inventario/promociones conservan sus autoridades existentes; no hay nueva persistencia ni migración.
- El frontend deja de usar una operación de “descargar catálogo completo” como dependencia transversal.


## 2026-09-28 — Baseline first-party de rendimiento DEV

- Instrumentación transversal DEV para separar tiempo HTTP de cantidad/tiempo MySQL sin registrar SQL, parámetros ni secretos.
- Angular mide TTFB, requests/bytes por pantalla y LCP/INP/CLS únicamente en DEV/local.
- Baseline reproducible de bundles raw/gzip/Brotli sin SaaS de observabilidad ni servicio pagado.
- PROD permanece con el baseline desactivado por defecto.
- Rutas: `backend/src/API/Observability`, `backend/src/API/Middleware/RequestObservabilityMiddleware.cs`, `frontend/src/app/core/performance`, `frontend/scripts/performance-bundle-baseline.mjs`, `docs/PERFORMANCE_BASELINE_DEV.md`.


## 2026-09-24 — Topología Aiven canónica y environments SOLQARYN

- GitHub queda normalizado a dos environments canónicos: `Desarrollo` y `Produccion`.
- Aiven usa el proyecto `solqaryn` y un único servicio MySQL Free `solqaryn-mysql`.
- Desarrollo usa `solqaryn_dev` + `solqaryn_dev_user`; Produccion usa `solqaryn_prod` + `solqaryn_prod_user`.
- `avnadmin` queda reservado para administración y los usuarios de aplicación fueron restringidos a su base respectiva.
- La separación entre DEV y PROD es lógica dentro del mismo servicio físico; host/puerto/recursos se comparten, mientras base, usuario, secretos y GitHub Environment permanecen aislados.
- La prueba Aiven del Environment Desarrollo y el backup cifrado + restore same-artifact en MySQL descartable quedaron validados en GitHub Actions sin exponer secretos.


Registro conciso de cambios que obligan a actualizar `PROJECT_INDEX.md`, `PROJECT_CONTEXT.md` o `ARCHITECTURE.md`. No reconstruye historial anterior.

## Convención

Cada entrada debe indicar fecha, cambio observable, documentos/rutas afectados y verificación. Solo se agrega cuando cambian arquitectura, módulos, integraciones, rutas/API, datos o comandos documentados.

## 2026-08-24 — Guía operativa por dominio

- Cambio: `PROJECT_INDEX.md` amplió el mapa por capas a una matriz navegable por dominio y flujos transversales.
- Cobertura: frontend, API, Application, Domain, Infrastructure, DB/integraciones y migraciones ancla de los dominios principales.
- Alcance: se definieron límites explícitos para evitar reinspecciones globales ante cambios locales.
- Verificación: rutas y archivos citados contrastados con el checkout; guard documental y diff validados; sin cambios de código o configuración.

## 2026-08-24 — Contexto histórico ChatGPT/VAEP

- Cambio: se incorporó `docs/CONTEXTO_CHATGPT_VAEP.md` y se enlazó desde `PROJECT_INDEX.md`.
- Alcance: automatización VAEP, validación causal, cadena compras-recepciones-reservas-facturación, no duplicación y consulta selectiva.
- Límite: referencia histórica/operativa de Solqaryn; las fuentes canónicas y el HEAD actual prevalecen.
- Verificación: enlaces y guard documental local comprobados; sin cambios en código de producción.

## 2026-08-24 — Inicialización del mapa técnico persistente

- Cambio: se consolidó `PROJECT_INDEX.md` como mapa operativo y se agregó un índice de decisión para cambios frecuentes.
- Cobertura: backend .NET por capas, frontend Angular por features, puntos de entrada, API, persistencia, configuración, dependencias, comandos y pruebas.
- Evidencia: inspección estática selectiva de manifiestos, solución/proyectos, `Program.cs`, rutas Angular, controladores, `AppDbContext`, migraciones y directorios de pruebas.
- Verificación: rutas, archivos, scripts y ejecutables de comandos comprobados localmente; no se ejecutó la aplicación ni se modificó código de producción.


## 2026-09-30 — Identidad técnica canónica y storefront tenant-neutral

- Se normalizaron nombres de solución, proyectos, namespaces, build outputs, claves técnicas, tests y scripts a SOLQARYN.
- El frontend público quedó desacoplado de nombres comerciales y pasó a un módulo genérico de storefront con ruta técnica /tienda.
- No hubo migración ni eliminación de datos; los valores históricos persistidos permanecen bajo control de datos/migraciones explícitas.


## 2026-11-29 — QA: consumidores institucionales de galerías V9

Componente y cliente compartidos exclusivos de tres tipos de registro, con identidad fija y permiso por módulo; integra editores y detalle de solo lectura. No cambia arquitectura de capas, migraciones, dependencias, servicios externos ni controles del backend. Gates y despliegue UI pendientes.

## QA — Finanzas: confirmación persistente en el esquema vigente (lote 22)

La API conserva sus rutas y el modelo físico instalado. Para altas manuales y revisiones con encabezado Idempotency-Key, se serializa la operación por empresa mediante bloqueo transaccional de su raíz y se registra la evidencia estricta de creación en RegistrosAuditoria, en la misma transacción del movimiento o revisión. La consulta exige autoridad de empresa, actor y operación, huella de la solicitud y referencia persistida; no se guardan claves en claro. No se reutilizan campos de negocio, no se agrega tabla, migración ni versión. Las entradas de creación financiera con clave deben conservarse; cualquier política futura de retención que las elimine invalidaría esta garantía. Clientes históricos sin clave mantienen el comportamiento anterior; la interfaz vigente conserva únicamente el UUID pendiente por empresa, actor y operación en sessionStorage. La garantía cubre el reintento con la misma clave, no solicitudes independientes con claves distintas. El bloqueo de empresa puede introducir espera breve de otras transacciones. Validación MySQL local y LIVE pendientes; rollback por revert sin cambios físicos.

## 2026-12-26 QA — AUTH-01
- Contactos de recuperación de personal global y cuenta cliente por empresa: respectivamente FK Usuario y FK compuesta Empresa/Cuenta. Desafíos asociados a versión JWT o sesión cliente; cifrado autenticado y comprobante HMAC con claves dedicadas. No se deduce verificación del correo de acceso/perfil. Rutas autogestión propias y fachada exacta, sin entrega externa habilitada. Respaldo exportable excluye las cuatro tablas y eventos de seguridad privados. Migración aditiva, rollback aplicativo compatible o restauración probada.

## QA R2 integración candidata (2026-12-27 HN)
- Cinco adaptadores R2 bajo selección explícita QA Hostinger, entrega visual API mediante capacidad cifrada, plazo y referencia vigente; catálogo, logos, perfiles, comprobantes y galerías conservan ámbitos de propiedad. Variantes WebP acotadas en backend; bucket privado, sin transformación facturable de Cloudflare. Se han copiado y conciliado 10 objetos vigentes; dos referencias sin dueño acreditado excluidas por el propietario, un comprobante retirado históricamente no se copia. Sin instrucciones de borrado de objetos originales. NI ACTIVADA NI CERTIFICADA: CI, proveedor .NET real, reconciliación de última base, casos A/B, visual y corte aún pendientes. Ver [ADR](docs/adr/QA_R2_MEDIA_PRIVADO_CANDIDATO.md).
