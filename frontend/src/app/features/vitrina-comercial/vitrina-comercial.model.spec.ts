import {campanaValida,coincideGuardado,desdeCampoUtc,errores,nuevaCampana,paginaValida,vigente} from './vitrina-comercial.model';

describe('Contrato COM02',()=>{
  it('normaliza UTC explícito y rechaza calendario inválido',()=>{
    expect(desdeCampoUtc('2027-01-02T03:04')).toBe('2027-01-02T03:04:00.000Z');
    expect(desdeCampoUtc('2027-02-30T03:04')).toBe('invalida');
    const c={...nuevaCampana(),titulo:'QA',estado:2,productos:[1],inicio:'2027-01-01T00:00:00Z',fin:'2027-01-02T00:00:00Z'};
    expect(errores(c)).toEqual([]);expect(vigente(c,Date.parse(c.inicio))).toBe(true);expect(vigente(c,Date.parse(c.fin))).toBe(false);
    expect(errores({...c,fin:c.inicio})).not.toEqual([]);
  });
  it('exige límites enteros, referencias únicas y publicación manual válida',()=>{
    const c={...nuevaCampana(),titulo:'QA'};
    for(const change of [{limite:51},{prioridad:0},{productos:[1,1]},{categorias:[0]},{estado:2},{titulo:' '},{tipo:7}])
      expect(errores({...c,...change})).not.toEqual([]);
    expect(errores({...c,estado:2,modo:2})).toEqual([]);
  });
  it('compara toda la respuesta y no sólo la versión',()=>{
    const d={...nuevaCampana(),titulo:' QA ',productos:[2,1]};
    const c={...d,titulo:'QA',id:14,version:1,vigente:false,productos:[1,2]};
    expect(campanaValida(c)).toBe(true);expect(coincideGuardado(c,d,null)).toBe(true);
    expect(coincideGuardado({...c,productos:[1,3]},d,null)).toBe(false);
    expect(coincideGuardado(c,d,15)).toBe(false);
    expect(campanaValida({...c,productos:null as unknown as number[]})).toBe(false);
  });
  it('rechaza paginación inconsistente y no inventa filas',()=>{
    const c={items:[1],page:2,pageSize:10,totalCount:11,totalPages:2};
    expect(paginaValida(c,2,10,x=>x>0)).toBe(true);
    expect(paginaValida({...c,totalPages:1},2,10,x=>x>0)).toBe(false);
    expect(paginaValida({...c,items:[]},2,10,x=>x>0)).toBe(false);
  });
});
