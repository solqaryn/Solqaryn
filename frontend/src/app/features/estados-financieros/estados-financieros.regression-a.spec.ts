import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { EstadosFinancierosComponent } from './estados-financieros.component';
import { EstadoFinancieroService } from '../../services/estado-financiero.service';
import { TipoEstadoFinanciero } from '../../core/models/estado-financiero.model';

const estado = {
  nombre: 'Balance general', fechaInicio: '2026-09-01', fechaFin: '2026-09-30',
  lineas: [{ cuentaContableId: 1, cuentaCodigo: '1101', cuentaNombre: 'Caja', saldo: 100, esRaiz: false }],
  totales: [],
};

describe('EstadosFinancierosComponent core regression contract', () => {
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
  });

  const seed = () => {
    component.form.controls.periodoContableId.setValue(7);
    generarSpy.mockReturnValue(of({ success: true, data: estado }));
    component.generar();
    expect(component.resultado).toBe(estado);
    generarSpy.mockClear();
  };

  it('generates a period statement, replaces stale state and leaves loading deterministically', () => {
    const siguiente = { ...estado, nombre: 'Balance actualizado' };

    seed();
    component.form.patchValue({
      tipo: TipoEstadoFinanciero.BalanceGeneral,
      modo: 'periodo',
      periodoContableId: 7,
    });
    generarSpy.mockReturnValue(of({ success: true, data: siguiente }));

    component.generar();

    expect(generarSpy).toHaveBeenCalledTimes(1);
    expect(generarSpy).toHaveBeenCalledWith(
      TipoEstadoFinanciero.BalanceGeneral,
      { periodoContableId: 7 },
    );
    expect(component.resultado).toBe(siguiente);
    expect(component.error).toBe('');
    expect(component.loading).toBe(false);
  });

  it('keeps invalid period input fail-closed without calling the API or retaining stale output', () => {
    seed();
    component.form.patchValue({
      tipo: TipoEstadoFinanciero.BalanceGeneral,
      modo: 'periodo',
      periodoContableId: 0,
    });

    component.generar();

    expect(generarSpy).not.toHaveBeenCalled();
    expect(component.resultado).toBeNull();
    expect(component.error).toBe('Seleccione un período contable válido.');
    expect(component.loading).toBe(false);
  });

  it('switches query mode by clearing mutually exclusive criteria and stale result state', () => {
    seed();
    component.form.patchValue({
      modo: 'rango',
      periodoContableId: 9,
      fechaDesde: '2026-08-01',
      fechaHasta: '2026-08-31',
    });

    component.cambiarModo();

    expect(component.form.controls.periodoContableId.value).toBeNull();
    expect(component.form.controls.fechaDesde.value).toBe('2026-08-01');
    expect(component.form.controls.fechaHasta.value).toBe('2026-08-31');
    expect(component.resultado).toBeNull();
    expect(component.error).toBe('');
  });
});
