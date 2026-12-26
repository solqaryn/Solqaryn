# Acta GEO-08 — localización regional y calendario civil

**Certificación técnica QA aislada, 26/12/2026, 02:41 HN.** Candidato final `bf80a436ab18479c0bef051b3e75829f13ee2395`. Matriz única: 24 de 83 puntos certificados; 59 pendientes. La aplicación del conjunto internacionalizado sobre QA activa se conserva para GEO-10/GEO-11.

## Alcance y resultado
- País, idioma regional y zona IANA seleccionados explícitamente de referencias existentes. Cuatro propietarios normalizados: configuración global, configuración empresarial, usuario global y membresía propia. Validaciones físicas y de aplicación, sin inferir región por moneda, teléfono ni dirección.
- Presentación separada para plataforma, empresa, tienda y preferencia individual. Sólo la zona institucional gobierna el calendario comercial; la preferencia de usuario no altera cierres, permisos, monedas ni hechos históricos. Se usan límites civiles UTC semiabiertos, incluyendo cambios de horario DST.
- Formatos de moneda, fecha y números, PDF de factura, reportes, formulario, exportación e importación. Códigos e importes históricos conservados; intercambio decimal invariante que rechaza separadores ambiguos; campos de instantes técnicos explícitos UTC. La interfaz institucional conserva textos en español.
- Migración aditiva `20261226080500_QaLocalizacionRegional`: tres referencias en cuatro tablas existentes, claves compuestas, índices, CHECK y ocho disparadores. Reversión bloqueada si hay referencias pobladas. Respaldo privado: 174 tablas vigiladas, 133 consultas; preferencias personales no se exportan a otra empresa.

## Evidencia conciliada
| Control | Resultado |
|---|---|
| Backend y seguridad | [Inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51921849591): 3,153 de 3,154 unitarias aprobadas; un caso detectó lectura repetida del bootstrap. [Recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51922948453): 19/19 casos públicos, 0 advertencias y errores; lectura única de configuración y prueba A/B ampliada. Evidencia verde no afectada conservada. |
| MySQL y EF | 10/10 integración aislada. Preferencias propias por empresa y plataforma, rechazo de revisión, combinación inválida, fecha DST, modelo EF sin diferencias y script de migración exacto. |
| Comercial y costeo | 16/16 pruebas comerciales y 6/6 costeo/recepción, aisladas. Sin cambios de cálculo a partir de preferencias. |
| Interfaz | 1,562/1,562 en 180 archivos; auditorías 0 vulnerabilidades reportadas; paquete inicial 647.86 kB, fachada pública 7/7, Chromium 3/3 en 16 anchos. |
| Cierre y Hostinger | [Coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/51922948453) SUCCESS. [Hostinger](https://github.com/solqaryn/Solqaryn/actions/runs/51922948070), intento 2 SUCCESS: MySQL 8.4.13, 153 tablas activas, 137 migraciones, 35 triggers, TLS requerido, escrituras 0. |

## Disposición y recuperación
El primer intento de auditoría Hostinger de la recuperación sufrió una interrupción SSH; repetir sólo esa lectura resolvió el tránsito. La recuperación del bootstrap conserva las pruebas verdes del candidato inicial mediante control de alcance y evidencia exacta. No se ejecutaron DDL ni despliegues en QA activa. Producción, DNS, Main y Dev permanecen intactos. No hubo compras. Reversión por revert controlado; respaldo/restauración y aplicación activa en GEO-10/GEO-11.
