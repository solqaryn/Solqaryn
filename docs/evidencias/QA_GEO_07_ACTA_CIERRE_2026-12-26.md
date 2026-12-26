# Acta GEO-07 — direcciones y logística normalizadas

**Certificación técnica QA aislada, 26/12/2026, 01:58 HN.** Candidato final `40492caf444ef9fbba353760f4675469e0122236`. Matriz única: punto 23 de 83; 60 pendientes. La aplicación del conjunto internacionalizado sobre QA activa se conserva para GEO-10/GEO-11.

## Alcance y resultado
- Selección territorial explícita en seis propietarios: empresa, configuración global, cliente, proveedor, sucursal y dirección de cuenta pública. País, división y localidad compatibles; zona y postal opcionales; texto histórico conservado. No se infiere del teléfono, moneda o dominio.
- Catálogo mínimo paginado, acceso separado por plataforma, empresa y tienda publicada resuelta; cuatro consultas GET públicas de referencias, sin domicilio privado ni autoridad administrativa. Guardias de escritura por propietario, permisos existentes y transacciones.
- Tarifa por país y jerarquía, zona/modalidad y prioridad; cero válido, fallback general explícito; legado no coincide con otro país por nombres. Checkout usa importe y moneda autorizados, destino resuelto, snapshot y huella de reintento histórica. Comprobado hasta factura, cobro y cuenta de cliente aislada.
- Migración aditiva `20261226073000_QaDireccionesLogistica`: siete tablas existentes, clave territorial compuesta, FKs, CHECK e índices, 14 disparadores; rollback bloqueado con referencias. Respaldo privado: 174 tablas vigiladas y 133 consultas, sin configuración global de empresa ajena.

## Evidencia conciliada
| Control | Resultado |
|---|---|
| Backend y seguridad | [Inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51916704688): 3,137 de 3,138; único fallo de allowlist de nueva consulta. [Recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51917993501): 19/19 autorización, 0 advertencias y errores, sin modificar código ejecutable; evidencia anterior retenida. |
| MySQL/EF | 9/9 integración, esquema EF sin diferencias y script exacto. Costeo 6/6; comercio 15/15. |
| Interfaz | 1,559/1,559, 179 archivos de prueba; auditoría 0 vulnerabilidades reportadas; paquete inicial 649.22 kB; Chromium 3/3 a 16 anchos; fachada pública 7/7. |
| Checkout real | [Prueba adicional](https://github.com/solqaryn/Solqaryn/actions/runs/51918348546): 1/1, job 160519627261, destino normalizado, snapshot, factura y cobros, cuenta propia y aislamiento A/B. Cierre coordinado SUCCESS. |
| Hostinger | [Auditoría](https://github.com/solqaryn/Solqaryn/actions/runs/51918348367): reintento sólo lectura SUCCESS; MySQL 8.4.13, 153 tablas activas, 137 migraciones y 35 triggers, TLS requerido, escrituras 0. |
## Disposición y recuperación
La primera auditoría de la última revisión falló por conectividad SSH; el reintento exacto aprobó. Un flujo histórico activado automáticamente quedó bloqueado por sus controles previos de alcance/despliegue; no se usó como evidencia ni se desactivaron protecciones. El cierre coordinado acredita los controles causales del candidato aislado. No se ejecutaron DDL ni despliegues en QA activa. Producción, DNS, Main y Dev permanecen intactos. No hubo compras. Reversión del candidato por revert controlado; respaldo/restauración y aplicación activa en GEO-10/GEO-11.
