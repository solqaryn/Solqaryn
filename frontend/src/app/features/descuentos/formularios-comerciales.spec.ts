import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, EMPTY, Subject, of } from 'rxjs';
import { DescuentoFormComponent } from './descuento-form.component';
import { ImpuestoFormComponent } from '../impuestos/impuesto-form.component';
import { DescuentoService } from '../../services/descuento.service';
import { ImpuestoService } from '../../services/impuesto.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { TenantContextService, TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { coincidenciaComercial } from '../../shared/validacion/alcance-comercial';

const ctx = signal<TenantContextoVerificado | null>(null);
const permitido = signal(true);
const ok = <T>(data:T) => ({success:true,data,message:'',errors:[]});
const descuento = (id:number) => ({
  id,nombre:'Descuento QA '+id,tipo:'Porcentaje' as const,valor:5,prioridad:100,
  requiereAprobacion:false,acumulable:false,activo:true,usosRealizados:0,
  productoIds:[9,10],categoriaIds:[],clienteIds:[],rolIds:[],fechaCreacion:'2026-12-12'
});
const impuesto = (id:number) => ({
  id,nombre:'Impuesto QA '+id,codigo:'QA'+id,tipo:'Porcentaje' as const,tasa:5,prioridad:100,
  incluidoEnPrecio:false,seCalculaAntesDescuento:false,acumulativo:true,requiereRetencion:false,
  activo:true,productoIds:[9,10],categoriaIds:[],clienteExentoIds:[],proveedorExentoIds:[],
  operaciones:['Venta'],fechaCreacion:'2026-12-12'
});

for (const fiscal of [false,true]) {
  describe(fiscal?'Editor de impuestos':'Editor de descuentos',()=>{
    let c: DescuentoFormComponent | ImpuestoFormComponent;
    let params: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
    const api = {getById:vi.fn(),create:vi.fn(),update:vi.fn()};
    const alerts = {confirmar:vi.fn()};
    const router = {navigate:vi.fn()};
    const registro = fiscal ? impuesto : descuento;
    beforeEach(()=>{
      vi.resetAllMocks();
      ctx.set({empresaId:1,usuarioId:7,rolId:1,rolNombre:'Operador',esAdministrador:true});
      permitido.set(true);
      params=new BehaviorSubject(convertToParamMap({id:'2'}));
      api.getById.mockImplementation((id:number)=>of(ok(registro(id))));
      api.update.mockImplementation((id:number)=>of(ok(registro(id))));
      alerts.confirmar.mockResolvedValue(true);
      router.navigate.mockResolvedValue(true);
      TestBed.configureTestingModule({providers:[
        {provide:TenantContextService,useValue:{contextoVerificado:ctx}},
        {provide:PermisosRuntimeService,useValue:{puede:()=>permitido()}},
        {provide:AppAlertService,useValue:alerts}
      ]});
      c=TestBed.runInInjectionContext(()=>fiscal
        ? new ImpuestoFormComponent(api as unknown as ImpuestoService,{paramMap:params.asObservable()} as ActivatedRoute,router as unknown as Router)
        : new DescuentoFormComponent(api as unknown as DescuentoService,{paramMap:params.asObservable()} as ActivatedRoute,router as unknown as Router));
    });
    if (!fiscal) {
      it('rechaza o acepta el descarte explícito sin realizar ninguna escritura', async () => {
        c.ngOnInit();
        if (!(c instanceof DescuentoFormComponent)) throw new Error('Editor incorrecto');
        c.form.controls.nombre.setValue('Borrador QA');
        alerts.confirmar.mockResolvedValueOnce(false);
        await c.cancelarModal();
        expect(router.navigate).not.toHaveBeenCalled();
        expect(c.form.controls.nombre.value).toBe('Borrador QA');
        await c.cancelarModal();
        expect(router.navigate).toHaveBeenCalledExactlyOnceWith(['/descuentos']);
        expect(api.update).not.toHaveBeenCalled();
        expect(api.create).not.toHaveBeenCalled();
      });
    }
    it('rechaza identificadores no decimales sin consultar',()=>{
      params.next(convertToParamMap({id:'1e2'}));c.ngOnInit();
      expect(api.getById).not.toHaveBeenCalled();expect(c.form.disabled).toBe(true);
    });
    it('invalida respuesta anterior al cambiar de identificador',()=>{
      const anterior=new Subject<ReturnType<typeof ok<ReturnType<typeof registro>>>>();
      api.getById.mockReturnValueOnce(anterior);c.ngOnInit();
      params.next(convertToParamMap({id:'3'}));anterior.next(ok(registro(2)));anterior.complete();
      expect(c.form.controls.nombre.value).toBe(registro(3).nombre);
      expect(c.form.controls.productoIdsTexto.value).toBe('9, 10');
    });
    it('recupera consulta vacía sin reactivar el formulario prematuramente',()=>{
      api.getById.mockReturnValueOnce(EMPTY);c.ngOnInit();
      expect(c.loading()).toBe(false);expect(c.errorCarga()).toBe(true);expect(c.form.disabled).toBe(true);
      c.reintentarRegistro();expect(c.form.enabled).toBe(true);expect(c.errorCarga()).toBe(false);
    });
    it('bloquea respuesta con el mismo ID pero alcance distinto y exige relectura',async()=>{
      c.ngOnInit();c.form.controls.nombre.setValue('Edición QA');
      api.update.mockReturnValueOnce(of(ok({...registro(2),nombre:'Edición QA',productoIds:[]})));
      await c.submit();await c.submit();
      expect(api.update).toHaveBeenCalledTimes(1);expect(c.guardadoIncierto()).toBe(true);
      expect(c.form.disabled).toBe(true);expect(router.navigate).not.toHaveBeenCalled();
      c.reintentarRegistro();expect(c.form.enabled).toBe(true);
      expect(c.form.controls.productoIdsTexto.value).toBe('9, 10');
    });
    it('rechaza una mutación vacía y evita repetirla',async()=>{
      c.ngOnInit();c.form.controls.nombre.setValue('Edición QA');
      api.update.mockReturnValueOnce(EMPTY);await c.submit();await c.submit();
      expect(api.update).toHaveBeenCalledTimes(1);expect(c.guardadoIncierto()).toBe(true);
      expect(c.saving()).toBe(false);expect(router.navigate).not.toHaveBeenCalled();
    });
    it('no escribe si cambia la ruta durante la confirmación',async()=>{
      c.ngOnInit();c.form.controls.nombre.setValue('Edición QA');let confirmar!:(v:boolean)=>void;
      alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
      const pendiente=c.submit();expect(alerts.confirmar).toHaveBeenCalledTimes(1);
      params.next(convertToParamMap({id:'3'}));confirmar(true);await pendiente;
      expect(api.update).not.toHaveBeenCalled();expect(c.form.controls.nombre.value).toBe(registro(3).nombre);
    });
    it('no escribe si se pierde el contexto de empresa durante la confirmación',async()=>{
      c.ngOnInit();c.form.controls.nombre.setValue('Edición QA');let confirmar!:(v:boolean)=>void;
      alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(r=>confirmar=r));
      const pendiente=c.submit();expect(alerts.confirmar).toHaveBeenCalledTimes(1);
      ctx.set({...ctx()!,empresaId:2});confirmar(true);await pendiente;
      expect(api.update).not.toHaveBeenCalled();
    });
    it('acepta respuesta con todos los campos y alcance coincidentes',async()=>{
      c.ngOnInit();await c.submit();
      expect(alerts.confirmar).not.toHaveBeenCalled();
      expect(api.update).not.toHaveBeenCalled();
      c.form.controls.nombre.setValue('Edición QA');
      api.update.mockReturnValueOnce(of(ok({...registro(2),nombre:'Edición QA'})));
      await c.submit();
      expect(api.update).toHaveBeenCalledExactlyOnceWith(2,expect.objectContaining({nombre:'Edición QA',productoIds:[9,10]}));
      expect(router.navigate).toHaveBeenCalledWith([fiscal?'/impuestos':'/descuentos']);
    });
    it('rechaza la carga con una bandera comercial ausente',()=>{
      const parcial = {...registro(2)};
      api.getById.mockReturnValueOnce(of(ok(fiscal
        ? {...parcial,incluidoEnPrecio:undefined}
        : {...parcial,requiereAprobacion:undefined})));
      c.ngOnInit();
      expect(c.errorCarga()).toBe(true);expect(c.form.disabled).toBe(true);
      expect(api.update).not.toHaveBeenCalled();
    });
    it('confirma el alta únicamente con la identidad y alcance enviados',async()=>{
      params.next(convertToParamMap({}));c.ngOnInit();
      const nuevo=registro(9);
      c.form.controls.nombre.setValue(nuevo.nombre);
      c.form.controls.productoIdsTexto.setValue('9, 10');
      if(c instanceof ImpuestoFormComponent){
        c.form.controls.codigo.setValue('qa9');
        c.form.controls.tasa.setValue(5);
      }else c.form.controls.valor.setValue(5);
      api.create.mockReturnValueOnce(of(ok(nuevo)));
      await c.submit();
      expect(api.create).toHaveBeenCalledTimes(1);
      expect(api.create).toHaveBeenCalledWith(expect.objectContaining({
        nombre:nuevo.nombre,productoIds:[9,10],...(fiscal?{codigo:'QA9'}:{})
      }));
      expect(router.navigate).toHaveBeenCalledWith([fiscal?'/impuestos':'/descuentos']);
    });
    it('no reenvía un alta con resultado incierto aunque el servidor devuelva un ID positivo',async()=>{
      params.next(convertToParamMap({}));c.ngOnInit();
      c.form.controls.nombre.setValue('Alta nueva QA');
      if(c instanceof ImpuestoFormComponent)c.form.controls.codigo.setValue('QA9');
      api.create.mockReturnValueOnce(of(ok(registro(9))));
      await c.submit();await c.submit();
      expect(api.create).toHaveBeenCalledTimes(1);expect(c.guardadoIncierto()).toBe(true);
      expect(c.form.disabled).toBe(true);expect(router.navigate).not.toHaveBeenCalled();
    });
    it('descarta respuesta tardía de escritura tras volver a alta',async()=>{
      c.ngOnInit();c.form.controls.nombre.setValue('Edición QA');
      const anterior=new Subject<ReturnType<typeof ok<ReturnType<typeof registro>>>>();
      api.update.mockReturnValueOnce(anterior);await c.submit();
      expect(api.update).toHaveBeenCalledTimes(1);
      params.next(convertToParamMap({}));anterior.next(ok({...registro(2),nombre:'Edición QA'}));anterior.complete();
      expect(router.navigate).not.toHaveBeenCalled();expect(c.form.controls.nombre.value).toBe('');
      expect(c.form.controls.productoIdsTexto.value).toBe('');
    });
  });
}

describe('Confirmación del contrato comercial completo',()=>{
  it('compara conjuntos sin depender del orden, exige valores y normaliza fechas',()=>{
    const esperado={productoIds:[2,3],fechaInicio:'2026-12-12',fechaFin:undefined,valor:5,codigoPromocional:undefined};
    const recibido={...esperado,productoIds:[3,2],fechaInicio:'2026-12-12T00:00:00',fechaFin:null,codigoPromocional:null};
    expect(coincidenciaComercial(esperado,recibido)).toBe(true);
    expect(coincidenciaComercial(esperado,{...recibido,productoIds:[2,2]})).toBe(false);
    expect(coincidenciaComercial(esperado,{...recibido,valor:6})).toBe(false);
    expect(coincidenciaComercial(esperado,{...recibido,fechaInicio:'2026-12-13T00:00:00'})).toBe(false);
  });
});
