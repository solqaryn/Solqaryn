# AUTH-09 QA — validación consolidada de los doce puntos, predespliegue
27-12-2026 HN. Orden del propietario: una sola corrida, no transferir ni desplegar paquetes individualmente. Exclusivamente QA manual; ningún secreto, dominio, servicio activo, DEV o producción se modifica.

Fuente funcional exacta: `7e8822498faf5133be145e503836be1c2576adb0`. Compilación dirigida (52175296841) 58 Angular, 16 Node; empaquetado exacto 52175808620, artefacto 18001164662. Perfil 52175808600 ambos trabajos aprobados; identidad 52175808505 backend aprobado y frontend 131/132: fixture antiguo del menú no declara identidadVigente. El parche de fixture se ensaya sólo en checkout desechable; forma parte del candidato conjunto hasta publicar el ajuste de prueba exacto; no cambia el ejecutable.

| Punto | Control de la corrida consolidada | Pendiente real tras desplegar |
|---|---|---|
| 1 Dominio propio | tres modalidades con dos empresas ficticias, resolución y aislamiento; backend de dominio ya aprobado | acreditar registro empresarial por acción normal; HTTPS y ruta real |
| 2 Coordinador | evidencia causal de coordinador corregido y smoke históricos; sin repetir cuatro barridos | nuevo cierre contra SHA realmente servido |
| 3 Identidad administrativa | login real contra MySQL descartable en empresa y plataforma; marca de menú y encabezado | lectura de QA live |
| 4 Logos y avatar | Chromium público, favicon, dos marcas, tres direcciones; perfil y CSS exactos | imágenes reales autorizadas y revisión visual |
| 5 Ancho catálogo | zoom nativo 100/75/70 y no desbordamiento, tres modalidades | contraste en runtime |
| 6 Directorio | nombre, favicon y logo de plataforma en Chromium; enlaces canónicos | marca real en VPS |
| 7 Configuración en ambos niveles | Chromium real con BD aislada, capturas y geometría; pruebas dirigidas previas | verificación autenticada runtime |
| 8 Perfil y teléfono | perfil real aislado, pruebas dirigidas de búsqueda automática | perfil autorizado en runtime |
| 9 Alerta plataforma | navegación real en fixture, sin alerta inicial | readback permisos mínimos y comportamiento activo |
| 10 Recorrido autenticado | dashboard, usuarios, roles, configuración y perfil de empresa; ámbito global separado | dos cuentas sintéticas autorizadas contra QA real |
| 11 Migración y cierre | verificación exacta de artefacto, evidencia de cierre histórico y bloqueos de rutas; no dependencias legacy añadidas | comprobar VPS y las tres rutas públicas sin dependencia activa |
| 12 AUTH09 | concurrencia aislada con presupuesto existente | medición real VPS en tres ámbitos, acta y matriz únicamente después de PASS |

El verde de esta corrida será *predespliegue*, no autorización ni certificación de la infraestructura viva. Los artefactos de capturas son sintéticos y las credenciales aleatorias del runner no se publican. El despliegue conjunto queda detenido hasta aprobación del propietario. No se modifica la matriz 33/83; AUTH-05/06 diferidos.
