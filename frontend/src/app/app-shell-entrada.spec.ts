import { AppComponent } from './app.component';
import { of, Subject } from 'rxjs';

describe('P5 shell de acceso empresarial', () => {
  function muestraShell(ruta: string, autenticado: boolean, verificado: boolean, portada = false): boolean {
    const shell = Object.create(AppComponent.prototype) as AppComponent;
    Object.assign(shell, {
      auth: { isAuthenticated: () => autenticado, sesionPlataforma: () => false, cambioAmbitoEnCurso: () => false },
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
  it('solo presenta marca confirmada del ámbito, incluso durante el cambio de sesión', () => {
    const shell = Object.create(AppComponent.prototype) as AppComponent;
    let plataforma = false, cambio = false, empresa: number | null = 9, confirmado: number | null | undefined;
    Object.assign(shell, {
      auth: { isAuthenticated: () => true, sesionPlataforma: () => plataforma, cambioAmbitoEnCurso: () => cambio },
      tenantContext: { empresaIdVerificada: () => empresa },
      identidad: { identidadVigente: (id: number | null) => id === confirmado }
    });
    expect(shell.identidadShellVigente()).toBe(false);
    confirmado = null;
    expect(shell.identidadShellVigente()).toBe(false);
    confirmado = 9;
    expect(shell.identidadShellVigente()).toBe(true);
    empresa = 12;
    expect(shell.identidadShellVigente()).toBe(false);
    plataforma = true; confirmado = null; cambio = true;
    expect(shell.identidadShellVigente()).toBe(false);
    cambio = false;
    expect(shell.identidadShellVigente()).toBe(true);
  });
});

describe('Identidad pública diferida del shell',()=>{
  function shellFixture(){
    const shell=Object.create(AppComponent.prototype) as AppComponent;
    const tema={aplicar:vi.fn(),aplicarTemaGuardado:vi.fn()},seo={aplicarRuta:vi.fn(),aplicarNoIndex:vi.fn()};
    const cargar=vi.fn(()=>of({tema:{primario:'#123456'}})),identidad={cargar,config:()=>({nombreComercial:'Empresa QA'})};
    Object.assign(shell,{revisionTemaRuta:1,themeApplier:tema,seo,injector:{get:vi.fn(()=>identidad)}});
    const aplicar=(revision:number)=> (shell as unknown as {aplicarIdentidadTienda:(url:string,r:number)=>Promise<void>}).aplicarIdentidadTienda('/tienda',revision);
    return{shell,tema,seo,cargar,aplicar};
  }
  it('carga la identidad pública al entrar y aplica el tema de la publicación',async()=>{
    const f=shellFixture();await f.aplicar(1);
    expect(f.cargar).toHaveBeenCalledTimes(1);
    expect(f.tema.aplicar).toHaveBeenCalledWith({primario:'#123456'});
    expect(f.seo.aplicarRuta).toHaveBeenCalledWith('/tienda','Empresa QA');
  });
  it('descarta respuestas diferidas de una ruta anterior',async()=>{
    const f=shellFixture(),pendiente=new Subject<{tema:{primario:string}}>();
    f.cargar.mockReturnValueOnce(pendiente);
    await f.aplicar(1);Object.assign(f.shell,{revisionTemaRuta:2});pendiente.next({tema:{primario:'#654321'}});
    expect(f.tema.aplicar).not.toHaveBeenCalled();expect(f.seo.aplicarRuta).not.toHaveBeenCalled();
  });
});
