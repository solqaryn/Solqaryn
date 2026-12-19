# QA-FN-02 P1 — cierre en QA: cobros, menú y filtros

**Estado:** P1 y la corrección transversal de navegación verificados en el QA desplegado, dentro del alcance acordado. **No** se declara cerrado el bloque completo QA-FN-02.

- Aplicación servida por ambas capas: `9611ae701a4aa1d1e3d0615cd5fed20454428de9`.
- [Cierre obligatorio, CI coordinado](https://github.com/solqaryn/Solqaryn/actions/runs/50494425281/job/155807497877): frontend, backend, higiene y cierre en verde sobre `24c89c83965cdd04f11d8c4a072f94e23d4a1235`. El único delta entre ese commit y la aplicación desplegada es el workflow LIVE; código, esquema y configuración de aplicación sin cambios.
- [Render QA](https://dashboard.render.com/web/srv-dc3390c0916s73fi7q30/deploys/dep-dcj8qh8n74is73b19tbg), [Vercel personal QA](https://vercel.com/solqaryn-platform/solqaryn_qa/HxT3Hb6i4Ye46t6tsSZ6VvVmQmos) y [dominio QA](https://solqarynqa-nu.vercel.app). Sin promoción a producción ni migración de base de datos.
- [Auditoría Oracle de Aiven](https://github.com/solqaryn/Solqaryn/actions/runs/50493365606): contrato físico exacto en lectura, cero escrituras. [Cuatro barridos originales](https://github.com/solqaryn/Solqaryn/actions/runs/50491014273) verdes individualmente en el candidato anterior (reutilizados, el run original no pasó frontend). La corrección posterior de frontend pasó [1,225 pruebas y compilación](https://github.com/solqaryn/Solqaryn/actions/runs/50492027076/job/155796527349) y [Chromium dirigido](https://github.com/solqaryn/Solqaryn/actions/runs/50493663723) con respuestas simuladas.

## Evidencia autenticada después del despliegue

[GitHub Actions LIVE](https://github.com/solqaryn/Solqaryn/actions/runs/50497143014/job/155812217821), commit de arnés `359c888f31afdb635139b805dac9de252149f431`:

| Alcance | Resultado |
| --- | --- |
| Identidad y disponibilidad | Render y proxy QA sirvieron la misma versión, con base disponible. |
| Autenticación | Acceso anónimo rechazado; se comprobó la autoridad de la empresa y los permisos de la sesión QA. |
| Cobro y CxC (P1) | La API rechazó marcar el borrador como pagado sin cobro, con lectura de CxC y recuento de ventas sin cambios. La prueba fue deliberadamente negativa; no registró una venta ni hizo un cobro real. Cobros parcial/total, anulación, reintento y concurrencia se probaron en [MySQL aislado 28/28](https://github.com/solqaryn/Solqaryn/actions/runs/50490008497), no con escrituras en QA compartido. |
| Menú y filtros | En Chromium de escritorio el menú permaneció visible mientras se revalidaban los permisos. En móvil volvió a abrir y marcó Productos como sección activa. Productos abrió sin filtros heredados; tanto el listado como las opciones respondieron desde QA y no se reportaron escrituras de negocio. |

Cobertura de cobros externos, notas de crédito y períodos cerrados no ampliada por este cierre; se mantiene el alcance de pasos posteriores de QA-FN-02.
