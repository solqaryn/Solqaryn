# SOLQARYN QA-UI-01 — Certificación integral de cinco rutas administrativas

**Fecha:** 2026-12-07 (Honduras)  
**Proyecto:** SOLQARYN · **Repositorio:** `solqaryn/Solqaryn` · **Rama:** `qa` · **Modo:** `QA_MANUAL_OWNER` · **Scope Lock:** STRICT

## Dictamen definitivo del lote 01

**CERTIFICADAS INTEGRALMENTE en el alcance funcional propio de cada ruta**:

| Ruta | Decisión | Evidencia causal principal |
| --- | --- | --- |
| `/colores` | **CERTIFICADA** | [Acta integral de catálogos](QA_UI_01_CERTIFICACION_INTEGRAL_CATALOGOS_2026-12-07.md), RBAC, CRUD, LIVE y consumidores reconciliados |
| `/tallas` | **CERTIFICADA** | Misma acta; integración de Talla en variantes, tablas y filtros poblados |
| `/marcas` | **CERTIFICADA** | Misma acta; Marca en creación de producto y relación Modelo→Marca |
| `/modelos` | **CERTIFICADA** | Misma acta; filtrado dependiente de Marca y tenencia A/B |
| `/metodos-pago` | **CERTIFICADA** | [QA local 47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468) SUCCESS + [QA LIVE 47860855262](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262) SUCCESS |

**Contador de rutas acreditadas integralmente dentro de la matriz oficial QA-UI-01: 5/150.** Las otras 145 rutas se mantienen con sus expedientes y brechas propias sin certificación inferida. El **punto global QA-UI-01 no está certificado** por este lote, ya que abarca muchas rutas y contextos restantes.

## Métodos de pago: certificación funcional y RBAC

[Run 47851971468](https://github.com/solqaryn/Solqaryn/actions/runs/47851971468), SHA `814f844444f9a7fc50cbf71fda4b8970851685b3`, completó `plan`, `Cierre dirigido de cinco rutas y permisos financieros` y `required-closure` en SUCCESS. Conservó por evidencia causal los escenarios ya aprobados de Productos y operaciones UI sin repetirlos. Se acreditaron lectura, búsqueda, filtro, estados de error/recuperación, detalle, edición con metadata JSON semántica y código inmutable, activación/desactivación, reordenamiento, eliminación lógica y lectura persistida. Se validaron siete perfiles RBAC `lector`, `crear`, `editar`, `activar`, `desactivar`, `eliminar` y `sinacceso`: permisos efectivos exactos, operaciones permitidas con persistencia, denegaciones HTTP 403 para permisos ausentes, componentes/botones protegidos, redirección final sin acceso y ausencia de consultas de negocio no autorizadas. Los fixtures de escritura y usuarios de prueba se aislaron en MySQL efímero, sin tocar datos LIVE.

## Equivalencia REAL de QA desplegado, no sólo disponibilidad

La [ejecución 47860855262](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262), SHA `7b164d4c3354da98b66f216d70df3246adbb3bf5`, concluyó **SUCCESS** con sus tres trabajos independientes:

- `plan` — job `146774284012`: Scope Lock, procedencia exacta y preservación de certificación local
- `live` — job `146774565076`: autenticación y operaciones sólo lectura en QA desplegado
- `required-closure` — job `146775110173`: cierre binario sin resultados parciales

El navegador verificó, con credenciales QA preexistentes y sin exponer secretos, denegación de acceso anónimo, identidad del backend y frontend servidos equivalente a los árboles Git certificados, POST login HTTP 200, selección y verificación server-side del tenant, navegación principal autenticada y GET de Métodos de pago HTTP 200. Comprobó **5 registros reales poblados** y coincidencia de **código y nombre en celdas exactas** frente a la respuesta API, unicidad de identificadores, búsqueda/limpieza, geometría en **16 resoluciones**, transporte 503 simulado sin alterar backend, error visible y reintento mediante GET real. Antes y después confirmó identidad estable de ambas capas. La prueba impidió cualquier mutación de negocio y concluyó `business_writes=0`, `skipped=0`.

Marcadores del job `live`:

```text
QA_METODOS_LIVE_STAGE=anonymous_guard PASS
QA_METODOS_LIVE_STAGE=deployed_identity PASS
QA_METODOS_LIVE_STAGE=login_response HTTP_200
QA_METODOS_LIVE_STAGE=authenticated_navigation PASS
QA_METODOS_LIVE_STAGE=tenant_verified PASS
QA_METODOS_LIVE_STAGE=methods_get HTTP_200
QA_METODOS_LIVE_STAGE=exact_code_and_name_cells PASS
QA_UI01_METODOS_LIVE=PASS authenticated=YES anon_guard=PASS 503_recovery=PASS widths=16 rows=5 business_writes=0 identity=STABLE
QA_UI01_METODOS_LIVE_RESULT=PASS width=16 reads=REAL mutations=0
```

Evidencia publicada: [artefacto JSON mínimo 16079445376](https://github.com/solqaryn/Solqaryn/actions/runs/47860855262/artifacts/16079445376), SHA-256 suministrado por GitHub `489469a0543a3a0490d802af931f235137210184d89a61d333bdbedea6ad81be`. El informe contiene sólo identidad técnica, cardinalidad y resultados de controles; no datos de clientes, credenciales ni tokens.

## Consumidores de las cuatro rutas de catálogo

Los cuatro consumidores directos Angular de `CatalogoProductoService` y sus dependencias indirectas quedaron reconciliados mediante [QA 47847822787](https://github.com/solqaryn/Solqaryn/actions/runs/47847822787) y el [acta de catálogos](QA_UI_01_CERTIFICACION_INTEGRAL_CATALOGOS_2026-12-07.md). El listado de Productos probó Marca→Modelo, Color, Talla, variante persistida propia y aislamiento entre empresas. El mapa histórico de 334 archivos no representa 334 pantallas o consumidores directos. Los controles ya verdes de formularios, compras, ventas, solicitudes y órdenes se preservan por fuente equivalente, sin asignar certificación integral de una ruta ERP a otra.

## Alcance, seguridad y límites

Ninguna de las cinco rutas requiere continuar como parcial **en su alcance administrativo individual**. No se transfieren certificaciones a pagos monetarios reales, cobros, facturas, bancos, reportes financieros ni otras rutas consumidoras. No se han modificado componentes de negocio, backend, permisos, esquema, migraciones, base QA LIVE, PROD, DEV, MAIN, R1 ni las seis automatizaciones. No se han repetido suites verdes para producir este certificado. Seguimiento del punto global QA-UI-01: las restantes **145/150 rutas aún sin certificado integral** se priorizarán en sus expedientes, con el contador estrictamente binario.

**Resultado final del lote:** `5/5 CERTIFICADAS`; `QA-UI-01 GLOBAL=ABIERTO`; `PROJECT_SCOPE_LOCK=STRICT`. Rollback documental: `git revert`. `MAPA_ARQUITECTURA: SIN_CAMBIO`.
