# QA P5 — Acta técnica de acceso por dirección (2026-12-23)

**Dictamen: CERTIFICADO Y CERRADO en QA, sin pendientes dentro del alcance P5.** Las tres modalidades del tenant 1 y la entrada independiente del tenant sintético 196 están acreditadas. Verificación posterior: los dos secretos efímeros de la ejecución LIVE de GitHub desaparecieron de la configuración QA; la identidad de ensayo fue eliminada y la clave de auditoría QA permaneció intacta.

## Contrato
- Entrada única por correo o usuario y contraseña, sin ID ni selector al acceder desde dirección empresarial. El cliente usa su correo; personal el nombre de usuario registrado (puede ser correo). No se agrega una columna de identidad inexistente.
- El servidor resuelve publicación y empresa, rechaza identidad ambigua dentro del mismo tenant, credenciales incorrectas y membresías inválidas; jamás infiere otra empresa. Cliente: cuenta y pedidos propios. Personal: rol vigente y autoridad exclusivamente empresarial.
- Ticket opaco, criptográficamente aleatorio, limitado a 120 s y consumido atómicamente; origen y dirección asociados. El puente verifica origen HTTPS, conserva prueba solo en sessionStorage efímero de la pestaña administrativa, con CSP restrictiva/no-store, sin URL, sin JWT ni prueba en portal público; elimina antes de canjear y comparte una sola solicitud concurrente. Revocación, cambio de contraseña/rol y publicación revalidados; JWT fija empresaEntrada; renovación conserva contexto. El shell no cambia outlet de login antes de verificar empresa y salir de /login. El matcher de host público precede rutas administrativas.
- Acceso privado directo de operador de plataforma se conserva separado. Ninguna API administrativa abierta desde portal.

## Evidencia exacta
| Control | Resultado |
| --- | --- |
| Backend candidato y frontend | [51422083079](https://github.com/solqaryn/Solqaryn/actions/runs/51422083079); fixture erróneo corregido y revalidado [51422997309](https://github.com/solqaryn/Solqaryn/actions/runs/51422997309) |
| Autorización y Hostinger | [51424641092](https://github.com/solqaryn/Solqaryn/actions/runs/51424641092), [51424641019](https://github.com/solqaryn/Solqaryn/actions/runs/51424641019), esquema 148 tablas / 130 migraciones / 35 triggers, sin escritura |
| Frontend y dependencias | [51423749743](https://github.com/solqaryn/Solqaryn/actions/runs/51423749743); seis flujos dirigidos de navegador; npm audit cero avisos, sin modificación de Angular |
| Guardas completas y privacidad | [51432746690/job 158929636488](https://github.com/solqaryn/Solqaryn/actions/runs/51432746690/job/158929636488): lint integral y npm audit aprobados. Guardas históricas conservan navegación dinámica, marca comercial y unicidad por empresa, no global |
| Corrección de shell e inventario | [51433787672/job 158933245565](https://github.com/solqaryn/Solqaryn/actions/runs/51433787672/job/158933245565); 75 Node, 76 Angular, Chromium y compilación completa aprobados; 151 registros estáticos y dos matchers públicos distintos |
| LIVE API | Tres direcciones tenant 1, slug tenant 196, rol cambiante, membresía revocada, renovación vinculada, acceso a otra empresa/plataforma negado, credencial errónea/colisión negadas, dos cuentas de igual correo aisladas; canje directo y repetición bloqueada |
| LIVE Chromium desplegado | [51432906966/job 158935406880](https://github.com/solqaryn/Solqaryn/actions/runs/51432906966/job/158935406880) **PASS 4/4**: dominio propio, subdominio y slug tenant 1 → /dashboard; misma identidad tenant 196 → /perfil por su rol sin permiso de Dashboard. Cada contexto verificado por API; sin selector. No se produjeron cobros ni mensajes. |
| Limpieza | P5_LIVE_CLEANUP_PASS; 0 publicaciones activas, 0 identidad temporal, 263 usuarios, 287 membresías, 2 cuentas cliente, 130 migraciones. Archivo de credencial sintética y ambos secretos de ensayo retirados. |

API Render QA `3995e844d86e0b194a62355c937c1e678f788cc2`, deploy `dep-dcm2g861egvs73dmbvng`. Web pública Vercel QA `dpl_AaSTsFdgfjHxCYXsDVFAjroezD1q`, paquete `main-OVY5LBD4.js` SHA256 `82ef28275d41ccabdf16672958fcc03b6310689c046c616a32b7629603c0f46f`. Administrativo Vercel QA `265b27e354b72e63cf8748d0cdaf0f0438e73158`, deploy `dpl_DLtXWG9RRhEPdhtwN4AYzeaxfTTJ` READY. Cambios finales de frontend administrativo y guardas no exigieron reconstruir backend ni paquete público. No DDL, DNS, Main, producción real, Aiven ni servicio pago.

La certificación de alcance P5 no equivale a una auditoría absoluta de todos los sistemas; los controles integrales históricos de frontend encontrados se actualizaron sin aflojar seguridad. Las corridas integrales redundantes se distinguen de las pruebas dirigidas aprobadas.
