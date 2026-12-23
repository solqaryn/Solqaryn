# QA — Punto 7: certificación integral multitenant, 23 de diciembre de 2026

**APROBADO EN QA**. P1–P6 conciliados previamente en `62f05e4cbae6b120e60fa25b341c68179a1e504d` y [barrido 51447529434](https://github.com/solqaryn/Solqaryn/actions/runs/51447529434) (171/171 Chromium y 2980/2980 backend). P7 añade exclusivamente pruebas de certificación; no altera aplicación, base estructural, DNS ni producción.

## Matriz real, 2 empresas
- A (empresa de ejemplo autorizada, empresa 1): dominio propio dominio propio verificado (A), subdominio subdominio empresarial de QA (A) y slug slug empresarial bajo solqarynqa.cloud (A); B (sintética 196): slug solqarynqa.cloud/qa-p7-aislamiento. Dominio pendiente de B y subdominio deshabilitado: 404 del resolvedor real; dirección desconocida: 404. Sin compra/alta de otro dominio.
- API y páginas LIVE: 4/4 portadas, producto y categoría profundos, catálogo, carrito, checkout y cuenta. Identidad, moneda, precio, imagen y existencias cotejados con ERP; alias idéntico en A/B, distinto producto y ámbito. Repetición exacta y no-store/noindex. Rechazo de producto/ámbito ajeno y de sesión cruzada.
- Dos borradores reales, 1 por empresa; conciliados en ERP, mismo ID y total en reintentos de las rutas de A; historia y recibo propios, ajenos 401/404. Sin cobro, notificación ni movimiento de inventario.
- Un empleado temporal con membresías A/B: 4/4 accesos API con su rol de origen, canje único, sin administrador, permiso Dashboard:Ver solo A; contexto ajeno y plataforma 403; revocación A 401/403 y B conservado. Clientes: 4/4, correo común entre empresas con claves distintas, contraseña ajena 401, historial sin pedidos ajenos.
- A despublicada: 404 en portada, producto y resolvedor de las tres direcciones, con B aún disponible.

## Chromium LIVE (evidencia acumulada, no se ocultan las dos interrupciones)
- [51455421440 / 159007137034](https://github.com/solqaryn/Solqaryn/actions/runs/51455421440/job/159007137034): dominio A y subdominio A **PASS**; espera de 35 s posterior impidió completar slug.
- [51456076964 / 159009341047](https://github.com/solqaryn/Solqaryn/actions/runs/51456076964/job/159009341047): slug A y slug B **PASS** (portada, producto, categoría, recargas); espera posterior del botón de carrito.
- [51456596382 / 159011078906](https://github.com/solqaryn/Solqaryn/actions/runs/51456596382/job/159011078906): **SUCCESS**, 22:49:31 UTC. Carrito A/B/A y vaciado aislado, sesión de clientes A/B/A y cierre separado, 4 accesos del mismo personal: 3 a dashboard A y 1 a perfil B. `P7_CHROMIUM_E2E_PASS`. Se repitieron solamente controles visuales pendientes, con instrumentación y manejo de respuestas transitorias; no se alteraron controles de seguridad ni se suprimieron aserciones de los controles revalidados.

## Conciliación final
Primer intento API: timeout del servicio; `P7_LIVE_CLEANUP_PASS`. Segundo ensayo, Render listo y MySQL conectado: `P7_PENDING_DOMAIN_DISABLED_SUBDOMAIN_UNKNOWN_PASS`, 4 ERP/identidad, `P7_LIVE_SAME_ALIAS_FOREIGN_SCOPE_CART_PASS`, `P7_LIVE_TWO_ERP_DRAFTS_OWN_HISTORY_NO_CROSS_PASS`, 4 personal, 4 cliente, `P7_LIVE_UNPUBLISHED_FAIL_CLOSED_PASS`. Tras Chromium, `P7_LIVE_CLEANUP_PASS`, proceso terminado. Se retiraron solo datos temporales y se restituyeron los campos originales; conciliación exacta de tablas afectadas e inventario. Consulta independiente: 0 publicaciones, 0 sintéticas, 263 usuarios, 287 membresías, 2 cuentas históricas, 130 migraciones. Se verificó ausencia de la credencial sintética en GitHub QA y VPS; la clave de auditoría permanece intacta.

Render QA dep-dcm3pn2vcj2c73c111ng; Vercel QA público dpl_4s8uuEXLvRd1wLBsKHa4Qo5RjNcq y administrativo dpl_DLtXWG9RRhEPdhtwN4AYzeaxfTTJ. SHA del ensayo API 02318acb16637a8d5ba1aed6ee84f357c7bed653c1a01430f8715fda1d9c20ae. Comparación P1–6 a P7 `49910da4bd2c5b51c35d18df68cfb611efc98ba7`: solo workflow y script de prueba, sin cambio de aplicativo. Las corridas integrales automáticas adicionales no sustituyen la evidencia causal del barrido aprobado anterior.

Dictamen P1–P7: certificado en QA dentro del alcance y sin datos/credenciales de ensayo pendientes conocidos. No representa aprobación de producción ni garantía absoluta de ausencia de defectos. No se contrató segundo dominio para B, por tanto sus rechazos previos a verificación sí se prueban; no se afirma que B tenga dos direcciones externas activas.

Nota de alcance: el acta Word entregada al propietario conserva las direcciones concretas de prueba; el registro versionado identifica las empresas por ID y modalidad, conforme al control institucional.
