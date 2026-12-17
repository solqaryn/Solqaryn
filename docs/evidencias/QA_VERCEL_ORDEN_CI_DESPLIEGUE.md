# Vercel QA: GitHub antes del despliegue

La rama `qa` no genera despliegues automáticos por Git. Se conserva el vínculo del repositorio y no se modifica la política de otras ramas. Un resultado de preview, un build de Vercel o el cierre de una prueba aislada no otorga permiso para desplegar.

## Procedimiento

1. Ejecutar **QA - Prevalidación de Vercel** en `qa` para el SHA que se quiere publicar. Exige Scope Lock, compilación y pruebas de frontend/backend, y barrido integral en base desechable. Revisar los jobs obligatorios, sin aceptar fallos, cancelación o evidencia incompleta.
2. Verificar el job final y la marca `QA_VERCEL_PREDEPLOY=PASS` para el SHA exacto, y releer que sigue siendo HEAD de `qa`. Si cambia el SHA, validar el nuevo; no usar un hook que despliegue simplemente el último commit de la rama.
3. Solo si existe una solicitud de publicación, crear como máximo un despliegue explícito para ese SHA en el proyecto Vercel `solqaryn_qa` (`prj_BIjoIFQz2oSHCosjj7lcc5blck9E`). Primero comprobar si ese SHA ya está en cola, activo o listo. No usar proyectos de DEV o producción real, no cambiar dominios ni gastar reintentos con un límite activo.
4. Después del despliegue, verificar identidad servida, disponibilidad y las pruebas que necesitan QA desplegado. Estas son posteriores y no sustituyen la prevalidación. No certificar por CI verde solamente.

El workflow predeploy no lleva token de Vercel, no llama al proveedor ni despliega. La solicitud explícita se ejecuta por separado con la conexión autorizada solo después del gate.
