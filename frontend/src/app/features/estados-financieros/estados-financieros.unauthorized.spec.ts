import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { EstadosFinancierosComponent } from './estados-financieros.component';
import { EstadoFinancieroService } from '../../services/estado-financiero.service';
import { TipoEstadoFinanciero } from '../../core/models/estado-financiero.model';

const estado = {
  nombre: 'Balance general', fechaInicio: '2026-09-01', fechaFin: '2026-09-30',
  lineas: [{ cuentaContableId: 1, cuentaCodigo: '1101', cuentaNombre: 'Caja', saldo: 100, esRaiz: false }],
  totales: [],
};

describe('EstadosFinancierosComponent unauthorized response contract', () => {
  let component: EstadosFinancierosComponent;
  let generarSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    generarSpy = vi.fn();

    const tenant = Object.freeze({ empresaId: 1 });
    TestBed.configureTestingModule({
      imports: [EstadosFinancierosComponent],
      providers: [
        { provide: TenantContextService, useValue: { contextoVerificado: () => tenant } },
        { provide: PermisosRuntimeService, useValue: { puede: (recurso: string, accion: string) => recurso === 'Finanzas' && accion === 'Ver' } },
        {
          provide: EstadoFinancieroService,
          useValue: { generar: generarSpy },
        },
      ],
    });

    const fixture = TestBed.createComponent(EstadosFinancierosComponent);
    component = fixture.componentInstance;
    component.form.patchValue({
      tipo: TipoEstadoFinanciero.BalanceGeneral,
      modo: 'periodo',
      periodoContableId: 7,
    });
  });

  it('sanitizes 401 details, clears stale data and leaves loading', () => {
    generarSpy.mockReturnValue(of({ success: true, data: estado }));
    component.generar();
    expect(component.resultado).toBe(estado);
    generarSpy.mockClear();
    generarSpy.mockReturnValue(
      throwError(() => ({
        status: 401,
        error: {
          detail: 'ORA-01017 invalid username/password; host=db-internal:1521',
          stackTrace: 'Sensitive.Internal.StackTrace',
        },
      })),
    );

    component.generar();

    expect(generarSpy).toHaveBeenCalledTimes(1);
    expect(component.resultado).toBeNull();
    expect(component.loading).toBe(false);
    expect(component.error).toBe('No fue posible generar el estado financiero. Intente nuevamente.');
    expect(component.error).not.toContain('ORA-01017');
    expect(component.error).not.toContain('db-internal');
    expect(component.error).not.toContain('StackTrace');
  });
});
