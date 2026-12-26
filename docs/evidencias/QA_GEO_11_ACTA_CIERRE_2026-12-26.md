# SOLQARYN QA — GEO-11: integración desplegada y validación
**CERTIFICADO TÉCNICAMENTE EN QA**. Orden 27; 27 de 83 puntos certificados (32.53%), 56 pendientes. 26/12/2026 09:20 HN.
## Alcance
Rama QA, Render backend y Vercel administrativo/público. Hostinger MySQL. Producción, Main, Dev, DNS, Aiven y dinero real fuera de alcance. Autorización de mantenimiento QA vigente y aviso de pausa/reactivación.
## Evidencia física y despliegue aprobados
- Candidato ejecutable equivalente a cde9c41f963baaf501a5a1567cbc446422ba3d52; despliegues QA ee71ea4a67fc41d3039135fa1a355204d56f1dac. SQL exacto aprobado en GEO-10 (149 sentencias, nueve migraciones); nuevo respaldo cifrado AES256 y restauración aislada antes de mutar QA. Punto de recuperación privado: respaldo geo11-cde9c41f963b-20261226135454, 389,160 bytes cifrados; restauración comprobada. Históricos 152 tablas, 7,892 filas conservadas. 153→178 tablas, 137→146 registros de historia, 35→111 disparadores. Una aplicación, sin reintento de DDL.
- Cuenta QA con privilegios de tabla mínimos para 25 tablas nuevas; 153 históricas sin cambios, cero privilegios globales/de esquema/de otras bases. Auditorías de solo lectura 51959066376, 51963038129 y 51963927406 SUCCESS.
- Render LIVE dep-dcnsfjd6e07s738vlssg; admin READY dpl_GMmjMNnc6LwUUoecfxSqd8yo5AEp; público READY dpl_ECAmntJTgBMTNFdczUsHSrDeHj21; 26/26 archivos, health QA exacto y readiness conectada. Sin tocar publicación real o DNS.
- Backend Release exacto final 51965157789 job 160667710600: 3,155/3,155 pruebas, 0 advertencias y 0 errores de compilación; auditoría NuGet sin vulnerabilidades conocidas reportadas. Scope y smoke aprobados. MySQL complementario de acceso administrativo, aislamiento, archivado y planes: 3/3, job 160667710515.
## Catálogos y validación real QA aprobados
- Cuatro países: HN, GT, SV, US. Tres monedas ISO 4217 vigentes: HNL L, GTQ Q y USD $, dos decimales. Fuente documentada UNSD M49, ITU E164, Unicode CLDR49 licencia Unicode V3, IANA TZDB2026f; territorios oficiales INE HN/GT. HN America/Tegucigalpa, GT America/Guatemala, SV America/El_Salvador, US 29 zonas IANA; no inferir zona sólo por desplazamiento. No activar fiscalidad, patrones de teléfono ni documentos reales incompletamente acreditados.
- A/B en despliegue exacto: idioma y zona IANA, HNL/GTQ, país+división+localidad, lectura posterior, stale 409 y cruce monetario indebido 400; lectura/escritura extranjera 403, datos comerciales propios vacíos y sin mutaciones. Usuario global sólo autorizado, empresas sin acceso a administración global. Chromium real 7 diálogos globales y 4 por cada empresa ×16=240 comprobaciones. Fachada pública: 2 slugs ×3 rutas ×16=96 comprobaciones, GitHub 51961531509 SUCCESS; carrito/checkout vacío sin transacciones.
- Petición expresa del propietario: USD internacional y disponible como moneda operativa con independencia del país. USD activo, vinculado a SV y US. Empresa sintética HN seleccionó USD mediante referencia SV sin alterar localización Honduras; GTQ de B intacta, cruce de lectura/escritura 403. No cambiaron bases ni saldos de empresas existentes.
- Despublicación por API; revocación de usuarios, membresías, roles, permisos globales, plan temporal y publicación validada con conteos cero. Temporizador de respaldo retirado después de validar. Sin credenciales temporales persistentes locales, historial/auditoría preservados.
## Prueba USD y pendientes explícitos
- Candidato test-only 5625be2208ee1b99d167445a20f21ba6d9ed369c, CI 51963927379 job 160663237171 **APROBADO (1/1)**. Comprueba venta USD por checkout→pedido→reserva→factura→cobro interno parcial y total, reintentos, precisión, historial e aislamiento. Rechazo de HNL en orden USD. No se ejecuta cobro real.
- Regresión histórica de 73 recorridos: 54 aprobados en 51963038510, los 19 restantes de fixtures actualizados dieron 18/19 en 51964746063. El último caso E.164 fue aprobado en 51965157544 job 160667101450 (1/1, QA_GEO11_STOREFRONT_18_REUSED_1_RECOVERED=PASS); evidencia exacta de los 18 anteriores comprobada. 73/73 conciliados y sin cambios en runtime. Coordinador adicional 51965157789 SUCCESS.
- No equivale a liquidar una factura HNL o GTQ mediante USD o viceversa. Incorporación obligatoria en AUD-06 (conversión interna, tasa versionada, autorización, precisión, contabilidad/reversión/conciliación e idempotencia) y FUT-01 (proveedor sandbox, soporte USD comprobado, capacidades por método, importe y moneda fijados, confirmación autenticada, conciliación, reembolso, sin dinero real). No modificar históricos ni fabricar tasas.
- Próximo punto AUTH-01 es el siguiente punto elegible, con alcance de contactos de recuperación verificados; preparado aparte, sin integración ni ejecución prematura.

## Trazabilidad
- [Candidato desplegado](https://github.com/solqaryn/Solqaryn/tree/ee71ea4a67fc41d3039135fa1a355204d56f1dac).
- [Fuentes verificadas y manifiesto SHA256](QA_GEO_11_FUENTES_VERIFICADAS_2026-12-26.json).
- [Ensayo USD](https://github.com/solqaryn/Solqaryn/actions/runs/51963927379).
- [Verificación pública A/B](https://github.com/solqaryn/Solqaryn/actions/runs/51961531509).
- [18 pruebas históricas](https://github.com/solqaryn/Solqaryn/actions/runs/51964746063).
- [Última prueba E.164](https://github.com/solqaryn/Solqaryn/actions/runs/51965157544).
- [Coordinador exacto adicional](https://github.com/solqaryn/Solqaryn/actions/runs/51965157789).

- Coordinador exacto 51965157789: frontend 73/73 tienda + 99/99 institucionales + 4/4 comprobaciones adicionales; MySQL 3/3; backend 3155/3155, higiene y smoke aprobados.
