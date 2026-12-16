import { idVenta, VentaCalculoVigente, ventaGuardada } from './venta-form-contrato';

describe('Contrato de alta y edición de ventas QA lote 56', () => {
  it('solo admite identificadores decimales positivos en rango Int32', () => {
    for (const v of ['0', '01', '1e3', '1.0', '2147483648', '-1', ' 1']) expect(idVenta(v)).toBeNull();
    expect(idVenta('2147483647')).toBe(2147483647);
  });
  it('rechaza un guardado sin éxito o con borrador de identidad equivocada', () => {
    const draft = { id: 12, estado: 'Borrador' };
    expect(ventaGuardada({success:false,data:draft},null)).toBeNull();
    expect(ventaGuardada({success:true,data:draft},13)).toBeNull();
    expect(ventaGuardada({success:true,data:{...draft,estado:'Confirmada'}},null)).toBeNull();
    expect(ventaGuardada({success:true,data:draft},12)).toBe(12);
    expect(ventaGuardada({success:true,data:draft},null)).toBe(12);
  });
  it('no vuelve vigente una respuesta tardía ni un cálculo de otros datos', () => {
    const c = new VentaCalculoVigente(), anterior = c.iniciar(), actual = c.iniciar();
    expect(c.resolver(anterior,'A','B')).toBe(false);
    expect(c.resolver(actual,'B','C')).toBe(false);
    expect(c.coincide('B')).toBe(false);
    expect(c.resolver(actual,'B','B')).toBe(true);
    expect(c.coincide('B')).toBe(true);
    c.invalidar();
    expect(c.coincide('B')).toBe(false);
    expect(c.resolver(actual,'B','B')).toBe(false);
  });
});
