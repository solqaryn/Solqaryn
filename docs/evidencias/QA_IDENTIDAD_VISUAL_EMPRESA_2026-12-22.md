# Identidad visual empresarial, plataforma y contacto de tienda (QA)

## Autoridad y alcance

- Administración empresarial: la empresa activa y sus permisos de configuración gobiernan el guardado de colores, Facebook, Instagram y WhatsApp. El cambio de empresa restablece la paleta efectiva y descarta respuestas viejas.
- Administración de plataforma: se conservan los permisos globales independientes. El tema global solo aporta valores predeterminados; la vista previa no modifica el tema del documento activo.
- Tienda: el servidor resuelve la empresa; no se elige por un identificador escrito en el navegador. Si no hay un número de esa empresa, no se presenta otro. Si no carga el bootstrap, se ocultan los contactos. Las integraciones de proveedor y las comunicaciones externas no se iniciaron.
- No se atribuyen colores, redes ni teléfonos históricos por inferencia. El alcance no incluye producción, DNS, planes ni compras.

## Evidencia disponible antes de desplegar

- [Identidad empresarial: migración, persistencia A/B, permisos y compilación](https://github.com/solqaryn/Solqaryn/actions/runs/51120621170).
- [Plataforma: permisos, tema efectivo y vista previa independiente](https://github.com/solqaryn/Solqaryn/actions/runs/51122216680).
- [Contacto de tienda: empresa correcta, borrado, fallo de carga y respuesta anterior](https://github.com/solqaryn/Solqaryn/actions/runs/51133540388).
- Hostinger QA: respaldo cifrado verificado y restaurado en MySQL 8.4.13 sin red; cotejo de los datos y disparadores antes y después del ensayo. Migración 128 aplicada solo en QA, con 147 tablas y 35 disparadores. La columna agregada estaba vacía al cerrar la migración. No se migraron datos de marca.

## Pendiente de validación en QA desplegado

Confirmar la misma revisión en backend/frontend e integrar evidencia funcional de administrador empresarial y de plataforma, guardado y recarga, dos empresas, tema, rutas públicas y checkout. No se certifica QA desplegado ni se considera guardado un número con estas pruebas aisladas.
