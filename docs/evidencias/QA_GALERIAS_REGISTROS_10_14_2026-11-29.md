# QA — Galerías de registros físicos (10–13) e historial comercial (14)

Fecha 2026-11-29. Repositorio solqaryn/Solqaryn, rama qa, QA_MANUAL_OWNER, PROJECT_SCOPE_LOCK=STRICT. Alcance autorizado por propietario: ejecutar 10–14 en orden, compartir el trabajo compatible. Punto 9 y estandarización visual previa permanecen certificados.

## Diagnóstico y autoridad

- Almacenes: propietario derivado de Almacen.Sucursal.EmpresaId. No duplicar owner en la entidad padre. Excluir almacén o sucursal eliminados y sucursal sin owner.
- Ubicaciones: propietario derivado de UbicacionAlmacen.Almacen.Sucursal.EmpresaId; excluir ubicación, almacén o sucursal eliminados y owner nulo.
- Proveedores: QaCommercialOwnershipV1 y QaCommercialOwnershipModel registran EmpresaId como propiedad shadow nullable. Exigir owner exacto explícitamente y conservar query filters; no inferir propietario de compras, creador o documento. El proveedor de otro tenant y legacy NULL deben quedar fuera. No tocar el CRUD existente ni su política de estado.
- Los permisos previstos son Ver/Editar de Almacenes, UbicacionesAlmacen y Proveedores, respectivamente, con empresa vinculada a la ruta. La autoridad de propiedad del adaptador de lectura no sustituye RBAC ni la revalidación bajo lock.

## Primera etapa — reglas comunes para 10–12

Se añade un servicio de aplicación común y una clave cerrada tipo/ID, estado lógico, DTO propios, puertos de propiedad/persistencia/storage y adaptador de pertenencia de solo lectura usando AppDbContext.AuthorizedEmpresaId y las relaciones explícitas. No se registra DI, no se incorpora un modelo EF nuevo, no se habilita API ni UI. Sucursales conserva su implementación certificada sin cambios. Reglas de cinco fotos, 15 MiB por original y agregado, JPG/PNG/WebP, orden y portada, versión optimista, IDs server-side, rechazo de referencias ajenas y estados inválidos, compensación sólo de nuevas ante rechazo definitivo, preservación ante commit incierto y retiro posterior a confirmación. Tests derivados de la cobertura de Sucursales más claves inválidas, los tres tipos y colisiones de ID entre tipos. Las pruebas de aplicación usan mocks; el adaptador EF todavía requiere tests relacionales.

Persistencia futura: no crear tabla polimórfica sin FKs. Evaluar tablas por tipo con FK restrictiva a registro y empresa, revalidación de cadena de propiedad bajo lock, FK compuesta donde el padre tiene owner directo (Proveedor), concurrencia/auditoría estricta y verificación de transferencias/reasignaciones y eliminación. Para almacén/ubicación la cadena transitiva es autoridad; si se materializa EmpresaId en la galería, demostrar que no puede quedar asociado a otra empresa después de reasignación. Validar el esquema Oracle actual antes de diseñar V9; no asignar propietarios históricos ni aplicar DDL en esta etapa. Los locators serán exclusivos ambiente/empresa/tipo/id/foto, entrega autenticada, sin URL pública ni entrada arbitraria de cliente.

## Secuencia de ejecución y criterios de cierre

| Punto | Alcance | Estado |
|---:|---|---|
| 10 | Almacenes: reglas comunes, persistencia privada, UI/API, ensayo y live A/B | Implementación inicial de reglas; CI pendiente |
| 11 | Ubicaciones: reutilizar reglas y UI; aislamiento transitivo | Base común preparada; persistencia/UI/live pendientes |
| 12 | Proveedores: reutilizar reglas y UI; owner comercial explícito | Base común preparada; persistencia/UI/live pendientes |
| 13 | Evaluar otros registros físicos | Evaluación inicial; sin implementación por inferencia |
| 14 | Historial comercial por registro | Diseño e inventario de fuentes pendiente |

Punto 13: candidatos razonables son activos fijos, vehículos o equipos únicamente si existe un módulo y una finalidad física acreditada; imágenes de perfil/logo son individuales, documentos fiscales y evidencias contables conservan sus propios contratos. No añadir galerías a transacciones, clientes ni entidades abstractas sin requisito y propietario acreditados.

Punto 14: no reutilizar el storage de galerías como historial comercial. Para almacenes/ubicaciones consultar movimientos, existencias, transferencias, reservas y conteos según relaciones reales; para proveedores, compras, solicitudes/órdenes/recepciones, facturas de proveedor, devoluciones, notas de crédito, cuentas por pagar y evaluaciones cuando exista FK comprobable. Diseñar proyecciones paginadas por tipo y fecha con orden estable, trazabilidad al documento original, RBAC de cada módulo, scope tenant verificado, sin duplicar importes ni exponer datos de otro módulo/empresa. Inventariar entidades, permisos, estados y agregados antes de publicar endpoints.

## Impacto, seguridad y reversión

Cambios iniciales de Domain/Application/Infrastructure (sólo lectura) y tests; DTO nuevos sin rutas activas; ningún contrato actual modificado. Sin registro EF/DI, migraciones, transacciones nuevas ejecutables, frontend, secretos, dependencias ni configuración. Eventos del servicio no incluyen locators ni secretos. Antes de publicar cualquier API real: pruebas relacionales A/B y cruces de tipo, atomicidad, conflicto y cleanup; verificar límites de trust para cada tipo y referencia de seguridad autorizada si está ACTIVE. No constaba SKREF-11 en el registro QA consultado; se aplica el gobierno y contrato interno sin instalar ni consultar un sustituto. SKREF-06 consultada en origen/pin autorizado para documentación. Vercel/Render/Aiven/Cloudinary intactos en esta etapa. Reversión por revert ordinario en qa. No ejecutar migraciones antes de respaldo, ensayo exacto, gates, autorización y verificación de esquema/roles. QA CI de referencia 46328213248 SUCCESS sobre 2ef5ef36; HEAD 8c314c6f20a50772915529610443d51a0665bdfa sólo documental respecto a ese SHA. Pruebas nuevas pendientes de resultado.
