# SOLQARYN — Acta de cierre UX-05, QA
**Certificado en el alcance UX-05.** Corte: 25/12/2026, Honduras. Matriz única: orden 15 de 83; el cierre habilita UX-06. Candidato ejecutable `783fb98d4725e58b66c31b8fdd697453b94248a3`, exclusivamente QA.

## Alcance
Respuesta visual común de acciones independientes en ERP y web pública: hover con puntero fino, escala 1.03 y elevación de 2 px; presión 0.985, foco institucional, movimiento reducido sin transición residual; controles en tarjetas sin doble escala. Disponibilidad de módulos contratados como información, no falso botón. Se conservan iconos y nombres accesibles, estados y formularios, acciones deshabilitadas, privacidad y autoridad del servidor. No se habilita FUT-01.

## Evidencia causal
| Control | Resultado |
|---|---|
| [Candidato inicial 18677b4](https://github.com/solqaryn/Solqaryn/actions/runs/51869791173) | 1.489 unitarias, lint, 0 vulnerabilidades reportadas, ambos builds; 576 celdas P4, logo, inicio, círculos, navegación, checkout y transferencia de sesión; 7/8 recorridos ERP. Falló la presión táctil sostenida (1 en vez de .985). Barrida no iniciada. |
| [Recuperación 9ae611c](https://github.com/solqaryn/Solqaryn/actions/runs/51871493640) | 3/3 unitarias nuevas, lint, compilaciones, P4 576 celdas y toque público aprobado. ERP recuperó el toque y cancelación; al cambiar la preferencia de movimiento la transición residual era 0.998284. Barrida no iniciada. |
| [Histórico UX-04H](https://github.com/solqaryn/Solqaryn/actions/runs/51871493476) | Alcance causal corregido; 53/53 unitarias y 1/1 Chromium/API/MySQL aislado. Ingreso global y dos empresas, correo, secuencia, suscripción y cancelación. El backend es idéntico entre candidatos; el último ajuste CSS sólo afecta movimiento reducido. |
| [Cierre 783fb98](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918) | Plan exacto, lint, ambas compilaciones, carga inicial ERP 649,22 kB de 650, QA_UX05_PUBLIC_REDUCED=PASS, 1/1 ERP toque/cancelación/movimiento reducido; QA_UX05_HISTORICAL_H=PASS. |
| [Prevalidación](https://github.com/solqaryn/Solqaryn/actions/runs/51872054532) | SUCCESS, SHA exacto. QA_UX05_REQUIRED_CLOSURE=PASS. |

## Barrida integral única
Cuatro grupos, cada uno **153/153** recorridos, sin fallos ni reejecuciones: [320, 360, 375, 390](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918/job/160372154610); [412, 414, 430, 480](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918/job/160372154599); [768, 1024, 1280, 1440](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918/job/160372154581); [1920, 2048, 2400, 2560](https://github.com/solqaryn/Solqaryn/actions/runs/51872054918/job/160372154560). Total 612/612 ejecuciones, 16 resoluciones, no 612 pantallas distintas. El gesto táctil y movimiento reducido se probaron de forma dirigida; los 16 anchos incluyen geometría y hover, no una prueba táctil distinta en cada ancho. Los registros de cálculo, roles y permisos permanecen bajo su alcance y evidencias anteriores.

## Despliegue y comprobación real
- Administrativo QA: `dpl_sBV5fqARUBYDBnkeerJCK7R63EJL`, READY, origen GitHub qa y candidato exacto. Acceso HTTPS de QA: main-S6QORH4V.js y styles-COSIUBLW.css coinciden con CI; formulario de acceso sin selector, botón de ingreso deshabilitado sin deformación ni desbordamiento.
- Web pública QA: `dpl_Y4Bij7ATR1LUHoFYKCYw6fQ7ZjhW`, READY; 26/26 archivos fuente SHA-1 coinciden con el paquete local verificado, alias QA conservados. Main-ORLIPDF7.js SHA-256 `dffd245fd25ae9dd81181a5c7334781031ae6f49756679d9bb52a06af02cafab`; styles-IG2UTQJG.css SHA-256 `0d0eb7307b851cc5b0d76a816f65de4f9c57e304871d48ac5a191b2c175390e5`.
- En la tienda real por dominio propio: build exacto, botón carrito hover escala aproximada 1.03 y elevación 2 px sin desbordes; un clic abrió el carrito vacío, 0 unidades y L 0.00, sin agregar productos, compras ni pedidos. La prueba física de toque/reduced-motion se acreditó en Chromium automatizado; la comprobación pública live fue con puntero. No se autenticó una cuenta real del propietario ni se alteraron perfiles, secretos o datos.
- Backend Render QA permanece en versión certificada `554cecae72c9a01fe556f78f15d82fe23a28b762`; comparación 13 commits, cero rutas protegidas modificadas (backend, scripts, ops, gobernanza). Sin cambios de esquema ni migraciones, DNS, producción, Dev o Main; sin contratación ni cargos. Reversión posible al par frontend QA previo `dpl_bFDjcoV94QmN89BNC2kih9KdN2CG` y `dpl_6uaHNqA9uYvT1xvjzNaMfvGpE32W`, sin restauración de base porque no fue modificada.

## Cierre
UX-05 pasa de pendiente a certificado en la matriz única, 15/83. UX-06 queda siguiente y se preparó por separado; concilia acciones residuales, escrituras, confirmaciones, cancelaciones, aislamiento y guardia histórica UX04G previa a ejecución. No se afirma certificación de las restantes filas ni salida a producción.
