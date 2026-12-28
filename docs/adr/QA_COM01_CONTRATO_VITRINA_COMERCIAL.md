# QA COM-01 — Contrato maestro de vitrina comercial

Estado: candidato de backend, aún no certificado en QA real. Esta decisión no habilita campañas ni publica escaparates automáticamente.

## Autoridad y alcance

- Seis clases: Oferta, Descuento, Promocion, Temporada, Liquidacion, MasVendido. Cada campaña pertenece a una empresa, admite modo manual/automático, estado Borrador/Publicada/Pausada, título de 1–80 caracteres visibles, prioridad de 1–100 y límite de 1–50 resultados. Máximo 100 campañas por empresa y 100 referencias por clase. No se infiere vigencia: intervalo UTC con inicio incluido y fin excluido; inicio o fin abiertos permitidos.
- `CampanasVitrina`, `CampanaVitrinaProductos` y `CampanaVitrinaCategorias`: referencias normalizadas únicas, relación compuesta empresa/campaña/ID comercial, FK física a Productos/Categorias del mismo propietario. Una selección por producto o por categoría se valida en el ERP; una referencia ajena, inactiva o duplicada se rechaza. La deduplicación de los resultados se hace sobre IDs canónicos antes de aplicar límite.
- Una campaña es un contrato de presentación y publicación; **no es un descuento ni un precio**. PromocionPublicaService, DescuentoService, CheckoutTiendaService, impuestos y stock conservan su autoridad. COM-02 incorpora el editor; COM-03 integra la consulta pública y reglas de selección comercial canónica. COM-01 no crea una ruta pública ni un camino alterno a la cotización.
- API privada: GET/POST /api/empresas/{empresaId}/vitrina/campanas; PUT /api/empresas/{empresaId}/vitrina/campanas/{id}. JWT, empresa verificada por filtro y servicio, permiso de plan y rol persistido. Ver/Crear/Editar/Activar/Desactivar son acciones independientes; editar una campaña publicada exige Activar, pausar exige Desactivar. No existe autorización global implícita, ni se habilitan planes, roles o membresías existentes por semilla. Revisión de plataforma requiere el grant explícito y contrato de revisión vigente.
- Escritura serializable, versión monotónica, rechazo 409 de edición obsoleta, auditoría estricta en misma transacción; no DELETE del padre. SELECT/INSERT por columnas, UPDATE sin cambio de propietario y DELETE sólo de sus dos tablas de relaciones.
- La nueva definición de módulo 37 y cinco permisos de empresa se integra al catálogo dinámico de planes y RBAC. Las asignaciones comerciales quedan explícitas. El arranque QA verifica contrato físico, no migra ni repara automáticamente.

## Compatibilidad y recuperación

Migración aditiva `20261228130000_QaCampanasVitrina`: tres tablas nuevas, cinco definiciones de catálogo, sin escritura en productos, categorías, precios, roles ni planes previos. Base única QA; ensayo en restauración descartable aislada antes de aplicar; copia cifrada e integridad exacta. Reversión por despliegue anterior y recuperación del respaldo verificado; nunca eliminación automática de campañas. VPS y Render siguen separados; la base común mantiene compatibilidad aditiva. Sin producción, compras, DNS ni cambios de integraciones.
