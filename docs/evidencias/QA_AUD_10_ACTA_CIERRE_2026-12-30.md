# AUD-10 — recorrido comercial visual único en QA

Fecha: 30-12-2026, Honduras. Alcance de matriz: fila 89, orden 81. Resultado técnico acreditado; el estado Certificado de la matriz se registra solamente tras aprobación del gate documental. QA exclusivamente.

## Prueba delimitada y evidencia causal

- Producto exacto en QA: `9a636bb7c76b278c1d6f0c8004c10f935a24b5c5`. Prueba aislada [52767031174 / job 163321919992](https://github.com/solqaryn/Solqaryn/actions/runs/52767031174), ZIP 18247634233, SHA-256 `af8227cf0b6c6e63f6ee50f67bf53f2f6d9d6f650553ed988544a6fa9a8f3cbd`. Pedido/factura/abono 1, total HNL 137,25, saldo 112,25; FIFO, stock A 3→2, B=3; aislado, no confundir con LIVE.
- Regresión coordinada 52767031549 (3541 backend; 3 MySQL; frontend 73+99 y 4 navegador; 649,73 kB). No declarar aprobado el smoke histórico del binding VPS. Raíz QA corregida con aprobación explícita y verificación HTTP 200 independiente; acceso administrativo canónico y navegador compartido permanecen en AUD-11.
- Regla telefónica estructural de Honduras activa en QA: ID 1, fuente 11, revisión 2, 57 rangos; API 200 y MySQL independiente. No valida titularidad ni efectúa SMS, WhatsApp o mensajes. Mínimos privilegios MySQL aprobados: 7 grants de tabla y 4 de columna, sin privilegios globales, de esquema, DELETE ni GRANT OPTION.
- LIVE [52851814878 / job 163611076489](https://github.com/solqaryn/Solqaryn/actions/runs/52851814878/job/163611076489), verificador `2e8c7af57767031ddccde1f7a6e1645efb7d2c1e`; backend Render QA `6d536bd5b34601fe5dc3274ee46a3bf68d07d19f` conectado a Hostinger MySQL QA; Vercel administrativo `d6b45339a4f7bcab578d1dfc4886b0691e5e75f2`, público código 9a636bb, paquete 27/27 archivos y siete funciones. Preflight seis combinaciones A/B: código, alcance, canónicas, noindex y HTTPS. Uso de dos hostnames externos sintéticos en una sola zona registrable; no acredita dos zonas registrables independientes ni cookies entre sitios independientes.
- Retos DNS reales obtenidos por API antes de publicar, acreditación de ambas empresas sintéticas; el actor de plataforma se revocó inmediatamente. Primero 52851406177 fue detenido por identidad en el Scope Gate, después 52851639538 por espacio al final del archivo. Ambos antes de navegador y sin compra. 21/21 controles de guardas, Scope Gate, integridad de archivos y paquete aislado aprobados en el tercer intento; no se omitieron controles.

## Recorrido y conciliación

| Verificación | Resultado |
|---|---|
| Registro/sesión cliente sintético, carrito, checkout, teléfono oficial y cotización fiscal | Pedido 29, sin reserva ni cobro en checkout; producto HNL 100, envío HNL 37,25; recibo HNL 137,25. |
| Slug, subdominio, dominio propio | Una sola creación por slug; las otras dos modalidades autentican el mismo cliente y leen el mismo pedido 29. No son tres compras. 390 px. |
| ERP A | Confirmación y reserva; factura 68 sin abono automático; abono interno 16 de HNL 25,00, saldo HNL 112,25. Pérdida deliberada de respuesta y recuperación idempotente: exactamente un abono. 1280 px. |
| Aislamiento y seguridad | Empresa B no obtiene pedido A (403/404); cliente A no entra a B (401). Sin pagos externos; dos negativas. |
| MySQL independiente 15/15 | Pedido/línea/instantánea teléfono una vez, factura/abono únicos, reserva causal convertida en venta; A stock 2, B stock 3, reservas y tránsito cero. FIFO capa 3→2 costo unitario 30, una asignación valorada y costo venta 30. B no tiene pedido ni factura. |
| Reversa y conservación | Se reutiliza evidencia diferenciada ya certificada QA-FN-06 P2: [51172050647](https://github.com/solqaryn/Solqaryn/actions/runs/51172050647) liberación de reserva y anulación válida una vez; stock 3/0/3. El nuevo pedido 29 queda histórico archivado, no se declara reversal de su factura o abono ni se repite compra. |

ZIP LIVE oficial 18283311784, SHA-256 `2fca94fe6ecd1935c1589f32e901519e678d2c782ee155573e5216f67e209110`. Descarga verificada; seis PNG revisadas, checkout y cuenta en 390 px, reserva, factura y recuperación de abono en 1280 px; no equivale a barrido completo de rutas/resoluciones. JSON de navegador SHA-256 `785f3eba71ceedb4e5371dc2712d3319888e1564ba5a835330026c9e384ef392`. Conciliación SQL SHA-256 `d6901192bbea5ad5613c57cdda31bc5107fc6989f588e7152aec8d0f46730725`. Evidencia de retos `7ceb3d8ca3aedfa8814219366602d97fb24c6a87f4908ed7b20993c57bd3272a`; publicación verificada `784bfa36eace533586f555138e78c5b465e20fb1500fc15d12aa6016a1cdc151`.

## Limpieza y restauración verificadas

- Tres actores revocados, dos empresas archivadas, clientes y sesiones revocados, permisos temporalmente concedidos retirados; publicación deshabilitada, historial preservado. Lease, credencial volátil y temporizador retirados/inactivos.
- GitHub ambiente QA: `QA_AUD10_EPHEMERAL` eliminado tras confirmación de GitHub Mobile; readback ausente, cinco secretos anteriores intactos.
- Ocho registros DNS nuevos eliminados: zona externa 8→2 y zona raíz QA 9→7; los originales conservados, incluida raíz QA corregida autorizada. Cuatro alias temporales retirados del único proyecto público QA; cuatro dominios originales conservados. No se tocó el dominio piloto preexistente.
- Render: cuatro valores originales comprobados de manera independiente. Deploy de restauración `dep-dcqoa3qjnfac7384ntpg` LIVE SHA 2e8c7af. Vercel variable original recuperada y mismo paquete 27/27, siete funciones, deploy `dpl_HW4jG18zMb4Mubq2Qdfe4NwuSQ5y` READY, aliases originales, sin error. Restauración efectiva, no sólo guardada.
- Readiness Render 200, DB conectada; health administrativo técnico 200 con SHA exactos. Raíz QA dos rutas sintéticas 404; despliegue técnico previo responde 302 hacia SSO de Vercel, sin otorgar contexto de tienda. Comprobación final SHA-256 `c7c65e1246305b3318e8e2320e010e46611f12984305199cb51fe4f18748871e`.

No se certifican proveedor externo, pasarela real, emisión fiscal legal, integración bancaria, migración final al VPS o acceso administrativo canónico. Sin compras, sin dinero externo, sin cambios DEV/main/producción. AUD-11 debe acreditar la identidad final y smoke del destino por separado. AUD-12 debe consolidar los nueve diferimientos autorizados sin convertirlos en certificados.
