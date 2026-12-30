# Acta técnica de cierre AUD-03 — QA-UI-02 contraste y temas residuales
**Fecha local:** 29-12-2026 HN. **Alcance:** exclusivamente QA. Dictamen técnico favorable condicionado al gate de cierre documental y smoke anónimo de esta revisión; no contabilizar antes de su PASS.

## Continuidad y cobertura
Se preservan el cierre QA-UI-02 de 150 rutas y 36 controles de foco, el editor de 19 paletas VIS02.1, el acta VIS-05 de 17 pares semánticos (6 de texto obligatorios en guardado, foco y derivados) y VIS-07 de 80 controles de editores/portales y empresas A/B. No se repiten las 150 rutas ni se infiere WCAG integral.

| Grupo | Evidencia nueva | Run/artefacto |
|---|---|---|
| Vista previa local ERP/web, escritorio/móvil | 19 paletas, 76 muestras, contraste computado | 52646695455 / 18197927274 (4 grupos verdes) |
| Aplicación real en Chromium aislado, plataforma y empresa | 12 recorridos, seis temas incl. oscuro, cabecera, menú, pie, carga, error, foco y recuperación | 52646695455 / 18197927274 (12 casos verdes) |
| Negativo y movimiento reducido | Guardado bloqueado, comparación guardada sin cambio persistido, animación desactivada | 52647302793 / 18197497694 |
| Catálogo oscuro | Carga/error/búsqueda por Tab, foco, recuperación | 52647302793 / 18197497694 |
| Pestañas patrimoniales | Dos estados, dos anchos, primario y botón diferentes; contraste y foco | 52647095966 / 18197571875 |

Total: 19/19 casos dirigidos aprobados. Umbrales: 4,5:1 texto normal; 3:1 texto grande, icono y foco. La medición se hace con los colores realmente computados y las superficies sólidas de la interfaz, no por inferencia de una paleta nominal. Alcance del lector: estructura DOM/ARIA, etiquetas, estados y teclado; no ensayo de lectores de pantalla físicos. El zoom nativo de AUD-02 se preserva.

## Corrección causal
Baseline 52645278129: cinco casos plataforma verdes, cuatro grupos incompletos por medición anterior al cambio de vista, negativo bloqueado por grupo Texto cerrado. Contraste oscuro insuficiente en texto de diálogo (1,10:1), pestaña no seleccionada (1,16:1) y mensaje de error patrimonial (2,58:1), con refresco en transición de estado. En c480d51ed2cf4ae36bca76512924c14fb759248c se actualiza el token de texto de diálogo Material y se conservan colores temáticos canónicos y pares botón/foreground en pantalla patrimonial. Se estabiliza la medición de la vista y las transiciones finitas; no se modifica la paleta almacenada ni se flexibiliza ninguna aserción. Compilación 649,73 kB dentro del presupuesto. La corrección se acredita en los 12 recorridos, catálogo oscuro y selección de pestañas con colores independientes. Sin API, esquema, datos, RBAC ni otros cambios de producto.

Revisión funcional equivalente b2b74f9c737d226892aee12a342620d77004742c, Vercel administrativo QA READY dpl_7gQxwsh8qG4r6eonxaa5goFyvfa6, rama qa y aliases exclusivos QA. Ventana compartida recargada y login visible sin 403; sin introducir credenciales. Render backend, portal público, MySQL, R2 y producción real intactos. El gate verifica fuentes históricas exactas, ZIPs y resultados, ausencia de cambios externos, identidad de frontend/backend, readiness y negativa anónima.

## Límites y continuidad
No se guardaron paletas, no se hicieron compras ni operaciones de negocio. AUD-11 permanece pendiente de autenticación real; fixture autorizado en Hostinger no activado por bloqueo de acceso, no usuario ni secreto creado. No se afirma WCAG integral, cumplimiento de tecnologías no probadas ni autorización de producción. Matriz tras PASS: 65/83 (78,31%), 9 diferidos y 9 pendientes activos; siguiente AUD-04.

[Auditoría JSON y huellas](QA_AUD_03_AUDITORIA_FINAL_2026-12-29.json).
