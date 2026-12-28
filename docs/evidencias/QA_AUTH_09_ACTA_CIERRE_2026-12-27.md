# SOLQARYN QA — AUTH-09: cierre funcional y mediciones de concurrencia

**Fecha:** 27 de diciembre de 2026 (Honduras), 28 de diciembre UTC.  
**Estado:** certificado en el alcance funcional QA y evidencia de concurrencia; excepciones de rendimiento del nivel gratuito y acceso original VPS diferidas por decisión expresa del propietario. No certifica un SLA ni autoriza producción.

## Evidencia de recorrido real e integridad

| Ámbito | Entorno probado | Accesos válidos | p95 login | Máximo recorrido | Evidencia |
|---|---|---:|---:|---:|---|
| Empresa | Hostinger QA | 3/3 | 1.147 s | 1.192 s | [52197564771](https://github.com/solqaryn/Solqaryn/actions/runs/52197564771) |
| Plataforma | Render/Vercel QA | 3/3 | 19.049 s | 21.523 s | [52220479175 / 161484971541](https://github.com/solqaryn/Solqaryn/actions/runs/52220479175/job/161484971541) |
| Cliente | Render/Vercel QA | 3/3 + registro | 16.106 s | 17.894 s | [52223382847 / 161494295571](https://github.com/solqaryn/Solqaryn/actions/runs/52223382847/job/161494295571) |

El perfil empresarial se acreditó en el VPS. La identidad sintética de plataforma validó perfil, configuración global, negación de permisos no asignados y redirección de ámbito. El cliente sintético se registró por el formulario normal y autenticó tres sesiones concurrentes independientes: 16106/17894, 10834/13125 y 6488/10295 ms (login/recorrido). Perfil exacto, slug correcto y cierre de cada sesión verificados. Pre/postflight aprobados. Cinco segundos de recorrido y 2.5 segundos de p95 se mantienen como presupuesto de referencia para VPS; los resultados de Render no cumplen dichos límites. El propietario aprobó que la latencia del servicio gratuito no frene la matriz, y ordenó documentar las comprobaciones de rendimiento y accesos que dependan de intervención externa. No se acredita arranque frío medido ni p95 VPS de plataforma/cliente; se deberán validar antes de la consolidación definitiva.

## Fuentes y despliegues

- Backend Render QA `e64f7073f998acf30e5835622384b8b172b2631e`; administrativo Vercel QA `624063b0df00a5fbf83eb71d299e4228e3bdca26`; portal público Vercel QA `03a1264991a04a7dd82d8c39b00ec8ec46487dff`. Pre/postflight cliente verificaron identidad administrativa/API, readiness de Render, noindex, rechazo de API administrativa desde portal y dirección principal exacta del slug.
- [Alias público: 72/72](https://github.com/solqaryn/Solqaryn/actions/runs/52221732370) y [equivalencia exacta](https://github.com/solqaryn/Solqaryn/actions/runs/52222163219). El portal servía la publicación sin devolver su principal; se corrigió sólo el alias QA por slug.
- [Recuperación táctil 26/26](https://github.com/solqaryn/Solqaryn/actions/runs/52217706889) y [smoke independiente aprobado](https://github.com/solqaryn/Solqaryn/actions/runs/52217428992). No se repitieron los casos ya aprobados; la visual fue aprobada por Javier, logo R2 y favicon PNG confirmados en el administrativo de Vercel.
- El entorno original Hostinger conserva revisión independiente y su incidencia 403 de ventana compartida no se da por resuelta; Vercel QA ofrece acceso al formulario administrativo compartido. No se alteraron DNS, producción ni protecciones generales.

## Limpieza y próximos pasos

Cuenta y sesiones sintéticas de plataforma revocadas, permiso temporal retirado; intentos de cliente C sin alta y D con registro correcto, cuenta D desactivada y versión de credencial incrementada, sesiones revocadas y publicación retirada. Confirmados `QA_CLIENT_CLEANUP_PASS` y `QA_CLIENT_TIMER_STOPPED` en Hostinger. Se eliminó el secreto temporal anterior del entorno GitHub QA y se verificó su ausencia tras recarga; el cliente final generó la contraseña sólo en memoria. No se modificaron usuarios reales, pagos, datos de producción ni base histórica.

Se deja constancia de cierre funcional AUTH-09 en la matriz QA, con excepción explícita de rendimiento/traslado definitivo, y se continúa al siguiente punto por orden del propietario. Pendientes externos en [registro único](../QA_MATRIZ_PENDIENTES_AUTORIZADOS.md).
