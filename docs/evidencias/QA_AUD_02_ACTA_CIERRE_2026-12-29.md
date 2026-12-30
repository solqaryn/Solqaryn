# Acta técnica de cierre AUD-02 — QA-UI-03 responsive integral
**Fecha local:** 29-12-2026 HN. **Alcance:** QA exclusivamente. Dictamen técnico favorable condicionado al gate de cierre documental y smoke anónimo de esta revisión; no contabilizar antes de su PASS.

## Matriz residual
Se conservaron las 150 rutas históricas ya conciliadas en AUD-01. El barrido histórico 51992639631 aportó cuatro grupos de 153 casos, 612/612, en los 16 anchos oficiales; no se simula su nueva ejecución. El delta de AUD-01 se concilia con 480 comprobaciones específicas: 10 recorridos, 3 estados por recorrido, 16 anchos de 320 a 2560. Se comprueban límites, overflow exterior e interno, controles contenidos o scroll horizontal acotado, tamaño táctil mínimo y recortes.

| Grupo | Casos validados | Run/artefacto exacto |
|---|---:|---|
| Activos fijos: carga, error y ausencia confirmada | 48 | 52637045953 / 18192184944; caso verde individual, job global rojo |
| Roles, expediente lote y expediente serie | 144 | 52638995394 / 18193348641; tres verdes individuales, job global rojo |
| Documental, telefonía, monetario, fiscal, tipos de cambio y consulta de referencias | 288 | 52639962692 / 18194323072; 6/6, SUCCESS |
| **Total** | **480** | 30 estados únicos × 16 anchos |

## Zoom nativo y teclado
Chrome real, 1280×900 ventana exterior constante, DPR 1→2 y viewport lógico 1280×813→640×406 por Ctrl+0 y cinco Ctrl+= a través de X11, no CSS zoom ni emulación. Roles: run 52639962783 verde individual; reintento, Tab/Shift+Tab, Escape conforme al modal, cierre y retorno de foco. Corrección causal del catálogo: run 52641691111 demostró que la entrada original se volvía inactiva al cerrar; el tooltip Material había consumido el primer Escape. Se captura el botón del evento antes de deshabilitarlo y se devuelve el foco después del render únicamente si sesión, contexto, permiso, conexión y ausencia de otro diálogo siguen vigentes. Sin modificación de contratos, API, RBAC, estilos, datos, backend o esquema.

Candidato a7b6b213ea9c441e46ec49ad4863f478cc0429ef: 52642488337 SUCCESS, build 649,59 kB y dos recorridos completos al 200% (plataforma y consulta empresarial, sin autoridad global). Foco visible, sin cobertura y dentro del viewport, reintento, cancelación, Escape/cierre, retorno al botón y ninguna escritura; 2/2 nuevos más Roles previamente aprobado = 3/3. Artefacto 18194719245. Regresiones dirigidas de correo/automatización e identidad (52642488322, 52642488294) aprobadas. Render no se modifica; sólo el frontend administrativo dedicado de Vercel QA dpl_FsBDUThQjTMNpnpeGu2nYoBGRii2, READY, exacto SHA, rama qa, aliases de QA. Ventana compartida recargada y formulario de acceso visible sin 403 a las 18:12 HN; no se ingresaron credenciales.

## Seguridad y límites
Respuestas sintéticas aisladas en Chromium local; la alerta de políticas inválida del arnés inicial se corrigió según DTO real, sin suprimir alertas del producto. No se hicieron operaciones de negocio ni compras. Se conservan las verificaciones verdes por equivalencia del código y cierre de retorno de foco causal. No se certifica WCAG integral, otro entorno ni autenticación real con clientes. AUD-11 mantiene 401 de actor histórico y bloqueo Hostinger de inicio de sesión; el propietario autorizó fixture QA temporal, no pudo activarse, sin nuevo usuario/secreto. El gate incluye readback de SHA servido, readiness, negaciones anónimas y login visible sin intento autenticado. Matriz sólo tras PASS: 64/83 (77,11%), nueve diferidos y diez activos; siguiente AUD-03; no autoriza producción.

Evidencias exactas y huellas: [JSON de auditoría](QA_AUD_02_AUDITORIA_FINAL_2026-12-29.json).
