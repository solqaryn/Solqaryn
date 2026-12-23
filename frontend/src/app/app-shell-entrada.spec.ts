import { AppComponent } from './app.component';

describe('P5 shell de acceso empresarial', () => {
  function muestraShell(ruta: string, autenticado: boolean, verificado: boolean, portada = false): boolean {
    const shell = Object.create(AppComponent.prototype) as AppComponent;
    Object.assign(shell, {
      auth: { isAuthenticated: () => autenticado },
      tenantContext: { tieneContextoVerificado: () => verificado },
      router: { url: ruta },
      esPortadaTiendaPublicada: () => portada,
    });
    return shell.mostrarShellAdministrativo();
  }
  it('no reemplaza el outlet de login antes ni después de confirmar la empresa', () => {
    const url = '/login?acceso=empresa';
    expect(muestraShell(url, false, false)).toBe(false);
    expect(muestraShell(url, true, false)).toBe(false);
    expect(muestraShell(url, true, true)).toBe(false);
    expect(muestraShell('/login', true, true)).toBe(false);
  });
  it('solo monta el shell tras salir de login con empresa verificada y sin interferir con portada', () => {
    expect(muestraShell('/dashboard', true, false)).toBe(false);
    expect(muestraShell('/dashboard', false, true)).toBe(false);
    expect(muestraShell('/dashboard', true, true)).toBe(true);
    expect(muestraShell('/perfil', true, true)).toBe(true);
    expect(muestraShell('/empresa-demo', true, true, true)).toBe(false);
  });
});
