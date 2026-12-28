import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { of, Subject, throwError } from 'rxjs';
import { ConfiguracionComponent } from './configuracion.component';
import { AuthService } from '../../core/auth/auth.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { TemaVisualService } from '../../services/tema-visual.service';
import { ThemeApplierService } from '../../services/theme-applier.service';
import { EmpresaIdentidadService } from '../../services/empresa-identidad.service';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { EmpresaConfiguracion } from '../../core/models/empresa-configuracion.model';
import { CAMPOS_TEMA, TemaVisual } from '../../core/models/tema-visual.model';
import { ApiResponse } from '../../core/models/api-response.model';

const ok = <T>(data: T): ApiResponse<T> => ({ success: true, data, message: '', errors: [] });
const datos: EmpresaConfiguracion = {
  id: 1, revision:'12345', nombreComercial: 'Plataforma QA', eslogan: '', nombreVisibleSistema: 'QA',
  descripcionSistema: '', mensajeLogin: '', copyright: 'QA', mostrarCopyright: true,
  usarAnioAutomaticoCopyright: true, encabezadoActivo: true, piePaginaActivo: true,
  moneda: 'HNL', zonaHoraria: 'America/Tegucigalpa', formatoFecha: 'dd/MM/yyyy'
};
const tema = {...Object.fromEntries(CAMPOS_TEMA.map(c => [c.clave, '#123456'])),fondoPrincipal:'#f3f7fb',fondoTarjetas:'#ffffff'} as unknown as TemaVisual;

describe('UX-03 confirmaciones de configuración global', () => {
  let c: ConfiguracionComponent;
  const generacion = signal(0), autenticada = signal(true), plataforma=signal(true);
  const empresa = { capacidadesPlataforma: vi.fn(), get: vi.fn(), update: vi.fn(), updateLogo: vi.fn(), restaurarLogo: vi.fn() };
  const colores = { getBase: vi.fn(), update: vi.fn(), restaurar: vi.fn() };
  const temaApplier = { previsualizarEn: vi.fn(), aplicarTemaGuardado: vi.fn() };
  const identidad = { refrescarDespuesDeGuardar: vi.fn() };
  const alerts = { confirmar: vi.fn(), notificar: vi.fn() };
  const snack = { open: vi.fn() };

  beforeEach(() => {
    vi.resetAllMocks();
    generacion.set(0); autenticada.set(true); plataforma.set(true);
    empresa.capacidadesPlataforma.mockReturnValue(of(ok({ ver: true, editar: true, crear: false, activar: false, desactivar: false })));
    empresa.get.mockReturnValue(of(ok(datos))); colores.getBase.mockReturnValue(of(ok(tema)));
    empresa.update.mockReturnValue(of(ok(datos))); empresa.updateLogo.mockReturnValue(of(ok(datos)));
    empresa.restaurarLogo.mockReturnValue(of(ok(datos)));
    colores.update.mockReturnValue(of(ok(tema))); colores.restaurar.mockReturnValue(of(ok(tema)));
    alerts.confirmar.mockResolvedValue(true); alerts.notificar.mockResolvedValue(undefined);
    TestBed.configureTestingModule({providers: [
      {provide: AuthService, useValue: { generacionSesion: generacion, isAuthenticated: autenticada, sesionPlataforma:plataforma }},
      {provide: TenantContextService, useValue: { empresaIdVerificada: () => 1 }}
    ]});
    c = TestBed.runInInjectionContext(() => new ConfiguracionComponent(
      empresa as unknown as EmpresaConfiguracionService, colores as unknown as TemaVisualService,
      temaApplier as unknown as ThemeApplierService, identidad as unknown as EmpresaIdentidadService,
      alerts as unknown as AppAlertService, snack as unknown as MatSnackBar));
    c.ngOnInit(); TestBed.tick();
  });

  it('rechaza guardar, restaurar, descartar y cargar logo sin construir peticiones', async () => {
    c.form.controls.nombreComercial.setValue('Borrador QA');
    c.tema.colorPrimario = '#234567';
    c.seleccionarLogo({target: {files: [new File(['foto'], 'logo.png', {type: 'image/png'})]}} as unknown as Event);
    const preview = c.logoPreview();
    alerts.confirmar.mockResolvedValue(false);
    await c.guardar('general'); await c.subirLogo(); await c.restaurarLogo();
    await c.guardarTema(); await c.restaurarTema(); await c.cancelarTema();
    expect(alerts.confirmar).toHaveBeenCalledTimes(6);
    for (const api of [empresa.update, empresa.updateLogo, empresa.restaurarLogo, colores.update, colores.restaurar]) expect(api).not.toHaveBeenCalled();
    expect(c.form.controls.nombreComercial.value).toBe('Borrador QA');
    expect(c.tema.colorPrimario).toBe('#234567');
    expect(c.logoPreview()).toBe(preview);
  });

  it('VIS05 rechaza contraste insuficiente antes de solicitar confirmación o escribir',async()=>{
    c.tema.textoPrincipal='#ffffff';
    expect(c.temaModificado()).toBe(true);
    expect(c.temaValido()).toBe(false);
    await c.guardarTema();
    expect(alerts.confirmar).not.toHaveBeenCalled();
    expect(colores.update).not.toHaveBeenCalled();
    expect(c.tema.textoPrincipal).toBe('#ffffff');
  });

  it('no permite dos solicitudes, espera aceptación y conserva el contexto de plataforma', async () => {
    const pending = new Subject<ApiResponse<EmpresaConfiguracion>>();
    empresa.update.mockReturnValueOnce(pending);
    let aceptar!: (v: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
    c.form.controls.nombreComercial.setValue('Borrador real');
    const guardar = c.guardar('general');
    await c.guardarTema();
    expect(empresa.update).not.toHaveBeenCalled();
    expect(colores.update).not.toHaveBeenCalled();
    aceptar(true); await Promise.resolve();
    expect(empresa.update).toHaveBeenCalledTimes(1);
    expect(c.confirmando()).toBe(true);
    pending.next(ok(datos)); pending.complete();
    await guardar;
    expect(identidad.refrescarDespuesDeGuardar).toHaveBeenCalledTimes(1);
    expect(c.confirmando()).toBe(false);
  });

  it('si cambia la sesión o el borrador antes de aceptar no envía ninguna escritura', async () => {
    for (const cambiar of [() => c.form.controls.nombreComercial.setValue('Otro'), () => generacion.set(1)]) {
      let aceptar!: (v: boolean) => void;
      alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
      c.form.controls.nombreComercial.setValue('Borrador real');
      const guardar = c.guardar('general');
      cambiar(); aceptar(true); await guardar;
    }
    expect(empresa.update).not.toHaveBeenCalled();
  });

  it('ante un resultado incierto bloquea otra mutación hasta recargar', async () => {
    empresa.update.mockReturnValueOnce(throwError(() => ({status: 503})));
    empresa.get.mockReturnValueOnce(throwError(()=>({status:503})));
    c.form.controls.nombreComercial.setValue('Borrador real');
    c.form.controls.tikTok.setValue('https://www.tiktok.com/@borrador');
    await c.guardar('general');
    expect(c.requiereRecarga()).toBe(true);
    expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({titulo:'Resultado no confirmado'}));
    await c.guardar('general'); await c.restaurarLogo(); await c.guardarTema();
    expect(empresa.update).toHaveBeenCalledTimes(1);
    expect(empresa.restaurarLogo).not.toHaveBeenCalled();
    expect(colores.update).not.toHaveBeenCalled();
    await c.recargarVerificado();
    expect(c.requiereRecarga()).toBe(false);expect(c.form.controls.nombreComercial.value).toBe(datos.nombreComercial);
    expect(c.form.controls.tikTok.value).toBe('https://www.tiktok.com/@borrador');
    expect(empresa.update).toHaveBeenCalledTimes(1);
  });

  it('rechazo conocido conserva el borrador y no bloquea todas las tarjetas',async()=>{
    empresa.update.mockReturnValueOnce(throwError(()=>new HttpErrorResponse({status:400,error:{success:false,message:'Introduce un enlace HTTPS de tiktok.com.'}})));
    c.form.controls.tikTok.setValue('invalido');await c.guardar('redes');
    expect(alerts.notificar).toHaveBeenCalledWith(expect.objectContaining({titulo:'Operación no ejecutada',tipo:'error'}));
    expect(c.requiereRecarga()).toBe(false);expect(c.form.controls.tikTok.value).toBe('invalido');expect(empresa.get).toHaveBeenCalledTimes(1);
  });

  it('guarda y cancela tarjetas independientes sin enviar otros borradores', async () => {
    c.form.controls.nombreComercial.setValue('Nuevo nombre');
    c.form.controls.tikTok.setValue('https://www.tiktok.com/@qa');
    empresa.update.mockReturnValueOnce(of(ok({...datos,nombreComercial:'Nuevo nombre',revision:'12346'})));
    await c.guardar('general');
    expect(empresa.update).toHaveBeenCalledWith(expect.objectContaining({seccion:'general',nombreComercial:'Nuevo nombre',tikTok:undefined,revision:'12345'}));
    expect(c.form.controls.tikTok.value).toBe('https://www.tiktok.com/@qa');
    expect(c.seccionModificada('redes')).toBe(true);
    expect(c.seccionModificada('general')).toBe(false);
    await c.cancelarSeccion('redes');
    expect(c.form.controls.tikTok.value).toBe('');
    expect(empresa.update).toHaveBeenCalledTimes(1);
  });

  it('aceptar descarte del tema es solo local y no llama al servidor', async () => {
    c.tema.colorPrimario = '#234567';
    await c.cancelarTema();
    expect(c.tema.colorPrimario).toBe(tema.colorPrimario);
    expect(colores.update).not.toHaveBeenCalled();
    expect(colores.restaurar).not.toHaveBeenCalled();
  });
  it('no consulta configuración global cuando la sesión es empresarial',()=>{
    plataforma.set(false); generacion.set(1); TestBed.tick();
    empresa.capacidadesPlataforma.mockClear(); empresa.get.mockClear(); colores.getBase.mockClear();
    const tenantComponent=TestBed.runInInjectionContext(()=>new ConfiguracionComponent(
      empresa as unknown as EmpresaConfiguracionService,colores as unknown as TemaVisualService,
      temaApplier as unknown as ThemeApplierService,identidad as unknown as EmpresaIdentidadService,
      alerts as unknown as AppAlertService,snack as unknown as MatSnackBar));
    tenantComponent.ngOnInit();TestBed.tick();
    expect(empresa.capacidadesPlataforma).not.toHaveBeenCalled();expect(empresa.get).not.toHaveBeenCalled();expect(colores.getBase).not.toHaveBeenCalled();
    expect(tenantComponent.capacidadesPlataforma().ver).toBe(false);expect(tenantComponent.loading()).toBe(false);
  });

});
