import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of, Subject } from 'rxjs';
import { VentaFormComponent } from './venta-form.component';
import { VentaService } from '../../services/venta.service';
import { ProductoService } from '../../services/producto.service';
import { ClienteService } from '../../services/cliente.service';
import { Cliente } from '../../core/models/cliente.model';
import { CostoEnvioService } from '../../services/costo-envio.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';

describe('VentaFormComponent - vigencia del cálculo', () => {
  let fixture: ComponentFixture<VentaFormComponent>;
  let component: VentaFormComponent;
  const service = { calcular: vi.fn(), create: vi.fn(), update: vi.fn() };
  const router = { navigate: vi.fn() };
  const clientes = { buscar: vi.fn() };

  beforeEach(async () => {
    vi.resetAllMocks();
    service.create.mockReturnValue(of({ data: { id: 1 } }));
    clientes.buscar.mockReturnValue(of({ data: [] }));
    await TestBed.configureTestingModule({
      imports: [VentaFormComponent],
      providers: [
        { provide: VentaService, useValue: service },
        { provide: ProductoService, useValue: {} },
        { provide: ClienteService, useValue: clientes },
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

  it('desvincula al cliente anterior y su cálculo sin esperar al debounce', () => {
    const cliente = { id: 7, nombre: 'Cliente de prueba', telefono: '0000',
      identidadORTN: 'TEST', correo: 'test@example.invalid', direccion: 'Prueba' } as Cliente;
    component.buscadorCliente.setValue(cliente);
    component.onClienteSeleccionado({ option: { value: cliente } } as Parameters<VentaFormComponent['onClienteSeleccionado']>[0]);
    service.calcular.mockReturnValue(of({ data: { total: 10 } }));
    component.recalcular();
    expect(service.calcular.mock.calls.at(-1)?.[0]).toBe(7);
    expect(component.resultado()?.total).toBe(10);

    component.buscadorCliente.setValue('Otro cliente');
    expect(component.clienteSeleccionado()).toBeNull();
    expect(component.form.value.clienteNombre).toBe('Cliente final');
    expect(component.form.value.clienteCorreo).toBe('');
    expect(component.form.value.clienteIdentidadORTN).toBe('');
    expect(component.resultado()).toBeNull();
    component.submit();
    expect(service.create).not.toHaveBeenCalled();

    component.recalcular();
    expect(service.calcular.mock.calls.at(-1)?.[0]).toBeNull();
    component.submit();
    expect(service.create).toHaveBeenCalledTimes(1);
  });

  it('acepta el objeto del autocomplete sin consultarlo como texto', async () => {
    const cliente = { id: 7, nombre: 'Cliente de prueba' } as Cliente;
    component.buscadorCliente.setValue(cliente);
    expect(component.displayCliente(cliente)).toBe(cliente.nombre);
    expect(component.displayCliente('texto')).toBe('texto');
    expect(component.buscandoCliente()).toBe(false);
    await new Promise(resolve => setTimeout(resolve, 380));
    expect(clientes.buscar).not.toHaveBeenCalled();
  });
});
