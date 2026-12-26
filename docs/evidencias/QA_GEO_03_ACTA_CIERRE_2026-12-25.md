# Acta de verificación GEO-03 — Teléfonos y prefijos internacionales

**Entorno:** QA exclusivo. **Fecha:** 25 de diciembre de 2026 (Honduras). **Candidato de recuperación:** `bf0b052bcae7072c5b28e7c78c957b5ad1716bbc`.

**Resultado: CERTIFICADO técnicamente en QA aislado.** Backend, MySQL, checkout, Caja y los tres recorridos Chromium aprobaron; cierre coordinado final SUCCESS. No acredita despliegue de este esquema sobre la base activa.

## Alcance y contrato

- Dos catálogos globales normalizados, reglas y rangos nacionales, enlazados a fuente y país/prefijo de GEO-01; solo una versión activa por combinación, conservación de historial, formato nacional e internacional E.164 sin inferir país, prefijos compartidos, cero significativo, rechazo de ambigüedad/duplicación y validación de revisión.
- Gestión global por permiso y confirmación; catálogo mínimo de consulta de reglas vigentes, con límites. Compradores, clientes, proveedores, sucursales, perfil y configuración usan selección independiente. La empresa puede consentir publicación de teléfono explícitamente; por defecto es privado. No se anuncia verificación de titularidad derivada del formato.
- Datos históricos sin reglas identificadas permanecen intactos. No se manda ningún mensaje; el enlace WhatsApp requiere número internacional explícito, sin prefijo hondureño agregado automáticamente. Auditoría enmascara valores; teléfono personal del usuario excluido del respaldo empresarial.
- Contrato físico aislado: 169 tablas, 133 consultas de respaldo, nuevas referencias y pares de metadatos, privacidad por defecto y sin alterar la base activa. Se conservan permisos, aislamiento y transacciones de compras/ventas/checkout.

## Controles dirigidos y regresiones

| Control | Resultado |
|---|---|
| Backend Release | 3,093/3,097 unitarias iniciales; 58/58 dirigidas de recuperación, incluidas las cuatro causas y nueva cobertura de superficie anónima exacta. [Inicial](https://github.com/solqaryn/Solqaryn/actions/runs/51899569864/job/160459757652), [recuperación](https://github.com/solqaryn/Solqaryn/actions/runs/51900376171/job/160462363390). |
| MySQL aislado | 3/5 iniciales verdes, 2/2 recuperación, modelo EF sin cambios pendientes, script exacto GEO-02→GEO-03 generado. [Job final](https://github.com/solqaryn/Solqaryn/actions/runs/51900376171/job/160462363343). |
| Operaciones comerciales | 8/9 iniciales; 2/2 checkout real de recuperación, incluyendo el caso independiente y cobro integral. [Job final](https://github.com/solqaryn/Solqaryn/actions/runs/51900376171/job/160462363405). |
| Frontend | 1,547/1,547 unitarias, 175 archivos, auditoría sin vulnerabilidades detectadas, lint/compilación y 6/6 puerta pública aprobados en GitHub; prueba nueva de confirmación 1/1 en GitHub, compilación final 649.22 kB bajo límite 650 kB. [Job](https://github.com/solqaryn/Solqaryn/actions/runs/51900376171/job/160462363326). |
| Chromium | 3/3 recorridos conciliados: 2/2 empresas y 1/1 global, selección, cancelación sin escritura, reintento con una escritura, desactivación y 16 anchos. [Empresas](https://github.com/solqaryn/Solqaryn/actions/runs/51900376171/job/160462363326), [global final](https://github.com/solqaryn/Solqaryn/actions/runs/51901685997/job/160466501173). |
| Caja | 22/22 backend, 6/6 frontend y 1/1 recorrido real Chromium/API/MySQL desechable. [Cierre](https://github.com/solqaryn/Solqaryn/actions/runs/51900375620). |
| Hostinger | Auditoría read-only aprobada: [ejecución](https://github.com/solqaryn/Solqaryn/actions/runs/51900375598). |
| Cierre coordinado | SUCCESS: [cierre dirigido](https://github.com/solqaryn/Solqaryn/actions/runs/51901685997). |

## Recuperación causal

Las primeras pruebas detectaron el retorno vacío en vez de nulo para contacto no publicado, un fixture de WhatsApp sin prefijo internacional explícito, la nueva ruta de referencia omitida en la lista de superficies anónimas revisadas, la guarda de frontend que exigía el texto histórico, una proyección EF no traducible, un marcador de respaldo anterior y la falta del valor predeterminado seguro de EF para teléfono público. Se corrigieron esas causas sin relajar autorización ni alterar datos históricos. Los casos comerciales que fallaron compartían la misma proyección; Caja falló antes de su recorrido por el valor predeterminado del esquema desechable. Se conserva evidencia verde por alcance y SHA. La captura Chromium mostró el selector accesible de país: se ajustó su localizador por rol. El caso avanzó por las selecciones y geometría, pero detectó una reentrada puntual durante el cierre de una confirmación cancelada. Se bloquea el diálogo durante la decisión anterior y se verifica el reintento con una escritura única; sólo se revalida el caso global afectado.

- Artefactos: MySQL 17892748693; backend 17893900123; comercio 17892449924; evidencia de empresas 17893204504; Chromium final 17893892638 (SHA-256 0787e8e1789148d3120d03f7babf73d2f0a7df0e65c9c8831cb741b8ab4d0394). El último ajuste se limita al diálogo global de confirmación y prueba, con equivalencia backend, esquema y empresas acreditada por el plan de recuperación.

## Estado de integración

No se importaron números ni reglas reales por inferencia, ni se enviaron mensajes. No hubo DDL sobre el esquema QA activo, despliegue, DNS, producción, otras ramas ni datos reales. La integración de datos se ensaya en GEO-10 y se despliega con respaldo/restauración y validación en GEO-11. La matriz única se actualiza al cierre acreditado: **19/83 certificados, 64 pendientes.** Siguiente GEO-04: documentos de identidad/fiscales normalizados, privacidad y reglas por país.
