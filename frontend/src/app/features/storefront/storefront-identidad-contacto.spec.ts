import { firstValueFrom, of, Subject, throwError } from 'rxjs';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontService } from './storefront.service';
import { TiendaBootstrapPublico } from './storefront.models';

describe('Contacto público con identidad empresarial verificable', () => {
  const bootstrap = (whatsApp?: string) => ({
    identidad: { nombreComercial: 'QA', whatsApp, facebook: whatsApp ? 'https://www.facebook.com/qa-a' : undefined },
    tema: {}, categorias: [], destacados: []
  }) as unknown as TiendaBootstrapPublico;

  it('oculta el número y las redes ante un error y no recurre a un proveedor global', async () => {
    const getWhatsAppPublico = vi.fn();
    const obtenerBootstrap = vi.fn()
      .mockReturnValueOnce(of(bootstrap('+50400000011')))
      .mockReturnValueOnce(throwError(() => new Error('No disponible')))
      .mockReturnValueOnce(of(bootstrap()));
    const service = new StorefrontIdentidadService(
      { obtenerBootstrap } as unknown as StorefrontService,
      { getPublica: () => of({ success: true, data: { nombreComercial: 'QA', whatsApp: '+50400000022', instagram: 'https://www.instagram.com/qa-b' } }), getWhatsAppPublico } as unknown as EmpresaConfiguracionService
    );
    await firstValueFrom(service.cargar());
    expect(service.config().whatsApp).toBe('+50400000011');
    expect(service.config().facebook).toContain('qa-a');
    await firstValueFrom(service.cargar(true));
    expect(service.config().whatsApp).toBeUndefined();
    expect(service.config().facebook).toBeUndefined();
    expect(service.config().instagram).toBeUndefined();
    expect(getWhatsAppPublico).not.toHaveBeenCalled();
    await firstValueFrom(service.cargar());
    expect(obtenerBootstrap).toHaveBeenCalledTimes(3);
    expect(service.config().whatsApp).toBeUndefined();
  });

  it('no vuelve a mostrar un contacto de una solicitud anterior', () => {
    const a = new Subject<TiendaBootstrapPublico>();
    const b = new Subject<TiendaBootstrapPublico>();
    const service = new StorefrontIdentidadService(
      { obtenerBootstrap: vi.fn().mockReturnValueOnce(a).mockReturnValueOnce(b) } as unknown as StorefrontService,
      {} as EmpresaConfiguracionService
    );
    service.cargar().subscribe();
    service.cargar(true).subscribe();
    b.next(bootstrap());
    a.next(bootstrap('+50400000011'));
    expect(service.config().whatsApp).toBeUndefined();
  });
});
