import { computed, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { of, Subject } from 'rxjs';
import { StorefrontCuentaComponent } from './storefront-cuenta.component';
import { StorefrontCuentaService } from './storefront-cuenta.service';
import { StorefrontCarritoService } from './storefront-carrito.service';
import { StorefrontIdentidadService } from './storefront-identidad.service';
import { StorefrontService } from './storefront.service';
import { StorefrontVerifiedScope } from './storefront-verified-scope';
import { TiendaCuentaPerfil, TiendaDireccionCliente, TiendaPedidoCuenta } from './storefront.models';

describe('QA — limpieza de cuenta al cerrar sesión', () => {
  it('cancela la carga anterior y elimina los datos del editor', () => {
    const perfil = signal<TiendaCuentaPerfil | null>({ id: 1, nombre: 'Cliente QA', correo: 'qa@example.invalid' });
    const direcciones = new Subject<TiendaDireccionCliente[]>();
    const cuenta = {
      perfil, autenticado: computed(() => perfil() !== null),
      restaurar: () => of(perfil()), logout: vi.fn(() => { perfil.set(null); return of(undefined); }),
      direcciones: () => direcciones, favoritos: () => of([11]), pedidos: () => of([]), notificaciones: () => of([])
    };
    const tienda = { obtenerProductosContexto: vi.fn(() => of([])) };
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: StorefrontCuentaService, useValue: cuenta },
      { provide: StorefrontIdentidadService, useValue: { cargar: () => of(null) } },
      { provide: StorefrontCarritoService, useValue: {} },
      { provide: StorefrontService, useValue: tienda },
      { provide: Router, useValue: {} }
    ] });
    const component = TestBed.runInInjectionContext(() => new StorefrontCuentaComponent());
    component.ngOnInit();
    expect(component.cargando()).toBe(true);
    component.direccionForm.patchValue({ alias: 'Casa', direccion: 'Dirección QA' });
    component.cerrarSesion();
    direcciones.next([{ id: 1, alias: 'Casa', recibe: 'Cliente QA', telefono: '00000000', direccion: 'Dirección QA', predeterminada: true }]);
    direcciones.complete();
    expect(cuenta.logout).toHaveBeenCalledTimes(1);
    expect(component.direcciones()).toEqual([]);
    expect(component.favoritos()).toEqual([]);
    expect(component.direccionForm.controls.direccion.value).toBe('');
    expect(component.cargando()).toBe(false);
    expect(tienda.obtenerProductosContexto).not.toHaveBeenCalled();
  });

  it('recompra preserva referencias ajenas y rechaza fallo, ambigüedad, exceso y cambio concurrente', () => {
    const perfil = signal<TiendaCuentaPerfil | null>({ id: 1, nombre: 'Cliente QA', correo: 'qa@example.invalid' });
    function producto(id: number) {
      return { id, slug: 'producto-' + id, nombre: 'Producto ' + id, descripcion: '', categoriaId: 21,
        categoriaNombre: 'Prueba', marcaNombre: 'QA', precio: 100, precioOferta: null,
        cantidadDisponible: 3, estaAgotado: false, sku: 'QA-' + id, activo: true, esDestacado: false,
        imagenes: [], modelos: [{ productoVarianteId: id * 10, modeloId: id, modeloNombre: 'Modelo QA',
          marcaNombre: 'QA', sku: 'QA-' + id, precio: 100, cantidadDisponible: 3, estaAgotado: false, imagenes: [] }] };
    }
    const respuesta = new Subject<ReturnType<typeof producto>[]>();
    const pedido: TiendaPedidoCuenta = { id: 22, estado: 'Borrador', total: 100,
      fechaUtc: new Date().toISOString(), lineas: [{ productoId: 22, productoVarianteId: 220,
        nombre: 'Producto 22', cantidad: 1, precioUnitario: 100, total: 100 }] };
    const cuenta = { perfil, autenticado: computed(() => perfil() !== null),
      logout: vi.fn(() => { perfil.set(null); return of(undefined); }) };
    const carrito = { productoIdsPersistidos: vi.fn(() => [11]), hidratar: vi.fn(), agregar: vi.fn(() => 1),
      items: vi.fn((): unknown[] => []), unidadesDe: vi.fn(() => 0) };
    const tienda = { obtenerProductosContexto: vi.fn(() => respuesta) };
    const router = { navigateByUrl: vi.fn(() => Promise.resolve(true)) };
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: StorefrontCuentaService, useValue: cuenta },
      { provide: StorefrontIdentidadService, useValue: { config: () => ({ id: 905 }) } },
      { provide: StorefrontCarritoService, useValue: carrito },
      { provide: StorefrontService, useValue: tienda },
      { provide: Router, useValue: router }
    ] });
    const component = TestBed.runInInjectionContext(() => new StorefrontCuentaComponent());
    component.recompra(pedido);
    expect(tienda.obtenerProductosContexto).toHaveBeenCalledWith([11, 22]);
    expect(carrito.hidratar).not.toHaveBeenCalled();
    respuesta.next([producto(11), producto(22)]);
    respuesta.complete();
    expect(carrito.hidratar).toHaveBeenCalledWith([expect.objectContaining({ id: 11 }), expect.objectContaining({ id: 22 })], 905, true);
    expect(carrito.agregar).toHaveBeenCalledWith(expect.objectContaining({ id: 22 }), expect.objectContaining({ productoVarianteId: 220 }), 1);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/tienda/carrito');
    const limpiar = () => { carrito.hidratar.mockClear(); carrito.agregar.mockClear(); router.navigateByUrl.mockClear(); };
    const nuevaConsulta = () => {
      limpiar();
      const s = new Subject<ReturnType<typeof producto>[]>();
      tienda.obtenerProductosContexto.mockReturnValue(s);
      return s;
    };
    const fallo = nuevaConsulta();
    component.recompra(pedido);
    fallo.error(new Error('Fallo de catálogo'));
    expect(component.error()).toBe('Fallo de catálogo');
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();
    const ambiguo = nuevaConsulta();
    component.recompra({ ...pedido, lineas: [{ ...pedido.lineas[0], productoVarianteId: null, modelo: 'Modelo QA' }] });
    const duplicado = producto(22);
    duplicado.modelos.push({ ...duplicado.modelos[0], productoVarianteId: 221 });
    ambiguo.next([producto(11), duplicado]); ambiguo.complete();
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();
    // Una variante histórica identificada nunca puede sustituirse por otra.
    const inexistente = nuevaConsulta();
    component.recompra({ ...pedido, lineas: [{ ...pedido.lineas[0], productoVarianteId: 9999, modelo: 'Modelo QA' }] });
    inexistente.next([producto(11), producto(22)]); inexistente.complete();
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();

    // Sin variante ni nombre histórico se admite únicamente un modelo actual.
    const sinIdentidad = { ...pedido, lineas: [{ ...pedido.lineas[0], productoVarianteId: null, modelo: null }] };
    const varios = nuevaConsulta();
    component.recompra(sinIdentidad);
    varios.next([producto(11), duplicado]); varios.complete();
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();
    const unico = nuevaConsulta();
    component.recompra(sinIdentidad);
    unico.next([producto(11), producto(22)]); unico.complete();
    expect(carrito.agregar).toHaveBeenCalledWith(expect.objectContaining({ id: 22 }), expect.objectContaining({ productoVarianteId: 220 }), 1);

    const llena = nuevaConsulta();
    carrito.items.mockReturnValue(Array.from({ length: 500 }, () => ({})));
    component.recompra(pedido);
    llena.next([producto(11), producto(22)]); llena.complete();
    expect(carrito.agregar).not.toHaveBeenCalled();
    expect(component.error()).toContain('alcanzó el límite');
    carrito.items.mockReturnValue([]);
    const parcial = nuevaConsulta();
    carrito.unidadesDe.mockReturnValue(998);
    component.recompra({ ...pedido, lineas: [{ ...pedido.lineas[0], cantidad: 3 }] });
    const amplio = producto(22); amplio.modelos[0].cantidadDisponible = 1000; amplio.cantidadDisponible = 1000;
    parcial.next([producto(11), amplio]); parcial.complete();
    expect(carrito.agregar).toHaveBeenCalledWith(expect.objectContaining({ id: 22 }), expect.objectContaining({ productoVarianteId: 220 }), 1);
    carrito.unidadesDe.mockReturnValue(0);
    const tardia = nuevaConsulta();
    component.recompra(pedido);
    carrito.productoIdsPersistidos.mockReturnValue([11, 33]);
    tardia.next([producto(11), producto(22)]); tardia.complete();
    expect(component.error()).toContain('Tu carrito cambió');
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();

    carrito.productoIdsPersistidos.mockReturnValue([11]);
    const cerrada = nuevaConsulta();
    component.recompra(pedido);
    component.cerrarSesion();
    cerrada.next([producto(11), producto(22)]); cerrada.complete();
    expect(cuenta.logout).toHaveBeenCalledTimes(1);
    expect(component.procesando()).toBe(false);
    expect(carrito.hidratar).not.toHaveBeenCalled();
    expect(carrito.agregar).not.toHaveBeenCalled();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('carga historial extenso desde snapshots y consulta solamente favoritos', () => {
    const perfil = signal<TiendaCuentaPerfil | null>({ id: 1, nombre: 'Cliente QA', correo: 'qa@example.invalid' });
    const historial: TiendaPedidoCuenta[] = Array.from({ length: 501 }, (_, i) => ({
      id: i + 1, estado: 'Borrador', total: 100, fechaUtc: '2026-12-14T00:00:00Z',
      lineas: [{ productoId: i + 100, nombre: 'Producto QA', cantidad: 1, precioUnitario: 100, total: 100 }]
    }));
    const cuenta = { perfil, autenticado: computed(() => perfil() !== null), restaurar: () => of(perfil()),
      direcciones: () => of([]), favoritos: () => of([11]), pedidos: () => of(historial), notificaciones: () => of([]) };
    const tienda = { obtenerProductosContexto: vi.fn(() => of([])) };
    TestBed.configureTestingModule({ providers: [
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      { provide: StorefrontCuentaService, useValue: cuenta },
      { provide: StorefrontIdentidadService, useValue: { cargar: () => of(null) } },
      { provide: StorefrontCarritoService, useValue: {} },
      { provide: StorefrontService, useValue: tienda },
      { provide: Router, useValue: {} }
    ] });
    const component = TestBed.runInInjectionContext(() => new StorefrontCuentaComponent());
    component.ngOnInit();
    expect(tienda.obtenerProductosContexto).toHaveBeenCalledTimes(1);
    expect(tienda.obtenerProductosContexto).toHaveBeenCalledWith([11]);
    expect(component.pedidos()).toHaveLength(501);
    expect(component.cargando()).toBe(false);
  });
});

describe('UX-06: eliminación confirmada de dirección guardada',()=>{
  it('no elimina hasta confirmar y protege sesión, empresa y doble acción',()=>{
    const perfil=signal<TiendaCuentaPerfil|null>({id:1,nombre:'Cliente QA',correo:'qa@example.invalid'});
    const dir:TiendaDireccionCliente={id:5,alias:'Casa QA',recibe:'Cliente QA',telefono:'00000000',direccion:'Dirección QA',predeterminada:false};
    let empresa=11;
    const cuenta={perfil,autenticado:computed(()=>!!perfil()),eliminarDireccion:vi.fn(()=>of(undefined)),direcciones:vi.fn(()=>of([]))};
    TestBed.configureTestingModule({providers:[
      {provide:ActivatedRoute,useValue:{snapshot:{queryParamMap:convertToParamMap({})}}},
      {provide:StorefrontCuentaService,useValue:cuenta},
      {provide:StorefrontIdentidadService,useValue:{config:()=>({id:empresa})}},
      {provide:StorefrontCarritoService,useValue:{}},{provide:StorefrontService,useValue:{}},{provide:Router,useValue:{}}
    ]});
    const c=TestBed.runInInjectionContext(()=>new StorefrontCuentaComponent());c.direcciones.set([dir]);
    c.eliminarDireccion(99);expect(c.direccionPendiente()).toBeNull();
    c.eliminarDireccion(5);expect(c.direccionPendiente()?.id).toBe(5);expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    c.cancelarEliminarDireccion();c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    c.eliminarDireccion(5);empresa=22;c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    empresa=11;c.eliminarDireccion(5);perfil.set({id:2,nombre:'Otro QA',correo:'otro@example.invalid'});c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    c.eliminarDireccion(5);c.confirmarEliminarDireccion();c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).toHaveBeenCalledTimes(1);expect(cuenta.eliminarDireccion).toHaveBeenCalledWith(5);
  });
});

describe('UX-06: ámbito público opaco, sin ID interno',()=>{
  it('rechaza ámbito ausente o reasignado y confirma solamente el ámbito vigente',()=>{
    const perfil=signal<TiendaCuentaPerfil|null>({id:1,nombre:'Cliente QA',correo:'qa@example.invalid'});
    const cuenta={perfil,autenticado:computed(()=>!!perfil()),eliminarDireccion:vi.fn(()=>of(undefined)),direcciones:()=>of([])};
    const scope=new StorefrontVerifiedScope();
    scope.bind('empresaa','a'.repeat(64),'/empresaa','/empresaa/cuenta');
    TestBed.configureTestingModule({providers:[
      {provide:ActivatedRoute,useValue:{snapshot:{queryParamMap:convertToParamMap({})}}},
      {provide:StorefrontCuentaService,useValue:cuenta},
      {provide:StorefrontIdentidadService,useValue:{config:()=>({id:0})}},
      {provide:StorefrontVerifiedScope,useValue:scope},
      {provide:StorefrontCarritoService,useValue:{}},{provide:StorefrontService,useValue:{}},{provide:Router,useValue:{}}
    ]});
    const c=TestBed.runInInjectionContext(()=>new StorefrontCuentaComponent());
    c.direcciones.set([{id:5,alias:'Casa QA',recibe:'Cliente QA',telefono:'00000000',direccion:'Dirección QA',predeterminada:false}]);
    scope.clear();c.eliminarDireccion(5);expect(c.direccionPendiente()).toBeNull();
    scope.bind('empresaa','a'.repeat(64),'/empresaa','/empresaa/cuenta');
    c.eliminarDireccion(5);expect(c.direccionPendiente()?.ambito).toBe('a'.repeat(64));
    scope.bind('empresab','b'.repeat(64),'/empresab','/empresab/cuenta');
    c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    c.eliminarDireccion(5);scope.clear();c.confirmarEliminarDireccion();expect(cuenta.eliminarDireccion).not.toHaveBeenCalled();
    scope.bind('empresab','b'.repeat(64),'/empresab','/empresab/cuenta');
    c.eliminarDireccion(5);c.confirmarEliminarDireccion();c.confirmarEliminarDireccion();
    expect(cuenta.eliminarDireccion).toHaveBeenCalledExactlyOnceWith(5);
  });
});
