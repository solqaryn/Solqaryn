# SOLQARYN QA — Equivalencia desplegada de Métodos de pago

**Fecha:** 2026-12-07 (Honduras). **Ámbito exclusivo:** `solqaryn/Solqaryn`, `qa`, `QA_MANUAL_OWNER`, `PROJECT_SCOPE_LOCK=STRICT`.

## Cierre real QA LIVE — 2026-12-07, certificado

[Run 47860855262](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262), SHA `7b164d4c3354da98b66f216d70df3246adbb3bf5`: **plan SUCCESS, live SUCCESS, required-closure SUCCESS**. Se confirmaron login HTTP 200, tenant verificado, GET HTTP 200 de cinco métodos reales, coincidencia exacta de códigos y nombres, 16 anchos, control de errores 503 y reintento, guard anónimo, identidad de ambas capas estable y `business_writes=0`. Informe mínimo [16079445376](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262/artifacts/16079445376), SHA-256 GitHub `489469a0543a3a0490d802af931f235137210184d89a61d333bdbedea6ad81be`. El resultado no permite nuevas escrituras en datos LIVE: las operaciones de CRUD y RBAC se acreditaron previamente en MySQL descartable [47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468).

**DICTAMEN:** `/metodos-pago` CERTIFICADA INTEGRALMENTE en su ruta administrativa. Junto con las cuatro rutas de catálogo de producto: **5/150**. Acta definitiva: [QA_UI_01_CERTIFICACION_INTEGRAL_CINCO_RUTAS_2026-12-07.md](QA_UI_01_CERTIFICACION_INTEGRAL_CINCO_RUTAS_2026-12-07.md). Las etapas y pendientes narrados debajo registran el historial anterior al cierre, sin alterar esta certificación.

## Estado de certificación previo
Las operaciones de Métodos de pago y RBAC granular, con siete perfiles, quedaron **CERTIFICADAS en MySQL/API/Chromium descartables** por [QA 47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468), SHA `814f844444f9a7fc50cbf71fda4b8970851685b3`, tres trabajos plan/navegador/required-closure SUCCESS. Este certificado de alcance local conserva [Productos](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787) y [las operaciones UI](https://github.com/solqaryn/Solqaryn/actions/runs/47849039321) aprobadas, sin repetirlos.

Las cuatro rutas administrativas `/colores`, `/tallas`, `/marcas` y `/modelos` quedan certificadas integralmente en su ámbito a través del [acta de catálogos](QA_UI_01_CERTIFICACION_INTEGRAL_CATALOGOS_2026-12-07.md) y la matriz oficial. Estado acumulado antes de validar esta ruta desplegada: **4/150**.

## 2026-12-07 — Recuperación del YAML antes de cualquier sesión LIVE

El run [47853132438](https://github.com/solqaryn/Solqaryn/actions/runs/47853132438), SHA `d307811b`, terminó FAILURE **sin trabajos iniciados**; el nombre de un paso tenía un carácter de dos puntos sin comillas. Se corrige exactamente ese texto y se exige por GitHub API que el run previo terminó en fallo con cero jobs. Los certificados de `/colores`, `/tallas`, `/marcas` y `/modelos` siguen vigentes: 4/150. `/metodos-pago` sólo recibe certificado integral cuando el workflow de QA LIVE haya ejecutado su lectura autenticada y cierre obligatorio en verde. No se han repetido pruebas ni realizado escrituras empresariales.

## 2026-12-07 — Fallo causal de login y recuperación del control final

[Run 47853352545](https://github.com/solqaryn/Solqaryn/actions/runs/47853352545), SHA `502dcc2d`: `plan` SUCCESS, `live` FAILURE, `required-closure` FAILURE. El navegador alcanzó el inicio de sesión, pero el arnés agotó 30 segundos esperando `#empresa-id`; los E2E locales ya aprobados no se repitieron. El fallo demuestra que el selector **no fue visto**, no que el backend denegó o admitió el usuario. El frontend de QA contiene dos vías legítimas: selección explícita si la sesión todavía no tiene contexto, o navegación autorizada automática si existe empresa solicitada y ha sido confirmada contra el backend.

El control corregido exige respuesta real del POST `/api/auth/login`, código HTTP 200, `success=true` y token presente sin registrarlo; entonces espera el selector o el inicio de navegación autorizado. Si aparece selector, confirma la empresa configurada y vuelve a exigir salida del login, navegación principal y preferencia de tenant consistente. Los 401/403 no se convierten en PASS, y el script de pruebas sólo realiza GETs empresariales permitidos. Sin resultado verde no se cambia el estado de `/metodos-pago`.

## 2026-12-07 — Diagnóstico de la respuesta de API

El intento [47859526914](https://github.com/solqaryn/Solqaryn/actions/runs/47859526914) acreditó de nuevo su plan de Scope Lock y procedencia, pero falló en navegador tras un `page.waitForResponse` de 30 segundos, sin indicar el endpoint que esperaba. Se incorporan trazas no sensibles que distinguen el envío/recepción del login, selección de empresa autorizada y carga de catálogo. El criterio es **fail-closed**: no se acredita la quinta ruta por una respuesta ausente, por un login inválido ni por una llamada no autorizada. Los certificados de cuatro catálogos y todos los E2E locales permanecen intactos y no se repiten.

## 2026-12-07 — Resultado autenticado y corrección de identidad de filas

[Run 47860246515](https://github.com/solqaryn/Solqaryn/actions/runs/47860246515) confirmó realmente las siguientes etapas: denegación de anónimo, verificación del par SHA frontend/backend QA, login HTTP 200, selección/validación del tenant 1 configurado, navegación autenticada y GET de Métodos de pago HTTP 200 con datos poblados. Falló únicamente la aserción del arnés que buscaba el código `Efectivo` como substring de toda una fila, donde legítimamente aparece en dos filas, incluido un campo de nombre. La corrección compara de forma exacta los códigos y nombres de sus respectivas columnas con la respuesta API, sin relajar cardinalidad, autenticación o acceso a empresa. No se reejecutan pruebas locales certificadas ni se escribe negocio en QA. El control desplegado sólo se considera aprobado al terminar también responsive, filtro y recuperación HTTP 503.

## Control final pendiente: ejecución LIVE read-only

La nueva ejecución `QA - Equivalencia desplegada de MetodosPago` está autorizada **únicamente** sobre `solqarynqa-nu.vercel.app` y `solqaryn.onrender.com`, recursos de QA ya documentados en el repositorio y conectados al proyecto personal SOLQARYN. Se autentica exclusivamente con las referencias existentes `SOLQARYN_QA_LIVE_TEST_USERNAME`, `SOLQARYN_QA_LIVE_TEST_PASSWORD`, `SOLQARYN_QA_LIVE_TEST_TENANT_ID` configuradas en el Environment `QA`, sin mostrar ni copiar los secretos. No crea IAM, roles ni cuentas.

El control comprueba, en la misma sesión, identidad de frontend y backend con encabezados QA y equivalencia **exacta de árboles de entrada de build con HEAD**, acceso anónimo rechazado antes de consultar negocio, login normal y empresa seleccionada con permiso efectivo, GET autenticado de Métodos de pago, cantidad/identidad de filas contra la API cuando existan, filtros y vacío real, geometría de 16 resoluciones, fallo simulado HTTP 503 sin alcanzar el backend, estado de error accesible y recuperación con GET verdadero, y estabilidad de las dos capas antes y después. Si faltan registros LIVE, se declara explícitamente el total real cero; la cobertura de filas pobladas persiste en la prueba MySQL descartable previa y **no se infiere población LIVE**.

Se interceptan y abortan todas las escrituras de negocio (POST/PUT/PATCH/DELETE), excepto autenticación/renovación de la propia sesión, y la ejecución falla ante cualquier intento de mutación. El informe JSON sólo contiene los SHAs, el total de registros, 16 viewports y marcadores de resultado, sin contraseñas, tokens, registros comerciales ni identificadores de empresa. El cierre requiere `plan=success`, `live=success`, `authenticated=pass`, `businessWrites=0` y **cero controles omitidos**.

**NO CERTIFICAR anticipadamente `/metodos-pago` ni modificar la matriz a 5/150 hasta obtener SUCCESS y evidencia de este recorrido.** La publicación de este plan/read-only no despliega ni migra backend, no modifica datos LIVE, no repite la CI general ni los cinco E2E del lote anterior. Rollback: revert documental y del arnés. MAPA_ARQUITECTURA: SIN_CAMBIO.
