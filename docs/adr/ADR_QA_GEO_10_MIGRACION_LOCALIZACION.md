# ADR QA GEO-10 — ensayo integral de migración de localización

Estado: candidato de ensayo; no autoriza aplicación a la base activa.

Ámbito: nueve migraciones de localización entre el esquema de respaldo de empresa y el perfil fiscal regional. Se obtiene el SQL de EF del SHA exacto, se adapta solamente el delimitador del cliente MySQL, se demuestra que la reconstrucción del original es exacta y se aplica en un MySQL desechable con dos empresas sintéticas. La secuencia debe conservar cada fila y todas las columnas históricas, las nueve migraciones y sus contratos físicos, demostrar reversión y enumerar referencias sin resolución exclusivamente por agregados.

El respaldo real de QA se verifica y restaura dentro del VPS, cifrado y aislado, sin exportar datos, identificadores ni claves. Sólo se aplica SQL al esquema restaurado, no al esquema activo. Se conserva el legado si falta país, fuente versionada o una correspondencia inequívoca: nunca se deduce país por moneda, prefijo, idioma o dirección libre; tampoco régimen fiscal por tasa ni titular por coincidencia. Las referencias sin resolver deben quedar explícitas. El inventario agregado puede reejecutarse sin escrituras. La aplicación activa corresponde a GEO-11 con sus propias salvaguardas.

Sin cambios de producto, DNS, hosting, integraciones externas ni producción. La evidencia vigente de GEO-09 se conserva si el diff acredita equivalencia de backend de producción, frontend y servicios; cualquier falla en el ensayo bloquea el cierre. No se marca certificación hasta completar la restauración aislada y conciliación efectiva.
