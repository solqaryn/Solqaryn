# QA AUTH-08 — Administración de seguridad y revocación
Estado: candidato, pendiente de pruebas causales. Ámbito exclusivo QA.
- El desbloqueo temporal de inicio de sesión no modifica `Usuario.Bloqueado`, Activar, roles, membresías, contraseñas, sesiones ni contactos verificados. No autoriza credenciales.
- Plataforma exige autoridad UsuariosPlataforma:RestablecerContrasena y titular global exclusivo no maestro. Empresa exige Usuarios:RestablecerContrasena y titular empresarial exclusivo no superior, activo; no revisión transversal. Cuenta cliente propia exige adicionalmente Clientes:Ver y Clientes:Editar; no concede lectura de contraseña ni destinos. Sólo ruta POST específica, autoridad y titular bajo transacción.
- Bloqueo del propietario antes de política global compartida, mismos candados que AUTH02/03. Estado con bloqueo vigente exclusivamente, revisión incrementada y auditoría atómica. Sin reintento automático ni escritura si no existe bloqueo vigente. Guarda EF restringe exactamente una mutación del contador y un registro de auditoría.
- Interfaz con confirmación, permiso vigente, reconciliación y acceso por icono. Backend mantiene autoridad final.
- Pruebas de contrato, MySQL con dos empresas, rechazo de identidad compartida y de sesión transversal, y uso de tokens ordinarios reales previos/nuevos tras AUTH07. No se habilita ningún proveedor, no hay DDL, cargo ni despliegue.
- Rollback: revertir el commit exacto en QA tras considerar uso de las rutas; no afecta el esquema.
