import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject } from 'rxjs';
import { VentaFormComponent } from './venta-form.component';
import { VentaService } from '../../services/venta.service';
import { ProductoService } from '../../services/producto.service';
import { ClienteService } from '../../services/cliente.service';
import { CostoEnvioService } from '../../services/costo-envio.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';

describe('VentaFormComponent - vigencia del cálculo', () => {
  let fixture: ComponentFixture<VentaFormComponent>;
  let component: VentaFormComponent;
  const service = { calcular: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    service.create.mockReturnValue(of({ data: { id: 1 } }));
    await TestBed.configureTestingModule({
      imports: [VentaFormComponent],
      providers: [
        { provide: VentaService, useValue: service },
        { provide: ProductoService, useValue: {} },
        { provide: ClienteService, useValue: {} },
        { provide: CostoEnvioService, useValue: { getAll: () => of({ data: [] }) } },
        { provide: PermisosRuntimeService, useValue: { puede: () => false } },
        { provide: TenantContextService, useValue: { contextoParaPermisos: () => null } },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({}) } } },
        { provide: Router, useValue: router }
      ]
    }).overrideComponent(VentaFormComponent, { set: { template: '' } }).compileComponents();
    fixture = TestBed.createComponent(VentaFormComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    component.detalles.at(0).patchValue({ productoId: 7, cantidad: 1, precioUnitario: 10 });
  });

  it('invalida inmediatamente el total al editar y sólo permite guardar tras el nuevo cálculo', () => {
    const old = new Subject<unknown>();
    const fresh = new Subject<unknown>();
    service.calcular.mockReturnValueOnce(old).mockReturnValueOnce(fresh);
    component.recalcular();
    old.next({ data: { total: 10 } });
    expect(component.resultado()?.total).toBe(10);
    component.detalles.at(0).patchValue({ cantidad: 2 });
    expect(component.resultado()).toBeNull();
    component.submit();
    expect(service.create).not.toHaveBeenCalled();
    component.recalcular();
    expect(component.calculando()).toBe(true);
    component.submit();
    expect(service.create).not.toHaveBeenCalled();
    fresh.next({ data: { total: 20 } });
    expect(component.resultado()?.total).toBe(20);
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
  });

  it('ignora una respuesta antigua y bloquea el guardado después de un fallo', () => {
    const old = new Subject<unknown>();
    const fresh = new Subject<unknown>();
    service.calcular.mockReturnValueOnce(old).mockReturnValueOnce(fresh);
    component.recalcular();
    component.detalles.at(0).patchValue({ cantidad: 2 });
    component.recalcular();
    old.next({ data: { total: 10 } });
    expect(component.resultado()).toBeNull();
    expect(component.calculando()).toBe(true);
    fresh.error(new Error('fallo de prueba'));
    expect(component.resultado()).toBeNull();
    expect(component.calculando()).toBe(false);
    component.submit();
    expect(service.create).not.toHaveBeenCalled();
  });
});
