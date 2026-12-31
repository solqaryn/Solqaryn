# AUTH-10 — Ensayo real de verificación de contacto por correo en QA

Fecha: 2026-12-31; alcance autorizado: dos usuarios ERP sintéticos existentes, dos empresas sintéticas conservadas; correo dedicado de seguridad existente de la organización. Se excluyen usuarios protegidos, empresa piloto, clientes reales, producción, otras ramas/entornos y compras.

## Prerrequisitos acreditados
- [Esquema desechable 5/5](https://github.com/solqaryn/Solqaryn/actions/runs/52999013948), [reserva atómica 1/1](https://github.com/solqaryn/Solqaryn/actions/runs/52999906502), [trabajador 6/6](https://github.com/solqaryn/Solqaryn/actions/runs/53001010548), [mínimo privilegio 8/8](https://github.com/solqaryn/Solqaryn/actions/runs/53001623974), [paquete exacto](https://github.com/solqaryn/Solqaryn/actions/runs/53001789361), candidato `e3c0e6b6bd643f7732216898dbc443f76afac8a3`, ZIP `edfc5f708bf263e2ea6082f64a158bb12a2b5ba7751ea6c972d59ac09d5f47aa`.
- Migración física `20261231162100_QaVerificacionContactoCorreoOutbox`, 209 tablas, 189 triggers; 16 campos, dos claves compuestas, cuatro CHECK y cinco índices acreditados. La API QA recibió únicamente SELECT, INSERT y UPDATE de nueve campos de estado/cancelación en la tabla nueva; no DELETE, DDL o permisos generales. Principal independiente temporal: 24 concesiones revisadas y ocho rechazos MySQL comprobados en Hostinger con TLS y UUID de QA. Proceso nativo aislado, sin puerto público, no root, límite de memoria/tiempo; sin nuevos contenedores ni usuarios VPS.
- Render `dep-dcr8met9el5s73fggbs0` exacto SHA `9c72dad016634d6005545e119c829f54036d79dc` LIVE 17:06:18 UTC; código equivalente al candidato (sólo workflow/documentación adicionales). Base conectada, alcance de ensayo y vencimiento explícitos, credenciales Graph exclusivamente en proceso privado.

## Resultados reales
| Control | A | B |
|---|---|---|
| Login de identidad sintética y perfil propio | PASS | PASS |
| Contacto sin verificar y no disponible al inicio | PASS | PASS |
| Solicitud autorizada con reautenticación y consentimiento | PASS | PASS |
| Entrega real Microsoft Graph y verificación en buzón | PASS (17:09 UTC) | PASS (17:11 UTC) |
| Consumo del código recibido; contacto verificado y disponible | PASS | PASS |
| Rechazo de referencia/código por el otro usuario | PASS | PASS |
| Rechazo de segundo consumo de código | PASS | PASS |
| Revocación real y readback no verificado/no disponible | PASS | PASS |

Ambos registros terminales de cola: Estado 3, Intentos 1, datos criptográficos eliminados (Nonce/Cifrado/Tag NULL). A no modificó B antes de su propia solicitud. No se retuvieron códigos, enlaces, contraseñas, JWT ni contenido de mensajes. Un HTTP 502 transitorio durante la actualización de Render afectó el login B; se comprobó disponibilidad y se reintentó exclusivamente B tras LIVE. Sin duplicación de solicitudes ni relajación de controles.

## Limpieza comprobada
Se detuvo el trabajador, retiró físicamente un principal técnico y los registros sintéticos exclusivos de la prueba, se restauraron las dos identidades conservadas a inactivas con invalidación monotónica de sesiones, se eliminaron las claves/paquete/archivos privados y se detuvo el temporizador. Lectura independiente: 3 empresas, 4 ERP, 2 administradores activos, 2 sintéticos inactivos, 0 clientes, 0 contactos/desafíos de ensayo, 0 outbox, 0 principal técnico, cuatro contenedores originales intactos. Se retiraron exactamente las 11 variables temporales y la lectura independiente del servicio acreditó las 52 variables originales, sin variables de ensayo; despliegue de restauración `dep-dcr8qcrrjlhs73eq4fd0` iniciado 17:13:23 UTC y confirmado LIVE a las 17:14:40 UTC, revisión `9c72dad016634d6005545e119c829f54036d79dc`. Verificación externa desde el VPS después del despliegue: `GET /health/ready` con `ready / connected` y `POST /auth/recuperacion/canales` con lista vacía `[]`; no quedó habilitación temporal.

## Alcance de cierre
Verificación por correo real A/B y recuperación anterior 5/5 acreditadas. No confundir con implementación permanente: el transporte general se deshabilita al retirar el ensayo. Para adoptar correo como canal predeterminado de QA hace falta provisionar el servicio privado persistente con configuración/clave institucional y privilegios mínimos aprobados, sin secretos Graph en API. WhatsApp/SMS, visual de ventana compartida y demás diferidos quedan separados según matriz vigente; no se certifica AUTH-10 total ni se habilita producción por este acta.
