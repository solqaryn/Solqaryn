# SOLQARYN — QA-UI-01 lote 05: formularios de proveedores

## 2026-12-08 Honduras — Inicio del lote 05: alta y edición de proveedores

Autorización vigente del propietario para continuar QA-UI-01 tras el cierre integral del lote 04. Base `75b56c31391c22c90ce601d4b31464994fe926f1`, 18/150 certificadas (18/54 prioritarias). Se seleccionan las dos rutas dependientes del listado de proveedores ya certificado: /proveedores/nuevo y /proveedores/1/editar. Ambas permanecen NO CERTIFICADAS hasta resultado causal completo; el alcance no incluye documentos comerciales de proveedores ni otras rutas.

Defectos corregidos en el componente de formulario: lectura única desde snapshot y bloqueo definitivo tras fallo de detalle; estado anterior conservado al cambiar de identificador; nombre compuesto únicamente por espacios, longitudes incompatibles con ProveedorConfiguration (200/30/50/150/300) y correo inválido; guardado con datos modificados durante confirmación y falta de bloqueo durante carga de galería. Se implementa suscripción al parámetro con cancelación de lecturas y generación, reinicio del formulario y galería, validación de detalle y contexto/permiso antes y después de cada lectura, recuperación explícita, captura tipada del payload normalizado, verificación de captura vigente tras confirmación y respuesta causal. Se preservan activación/desactivación separadas, propiedad de empresa, rutas del API y permisos efectivos; la galería privada existente se mantiene con guardado independiente y recuperación sin perder borrador. Se ajustan dimensiones táctiles y contención móvil del formulario, sin cambiar arquitectura, servicio, esquema, IAM, dependencias ni infraestructura.

Una corrida coordinada: Scope Lock, plan causal con matriz intacta, equivalencia de las 2731 pruebas backend y esquema Oracle aprobados (47953981144 y 47952309602), compilación y regresión frontend, smoke, seis casos dirigidos por grupo de cuatro resoluciones (24 casos esperados, 16 anchos en total) incluyendo altas/ediciones persistidas en MySQL efímero, denegación por rol y empresa, límites de datos, recuperación de respuestas inválidas y galería, cambio de parámetros de la SPA. Validación LIVE autenticada obligatoria de ambas rutas, 16 resoluciones por ruta, identidad frontend/backend antes y después, guardia anónima, recuperación real y descarte. Si hay proveedor existente se usa sólo para lectura; si el catálogo real está vacío, se permite exclusivamente crear un proveedor temporal identificado por la ejecución, sin compras, usando el formulario real y los permisos del contexto QA designado; después se exige eliminación lógica del mismo registro e inactividad verificada. Por contrato ProveedorService.DeleteAsync, permanece su historial y registro inactivo; no se borra físicamente ni se atribuye eliminación del historial. No se modifican registros preexistentes ni se realizan cargas de fotografías LIVE. No se reintenta escritura ambigua. La limpieza es condición de éxito. No se relajan controles ni se contabiliza verde anticipadamente. No se ha ejecutado compilación ni navegador local; resultados pendientes del run. Rollback por revert. MAPA_ARQUITECTURA: SIN_CAMBIO.

## Dictamen vigente

| Ruta | Estado |
|---|---|
| /proveedores/nuevo | NO CERTIFICADA |
| /proveedores/1/editar | NO CERTIFICADA |

Contador vigente 18/150. Objetivo 20/150 únicamente tras cierre integral de las dos rutas.
