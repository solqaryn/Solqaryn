# QA-UI-01 — Lote 44: cuenta y pedido

## 2026-12-14 Honduras — Lote 44: cuenta de cliente y referencia de pedido (en validación)

- Alcance `/tienda/cuenta` y `/tienda/pedido/1` (patrón dinámico). Base certificada 113/150 (75,33 %), 54/54 prioritarias, lotes 01–43 cerrados en `79ebec4ad55464c0a53333f29b7eddfcab22b098`. Preservar sus certificaciones.
- Recompra: consultar unión vigente de referencias persistidas y pedido, emisión completa, conservar carrito ajeno al historial, cancelar por cierre de sesión, rechazar cambios concurrentes de IDs y variantes ambiguas, limitar a 500 referencias y 999 unidades por línea. Historial usa snapshots, catálogo sólo para favoritos. Pedido: verificar identidad del resultado y estructura de líneas, cancelar consulta obsoleta, vaciar datos anteriores, reintentar sin recargar, rechazar IDs fuera de int32.
- Pruebas unitarias de recompra, historial extenso, límites, fallo, variantes ambiguas, cambio concurrente, mismatches, envelope inválido y navegación/reintento. Fase 12 integrada una vez al CI con mocks de fallback, CORS y sesión no caducada; fase 6 y controles anteriores conservados. Revisión de hashes y anclas; compilación, CI, responsive y LIVE pendientes. Las dos rutas siguen sin certificar.
- Sin cambios de backend, contratos, datos, esquema, migraciones, infraestructura, RBAC, proveedores ni automatizaciones. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert. LIVE posterior deberá acreditar acceso con fixture aislado, rechazo cruzado, recompra, estados y limpieza sin órdenes comerciales adicionales ni proveedores.

