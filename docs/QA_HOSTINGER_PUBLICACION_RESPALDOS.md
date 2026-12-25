# Contrato de aceptación QA — publicación y respaldos en Hostinger

**Estado: candidato en desarrollo; no certificado ni desplegado.** La migración de Render/Vercel a Hostinger queda fuera de esta ejecución hasta autorización independiente tras cerrar la matriz. Producción/main, DNS real, VPS real y datos de empresas no se cambian por este documento. No se adquieren servicios adicionales.

## 1. Modalidades y verificación independiente

| Control | Requisito para aprobar |
| --- | --- |
| Titularidad comercial | TXT de SOLQARYN único por empresa/dominio, comprobado en dos resolvedores DNS independientes (y revisar propagación autoritativa ante discrepancia). No es un desafío ACME. |
| Apuntamiento | A del hostname exacto coincide exclusivamente con ingreso VPS configurado por plataforma. AAAA solo si IPv6 está expresamente habilitado y funciona extremo a extremo. Un A/AAAA inesperado impide activar. |
| HTTPS | El certificado vigente identifica el hostname exacto (SAN, cadena de confianza) y el servicio responde a través del ingreso autorizado. No se acepta una cadena inválida, un certificado de otro hostname ni una redirección arbitraria. |
| Publicación | La empresa está activa y dispone de modalidad contratada, habilitada y, cuando es pública, publicada; el acceso privado se evalúa de forma independiente. La ruta canónica debe ser una modalidad habilitada. |

Los dominios propios permanecen, por defecto, en el proveedor DNS vigente de su propietario. No es necesario transferir dominio, cambiar nameservers ni pedir credenciales del registrador. El TXT de titularidad no es `_acme-challenge`. Para un hostname individual se usa HTTP-01 a través del puerto 80, después de comprobar titularidad y apuntamiento; el proxy entrega únicamente el desafío hasta verificar HTTPS. El comodín de subdominios administrados por SOLQARYN requiere DNS-01 con credencial de mínimo alcance o validación delegada a una zona específica, en un componente separado. No se entrega una credencial de DNS global al aplicativo ni al inquilino. El slug usa el certificado de la raíz pública, sin un certificado por empresa. No activar comodín ni DNS-01 hasta disponer del procedimiento de renovación y de autorización para la zona concreta.

La selección de proveedor es administrativa y las pruebas de un proveedor no acreditan otro. En QA, Render/Vercel siguen disponibles como transporte temporal. En el futuro VPS: proxy TLS expone únicamente 80/443, controles de Host/SNI, gateway público con allowlist, administrativo en host independiente, API y MySQL por red privada Docker, sin Docker socket al código de aplicación, sin acceso directo a MySQL desde Internet. Verificar que un hostname no registrado, un slug no autorizado, un certificado expirado o un dominio cuya titularidad se pierde fallen cerrado. La ruta `/acceso` no comparte ni revela catálogo, identidad administrativa ni sesión de otra empresa.

## 2. Tres capas de recuperación no intercambiables

| Capa | Alcance y criterio |
| --- | --- |
| Respaldo por empresa | Exportación cifrada y autenticada, lista de tablas/columnas explícita, adjuntos reales propios, exclusión de credenciales, secretos, sesiones y datos de otras empresas. Agenda semanal o solicitud según plan, solo actor empresarial autorizado; restauración de prueba aislada. No restaura directamente una base activa. |
| Recuperación de aplicación | Copia consistente de base de datos, archivos privados, configuración de despliegue y versión de código; preservar llaves bajo custodia independiente. Ensayar restauración integral en entorno descartable. Un archivo almacenado en el mismo VPS no protege por sí solo contra pérdida total del servidor. |
| Recuperación del VPS | Hostinger documenta dos backups automáticos semanales fuera del VPS por defecto; verificar la programación real en hPanel antes de declarar operativo. El snapshot manual existe un día y reside en el VPS. Restaurar desde cualquiera sobrescribe el servidor completo. No equivalen a restauración empresarial. No tocar ni restaurar el VPS sin autorización independiente. |

Hostinger documenta que los discos, backups automáticos y snapshots no están cifrados en reposo por el proveedor; las transferencias sí se cifran. Por tanto, no se presentará el backup del proveedor como equivalente al cifrado de SOLQARYN. Datos/adjuntos sensibles y las claves de cifrado necesitan controles propios, custodia separada y plan de copia cifrada fuera del VPS para cubrir pérdida total; se definirá destino y retención antes de afirmar recuperación ante desastre. Se mantiene la frecuencia semanal sin extras de pago. La restauración de A no modifica ni consulta, salvo control de igualdad, la información de B; revocar sesiones y revalidar RBAC de las identidades restauradas.

## 3. Criterios de pruebas y rendimiento

- Pruebas dirigidas negativas: titularidad incorrecta, DNS ausente, mezcla A/AAAA, TLS inválido o expirado, dominio duplicado, carrera de versión, origen/Host ajeno, privacidad administrativa y pública A/B, cambio de proveedor, caducidad de prueba, renovación HTTP-01/DNS-01 sin exponer secretos.
- Respaldo: plan deshabilitado/expirado, sesión de plataforma/revisión, usuario sin permiso, empresa distinta, concurrencia/semana UTC, retención, cuota y reserva de disco, corte del proceso, recuperación de archivos huérfanos, ausencia de adjunto, validez de hash y etiqueta, restauración sintética independiente, conciliación de filas/adjuntos/cálculos y rechazo de esquema desconocido.
- Comparar antes/después de la eventual migración con misma revisión de código, volumen de datos QA, caché inicial, navegador y concurrencia. Medir p50/p95, tasa de errores, tiempo de DNS/TLS/conexión, respuesta login, dashboard y catálogo, uso de CPU/RAM/disco y latencia API↔MySQL. Separar arranque frío de caliente y repetir con un respaldo concurrente. No prometer multiplicador de velocidad a partir de las especificaciones.
- VPS 2 vCPU, aproximadamente 8 GB RAM y 100 GB de disco contratado: límites iniciales conservadores de contenedores, reserva explícita de disco y memoria, un trabajador de respaldos; revisar con medición, no sobreaprovisionar. Nunca publicar 3306. No se inicia la migración ni el proxy real durante las pruebas de código.

## Fuentes y límites

- [Hostinger: apuntar un dominio al VPS](https://www.hostinger.com/support/1583227-how-to-point-a-domain-to-your-vps-at-hostinger/).
- [Let's Encrypt: HTTP-01 y DNS-01](https://letsencrypt.org/docs/challenge-types/).
- [Hostinger: backups y snapshots del VPS](https://www.hostinger.com/support/1583232-how-to-back-up-or-restore-a-vps-at-hostinger/).

La certificación solo se emite cuando las pruebas dirigidas y la única barrida integral estén reconciliadas con el SHA exacto y el despliegue QA autorizado. Este contrato no acredita por sí mismo ninguna ejecución.
