# QA-UI-01 — Lote 43: carrito y checkout

## 2026-12-14 Honduras — Lote 43: carrito y checkout (en validación)

- Alcance `/tienda/carrito` y `/tienda/checkout`, después de cierre 42 en `6c6e3a8e25f8fea5ccaf8d7a6a56578a05a5ea81`. Se conserva 111/150 (74 %), 54/54 prioritarias y 42 lotes certificados. No se certifican las dos rutas hasta CI y LIVE.
- Causa: el contexto cortaba silenciosamente los IDs a 100, aunque el carrito persiste hasta 500 referencias. Se segmentan IDs únicos en solicitudes secuenciales de hasta 100, se verifica envelope y pertenencia/unicidad de resultados, y se emite sólo tras éxito completo. Checkout conserva el máximo de 50 líneas del backend, preserva referencias y rechaza excedentes antes de llamar a validar. No cambia contrato, autoridad de precio/stock, identidad, backend, RBAC, esquema, migraciones ni proveedores. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.
- Regresiones E2E: 101 referencias, fallo en segundo lote, IDs ajenos/duplicados, recuperación íntegra; checkout 51 líneas sin validación de servidor ni salida comercial. CI coordinado ejecuta fases 2–7 completas una vez; fase 6 no se repite en la suite visual restante. Revisión de anclas y consumidores realizada; compilación y pruebas reales pendientes de GitHub. LIVE dirigido posterior al CI, con preservación de datos y sin compras o conexiones externas. Siguiente lote en preparación únicamente.

