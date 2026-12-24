# SOLQARYN QA — Vitrina visual P2, certificación definitiva

Fecha: 2026-12-23 Honduras. Sólo QA; mejora de círculos e imágenes. No iniciar P3 ni modificar producción.

## Implementación
Marco real circular (radio 50 %, diámetro igual), secundario de la empresa mediante token institucional, interior 68 % centrado con ajuste proporcional `contain` y protección geométrica de cuatro vértices. Marcador de contraste institucional para imagen ausente. Destacado, categorías de portada, listado y foto principal de detalle; se conserva la selección manual de fotos, sin rotación nueva. Sin cambios API/DTO/ERP, DDL, DNS ni permisos.

## Controles causales
- Candidato 2714921719ebb192c5432e7109baee247e93abf9. El primer ensayo público 159047911402 leyó la fotografía anterior antes del cambio; se corrigió únicamente la espera por nueva fotografía exacta en SHA 5526702be69ca1d50343079a5a0b03e937a08857.
- [Revalidación pública 51467852382](https://github.com/solqaryn/Solqaryn/actions/runs/51467852382/job/159049210154) SUCCESS, Scope Lock, lint, auditoría npm sin vulnerabilidades reportadas, 80/80 controles, compilación y paquete aprobado. Chromium: 2 empresas × 3 modalidades × 16 anchos × 3 formas = 288 combinaciones de portada; incluye geometría, muestreo de cuatro esquinas opacas, recarga, ausencia/fallo de imágenes, lista y detalle de categoría, cambio manual; regresión P1, recorridos públicos y directorio aprobados.
- [Regresión histórica](https://github.com/solqaryn/Solqaryn/actions/runs/51467467666/job/159047911948): SUCCESS 37/37; equivalente de aplicación.
- Paquete GitHub artifact 17720345675, SHA-256 00d1aeddaff431e5aa11fd2b698bd755fbf6b9936a4a4178e522451209149f29, 23 archivos. Vercel proyecto único público QA `dpl_3P2ykcqjuJBk3sofZpLC22BjMF5r` READY. Principal `main-5JIS5GF6.js`, SHA-256 48d4db1c79882337ed519849efb8734b101c415f1dbae07bbdd0a1f5087bbce9, UID d6ddc3e1ba3b10ebcf9d6c0b0ce023ac54ff675a coincide; tres alias QA verificados. Autorización expresa del propietario para activar sólo el destino del proyecto QA.
- Capturas aisladas artifact 17720042713 SHA-256 dba88f49074e707ddb7081e1f35f8dd3805e2075898c5e5e62f6d148fae82b94.

## LIVE en QA
[Prueba 51470895334/job 159059487550](https://github.com/solqaryn/Solqaryn/actions/runs/51470895334/job/159059487550) SUCCESS, SHA 82fb8c9240a486e1d8437ae772ba880f718f8d93; sólo añade arnés de prueba. Capturas artifact 17719888241 SHA-256 36e031d3d598e6408074d106c4157dc98146545adfe9c05ea0aab0ce44cc10b5.

| Entrada | Empresa | Secundario | Producto de ensayo | Resultado |
|---|---|---|---|---|
| Dominio propio | A (1) | #075985 | 73 | PASS |
| Subdominio | A (1) | #075985 | 73 | PASS |
| Slug | A (1) | #075985 | 73 | PASS |
| Slug sintético | B (196) | #f4d65e | 93 | PASS |

En cuatro anchos por entrada: destacado con marcadores de esquinas visibles, geometría y ausencia de desborde, lista y detalle de categorías con marco circular secundario. Las publicaciones reales de QA no tienen galerías activas con fotos, por lo que LIVE valida el fallback circular de categorías y las fotos sintéticas reales del destacado; las tres proporciones con imágenes de categoría y cambio manual se acreditan en Chromium aislado de CI. No se declara una carga externa del proveedor de imágenes que no ocurrió.

## Conciliación
Ensayo reversible hash d9b02f137446a40217081a4eb899d9438964d5ebd155538dbd4e86ff9382464b: BRAND_P2_LIVE_CLEANUP_PASS. Se restauró JSON de identidad visual de B exactamente; inventario y conteos originales, productos reasignados restaurados. Consulta independiente: 0 publicaciones activas, 0 registro sintético, 0 destacados activos A/B, 0 imágenes de prueba, 2 cuentas históricas, 263 usuarios, 287 membresías, 130 migraciones. No se efectuaron cobros ni notificaciones. Se preservó el estado de producción.

## Resultado transversal y dictamen definitivo
El barrido anterior [51467467790](https://github.com/solqaryn/Solqaryn/actions/runs/51467467790) identificó dos expectativas obsoletas transversales. El propietario autorizó expresamente corregir ambas sólo en QA. En SHA 53c3d4e0bdd408e0021bce870ad18ad0962966e0 se corrigieron únicamente pruebas y su arnés: se mantuvo el bloqueo de anulación con reserva activa, comprobando liberación autorizada, repetición idempotente, conciliación de stock y rechazo de acceso cruzado. La referencia histórica sin credenciales conserva HTTP 403 sin datos ni recibo, con comprobación exacta de error y acceso visible.
- [Recuperación dirigida 51472614713/job 159065313729](https://github.com/solqaryn/Solqaryn/actions/runs/51472614713/job/159065313729): SUCCESS 17/17, un recorrido de reserva/anulación con MySQL aislado más 16 verificaciones del acceso protegido en Chromium aislado.
- [Barrido integral final 51472615161](https://github.com/solqaryn/Solqaryn/actions/runs/51472615161): SUCCESS en el mismo SHA. Plan 159065394974, disponibilidad/aislamiento/smoke 159065586096, higiene y scope 159065586131, backend 159065586472, frontend 159065586553. Los cuatro grupos de 16 anchos en total: 159065586083, 159065586103, 159065586152 y 159065586130, todos SUCCESS.
- Desde la versión pública desplegada sólo cambiaron pruebas, arnés y documentación; no se requiere nuevo despliegue. Se mantienen los límites de evidencia LIVE de las imágenes de categoría descritos arriba.

**CERTIFICADO Y CERRADO en QA: punto 2 visual, sin pendientes conocidos dentro del alcance acreditado.** No se inicia P3, no se modifica producción, DNS, datos comerciales, API ni infraestructura. El cierre documental no altera los binarios aprobados.
