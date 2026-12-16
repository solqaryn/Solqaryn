import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Observable, of, Subject, throwError } from 'rxjs';
import { TenantContextService, TenantContextoVerificado } from '../../../core/auth/tenant-context.service';
import { ApiResponse } from '../../../core/models/api-response.model';
import { ThreeWayMatchDiscrepancyType, ThreeWayMatchResultDto, ThreeWayMatchStatus } from '../../../core/models/three-way-match.model';
import { ThreeWayMatchService } from '../../../services/three-way-match.service';
import { ThreeWayMatchComponent } from './three-way-match.component';

const empresa = (empresaId: number): TenantContextoVerificado => ({
  empresaId, usuarioId: 3, rolId: 4, rolNombre: 'Compras', esAdministrador: false
});
const aprobado = (ordenCompraId: number): ApiResponse<ThreeWayMatchResultDto> => ({
  success: true, message: '', errors: [],
  data: { ordenCompraId, estado: ThreeWayMatchStatus.Aprobado, discrepancias: [] }
});

function crear(raw: string, fuente: (id: number) => Observable<ApiResponse<ThreeWayMatchResultDto>> = id => of(aprobado(id))) {
  const params = new BehaviorSubject(convertToParamMap({ ordenCompraId: raw }));
  const context = signal<TenantContextoVerificado | null>(empresa(7));
  const get = vi.fn(fuente);
  TestBed.configureTestingModule({ providers: [
    { provide: ActivatedRoute, useValue: { paramMap: params } },
    { provide: TenantContextService, useValue: { contextoVerificado: context } },
    { provide: ThreeWayMatchService, useValue: { getThreeWayMatchResult: get } }
  ]});
  const view = TestBed.runInInjectionContext(() => new ThreeWayMatchComponent());
  TestBed.tick();
  return { view, params, context, get };
}

describe('Lote 52 — conciliación de una orden de compra', () => {
  it.each(['0', '12abc', '2147483648'])('rechaza identificador inválido %s antes del GET', id => {
    const { view, get } = crear(id);
    expect(view.view().kind).toBe('invalid');
    expect(get).not.toHaveBeenCalled();
  });

  it('distingue error de transporte y respuesta de otra orden, y recupera solo al reintentar', () => {
    let attempt = 0;
    const { view, get } = crear('7', () => {
      const n = attempt++;
      return n === 0 ? throwError(() => ({ status: 503 })) : of(aprobado(n === 1 ? 8 : 7));
    });
    expect(view.view().kind).toBe('error');
    view.loadMatchResult();
    expect(view.view().kind).toBe('error');
    view.loadMatchResult();
    expect(view.view().kind).toBe('result');
    expect(get.mock.calls).toEqual([[7], [7], [7]]);
  });

  it('cancela la consulta anterior y retira el resultado si cambia la autoridad', () => {
    const pendiente = new Subject<ApiResponse<ThreeWayMatchResultDto>>();
    const { view, params, context } = crear('7', id => id === 7 ? pendiente : of(aprobado(id)));
    expect(pendiente.observed).toBe(true);
    params.next(convertToParamMap({ ordenCompraId: '8' }));
    pendiente.next(aprobado(7));
    expect(pendiente.observed).toBe(false);
    expect(view.view()).toMatchObject({ kind: 'result', value: { ordenCompraId: 8 } });
    context.set(null);
    expect(view.view().kind).toBe('denied');
  });

  it('acepta una discrepancia de moneda de cabecera sin inventar una línea', () => {
    const response = aprobado(7);
    response.data.estado = ThreeWayMatchStatus.Discrepancia;
    response.data.discrepancias = [{ ordenCompraDetalleId: 0, tipo: ThreeWayMatchDiscrepancyType.Moneda,
      esperadoOrdenado: 0, valorRecepcion: 0, valorFacturado: 0, mensaje: 'Moneda distinta',
      esperadoTexto: 'HNL', valorFacturadoTexto: 'USD' }];
    expect(crear('7', () => of(response)).view.view().kind).toBe('result');
  });

  it.each([[403, 'denied'], [404, 'missing']] as const)('no ofrece reintento para HTTP %s', (status, kind) => {
    const { view, get } = crear('7', () => throwError(() => ({ status })));
    expect(view.view().kind).toBe(kind);
    view.loadMatchResult();
    expect(get).toHaveBeenCalledTimes(1);
  });
});
