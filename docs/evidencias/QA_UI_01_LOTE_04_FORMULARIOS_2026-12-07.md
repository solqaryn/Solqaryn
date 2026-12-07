# QA-UI-01 — Lote 04: formularios de categorías y clasificaciones

## 2026-12-07 Honduras — Lote 04: recuperación de categorías y clasificaciones de clientes

Base documental `cab57075fc65d7a4bfeb56172ad511b38040bf6b`, cierre lote 03 14/150 y 14/54 prioritarias CERTIFICADAS. Selección de cuatro rutas dependientes de listados ya certificados: /categorias/nueva, /categorias/1/editar, /tipo-clientes/nuevo y /tipo-clientes/1/editar; las 36 restantes de la cohorte prioritaria quedan fuera del lote.

Defectos confirmados en código: los editores deshabilitaban el formulario tras rechazo de detalle sin recuperación interna. Categorías aceptaba una galería por presencia de data sin validar success, versión, forma ni duplicados, y no ofrecía reintentar. Clasificaciones aceptaba nombre de espacios, orden fraccionario o fuera de Int32, y combinación predeterminada/inactiva; permitía intentar desmarcar el predeterminado actual. El backend rechazaba cualquier edición de SIN_CLASIFICAR cuando ya no era predeterminado, aunque no se cambiaba estado ni selección. Se añaden reintentos internos de detalle y galería, bloqueo de datos no acreditados, hidratación validada, conservación del borrador al recuperar fotografías, bloqueo durante lectura de galería, comprobación del contexto y permisos antes de aplicar datos, validación de alta y confirmación de la misma captura, protección del predeterminado actual y corrección de la condición del servicio para conservar el estado no predeterminado legítimo. No se altera la unicidad de predeterminado, ni la transacción, autorización de activación/desactivación, aislamiento empresarial, contratos o esquema. Botones accesibles y contención responsive; no se modifica código de los diez listados ni de los cuatro formularios anteriores.

Se incorpora una regresión unitaria backend y seis casos nuevos en el arnés QA: dos detalles recuperables con 503, rechazo 200, ID y forma inválidos, dos altas con validación, recuperación de galería con 503 y respuestas inválidas sin perder borrador, y edición persistida de SIN_CLASIFICAR sin reasignar el predeterminado. Se seleccionan además seis casos anteriores de alta, detalle, persistencia, permisos y aislamiento en las mismas familias: 12 casos por grupo, 48 esperados, cuatro grupos de resoluciones. CI general, smoke y una validación LIVE autenticada de las cuatro rutas, con recuperación de detalle y galería, datos reales y cero mutaciones. El cierre obligatorio requiere todos los controles; no se repite el barrido de las 14 rutas ya certificadas. Las pruebas no se han ejecutado en un checkout local; la compilación, casos y equivalencia quedan pendientes de la ejecución coordinada. Cuatro rutas NO CERTIFICADAS. No hay cambios de esquema, infraestructura, datos LIVE, DEV, MAIN, PROD, R1 ni automatizaciones. Rollback por revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## Dictamen vigente

| Ruta | Estado |
|---|---|
| /categorias/nueva | NO CERTIFICADA |
| /categorias/1/editar | NO CERTIFICADA |
| /tipo-clientes/nuevo | NO CERTIFICADA |
| /tipo-clientes/1/editar | NO CERTIFICADA |

Contador vigente 14/150. Objetivo 18/150 únicamente tras cierre causal integral.
