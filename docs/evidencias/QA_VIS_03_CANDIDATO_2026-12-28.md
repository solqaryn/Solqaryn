# QA VIS-03 — campos, origen y herencia (28/12/2026 HN)

## Alcance aprobado del candidato

Los quince campos existentes permanecen en cinco grupos. La empresa puede editar por selector visual o HEX, heredar un campo mediante valor vacío, o restaurar sólo ese campo al valor guardado sin modificar los demás. La plataforma muestra origen, valor efectivo y restauración selectiva del borrador. El origen de herencia se lee del GET público de colores de plataforma, sin escribir; ante cambio de contexto se invalida la lectura anterior. Si la lectura no está confirmada se declara explícitamente. Se conservan validación, permisos, guardado y descarte institucionales, y el DTO/codec y versionado tenant existentes. No se cambia el servidor ni el esquema.

## Evidencia causal

- SHA candidato: `3bba3afd29ec5c17631e5d5b183c5d31357e0bee`; overlay: `e2ff7d03eda460562ac3f55943bfb1fd8db57521`.
- [Run 52244327002](https://github.com/solqaryn/Solqaryn/actions/runs/52244327002), job 161560763729, éxito.
- 127 pruebas unitarias de configuración (16 archivos), lint y compilación de producción; paquete inicial 649,32 kB, máximo 650 kB intacto.
- Cinco casos Chromium autenticados (plataforma editor/lector, empresa A editor/lector y B editor), dieciséis anchos por caso, 80 controles responsive, 15 campos, HEX válido e inválido, origen, selector nativo, restauración selectiva, descarte y cero escrituras de vista previa.
- Sexto caso dedicado en MySQL descartable: dos sesiones independientes de B, guardado legítimo, escritura obsoleta rechazada 409, HEX inválido rechazado 400, cruce de empresa rechazado 403, persistencia del primer valor sin sobrescritura. No usa datos reales.
- JUnit artefacto 18028064635, digest `sha256:199c767acfc4ac6ca35561ed315015a70d1ebd677202310e93279cda7cc761a9`; marcador QA_VIS03_INHERITANCE_BROWSER=PASS.

Se autoriza publicación de las fuentes exactas, no la certificación del runtime anterior. Pendiente desplegar Vercel administrativo QA y comprobar ambos ámbitos autenticados, sin escrituras de preview. Backend Render y VPS, portal público, base compartida, R2, producción y DNS permanecen intactos. Reversión por revert de fuentes y despliegue administrativo anterior. Matriz 36/83, VIS-03 en validación.
