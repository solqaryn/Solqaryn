# QA-FN-01 · Punto 2 · Recepción con lote o serie desde pantalla

**Estado: aprobado en navegador con API y MySQL aislados (18 de diciembre de 2026). Pendiente de integración y verificación en QA desplegado.**

Candidato de aplicación: `905538f6185b681ab65cf4a9e929f0d5bf050fd2`, sobre `98f2d0d5e9e3aa81ec330cb2740c25fd36c0185c`. El candidato no se incorporó a la rama `qa`; el runner aplicó el diff exacto solamente a su copia.

## Evidencia aprobada

- [Backend y frontend dirigidos](https://github.com/solqaryn/Solqaryn/actions/runs/50363640840/job/155371935289): 53 pruebas backend y 6 frontend; compilación aprobada; `QA_FN01_P2_CONTRATO_SELECCION=PASS`.
- [Navegador, API y MySQL descartable](https://github.com/solqaryn/Solqaryn/actions/runs/50364881099/job/155376246995): 3/3 sin reintentos internos; `QA_FN01_P2_NAVEGADOR_MYSQL=PASS casos=3`.
  - **Serie, móvil (390 px):** exige selección completa, rechaza un identificador de otra empresa y no habilita la confirmación con serie duplicada; confirma las dos series correctas usando el contrato existente; al recargar se conservan los códigos. Se concilian existencias físicas, disponibles y reservadas de las partidas con Kardex.
  - **Lotes, escritorio (1280 px):** reparte cuatro unidades entre los dos lotes correctos, confirma y relee los lotes después de recargar. Se concilian cantidades y origen documental con Kardex.
  - **Artículo ordinario:** mantiene el diálogo normal y envía `{}`; confirma sin partidas trazables, con un solo movimiento Kardex del documento.
- [Intento inicial](https://github.com/solqaryn/Solqaryn/actions/runs/50364156395): falló al iniciar el servidor estático de pruebas, antes de ejecutar el navegador. El reintento ajustó el origen de prueba y el encabezado HTML de comprobación; no cambió el candidato de aplicación.

## Límites y paso siguiente

No se publicó código de aplicación, no se aplicó una migración sobre Aiven QA, no se inició el CI completo ni se desplegó. Incorporar esta evidencia al expediente integral de compras y volver a verificar sobre el candidato final en QA desplegado. No cambia el estado general de QA-FN-01 ni sustituye el acta final.
