# SOLQARYN – Acta de verificación de acceso, identidad y autoridad en QA
**Fecha:** 25 de diciembre de 2026, Honduras. **Alcance:** corrección previa a UX-05; matriz original 14/83, sin incrementar el conteo.

## 1. Resultado y alcance
La sesión neutral de plataforma no exige ID, selector ni membresía empresarial. El administrador maestro tiene 23 permisos globales explícitos y 239 permisos de revisión; la revisión temporal usa contexto empresarial autorizado, revocable y auditado. Los administradores empresariales tienen exclusivamente los módulos y acciones habilitados por su plan. Las cuentas limitadas no heredan autoridad de plataforma ni de otra empresa.

## 2. Controles acreditados
| Control | Evidencia y resultado |
|---|---|
| Acceso maestro y permisos globales | Login administrativo real confirmado por el propietario; API de QA: 23 permisos globales, 239 de revisión, catálogo con 31 módulos, acceso empresarial neutral rechazado 403. |
| Usuario global limitado | API: un permiso RolesPlataforma:Ver, rechazo de configuración y empresa. Chromium: acceso solo a Roles y permisos. |
| Empresa con plan limitado | Empresa de prueba B, cinco módulos explícitos: Usuarios, Roles, Permisos, Dashboard y Ventas. Administrador: 45 acciones efectivas, Productos y otra empresa rechazados. |
| Delegación y empleado | El administrador creó un rol que concede Dashboard:Ver y Ventas:Ver; intento de Producto rechazado 403. El empleado vio solo esos módulos, no usuarios ni roles, no empresa ajena. |
| Revocación y conversión | Revocar y restaurar permiso delegado cambió autoridad efectiva; conversión expresa a empresa revocó sesión global anterior y conservó la nueva autoridad estrictamente empresarial. |
| Revisión temporal y regreso | Chromium abrió una empresa autorizada, verificó menú, icono SVG institucional, nombre accesible y ausencia de desbordamiento a 320, 390 y 1280 px. Confirmó salida y volvió a plataforma. API rechazó contexto ajeno y sesión revocada. Propietario confirmó regreso. |
| Logo global | Guardado independiente con autorización de plataforma, sin EmpresaId ficticio ni modificación de imágenes empresariales. Pruebas dirigidas backend/frontend y guardado real confirmado por el propietario. |
| Base, auditoría y privilegio mínimo | Dos migraciones ensayadas sobre restauración aislada, aplicadas y conciliadas exclusivamente en QA; 151 tablas, 134 migraciones, 35 triggers. TLS y auditoría Hostinger aprobados; grants delimitados a las tres tablas nuevas. |
| Limpieza | Cinco cuentas sintéticas bloqueadas/inactivas, 0 asignaciones globales activas, 0 membresías activas y 0 sesiones de revisión vigentes. Credencial temporal en GitHub QA eliminada y archivos locales de credenciales retirados. |

## 3. Evidencias independientes y regresión causal
- Chromium QA desplegado: cuatro perfiles aprobados, seis capturas, revisión temporal y salida confirmadas. Ejecución 51751001090, trabajo 159985301122. Las capturas documentan navegación y contexto; algunas corresponden a transición de modal o carga de pantalla, no a una certificación estética exhaustiva de todos los estados del ERP.
- CI integral 51756187671: 3,039/3,039 pruebas backend; 73/73 recorridos públicos y 99/99 recorridos visuales institucionales. Se reemplazaron diez simulaciones antiguas de administrador sin permisos por 239 pares de módulo y acción cotejados con QA; no se restauró el acceso implícito.
- Barrido 51753221414: tres grupos completos (12 anchos), grupo ancho 152/153; recuperación causal 51759549796: 24/24 controles de proveedores (seis por cada grupo), incluyendo el caso exacto de navegación y descarte previamente fallido. Los resultados previos se conservan por equivalencia del código funcional; no se repitieron los controles no afectados manualmente.
- Identidad: 51753221044, 14 pruebas unitarias frontend, dos recorridos Chromium, compilación y backend dirigido aprobados. La corrección evita solicitar identidad de plataforma antes de resolver la ruta pública.
- Referencias: [Chromium desplegado](https://github.com/solqaryn/Solqaryn/actions/runs/51751001090); [CI integral](https://github.com/solqaryn/Solqaryn/actions/runs/51756187671); [recuperación proveedores](https://github.com/solqaryn/Solqaryn/actions/runs/51759549796); [identidad dirigida](https://github.com/solqaryn/Solqaryn/actions/runs/51753221044).

## 4. Publicación y límites del cierre
Frontend administrativo QA: commit da78c3355cc8780a26df3dc4a51d9833101273c6, despliegue Vercel dpl_H4N8kvbXdYkNtCKNgq9PNEAgqakd, READY, rama qa. El acceso habitual respondió HTTP 200 con TLS validado, y el navegador mostró logo SOLQARYN, campos de usuario y contraseña sin ID ni selector. El backend QA aprobado permanece activo y su código no cambió en esta publicación.
- El proyecto público separado no se sustituyó ni se cambió su DNS. Desde la conexión de comprobación, el dominio público devolvió HTTP 403; no se acredita disponibilidad de ese dominio en este acta. La regresión pública aislada de 73 casos sí está aprobada. No se modificaron reglas de publicación para ocultar ese resultado.
- La indicación de bienvenida previamente guardada en configuración global se revisará durante el bloque de configuración, sin sobrescribirla por inferencia.
- Se conserva un pool de dos empresas sintéticas existentes, A con 31 módulos y B con cinco módulos; máximo cuatro ante necesidad demostrada. No se eliminaron históricos. Las cuentas sintéticas permanecen revocadas.
- No se certifican aún las mejoras visuales nuevas de configuración global/empresa, iconos sin leyendas, auditoría global homologada, TikTok ni autoridad contractual de modalidad de publicación. Son el siguiente bloque acordado antes de UX-05. La automatización transversal conserva reglas y valores.
**Resultado:** certificado el alcance funcional de acceso, usuarios, roles, permisos, aislamiento, logo global y retorno a plataforma en QA. No equivale a certificación estética integral ni a promoción productiva. La matriz maestra permanece en 14/83; producción, DNS, main y dev intactos.
