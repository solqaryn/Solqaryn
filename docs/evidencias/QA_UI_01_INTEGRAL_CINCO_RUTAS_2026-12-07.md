# QA-UI-01 — Resolución agrupada de brechas del lote 01 (cinco rutas)

**Fecha:** 2026-12-07, Honduras. **Repositorio:** `solqaryn/Solqaryn`. **Rama:** `qa`. **Modo:** `QA_MANUAL_OWNER`. **PROJECT_SCOPE_LOCK:** STRICT. **Producto:** 1.0.0.

## 2026-12-07 — Corrección de Scope Lock previa al navegador
La primera ejecución [47847544047](https://github.com/solqaryn/Solqaryn/actions/runs/47847544047) sobre `ca1cb464` terminó FAILURE en el plan: el verificador de seguridad detectó una palabra heredada en un texto auxiliar de diagnóstico del verificador nuevo. El control hizo su trabajo y no ejecutó los tres E2E. Se sustituye únicamente la etiqueta heredada por un texto neutral y se adapta la cadena causal al commit correctivo; el código de negocio, los fixtures, los tres casos y el archivo de workflow permanecen sin cambios. La nueva corrida deberá aprobar el Scope Lock original antes de validar consumidores y RBAC. Ningún caso de las cinco rutas recibe certificación por este arreglo.

## 2026-12-07 — Resultado de los tres residuales y recuperación sólo de fallos

[Run 47847822787](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787), SHA `c723e12cc67f854049a88e82503a99901487817a`: Scope Lock PASS, inventario y equivalencia de cuatro consumidores directos PASS, seis ejecuciones históricas en verde causalmente reconciliadas. Tres E2E reales ejecutados: **Productos: PASS** (comprobación de cuatro atributos poblados, filtros UI y aislamiento empresarial); Métodos de pago UI y RBAC: dos FAIL. El cierre obligatorio falló de forma correcta. Artefacto JUnit `16073166880`, SHA-256 de metadatos GitHub `4c3f7357c99db3c6283f5c85da966f3c1933efd9b9ed6d7ad096742955e449b8`. Los nuevos resultados no se clasifican como tres PASS.

La falla de UI estuvo en comparar metadata JSON por bytes pese a que la API persistió el mismo objeto con espacios; la prueba corregida compara el objeto JSON deserializado y mantiene las verificaciones de identidad y persistencia. La falla RBAC mostró un control Activar inesperado: **no se debilita el permiso**. El escenario revalida el conjunto exacto de permisos recibido por el navegador, registra el perfil y el número de interruptores y conserva las denegaciones HTTP 403, la visibilidad y las operaciones positivas de cada perfil. Tras crear por API el registro para eliminación positiva, exige recarga real antes de interactuar con el mismo.

Se recuperan exclusivamente los dos casos de Métodos de pago. La validación causal exige JUnit anterior autenticado con un único caso Productos PASS y dos fallidos, hashes Git, cuatro consumidores directos sin cambios y seis certificados históricos. Cualquier incoherencia de permisos de UI sigue siendo motivo de NO_GO; no se marcará la ruta certificada por un resultado parcial.

## 2026-12-07 — Resultado de Métodos de pago UI y causa exacta del fallo RBAC restante

[Run 47849039321](https://github.com/solqaryn/Solqaryn/actions/runs/47849039321), SHA `9727e3c1`: plan PASS; un caso UI de Métodos de pago PASS, RBAC FAIL, cierre obligatorio FAIL. `QA5_FINAL_METODOS_UI=PASS PUT PATCH_BOTH ORDER DELETE metadata tenant=AB` se conserva sin reejecutar. El registro de perfiles del navegador acreditó exactamente los permisos `lector`, `crear`, `editar`, `activar` y `desactivar`; los lectores carecían de controles de mutación. El fallo apareció en `desactivar` porque el locator Playwright con nombre parcial `Activar …` coincidía dentro del nombre real `Desactivar …`: **no se evidenció una concesión RBAC indebida**.

Corrección acotada de todas las interacciones y aserciones de interruptores por nombres accesibles exactos. No se suprime la obligación de negar operaciones HTTP y ocultar botones al carecer de permiso. El plan verifica dos artefactos auténticos: Productos aprobado en `16073166880`, y Métodos de pago UI aprobado en `16073457123` (digest `da5236a8c9a1c6f7e7e43180f51afbc97c303e14da5f1f590187477ab70f1755`). El único escenario nuevo es RBAC granular. El contador integral sólo se actualizará si la evidencia y equivalencia aplicables permiten cerrar las rutas, sin dar por acreditadas operaciones LIVE externas a este alcance.

## 2026-12-07 — Recuperación dirigida de la redirección del perfil sin acceso

[Run 47850576926](https://github.com/solqaryn/Solqaryn/actions/runs/47850576926), SHA `81dafa97`: plan causal PASS; navegador RBAC único FAIL; cierre fail-closed FAIL. El informe auténtico [16073142303](https://github.com/solqaryn/Solqaryn/actions/runs/47850576926/artifacts/16073142303), digest publicado `472678efdceb90d2f553389d8a51e0773c395e002ef49749b019e65a0680c5bb`, registra fallo en la aserción instantánea de URL del usuario `sinacceso`. Los seis perfiles autorizados ya acreditaron con el mismo caso los permisos reales, denegaciones HTTP y visibilidad correcta; el perfil `sinacceso` tenía `Dashboard:Ver` y no `MetodosPago:Ver`. La navegación no debe considerarse fallida antes de completar el `permisoGuard`.

La nueva aserción espera explícitamente la ruta `/dashboard`, exige ausencia del componente y de su encabezado y comprueba cero peticiones de negocio a `/metodos-pago` durante la navegación. Esta corrección mantiene fail-closed y no cambia autorizaciones del servidor. Se reejecuta exclusivamente RBAC; Productos y el recorrido UI de Métodos de pago se conservan por artefactos y digest SHA-256 de sus JUnit anteriores. El cierre integral del quinto catálogo permanece pendiente hasta el resultado de GitHub y la equivalencia QA desplegada aplicable.

## 2026-12-07 — Cierre local definitivo y equivalencia desplegada final

[Run 47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468) sobre `814f8444` terminó **SUCCESS en plan, navegador y required-closure**. Los siete perfiles RBAC, incluidos `sinacceso`, se acreditaron con las denegaciones efectivas de API, acciones autorizadas/denegadas de la UI, acceso negado a ruta y cero consultas de negocio para el usuario sin `Ver`. Se conservan por evidencia causal el E2E de Producto (cuatro filtros, registro y variante propios) y el E2E de Métodos de pago (PUT, PATCH ambos, PUT orden, DELETE y persistencia) sin repetirlos. Los controles del arnés no alteran código aplicativo.

La certificación de los cuatro catálogos administrativos queda recogida en [acta integral](QA_UI_01_CERTIFICACION_INTEGRAL_CATALOGOS_2026-12-07.md) y matriz: `/colores`, `/tallas`, `/marcas`, `/modelos` pasan a **CERTIFICADA** en su propio alcance. La quinta `/metodos-pago` permanece **NO CERTIFICADA** hasta la equivalencia de QA desplegado read-only, prevista en [acta de equivalencia](QA_UI_01_EQUIVALENCIA_METODOS_LIVE_2026-12-07.md). El alcance de compra/venta/ERP consumidor no hereda automáticamente certificación integral.

**Progreso actual: 4/150** rutas certificadas integralmente. No iniciar QA-UI-02. No se repite ni un caso local verde.

## Resultado inicial y cierre exigido

El ciclo anterior completó **5/5 escenarios dirigidos**, no 5 rutas integralmente certificadas. [47829021855](https://github.com/solqaryn/Solqaryn/actions/runs/47829021855) SUCCESS en los tres trabajos; [47824061818](https://github.com/solqaryn/Solqaryn/actions/runs/47824061818) SUCCESS en CI y barrido de 150 rutas a 16 resoluciones. La matriz conserva 0/150 certificadas integralmente. Esta nueva intervención realiza **una sola tanda dirigida para resolver brechas**, sin repetir ninguno de los cinco casos ya verdes ni los 20 de consumidores comerciales.

## Reconciliación de consumidores de Marca, Modelo, Color y Talla

El mapa histórico [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) contiene **334 archivos de referencia**, no 334 interfaces ni rutas. Sólo los cuatro componentes Angular siguientes inyectan directamente `CatalogoProductoService` según inventario del árbol QA:

| Consumidor directo | Función real | Evidencia preservada |
| --- | --- | --- |
| `catalogos-producto/catalogo-producto-list.component.ts` | CRUD, activación/desactivación, eliminación, filtros y relación Modelo→Marca | [46724093407](https://github.com/solqaryn/Solqaryn/actions/runs/46724093407), [46730660627](https://github.com/solqaryn/Solqaryn/actions/runs/46730660627), [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397), [47129802842](https://github.com/solqaryn/Solqaryn/actions/runs/47129802842) |
| `productos/producto-form.component.ts` | catálogos activos, modelo dependiente de marca, variantes | [46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830) y [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) |
| `productos/producto-variantes.component.ts` | variantes de Producto con Marca, Modelo, Color y Talla | [46914406830](https://github.com/solqaryn/Solqaryn/actions/runs/46914406830) y [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) |
| `productos/productos-list.component.ts` | filtros activos/ históricos, modelo filtrado por marca, tabla con atributos y paginación | Nuevo escenario residual dirigido, pendiente de ejecución en este cambio |

La generación de combinaciones recibe listas ya cargadas mediante `@Input` y no consulta directamente un segundo catálogo. `compra-form` y `venta-form` usan variantes persistidas/escaneadas con nombres de los cuatro atributos; [46920019397](https://github.com/solqaryn/Solqaryn/actions/runs/46920019397) ya aprobó 4 casos de consumidores comerciales A/B. Solicitudes y Órdenes de compra recuperaron sus selectores de variantes en [46931658184](https://github.com/solqaryn/Solqaryn/actions/runs/46931658184) y la equivalencia de editores desplegados en [46960065484](https://github.com/solqaryn/Solqaryn/actions/runs/46960065484). Inventario, documentos comerciales, tienda, informes, modelos y DTO del mapa consumen **productos/variantes o proyecciones**; el mero campo `marcaNombre`, `modeloNombre`, `colorNombre` o `tallaNombre` no constituye una segunda integración directa a los cuatro endpoints de catálogo. Sus certificaciones de ruta se gestionan de modo independiente, sin atribuirles aprobaciones nuevas.

El verificador de esta tanda hace un barrido de todos los componentes `.ts` de features del HEAD, exige **exactamente cuatro consumidores directos**, y compara sus hashes Git y los del componente compartido, formularios de Compras/Ventas y generador contra el SHA de la certificación histórica correspondiente. Los selectores de compras se contrastan contra el SHA posterior de certificación LIVE. Si hay un consumidor directo nuevo o una modificación funcional posterior no acreditada, el gate falla; **no se infiere equivalencia por un build verde**.

La nueva cobertura real pendiente es un recorrido sobre un Producto y variante persistidos con cuatro atributos del catálogo, filtros Marca→Modelo, Color, Talla, lectura UI, aislamiento B y geometría 320, 412, 768 y 1920. Se ejecuta una sola vez sobre MySQL descartable. Los 16 tamaños de barrido del inventario oficial ya aprobaron en [47824061818](https://github.com/solqaryn/Solqaryn/actions/runs/47824061818).

## Métodos de pago: operaciones y permisos completos

El componente, la API y el DTO actuales exponen: lectura, alta, edición, activar, desactivar, eliminación lógica y reordenar; `Editar` gobierna tanto el formulario como el orden. La fase anterior acreditó lectura, filtros, 503+reintento, aislamiento y permisos UI parciales con 13 pruebas unitarias; dejó operaciones positivas y denegaciones granulares pendientes. Esta tanda agrega **dos casos funcionales integrados**:

1. **Operación real de interfaz:** actualización del nombre y metadata con código inmutable, PATCH desactivar/activar, reordenamiento con PUT `/orden`, eliminación lógica, respuestas HTTP reales y lectura independiente persistida tras cada mutación. Cada operación usa registro de la empresa A y verifica aislamiento de B.
2. **RBAC granular real:** siete usuarios/roles desechables `lector`, `crear`, `editar`, `activar`, `desactivar`, `eliminar`, `sinacceso`. Contrasta el conjunto exacto de permisos emitido por API y la visibilidad de UI, exige 403 por cada permiso ausente (incluido ordenar) y ejercita una acción permitida por perfil desde la interfaz con lectura persistida. Se prohíbe crear usuarios/roles o modificar privilegios QA LIVE: todos los perfiles se siembran únicamente en MySQL descartable y se destruyen con el contenedor.

Se prepara el cliente, esquema, aplicación y Chromium en la misma corrida ya conocida. El cierre exige **3/3 nombres exactos, 0 errores, 0 fallos, 0 omitidos**, Scope Lock, equivalencia de consumidores, seis ejecuciones históricas con identidad y conclusión correctas y documentación. Nada se publica como CERTIFICADO integralmente sin verificar el resultado del workflow.

## Seguridad, infraestructura y límites

Las únicas escrituras de negocio son fixtures en `solqaryn_qa_route_audit` dentro del runner efímero. No se usan cuentas reales en esas operaciones, ni se ejecutan cobros, emisión fiscal, SMTP, impresión, movimientos de inventario, migración, despliegue o cambios de esquema. No se modifica el código aplicativo, backend, contratos, autorización, servicios, dependencias, gobernanza, seis automatizaciones, DEV, MAIN o PROD.

**Criterio binario posterior:** con los tres casos nuevos aprobados y el inventario de consumidores sin divergencias, actualizar la matriz oficial de las cuatro rutas de catálogos conforme a la evidencia. En Métodos de pago exigir además equivalencia funcional desplegada de solo lectura en QA para alcanzar la certificación integral; el flujo de nuevas escrituras no se ejecuta sobre datos LIVE. Cualquier estado sin evidencia se conserva pendiente de forma explícita, sin reinterpretar los 334 archivos como pruebas. Este documento es el pre-cierre; la publicación del certificado definitivo y cualquier cambio de 0/150 corresponden únicamente después del resultado causal. Rollback: revert del changeset. MAPA_ARQUITECTURA: SIN_CAMBIO.
