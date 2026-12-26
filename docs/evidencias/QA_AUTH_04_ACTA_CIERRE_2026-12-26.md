# SOLQARYN QA — Acta de cierre técnico AUTH-04

**Fecha:** 26/12/2026, Honduras. **Orden 31:** transporte seguro de recuperación por correo. **Certificado técnicamente en QA: 31/83 (37.35%), 52 pendientes.** No se ha desplegado AUTH-04 ni activado su trabajador en la base activa; la integración, migraciones y despliegue compatibles corresponden a AUTH-10. Producción, MAIN, DEV y DNS intactos; no compras.

## Candidato y contrato

- Candidato exacto `1961f3b6f9514a3eee70825ef65e9b8796077469`, árbol `69484174d71097e4a21bc1e7464bf2add97101cc`, recuperación compilación `b82000b9ee85bdd54ecc9c530c0f1515310b3439`. [ADR de canal](../adr/QA_AUTH_04_TRANSPORTE_CORREO.md). Control runtime independiente `56e8f3788305907ff9fc926307a08120c8b19981` cambia únicamente workflow; ejecutables, esquema y protección equivalentes.
- Proceso privado, Hostinger QA, sin listener HTTP ni credenciales comerciales. Cuenta MySQL dedicada de mínimo privilegio con TLS VerifyFull, sin acceso a hash de contraseña, DDL/ERP/edición de identidad o sesión. Descubrimiento mínimo, lock compartido propietario/política, exclusivo outbox; lease/revisión exactos y revalidación de ruta, consentimiento, contacto, canal y credencial inmediatamente antes de enviar. Fallo/cancelación terminal elimina pruebas cifradas del outbox; no repetir envío incierto.
- Proveedor explícito Graph HTTPS delegado o SMTP TLS acreditado; no fallback comercial. Endpoint fijo sin redirecciones, permisos exclusivos Mail.Send y SMTP.Send, token fuera del código y logs, contenido mínimo, identificador opaco; no acceso de lectura al buzón. 202 no equivale a recepción; 4xx explícito es rechazo terminal; corte/5xx tras POST incierto terminal sin repetición. Antes de transmitir, sólo fallos ciertos transitorios son reintentables.
- Enlace HTTPS en modalidad de origen registrada, separado del dominio principal, sin tracking; fragmento se limpiará antes de telemetría al integrar AUTH-07/10. Canal y worker deshabilitados hasta acreditar configuración, esquema y autoridad de AUTH-10.

## Prueba real controlada

El VPS conectó por TLS SMTP/587; Outlook rechazó la autenticación del nuevo buzón dedicado con 535 5.7.139. Se autorizó Microsoft Graph únicamente para envío y se comprobó un POST HTTPS /me/sendMail, aceptación 202 y recepción real en ese mismo buzón dedicado. Javier confirmó recepción a las 14:19 HN. No se expusieron datos de clientes, contraseña, token ni enlaces. Sin compras, sin acceso de lectura y sin tocar correo comercial. Esta evidencia acredita transporte controlado; no acredita entrega a proveedor distinto ni clic/consumo de enlace auténtico.

## Pruebas reproducibles y alcance

| Control | Ejecución | Resultado |
|---|---|---|
| Compilación inicial | [51998995403](https://github.com/solqaryn/Solqaryn/actions/runs/51998995403) | Fallo de auxiliares S/C del fixture y nulabilidad MIME; recuperación exclusivamente de prueba [51999413531](https://github.com/solqaryn/Solqaryn/actions/runs/51999413531), 34/34, EF y compose aprobados. |
| Dirigidas final (Graph, SMTP, lease, seguridad, MySQL) | [52003794169](https://github.com/solqaryn/Solqaryn/actions/runs/52003794169), job 160789965152 | 50/50, 0 omitidas, Release sin errores; EF sin cambios pendientes; QA_AUTH04_BACKEND_MYSQL y COMPOSE_STATIC PASS. |
| Geometría tienda | [52003794169](https://github.com/solqaryn/Solqaryn/actions/runs/52003794169), job 160789964800 | 1/1, 16 anchos. Se corrigió medición no simultánea de marco/hijos en el fixture de prueba; mismos límites/aserciones, frontend ejecutable intacto. |
| Backend general | [52003794307](https://github.com/solqaryn/Solqaryn/actions/runs/52003794307), job 160790128975 | 3,232/3,232, cero fallos/omitidas; auditoría NuGet 0 vulnerabilidades reportadas (artifact 17933469248). |
| Frontend general | job 160790128983 | 73 + 99 + 4 = 176/176 Chromium; 649.05 kB inicial, auditoría npm aprobada, artifacts 17933624063 y 17934680759. |
| MySQL administrativo y alcance | jobs 160790128959 y 160790128411 | 3/3 y scope/higiene aprobados. |
| Hostinger sólo lectura | [52003793973](https://github.com/solqaryn/Solqaryn/actions/runs/52003793973), job 160789964694 | PASS; MySQL 8.4.13, 178 tablas / 146 migraciones / 111 disparadores, TLS obligatorio, sin escritura en base activa. |

## Único barrido canónico, 612/612

Ejecución automática [52003794307](https://github.com/solqaryn/Solqaryn/actions/runs/52003794307), sin barridos duplicados; cuatro grupos sobre MySQL y API desechables, 16 resoluciones:

| Anchos (px) | Job | Resultado | Artifact |
|---|---|---|---|
| 320, 360, 375, 390 | 160795149881 | 153/153 SUCCESS | 17935492090 |
| 412, 414, 430, 480 | 160795149912 | 153/153 SUCCESS | 17936420765 |
| 768, 1024, 1280, 1440 | 160795149889 | 153/153 SUCCESS | 17934592677 |
| 1920, 2048, 2400, 2560 | 160795149915 | 153/153 SUCCESS | 17934683714 |

Total 612/612, cero fallos. El último grupo finalizó 21:13:30 UTC. Ninguno de los grupos aprobados se relanzó.

## Conciliación del cierre coordinado y entorno

El coordinador final aparece FAILURE debido al guard vigente de runtime (smoke 160790129144) y su dependencia de cierre (160808350431, SMOKE_RESULT failure). Este guard compara Program.cs del candidato con el GEO-11 activo, y detectó correctamente la diferencia acumulada: **no se modificó ni desactivó**. Se conservan todas las pruebas aplicables aprobadas, incluido el barrido automático.
- [Control independiente 52005955852](https://github.com/solqaryn/Solqaryn/actions/runs/52005955852), job 160796869677 SUCCESS: guardas protegidas intactas, hash de cinco líneas nuevas de entrada al trabajador exacto; API directa y proxy devuelven GEO-11 `ee71ea4a67fc41d3039135fa1a355204d56f1dac`, entorno QA, readiness conectado. QA_AUTH04_PREVIOUS_RUNTIME_BINDING=PASS y CANDIDATE_RUNTIME_BINDING_PENDING_AUTH10=YES. También confirmó que no se repitió el barrido ya iniciado.
- Queda preservado el runtime autorizado anterior. La prueba de ejecución y recepción del transporte no activa el worker ni acredita despliegue del candidato. AUTH-10 exige respaldo fresco/restauración aislada, verificación de esquema y permisos y despliegue integrado. Probar recuperación real con enlace recibido, ruta de origen, fragmento limpio antes de telemetría, consumo de un uso y separación de empresa; si existe buzón sintético autorizado de otro proveedor, confirmar entrega externa. No guardar enlaces, OTP ni tokens en documentación.

**Siguiente: AUTH-05**, canal WhatsApp Business oficial, OTP/consentimiento, destino verificado, canal aislado y sandbox gratuito acreditado; no compra ni envío no autorizado.
