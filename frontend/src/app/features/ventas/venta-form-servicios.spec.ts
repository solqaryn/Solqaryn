import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { MatAutocompleteSelectedEvent } from '@angular/material/autocomplete';
import { of } from 'rxjs';
import { vi } from 'vitest';
import { VentaFormComponent } from './venta-form.component';
import { VentaService } from '../../services/venta.service';
import { ProductoService } from '../../services/producto.service';
import { ClienteService } from '../../services/cliente.service';
import { CostoEnvioService } from '../../services/costo-envio.service';
import { Producto, TipoInventario } from '../../core/models/producto.model';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';

describe('C07-01.M06.06: formulario real de venta de servicios', () => {
  const servicio: Producto = {
    id: 22, nombre: 'Servicio privado', marca: '', modelo: '',
    tipoInventario: TipoInventario.ServicioNoInventariable, cantidad: 0,
    costo: 0, precio: 75, precioMinimo: 75, precioMaximo: 75,
    umbralStockBajo: 0, tieneStockBajo: false, estaAgotado: false,
    estadoInventario: 'No inventariable', activo: true,
    imagenes: [], totalImagenes: 0, variantes: [], totalVariantes: 0,
    usaVariantes: false, fechaCreacion: '', fechaActualizacion: ''
  };
  let contexto: TenantContextoVerificado | null;
  let permiso: boolean;
  let componente: VentaFormComponent;
  const buscar = vi.fn();
  const calcular = vi.fn();
  const crear = vi.fn();

  beforeEach(() => {
    contexto = { usuarioId: 1, empresaId: 7, rolId: 3, rolNombre: 'Vendedor', esAdministrador: false };
    permiso = true;
    buscar.mockReset();
    buscar.mockReturnValue(of({ success: true, data: { items: [servicio], totalCount: 1 } }));
    calcular.mockReset();
    calcular.mockReturnValue(of({ success: true, data: { total: 75, subtotal: 75 } }));
    crear.mockReset();
    crear.mockReturnValue(of({ success: true, data: { id: 5 } }));
    TestBed.configureTestingModule({
      providers: [
        FormBuilder,
        { provide: PermisosRuntimeService, useValue: { puede: () => permiso } },
        { provide: TenantContextService, useValue: { contextoParaPermisos: () => contexto } }
      ]
    });
    componente = TestBed.runInInjectionContext(() => new VentaFormComponent(
      { calcular, create: crear } as unknown as VentaService,
      { getPaged: buscar } as unknown as ProductoService,
      {} as ClienteService,
      { getAll: () => of({ data: [] }) } as unknown as CostoEnvioService,
      { snapshot: { paramMap: { get: () => null } } } as unknown as ActivatedRoute,
      { navigate: () => Promise.resolve(true) } as unknown as Router
    ));
    componente.ngOnInit();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  function elegir(): void {
    componente.onServicioSeleccionado({ option: { value: servicio } } as MatAutocompleteSelectedEvent);
  }

  it('consulta el catálogo privado por tipo y guarda sin variante a precio de catálogo', async () => {
    vi.useFakeTimers();
    componente.buscadorServicio.setValue('Servicio');
    await vi.advanceTimersByTimeAsync(350);
    expect(buscar).toHaveBeenCalledWith(expect.objectContaining({
      page: 1, pageSize: 30, search: 'Servicio', activo: true,
      tipoInventario: TipoInventario.ServicioNoInventariable
    }));
    expect(componente.opcionesServicio()).toEqual([servicio]);
    elegir();
    expect(componente.detalles.at(0).value).toEqual({
      productoId: 22, productoVarianteId: null, cantidad: 1, precioUnitario: 75
    });
    expect(componente.requiereVariante(componente.detalles.at(0))).toBe(false);
    componente.recalcular();
    componente.submit();
    expect(crear).toHaveBeenCalledWith(expect.objectContaining({
      detalles: [{ productoId: 22, productoVarianteId: null, cantidad: 1, precioUnitario: 75 }]
    }));
  });

  it('no consulta sin permiso y no acepta un resultado de otra sesión tenant', async () => {
    vi.useFakeTimers();
    permiso = false;
    componente.buscadorServicio.setValue('Servicio');
    await vi.advanceTimersByTimeAsync(350);
    expect(buscar).not.toHaveBeenCalled();
    permiso = true;
    componente.opcionesServicio.set([servicio]);
    contexto = { ...contexto!, empresaId: 8 };
    elegir();
    expect(componente.detalles.at(0).value.productoId).toBeNull();
    expect(componente.errorBusquedaServicio()).not.toBeNull();
    expect(crear).not.toHaveBeenCalled();
  });

  it('bloquea el guardado de un servicio ya seleccionado al cambiar el contexto verificado', () => {
    componente.opcionesServicio.set([servicio]);
    elegir();
    componente.recalcular();
    contexto = { ...contexto!, empresaId: 8 };
    componente.submit();
    expect(crear).not.toHaveBeenCalled();
    expect(componente.resultado()).toBeNull();
  });
});
