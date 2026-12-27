import { hostSlugTienda, hostTiendaDedicado } from './storefront-publicacion-route';

describe('Clasificación de hosts del VPS QA', () => {
  it('no intercepta la entrada administrativa ni el portal de plataforma', () => {
    for (const host of ['admin.solqarynqa.cloud', 'solqarynqa.cloud', 'localhost', '127.0.0.1',
      'solqarynqa-nu.vercel.app', 'solqaryn.com']) {
      expect(hostTiendaDedicado(host)).toBe(false);
    }
    expect(hostSlugTienda('admin.solqarynqa.cloud')).toBe(false);
    expect(hostSlugTienda('solqarynqa.cloud')).toBe(true);
  });

  it('conserva la tienda por subdominio y dominio propio sin adoptar hosts de plataforma', () => {
    expect(hostTiendaDedicado('empresa-prueba.solqarynqa.cloud')).toBe(true);
    expect(hostTiendaDedicado('empresa-prueba.example')).toBe(true);
    expect(hostSlugTienda('empresa-prueba.example')).toBe(false);
  });
});
