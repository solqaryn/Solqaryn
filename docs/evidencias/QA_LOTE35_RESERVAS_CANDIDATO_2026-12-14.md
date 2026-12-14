# Lote 35 — Reservas de inventario (CANDIDATO)

## 2026-12-14 Honduras — Lote 35 CANDIDATO publicado: reservas, relectura y contratos de prueba

- Tras certificar lote 34 en `cbf5707be608083c56b8b73206c8d7889660b57b` (92/150 rutas), se integra el candidato `223cb7964b497002fa3aa8359b95c135f68318b0` sin alterar ninguna de las 92 filas certificadas ni la evidencia previa. Alta/edición: prevención de reenvíos inciertos, venta vinculada inmutable, expiración UTC, claves físicas únicas y reconciliación de cantidades y alcance. Detalle: respuesta de transición y relectura independiente deben conservar identidad, estado, líneas y cantidades; una lectura vacía, obsoleta o alterada invalida la operación.
- Trece casos de regresión adicionales preparados (siete formulario, seis detalle); siete archivos E2E alineados con contrato de paginación totalCount, respuesta completa de borrador y persistencia de activación. Prueba de dos páginas utiliza 200 + 1 registros únicos. Responsive: ayudas dinámicas, mínimos de grid, acciones adaptables. No se cambian backend, APIs, esquema, roles, dependencias ni infraestructura.
- Se ejecuta CI coordinado existente para el nuevo SHA. Pendientes sus resultados, LIVE autenticado, conciliación física y revisión de evidencias; no se acredita lote 35 por publicar. Matriz vigente 92/150, 58 pendientes y 54/54 prioritarias. MAPA_ARQUITECTURA: SIN_CAMBIO. Rollback por revert.

