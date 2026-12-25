import { test as base } from '@playwright/test';

/**
 * Fixture común para specs UI que usan tokens sintéticos y mockean su backend.
 *
 * El runtime productivo exige que cada navegación protegida revalide el tenant
 * contra /tenant-context/{id}. Las specs puramente UI históricas usan tokens
 * opacos (no JWT) porque no ejercitan autenticación real; sin esta adaptación
 * el guard fail-closed las envía a /login antes de alcanzar sus mocks.
 *
 * Sólo los tokens inequívocamente sintéticos reciben un contexto tenant mockeado.
 * Los JWT reales y las peticiones sin bearer continúan al backend para que las
 * suites de seguridad/aislamiento sigan validando autorización real.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('**/tenant-context/*', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.continue();
        return;
      }

      const authorization = route.request().headers()['authorization'] ?? '';
      const token = authorization.replace(/^Bearer\s+/i, '').trim();
      const isSyntheticToken = token.length > 0 && token.split('.').length !== 3;

      if (!isSyntheticToken) {
        await route.continue();
        return;
      }

      const url = new URL(route.request().url());
      const rawEmpresaId = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
      const empresaId = Number.parseInt(rawEmpresaId, 10);

      if (!Number.isInteger(empresaId) || empresaId <= 0) {
        await route.continue();
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          message: 'Contexto tenant E2E verificado',
          data: {
            usuarioId: 1,
            empresaId,
            rolId: 1,
            rolNombre: 'E2E',
            esAdministrador: false
          }
        })
      });
    });

    await use(page);
  }
});

export * from '@playwright/test';

/**
 * Fixture de administrador empresarial visual: proyección explícita de las 239
 * combinaciones empresariales verificadas del catálogo normalizado de QA
 * (25-12-2026; esquema 134). Únicamente para respuestas mock de UI;
 * no se usa en autenticación real ni en pruebas de permisos restringidos.
 * El indicador esAdministrador no concede acciones por sí solo.
 */
const permisosVisualesPorModulo: Readonly<Record<string, readonly string[]>> = {
  Dashboard: ["Ver"],
  Productos: ["Ver","Crear","Editar","Actualizar","Activar","Desactivar","EliminarLogico","EliminarPermanente","Exportar","Duplicar"],
  Categorias: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente"],
  Compras: ["Ver","Crear","Editar","Confirmar","Anular","EliminarLogico","Aprobar","Rechazar","Exportar","Imprimir","ConsultarHistorial","Cerrar","Reabrir"],
  Ventas: ["Ver","Crear","Editar","Confirmar","Anular","EliminarLogico","EliminarPermanente","Aprobar","Rechazar","Exportar","Imprimir","ConsultarHistorial","Duplicar","ExonerarEnvio","Cerrar","Reabrir"],
  Facturacion: ["Ver","Crear","Anular","Exportar","Imprimir","Administrar","CambiarEstado","Aplicar","Compartir"],
  Finanzas: ["Ver","Crear","Editar","Anular","Activar","Desactivar","EliminarLogico","Aprobar","Exportar","Imprimir","Administrar","Importar","Cerrar","Reabrir"],
  Inventario: ["Ver","Crear","Editar","Confirmar","Anular","Exportar"],
  Proveedores: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","ConsultarHistorial"],
  Clientes: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","Exportar","ConsultarHistorial"],
  Usuarios: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","AsignarRol","RestablecerContrasena","CambiarEstado"],
  Auditoria: ["Ver","Exportar"],
  Configuracion: ["Ver","Crear","Editar","Activar","Desactivar","Administrar","Cerrar"],
  Roles: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","ConsultarHistorial","Duplicar"],
  Permisos: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","Administrar","ConsultarHistorial","Duplicar"],
  Descuentos: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","ConsultarHistorial","Aplicar","Duplicar"],
  Impuestos: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","EliminarPermanente","ConsultarHistorial","Aplicar","Duplicar"],
  MovimientosInventario: ["Ver","Crear","Editar","Confirmar","Anular","Aprobar","Exportar","CambiarEstado","ConsultarHistorial","Cerrar"],
  Colores: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Tallas: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Marcas: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Modelos: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  CargasMasivas: ["Ver","Confirmar","Exportar","ConsultarHistorial","Importar"],
  ReportesAdministrativos: ["Ver","Exportar","Imprimir"],
  TiposClientes: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","ConsultarHistorial"],
  InsumosAdministrativos: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico","Exportar","ConsultarHistorial","AjustarStock","RegistrarConsumo"],
  MetodosPago: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Sucursales: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Almacenes: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  UbicacionesAlmacen: ["Ver","Crear","Editar","Activar","Desactivar","EliminarLogico"],
  Caja: ["Ver","Crear","Actualizar","Activar","Desactivar","Cerrar"],
};
export function permisosAdministradorVisual() {
  return {
    rol: 'Administrador', esAdministrador: true,
    permisos: Object.entries(permisosVisualesPorModulo).flatMap(([modulo, acciones]) => acciones.map(accion => modulo + ':' + accion))
  };
}
