# SOLQARYN QA — Vitrina visual P6: certificación integral

**Estado: CERTIFICADO Y CERRADO EN QA.** Sin pendientes conocidos dentro del alcance acreditado. Ensayo: 23 de diciembre de 2026 (Honduras); cierre administrativo: 24 de diciembre de 2026, 05:41 HN.

## Alcance y equivalencia causal

P6 visual acredita los cinco puntos anteriores con dos empresas, tres modalidades de dirección de A y slug de B, marca y galerías diferenciadas, los recorridos comerciales, rendimiento y acceso al ERP. Exclusivamente QA, sin migraciones, compra de dominios, DNS, producción ni modificación de la matriz cerrada.

- Repo QA: candidato causal P5 `3d3d1674bd43b771d15d56e86f45fdd86acca156`. [CI dirigida P1–P5](https://github.com/solqaryn/Solqaryn/actions/runs/51498425093), [barrido integral](https://github.com/solqaryn/Solqaryn/actions/runs/51498524059) con 2.986/2.986 backend y 172/172 Chromium, [cuatro barridos institucionales](https://github.com/solqaryn/Solqaryn/actions/runs/51498887481) 612/612, [auditoría Hostinger](https://github.com/solqaryn/Solqaryn/actions/runs/51498523699) sin escrituras; auditoría npm 0 vulnerabilidades reportadas.
- HEAD de pruebas P6 `a2c9dd22f07f9b162922fa1cc6754fa6b1102959`; [comparación causal](https://github.com/solqaryn/Solqaryn/compare/3d3d1674bd43b771d15d56e86f45fdd86acca156...a2c9dd22f07f9b162922fa1cc6754fa6b1102959) exclusivamente pruebas, workflows y documentación. Scope Lock aprobado en workflows. No hay cambio de runtime ni despliegue nuevo.
- Vercel público QA `dpl_5pf6ZwXLHCcdztWgCEEmjc2Kc13o`, 23/23 hashes del paquete aprobado verificados; `main-V3GWAZNE.js`, SHA-256 `69519119af5bd32328a27b131865449d49306ce5636f89488b0978f7bed63db4`. Paquete 17732292847 SHA-256 `e12f14d14201394f8d2cc46dfd78d167be555bacd4afec25038d24366a4fd0bb`. Mismo nombre de bundle comprobado en las cuatro entradas.
- Render QA `dep-dcm8tr942hec73dnvfi0` SHA `b85bd5f7d40a5e13c1f6999af57c3f417cfdacc2`; disponibilidad y MySQL Hostinger conectado. Identidad, scope y rama QA acreditados.

## Matriz real

Empresa QA A (ID 1) y empresa sintética QA B (ID 196). Marcas, colores, galerías y productos no comerciales distintos, precio ERP A L10.00 y B L160.00, una unidad por variante. Dos imágenes de ensayo por producto y dos imágenes reales del proveedor QA por categoría; imágenes y datos de ensayo reversibles, sin presentar contenido sintético como catálogo comercial.

| Entrada | Identidad, marca, tema y catálogo | Galerías y geometría | Carrito | ERP |
| --- | --- | --- | --- | --- |
| Dominio propio A | PASS | PASS | PASS | PASS dashboard |
| Subdominio A | PASS | PASS | PASS | PASS dashboard |
| Slug A | PASS | PASS | PASS | PASS dashboard |
| Slug B | PASS | PASS | PASS | PASS categorías, dashboard denegado |

Las cuatro entradas acreditaron portada, categoría/listado de categorías, catálogo, ficha y relacionados; seis superficies con carrito durante 16 anchos (320, 360, 375, 390, 412, 414, 430, 480, 768, 1024, 1280, 1440, 1920, 2048, 2400 y 2560 px). **432** comprobaciones ejecutadas de desbordamiento (384 combinaciones únicas y 48 repeticiones); no se confunde con cobertura histórica de la matriz. Se observaron **32 rotaciones**, con regreso a la primera imagen y geometría estable, dos cambios por superficie, 4.765–4.999 ms, imagen decodificada, ampliación fija y foco visible. Se conservaron las rutas públicas sin /tienda, el título empresarial, el ERP como fuente de precio/stock e imágenes y el marco circular dinámico del tema.

Carrito: cuatro entradas acreditadas, contexto real de A/B alternado en el mismo navegador, 4 respuestas HTTP 200 de hidratación con IDs y cantidades exactos. Vaciar A no afecta a B y viceversa. No se confirmó ningún pedido, cobro ni movimiento de existencias. ERP: misma identidad sintética en dos empresas; tres entradas A /dashboard con contexto 1, B /categorias con contexto 196, permisos Categorias:Ver y Categorias:Editar, ausencia de Dashboard:Ver; navegación explícita al dashboard redirigida a la ruta permitida. No selector ni ID manual; contexto ajeno y acceso de plataforma denegados por servidor.

## Rendimiento: muestras reales QA, no SLA de producción

Chromium de Actions a 390 px; medición de resolución y navegación hasta marca y foto decodificada. Sin extrapolar a carga concurrente ni usuarios reales; readiness Render previamente comprobado (1,477264 s y 1,236194 s). 
| Entrada | Resolvedor 1/2 ms | Primera portada ms | Repetición ms | FCP 1/2 ms |
| --- | ---: | ---: | ---: | ---: |
| Dominio A | 861 / 939 | 2606 | 1807 | 1288 / 496 |
| Subdominio A | 853 / 906 | 1943 | 1826 | 632 / 520 |
| Slug A | 845 / 843 | 1912 | 2063 | 612 / 756 |
| Slug B | 834 / 844 | 1785 | 1845 | 476 / 532 |

Ocho consultas de resolvedor (834–939 ms), ocho navegaciones (1,785–2,606 s; repeticiones 1,807–2,063 s). Todas bajo umbral de prueba de 18 s; dos recargas más rápidas y dos más lentas. No se promete velocidad de arranque frío; el diagnóstico histórico de producción P5 no fue reabierto.

## Trazabilidad de las ejecuciones complementarias

1. [Primera LIVE 51510874658](https://github.com/solqaryn/Solqaryn/actions/runs/51510874658/job/159191726602), SHA `986518f028f9d6819e01439edafd46358ffd95b2`: aprobadas cuatro entradas, catálogo, 32 rotaciones, 16 muestras y 368 controles de geometría; 3 carritos. Falló localizador de carrito B por tiempo de espera (sin causa exacta demostrada). [Artefacto 17738700034](https://github.com/solqaryn/Solqaryn/actions/runs/51510874658/artifacts/17738700034), SHA-256 `28135de4e43a09bfafcf0f0ec8d84705b893ece0b13bb0a0438fa458d7c29c50`, 13 capturas reales; las métricas se recuperaron de logs de dicha corrida.
2. [Segunda LIVE 51512855124](https://github.com/solqaryn/Solqaryn/actions/runs/51512855124/job/159198169679), SHA `6577258e4a57f0b9e88f7681c0fb12dbb7cf0ac7`: PASÓ carrito B, aislamiento y 64 controles adicionales de ancho, tres accesos ERP A (8.768/11.884/11.763 ms). Falló expectativa de ruta B: /perfil se esperaba incorrectamente; el contrato real del rol Categorías indica /categorias. [Artefacto 17737129968](https://github.com/solqaryn/Solqaryn/actions/runs/51512855124/artifacts/17737129968) SHA-256 `4875f80abd13e6e28ea0cb62b9008498732fa14faba257ffa06f93e7f60be985`, dos capturas de los carritos.
3. [Tercera LIVE 51513958492](https://github.com/solqaryn/Solqaryn/actions/runs/51513958492/job/159201735360), SHA `a2c9dd22f07f9b162922fa1cc6754fa6b1102959`: SUCCESS, `P6_STAFF_B_ROLE_ROUTE_PASS empresa=196 ruta=/categorias ms=8660`, `P6_STAFF_B_DASHBOARD_DENIED_PASS` y `P6_STAFF_B_FINAL_PASS`. [Artefacto 17737829182](https://github.com/solqaryn/Solqaryn/actions/runs/51513958492/artifacts/17737829182) SHA-256 `de3bec9f53b081815922f95302602ddfa05a7da6f3e6b3dfdadd40ff45692222`: JSON verificado, empresa 196, ruta permitida, denegación dashboard, dos permisos exactos y respuestas 200 de acceso/contexto/permisos. No se afirma que las dos primeras corridas completas hayan sido exitosas; se acreditan subcontroles y revalidación dirigida del faltante contra el mismo runtime.

## Restauración comprobada

Tres restauraciones con PASS. Conciliación inicio/fin: publicaciones activas 0, cuentas históricas de cliente 2, usuarios 263, membresías 287, migraciones 130. Las primeras dos rondas retiraron cuatro imágenes de proveedor cada una (8/8 recibos DELETED verificados, journal temporal retirado). Tercera `P6_FINAL_STAFF_CLEANUP_PASS catalogs_untouched=1 no_provider_writes=1`; `P6_PASSWORD_FILE_ABSENT`. Cuatro consultas de resolvedor posteriores: 404 en las tres modalidades A y slug B, respectivamente 0,775 / 0,542 / 0,698 / 0,842 s en orden slug A, subdominio A, dominio A, slug B. Sin cambios de inventario, permisos históricos o publicaciones finales; no credenciales funcionales de ensayo activas. **Cierre administrativo confirmado (24 dic., 05:41 HN):** el secreto sintético temporal ya no figura en el entorno QA de GitHub; se verificó tras recargar la configuración y se conservó la clave de auditoría QA. Sin pendientes administrativos dentro del alcance.

Cierre limitado a la evidencia descrita. No produce garantía absoluta contra defectos futuros ni sustituye validación previa al paso a producción.
