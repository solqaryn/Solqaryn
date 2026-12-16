import { TestBed } from '@angular/core/testing';
import { FormBuilder } from '@angular/forms';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { ClienteService } from '../../services/cliente.service';
import { ProductoService } from '../../services/producto.service';
import { CotizacionFormComponent } from './cotizaciones.components';
import { CotizacionService } from './cotizacion.service';
import { EstadoCotizacion } from './cotizacion.model';

describe('QA lote 57: formulario de cotizaciones', () => {
  const draft = (id: number, observaciones = '') => ({
    id, clienteId: 7, estado: EstadoCotizacion.Borrador, observaciones,
    detalles: [{id: 18, productoId: 101, productoVarianteId: 51, cantidad: 2, precioUnitario: 12}]
  });
  const ok = <T,>(data: T) => ({success:true,data,message:'',errors:[]});
  const producto = (id: number) => ({id,nombre:'Producto '+id,precio:12});
  function setup(id: string|null, total = 101) {
    const params = new BehaviorSubject(convertToParamMap(id === null ? {} : { id }));
    const paginas: number[] = [], lecturas: number[] = [], guardados: Array<{id: number|null; payload: unknown}> = [];
    const lecturasRespuesta = new Map<number, Subject<{success:boolean;data:ReturnType<typeof draft>;message:string;errors:string[]}>>();
    const guardado = new Subject<{success:boolean; data:ReturnType<typeof draft>|null; message:string; errors:string[]}>();
    const destinos: unknown[] = [];
    TestBed.configureTestingModule({providers:[
      FormBuilder,
      {provide:ActivatedRoute,useValue:{paramMap:params,get snapshot(){return {paramMap:params.value};},routeConfig:{path:id===null?'nueva':':id/editar'}}},
      {provide:Router,useValue:{navigate:(url:unknown)=>{destinos.push(url);return Promise.resolve(true);}}},
      {provide:ClienteService,useValue:{getActivos:()=>of(ok([{id:7,nombre:'Cliente 7'}]))}},
      {provide:ProductoService,useValue:{getPaged:({page}:{page:number})=>{
        paginas.push(page);
        return of(ok({page,pageSize:100,totalCount:total,totalPages:Math.ceil(total/100),
          items:Array.from({length:Math.max(0,Math.min(100,total-(page-1)*100))},(_,i)=>producto((page-1)*100+i+1))}));
      }}},
      {provide:CotizacionService,useValue:{
        getById:(id:number)=>{lecturas.push(id);const r=new Subject<{success:boolean;data:ReturnType<typeof draft>;message:string;errors:string[]}>();lecturasRespuesta.set(id,r);return r;},
        create:(payload:unknown)=>{guardados.push({id:null,payload});return guardado;},
        update:(id:number,payload:unknown)=>{guardados.push({id,payload});return guardado;}
      }}
    ]});
    const c = TestBed.runInInjectionContext(() => new CotizacionFormComponent());
    c.ngOnInit();
    const resolver = (id:number, data= draft(id))=>{
      const r=lecturasRespuesta.get(id);
      if (!r) throw new Error('Falta lectura de prueba '+id);
      r.next(ok(data));r.complete();
    };
    const llenar = () => {
      c.form.controls.clienteId.setValue(7);
      c.detalles.at(0).patchValue({productoId:101});
      c.producto(0,101);
    };
    return {c,params,paginas,lecturas,guardados,guardado,destinos,resolver,llenar};
  }

  it('carga y usa la segunda página en alta y no duplica una solicitud activa', () => {
    const p=setup(null);
    expect(p.paginas).toEqual([1,2]);
    expect(p.c.productos().length).toBe(101);
    p.llenar();
    p.c.guardar();p.c.guardar();
    expect(p.guardados).toEqual([{id:null,payload:{clienteId:7,observaciones:null,detalles:[
      {id:undefined,productoId:101,productoVarianteId:null,cantidad:1,precioUnitario:12}
    ]}}]);
    p.guardado.next(ok(draft(31)));
    expect(p.destinos).toEqual([['/cotizaciones',31]]);
  });

  it('no crea cuando el ID de edición es inválido', () => {
    const p=setup('1e3');
    expect(p.c.cargaError()).toBe('Identificador de cotización inválido.');
    expect(p.lecturas).toEqual([]);
    p.c.guardar();
    expect(p.guardados).toEqual([]);
  });

  it('no envía si el catálogo está vacío', () => {
    const p=setup(null,0);
    expect(p.c.loading()).toBe(false);
    expect(p.c.productos()).toEqual([]);
    p.c.guardar();
    expect(p.guardados).toEqual([]);
  });

  it('descarta una lectura anterior y conserva la variante de B al actualizar', () => {
    const p=setup('31');
    p.params.next(convertToParamMap({id:'32'}));
    p.resolver(32,draft(32,'B'));
    p.resolver(31,draft(31,'A tardía'));
    expect(p.c.form.controls.observaciones.value).toBe('B');
    p.c.guardar();
    expect(p.guardados).toEqual([{id:32,payload:{id:32,clienteId:7,observaciones:'B',detalles:[
      {id:18,productoId:101,productoVarianteId:51,cantidad:2,precioUnitario:12}
    ]}}]);
  });

  it('conserva el borrador ante un rechazo y no navega', () => {
    const p=setup('31');
    p.resolver(31,draft(31,'mi borrador'));
    p.c.guardar();
    p.guardado.next({success:false,data:draft(31),message:'Rechazo controlado',errors:[]});
    expect(p.c.guardadoError()).toBe('Rechazo controlado');
    expect(p.c.form.controls.observaciones.value).toBe('mi borrador');
    expect(p.c.saving()).toBe(false);
    expect(p.destinos).toEqual([]);
  });

  it('bloquea otro envío si el resultado del POST es incierto', () => {
    const p=setup(null);
    p.llenar();
    p.c.guardar();
    p.guardado.error({status:0});
    expect(p.c.incierto()).toBe(true);
    p.c.guardar();
    expect(p.guardados.length).toBe(1);
    expect(p.destinos).toEqual([]);
  });
});
