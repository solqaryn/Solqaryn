import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { EstadosFinancierosComponent } from './estados-financieros.component';
import { EstadoFinancieroService } from '../../services/estado-financiero.service';
import { TipoEstadoFinanciero } from '../../core/models/estado-financiero.model';

describe('EstadosFinancierosComponent request reentry contract', () => {
  it('does not issue a second request while generation is already in progress', () => {
    const response$ = new Subject<any>();
    const generar = vi.fn(() => response$.asObservable());

    const tenant = Object.freeze({ empresaId: 1 });
    TestBed.configureTestingModule({
      imports: [EstadosFinancierosComponent],
      providers: [
        { provide: EstadoFinancieroService, useValue: { generar } },
        { provide: TenantContextService, useValue: { contextoVerificado: () => tenant } },
        { provide: PermisosRuntimeService, useValue: { puede: (m: string, a: string) => m === 'Finanzas' && a === 'Ver' } },
      ],
    });

    const fixture = TestBed.createComponent(EstadosFinancierosComponent);
    const component = fixture.componentInstance;
    component.form.patchValue({
      tipo: TipoEstadoFinanciero.BalanceGeneral,
      modo: 'periodo',
      periodoContableId: 1,
    });

    component.generar();
    component.generar();

    expect(component.loading).toBe(true);
    expect(generar).toHaveBeenCalledTimes(1);

    response$.complete();
    expect(component.loading).toBe(false);
  });
});
