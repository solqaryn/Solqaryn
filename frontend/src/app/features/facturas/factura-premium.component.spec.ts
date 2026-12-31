import { TestBed } from '@angular/core/testing';
import { Component, Input, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, BehaviorSubject } from 'rxjs';
import { FacturaViewComponent } from './factura-view.component';
import { FacturaFiscalEmisionComponent } from './factura-fiscal-emision.component';
import { FacturaService } from '../../services/factura.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { WhatsAppShareService } from '../../core/services/whatsapp-share.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FormatoRegionalService } from '../../shared/localizacion/formato-regional.service';
import { Factura } from '../../core/models/factura.model';

@Component({ selector:'app-factura-fiscal-emision', standalone:true, template:'' })
class FiscalStub { @Input() factura!:Factura; }

function factura(envio = false): Factura {
  return { id:42,ventaId:41,numeroVentaOrigen:'V-QA-41',numeroFactura:'F-QA-42',numeroSerieInterna:'S-QA-42',
    fechaEmision:'2026-12-31T10:00:00Z',estado:'Emitida',moneda:'HNL',empresaNombre:'Empresa sintética A',
    empresaRTN:'RTN QA emisor',clienteNombre:'Cliente QA',clienteTelefono:'+50499990001',clienteCorreo:'cliente@example.test',
    clienteIdentidadORTN:'RTN QA cliente',vendedorNombreUsuario:'QA',importeBruto:1200,subtotal:1200,descuento:0,impuesto:180,
    impuestoIncluido:0,impuestoAdicional:180,costoEnvio: envio?20:0,costoEnvioId:envio?4:undefined,envioExonerado:false,
    total:envio?1400:1380,totalPagado:0,saldoPendiente:envio?1400:1380,metodoPago:'Efectivo',estadoPago:'Pendiente',
    detalles:[{productoId:1,productoNombre:'Bolso QA',productoMarca:'Marca QA',productoModelo:'Modelo QA',cantidad:2,precioUnitario:600,descuento:0,impuesto:180,subtotal:1200,totalLinea:1380}],
    pagos:[],descuentosAplicados:[],impuestosAplicados:[{impuestoId:1,nombre:'ISV',tasa:15,baseImponible:1200,monto:180}] };
}
describe('Factura premium · QA sin transporte real',()=>{
  let perms: Set<string>;
  let contexto: ReturnType<typeof signal<{empresaId:number;usuarioId:number;rolId:number;rolNombre:string;esAdministrador:boolean}>>;
  let param: BehaviorSubject<ReturnType<typeof convertToParamMap>>;
  let api: any;
  let f: Factura;
  const confirm=vi.fn(async()=>true);
  beforeEach(()=>{
    localStorage.removeItem('solqaryn_factura_formato_pdf');
    perms=new Set(['Ver','Exportar','Imprimir','Compartir']);
    contexto=signal({empresaId:195,usuarioId:306,rolId:1,rolNombre:'QA',esAdministrador:false});
    param=new BehaviorSubject(convertToParamMap({id:'42'}));f=factura();
    api={
      getFormatosPdf:vi.fn(()=>of({success:true,data:[]})),
      getById:vi.fn(()=>of({success:true,data:f})),
      getHistorialEnvios:vi.fn(()=>of({success:true,data:[]})),
      prepararWhatsApp:vi.fn(()=>of({success:true,data:{urlPdfPublica:'https://qa.example.test/facturas/publico/token/pdf',fechaExpiracion:new Date(Date.now()+60000).toISOString(),mensajeWhatsApp:'Factura QA',telefonoSugerido:'+50499990001'}})),
      descargarPdf:vi.fn(()=>of(new Blob(['%PDF-test']))),
      getEstadoCorreo:vi.fn(()=>of({success:true,data:{configurado:false,mensaje:'Sin proveedor habilitado'}})),
      enviarPorCorreo:vi.fn(),probarConexionCorreo:vi.fn(),revocarEnlaces:vi.fn(),registrarIntentoEnvio:vi.fn()
    };
    confirm.mockClear();
    TestBed.configureTestingModule({
      imports:[FacturaViewComponent], providers:[provideRouter([]),provideHttpClient(),provideHttpClientTesting(),
        {provide:ActivatedRoute,useValue:{paramMap:param,snapshot:{paramMap:param.value}}},
        {provide:FacturaService,useValue:api},
        {provide:PermisosRuntimeService,useValue:{puede:(_mod:string,accion:string)=>perms.has(accion)}},
        {provide:TenantContextService,useValue:{contextoVerificado:contexto,empresaIdVerificada:()=>contexto()?.empresaId}},
        {provide:AppAlertService,useValue:{confirmar:confirm}},
        {provide:MatSnackBar,useValue:{open:vi.fn()}},
        {provide:FormatoRegionalService,useValue:{estado:()=>({locale:'es-HN',zona:'America/Tegucigalpa',moneda:'HNL',precision:2})}},
        {provide:WhatsAppShareService,useValue:{construirEnlace:vi.fn(),abrir:vi.fn()}}
      ]
    }).overrideComponent(FacturaViewComponent,{remove:{imports:[FacturaFiscalEmisionComponent]},add:{imports:[FiscalStub]}});
  });
  function crear(){
    const fixture=TestBed.createComponent(FacturaViewComponent); fixture.detectChanges(); return fixture;
  }
  it('presenta marca, RTN, serie interna, importes y omite envío no contratado',()=>{
    const fx=crear(); const texto=fx.nativeElement.textContent;
    expect(texto).toContain('Empresa sintética A'); expect(texto).toContain('RTN QA emisor');
    expect(texto).toContain('S-QA-42');expect(texto).toContain('No constituye comprobante fiscal autorizado');
    expect(fx.nativeElement.querySelector('.resumen').textContent).not.toContain('Costo de envío');
    expect(fx.componentInstance.tieneEnvio(factura(true))).toBe(true);
  });
  it('distingue productos homónimos por códigos históricos sin exhibir IDs',()=>{
    const linea=f.detalles[0];
    f.detalles=[{...linea,productoNombre:'Billetera',productoCodigo:'BIL-001',varianteSku:'BIL-001'},
      {...linea,productoId:2,productoNombre:'Billetera',productoCodigo:'BIL-002',varianteSku:'SKU-002'},
      {...linea,productoId:999,productoNombre:'Billetera sin código',productoCodigo:null,varianteSku:undefined}];
    const fx=crear(); const codes=Array.from(fx.nativeElement.querySelectorAll('.codigo-comercial')) as HTMLElement[];
    expect(codes.length).toBe(2);
    expect(codes[0].textContent?.trim()).toBe('Código: BIL-001');
    expect(codes[1].textContent).toContain('Código: BIL-002');
    expect(codes[1].textContent).toContain('SKU: SKU-002');
    expect(codes.map(x=>x.textContent).join(' ')).not.toContain('999');
  });
  it('omite el RTN opcional no registrado, sin ocultar la factura',()=>{
    f.empresaRTN=undefined; f.clienteIdentidadORTN=undefined;
    const fx=crear(); const hoja=fx.nativeElement.querySelector('.factura-sheet');
    expect(hoja.textContent).toContain('F-QA-42');
    expect(hoja.textContent).not.toContain('RTN:');
    expect(hoja.textContent).not.toContain('Identidad/RTN:');
    expect(hoja.textContent).toContain('No constituye comprobante fiscal autorizado');
  });
  it('WhatsApp abre vista previa con teléfono registrado, sin reservar ni enviar en primer clic',async()=>{
    const fx=crear();const c=fx.componentInstance;c.toggleWhatsApp();fx.detectChanges();
    expect(c.telefonoEditable).toBe('+50499990001');expect(c.dialogoActivo()).toBe('whatsapp');
    expect(fx.nativeElement.querySelector('[role="dialog"]').textContent).toContain('F-QA-42');
    expect(api.prepararWhatsApp).not.toHaveBeenCalled();expect(api.registrarIntentoEnvio).not.toHaveBeenCalled();
    expect(confirm).not.toHaveBeenCalled();
    await c.prepararEnlaceWhatsApp();
    expect(confirm).toHaveBeenCalledTimes(1);expect(api.prepararWhatsApp).toHaveBeenCalledWith(42);
    expect(api.registrarIntentoEnvio).not.toHaveBeenCalled();
  });
  it('correo precarga cliente y no envía con el primer clic ni si falta SMTP',async()=>{
    const fx=crear();const c=fx.componentInstance;c.toggleCorreo();fx.detectChanges();
    expect(c.dialogoActivo()).toBe('correo');expect(c.correoEditable).toBe('cliente@example.test');
    expect(fx.nativeElement.querySelector('[role="dialog"]').textContent).toContain('F-QA-42');
    expect(api.enviarPorCorreo).not.toHaveBeenCalled();expect(c.puedeEnviarCorreo()).toBe(false);
    await c.enviarCorreo();expect(api.enviarPorCorreo).not.toHaveBeenCalled();
  });
  it('impresión sólo abre configuración, conserva siete formatos y no solicita PDF hasta confirmar',()=>{
    const fx=crear();const c=fx.componentInstance;
    c.imprimir();expect(api.descargarPdf).not.toHaveBeenCalled();
    c.abrirConfiguracionImpresion();fx.detectChanges();
    expect(c.formatosPdf().map(x=>x.codigo)).toEqual(['a4','carta','legal','oficio','a5','pos58','pos80']);
    expect(fx.nativeElement.querySelector('[role="dialog"]').textContent).toContain('Elegir impresora en el sistema');
    c.onFormatoChange('pos80');fx.detectChanges();expect(fx.nativeElement.querySelector('[role="dialog"] .factura-sheet').getAttribute('data-formato')).toBe('pos80');
    expect(api.descargarPdf).not.toHaveBeenCalled();c.cerrarDialogo();fx.detectChanges();expect(fx.nativeElement.querySelector('[role="dialog"]')).toBeNull();
  });
  it('permisos retirados y cambio de tenant impiden abrir acciones',()=>{
    const fx=crear();const c=fx.componentInstance;perms.delete('Compartir');perms.delete('Imprimir');
    c.toggleWhatsApp();c.toggleCorreo();c.abrirConfiguracionImpresion();expect(c.dialogoActivo()).toBeNull();
    contexto.set({empresaId:202,usuarioId:363,rolId:1,rolNombre:'QA',esAdministrador:false});fx.detectChanges();
    expect(c.factura()).toBeNull();expect(fx.nativeElement.textContent).not.toContain('Empresa sintética A');
  });
});
