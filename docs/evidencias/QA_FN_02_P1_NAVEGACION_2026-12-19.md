# QA-FN-02 P1 — navegación persistente y carga inicial

Estado: corrección aprobada en prueba dirigida; la certificación de QA desplegado requiere el CI coordinado del cambio conjunto y evidencia del dominio QA servido. No se usa el resultado simulado como LIVE.

## Diagnóstico
- Cada entrada a una ruta protegida recarga permisos. La recarga anterior vaciaba los permisos visibles antes de recibir la respuesta. Además de dejar el menú sin enlaces, ese estado podía hacer que el listado de Productos invalidara su contexto y cancelara sus propias consultas.
- La navegación a un módulo y la restauración de filtros son operaciones distintas. Los listados restauraban un estado guardado incluso al entrar desde el menú, y el almacenamiento anterior se distinguía por usuario, no por empresa.
- El aviso de filtros corresponde a cargar las opciones de los desplegables o a la pérdida del contexto; no demuestra por sí solo que se seleccionara un filtro o que fallara MySQL.

## Cambio
- Los permisos válidos permanecen visibles mientras la misma empresa y sesión se revalidan; el guard espera la decisión nueva. Error, respuesta inválida y cambio de empresa o sesión no conceden acceso; las verificaciones concurrentes comparten únicamente la solicitud en curso del mismo contexto.
- Clic en un módulo abre sin filtros heredados. La carga normal de opciones permanece; URL explícita, Atrás/adelante y navegación desde el detalle conservan su comportamiento. Las preferencias quedan separadas por empresa y usuario verificados.
- En escritorio el menú no se vacía durante la espera. En móvil conserva su cierre intencional tras navegar y se vuelve a abrir con sus opciones.

[Evidencia dirigida de navegación](https://github.com/solqaryn/Solqaryn/actions/runs/50490824553/job/155792867777): 24 pruebas y navegador en escritorio y móvil con una respuesta de permisos demorada, opciones y listado sin error, sin filtros heredados y cero escrituras. Las respuestas se simularon únicamente en esa prueba. El cambio se integra con el [candidato financiero P1 aprobado](./QA_FN_02_P1_VENTA_FACTURA_CXC_2026-12-19.md), sin cambios de esquema, migración ni ajustes a producción.
