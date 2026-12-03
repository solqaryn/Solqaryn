import { routes } from './app.routes';
import { authGuard } from './core/guards/auth.guard';
import { permisoGuard } from './core/guards/permiso.guard';

describe('reportes administrativos: acceso directo', () => {
  it('exige la misma autoridad administrativa que la bitácora y el backend', () => {
    const parent = routes.find(r => r.path === 'centro-reportes');
    const child = parent?.children?.find(r => r.path === 'administrativos');
    expect(parent?.canActivate).toContain(authGuard);
    expect(child?.canActivate).toEqual([permisoGuard]);
    expect(child?.data).toMatchObject({ modulo: 'ReportesAdministrativos', accion: 'Ver', soloAdministrador: true });
    expect(routes.find(r => r.path === 'auditoria')?.data?.['soloAdministrador']).toBe(true);
  });
  it('mantiene las autoridades independientes de los otros reportes', () => {
    const children = routes.find(r => r.path === 'centro-reportes')?.children;
    for (const [path, modulo, accion] of [
      ['financieros','Finanzas','Ver'], ['compras','Compras','Ver'],
      ['ventas','Ventas','Ver'], ['inventario/valorizacion','Inventario','Ver'],
      ['inventario/kardex','MovimientosInventario','ConsultarHistorial']
    ]) {
      const item = children?.find(r => r.path === path);
      expect(item?.canActivate).toContain(permisoGuard);
      expect(item?.data).toMatchObject({ modulo, accion });
      expect(item?.data?.['soloAdministrador']).not.toBe(true);
    }
  });
});
