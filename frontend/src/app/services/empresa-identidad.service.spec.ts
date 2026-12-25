import { describe, expect, it, vi } from 'vitest';
import { of, Subject, firstValueFrom } from 'rxjs';
import { EmpresaIdentidadService } from './empresa-identidad.service';
import { EmpresaConfiguracionService } from './empresa-configuracion.service';
import { EmpresaConfiguracion } from '../core/models/empresa-configuracion.model';

describe('Identidad exclusiva de empresa y plataforma', () => {
  const plataforma = { success: true, data: { nombreVisibleSistema: 'SOLQARYN QA', logoUrl: 'global.png' } };
  const empresa = { success: true, data: { empresaId: 9, nombre: 'Empresa QA', logoUrl: 'empresa.png' } };

  it('carga marcas independientes y restaura plataforma sin conservar el logo empresarial', async () => {
    const api = { getPublica: vi.fn(() => of(plataforma)), getIdentidadTenant: vi.fn(() => of(empresa)) };
    const service = new EmpresaIdentidadService(api as unknown as EmpresaConfiguracionService);
    await firstValueFrom(service.cargar());
    expect(service.logoUrl()).toBe('global.png');
    await firstValueFrom(service.cargar(false, 9));
    expect(service.logoUrl()).toBe('empresa.png');
    service.usarPlataforma();
    expect(service.logoUrl()).toBe('');
    await firstValueFrom(service.cargar());
    expect(service.logoUrl()).toBe('global.png');
    expect(api.getIdentidadTenant).toHaveBeenCalledWith(9);
  });

  it('descarta respuesta tardía de una empresa y mantiene el logo global recién guardado', async () => {
    const pendiente = new Subject<typeof empresa>();
    const api = { getPublica: vi.fn(() => of(plataforma)), getIdentidadTenant: vi.fn(() => pendiente) };
    const service = new EmpresaIdentidadService(api as unknown as EmpresaConfiguracionService);
    service.cargar(false, 9).subscribe();
    service.usarPlataforma();
    service.refrescarDespuesDeGuardar({ nombreVisibleSistema: 'SOLQARYN QA', logoUrl: 'nuevo.png' } as EmpresaConfiguracion);
    pendiente.next(empresa);
    expect(service.logoUrl()).toBe('nuevo.png');
    await firstValueFrom(service.cargar());
    expect(service.logoUrl()).toBe('nuevo.png');
  });

  it('no acredita la marca global mientras espera la empresa y descarta el resultado de ámbito previo', async () => {
    const pendiente = new Subject<typeof empresa>();
    const api = { getPublica: vi.fn(() => of(plataforma)), getIdentidadTenant: vi.fn(() => pendiente) };
    const service = new EmpresaIdentidadService(api as unknown as EmpresaConfiguracionService);
    await firstValueFrom(service.cargar());
    expect(service.identidadVigente(null)).toBe(true);
    service.cargar(false, 9).subscribe();
    expect(service.identidadVigente(null)).toBe(false);
    expect(service.identidadVigente(9)).toBe(false);
    expect(service.estadoCargaIdentidad()).toBe('cargando');
    pendiente.next(empresa);
    expect(service.identidadVigente(9)).toBe(true);
    expect(service.nombreSistema()).toBe('Empresa QA');
    expect(service.logoUrl()).toBe('empresa.png');
    service.usarPlataforma();
    expect(service.identidadVigente(9)).toBe(false);
    expect(service.identidadVigente(null)).toBe(false);
  });

  it('rechaza una respuesta correspondiente a otra empresa en vez de mostrar su marca', async () => {
    const api = { getPublica: vi.fn(() => of(plataforma)), getIdentidadTenant: vi.fn(() => of(empresa)) };
    const service = new EmpresaIdentidadService(api as unknown as EmpresaConfiguracionService);
    await firstValueFrom(service.cargar(false, 10));
    expect(service.logoUrl()).toBe('');
    expect(api.getPublica).not.toHaveBeenCalled();
    expect(service.identidadVigente(10)).toBe(false);
    expect(service.estadoCargaIdentidad()).toBe('error');
  });
});

describe('actualización de logo en el contexto empresarial confirmado', () => {
  it('acepta cambios y retirada sólo en el ámbito vigente, sin cruzarlos a plataforma', async () => {
    const api = {
      getIdentidadTenant: vi.fn((empresaId: number) => of({ success: true, data: { empresaId, nombre: 'QA', logoUrl: 'https://img.example.com/anterior.png' } })),
      getPublica: vi.fn(() => of({ success: true, data: { nombreVisibleSistema: 'QA', logoUrl: 'https://img.example.com/global.png' } }))
    };
    const service = new EmpresaIdentidadService(api as unknown as EmpresaConfiguracionService);
    await firstValueFrom(service.cargar(false, 9));
    service.refrescarLogoEmpresa(12, 'https://img.example.com/ajeno.png');
    expect(service.logoUrl()).toContain('anterior');
    service.refrescarLogoEmpresa(9, 'https://img.example.com/nuevo.png');
    expect(service.logoUrl()).toContain('nuevo');
    service.refrescarLogoEmpresa(9, null);
    expect(service.logoUrl()).toBe('');
    service.usarPlataforma();
    await firstValueFrom(service.cargar());
    service.refrescarLogoEmpresa(9, 'https://img.example.com/ajeno.png');
    expect(service.logoUrl()).toContain('global');
  });
});
