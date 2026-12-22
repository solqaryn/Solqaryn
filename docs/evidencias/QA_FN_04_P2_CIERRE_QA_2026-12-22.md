# QA-FN-04 P2 — cierre de reglas contables en QA (22/12/2026)

**Dictamen: P2 certificado en el alcance indicado.** No cierra QA-FN-04 completo. [Contrato y alcance](QA_FN_04_REGLAS_CONTABLES_2026-12-21.md).

- Código de aplicación: `d6bbe554b27582f018a4329d5c17d0571c7dfa52`. Backend desplegado y verificado en QA: `70ff65fe06114ae3d34f63048c4a9638b23eb4e9`. La diferencia entre ambos es el workflow de auditoría dirigida, no código de aplicación. El proxy de Vercel QA sirvió ese backend; el frontend no se recompiló.
- [MySQL aislado](https://github.com/solqaryn/Solqaryn/actions/runs/50968416819/job/157347581531): casos funcionales P2 aprobados. [Corrida coordinada](https://github.com/solqaryn/Solqaryn/actions/runs/50968416970): backend, frontend y cuatro barridos aprobados; el control histórico de conexión quedó rojo porque consultaba Aiven. Se conserva ese resultado, sin relanzar controles aprobados.
- [Control dirigido en Hostinger](https://github.com/solqaryn/Solqaryn/actions/runs/50978861873/job/157381833013): conexión cifrada de Render y compatibilidad aprobadas. La auditoría Oracle integral se ejecutó por separado contra Hostinger QA en solo lectura, conservando las aserciones del verificador original y la referencia descartable por separado. Aprobó con 127 migraciones registradas, el esquema base preservado y cero escrituras de auditoría. Esto no cambia la configuración histórica de los workflows de Aiven.

## Resultado funcional en QA desplegado

Dos empresas sintéticas, sin usar datos de empresas reales. Tres asientos explícitos únicos, conciliados por API y por suma de sus partidas en MySQL:

| Origen sintético | Debe (HNL) | Haber (HNL) |
| --- | ---: | ---: |
| Compra directa confirmada | 1,000.00 | 1,000.00 |
| Venta con factura vigente | 320.00 | 320.00 |
| Costo de esa venta | 200.00 | 200.00 |
| **Total** | **1,520.00** | **1,520.00** |

- La API rechazó altas sin período y en período cerrado (409); reintentó el asiento idéntico tras el cierre y devolvió el mismo ID (200), sin duplicarlo.
- Rechazó importes distintos al origen persistido (409); los reintentos idénticos de venta y costo devolvieron sus IDs. Comprobó el saldo de la factura sin cobro y concilió Diario, Mayor y Balance de comprobación.
- El usuario con permiso de lectura no pudo contabilizar (403), la cuenta sin membresía no accedió a la otra empresa (403), y la empresa B no pudo leer ni contabilizar orígenes de A (404).
- Lectura de cierre: cero membresías, roles o usuarios temporales activos. Se preservó el expediente sintético como evidencia; sin migraciones, cambios en el histórico, movimientos de dinero real, asientos automáticos, cambios en producción ni nuevo CI completo.

Marcadores: `QA_FN04_REGLAS=PASS` y `QA_FN04_LIVE_ACCESOS_REVOCADOS=PASS`. Prueba funcional por API y MySQL; no es una nueva certificación visual de todas las pantallas. No acredita deduplicación entre números de asiento distintos ni cubre nuevos automatismos o imputación a centros de costo.
