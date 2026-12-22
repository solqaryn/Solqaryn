# Recuperación de la conexión de Render QA a Hostinger

- Base funcional exacta del backend activo: `e3225076b26cf67364ccebdbdce734164b73315f`. Este cambio preserva esa lógica mientras restaura el acceso. El cambio de contabilidad posterior queda preservado en el commit `ad7a197efc8ce88cf1811eb105858ce53ff75e0d` para su certificación separada.
- Solo Render Staging abre el túnel local, a un servidor con identidad SSH fijada y con cuenta de reenvío sin consola. Contraseña de aplicación solo en Render; MySQL exige TLS. Sin Aiven como alternativa de QA. No cambiar reglas de red compartida, DEV, producción ni Vercel.
- Hostinger QA tiene 147 tablas, 127 migraciones y 35 triggers después de verificar P5. No ejecutar migraciones en el arranque. La cuenta de ejecución de triggers no se usa para el backend.
- Gate de activación: compilación y pruebas dirigidas, commit exacto en Render y disponibilidad real de la base, seguidas de un acceso y flujo controlado desde el frontend de QA. No se declara conexión activa por un build verde.
