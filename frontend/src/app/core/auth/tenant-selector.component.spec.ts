import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { environment } from '../../../environments/environment';
import { TenantSelectorComponent } from './tenant-selector.component';
import { TenantContextService } from './tenant-context.service';

describe('TenantSelectorComponent - P1-006.A', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule, TenantSelectorComponent]
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('muestra únicamente empresas recibidas desde JWT, sin permitir ingreso de ID arbitrario', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true,
      data: [{ empresaId: 7, nombre: 'Empresa permitida' },
        { empresaId: 8, nombre: 'Empresa alternativa' }]
    });
    fixture.detectChanges();

    const component = fixture.componentInstance;
    expect(fixture.nativeElement.querySelector('input#empresa-id')).toBeNull();
    const selector = fixture.nativeElement.querySelector('select#empresa-id') as HTMLSelectElement;
    expect(selector).not.toBeNull();
    expect(selector.textContent).toContain('Empresa permitida');
    expect(selector.textContent).not.toContain('Empresa ajena');
    component.empresaId = 99;
    expect(component.empresaValida()).toBe(false);

    let verificada = false;
    component.confirmado.subscribe(() => { verificada = true; });
    component.empresaId = 7;
    component.activarEmpresa();
    expect(verificada).toBe(false);
    http.expectOne(`${environment.apiUrl}/tenant-context/7`).flush({
      success: true,
      data: {
        usuarioId: 3, empresaId: 7, rolId: 4,
        rolNombre: 'Operador', esAdministrador: false
      }
    });
    expect(verificada).toBe(true);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(7);
  });

  it('no revalida automáticamente un ID recordado que ya no pertenece al listado', () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '999');
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true,
      data: [{ empresaId: 7, nombre: 'Empresa vigente' },
        { empresaId: 8, nombre: 'Otra empresa' }]
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.empresaId).toBeNull();
    expect(fixture.componentInstance.empresaValida()).toBe(false);
    http.expectNone(`${environment.apiUrl}/tenant-context/999`);
  });

  it('mantiene el gate cerrado si la consulta del listado falla', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush(
      {}, { status: 503, statusText: 'Service Unavailable' }
    );
    fixture.detectChanges();
    expect(fixture.componentInstance.empresaValida()).toBe(false);
    expect(fixture.componentInstance.errorLista).toBe(true);
    const boton = fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
    expect(boton.disabled).toBe(true);
  });

  it('C02-01.M04.02: cero empresas deja gate cerrado y rechazo explicito', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: []
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No tienes membresías empresariales activas');
    expect(fixture.componentInstance.empresaValida()).toBe(false);
    expect((fixture.nativeElement.querySelector('select#empresa-id') as HTMLSelectElement).disabled).toBe(true);
    expect((fixture.nativeElement.querySelector('select#empresa-id') as HTMLSelectElement).hasAttribute('disabled')).toBe(true);
    expect((fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
  });

  it('C02-01.M04.02: una empresa se verifica silenciosamente solo por servidor', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    let confirmaciones = 0;
    fixture.componentInstance.confirmado.subscribe(() => { confirmaciones++; });
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [{ empresaId: 7, nombre: 'Única empresa' }]
    });
    expect(fixture.componentInstance.empresaId).toBe(7);
    expect(fixture.componentInstance.cargando).toBe(true);
    expect(confirmaciones).toBe(0);
    expect(TestBed.inject(TenantContextService).tieneContextoVerificado()).toBe(false);
    http.expectOne(`${environment.apiUrl}/tenant-context/7`).flush({
      success: true, data: {
        usuarioId: 3, empresaId: 7, rolId: 4,
        rolNombre: 'Operador', esAdministrador: false
      }
    });
    expect(confirmaciones).toBe(1);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(7);
  });

  it('C02-01.M04.02: preferencia ajena se descarta; 403 no concede contexto', () => {
    localStorage.setItem('solqaryn_empresa_solicitada_id', '999');
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [{ empresaId: 7, nombre: 'Empresa actual' }]
    });
    http.expectNone(`${environment.apiUrl}/tenant-context/999`);
    expect(fixture.componentInstance.empresaId).toBe(7);
    http.expectOne(`${environment.apiUrl}/tenant-context/7`).flush(
      {}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
    expect(TestBed.inject(TenantContextService).empresaSolicitadaId()).toBeNull();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent)
      .toContain('no tiene membresía empresarial activa');
  });

  it('C02-01.M04.02: dos empresas sin preferencia requieren seleccion explicita', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [
        { empresaId: 7, nombre: 'Empresa A' },
        { empresaId: 8, nombre: 'Empresa B' }
      ]
    });
    expect(fixture.componentInstance.empresaId).toBeNull();
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
    http.expectNone(`${environment.apiUrl}/tenant-context/8`);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
  });

  it('C15-04.M05.04: cambio manual no restaura preferencia ni concede contexto antes de confirmar B', () => {
    localStorage.setItem('solqaryn_token', 'synthetic-session-ab');
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.componentRef.setInput('seleccionManual', true);
    let confirmaciones = 0;
    fixture.componentInstance.confirmado.subscribe(() => { confirmaciones++; });
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [{ empresaId: 7, nombre: 'Empresa A' }, { empresaId: 8, nombre: 'Empresa B' }]
    });
    http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/resolver`).flush({
      codigo: 'OK', empresaId: 7, version: 3
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.empresaId).toBeNull();
    expect(confirmaciones).toBe(0);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
    http.expectNone(`${environment.apiUrl}/tenant-context/preferencia/recordar`);
    fixture.componentInstance.empresaId = 99;
    fixture.componentInstance.activarEmpresa();
    http.expectNone(`${environment.apiUrl}/tenant-context/99`);
    fixture.componentInstance.empresaId = 8;
    fixture.componentInstance.activarEmpresa();
    expect(confirmaciones).toBe(0);
    http.expectOne(`${environment.apiUrl}/tenant-context/8`).flush({
      success: true, data: { usuarioId: 3, empresaId: 8, rolId: 4, rolNombre: 'Operador', esAdministrador: false }
    });
    const guardar = http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/recordar`);
    expect(guardar.request.body.empresaId).toBe(8);
    expect(guardar.request.body.versionEsperada).toBe(3);
    guardar.flush({ codigo: 'OK', empresaId: 8, version: 4 });
    expect(confirmaciones).toBe(1);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(8);
  });

  it('C02-01.M04.02: listado malformado o duplicado no habilita seleccion', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [
        { empresaId: 7, nombre: 'Empresa A' },
        { empresaId: 7, nombre: 'Empresa duplicada' }
      ]
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.empresas).toEqual([]);
    expect(fixture.componentInstance.errorLista).toBe(true);
    expect((fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
  });

  it('C02-01.M04.04: doble submit mantiene un solo GET, sin error ni confirmacion duplicada', () => {
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    let confirmaciones = 0;
    fixture.componentInstance.confirmado.subscribe(() => { confirmaciones++; });
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true,
      data: [{ empresaId: 7, nombre: 'Empresa A' }, { empresaId: 8, nombre: 'Empresa B' }]
    });
    fixture.detectChanges();
    const component = fixture.componentInstance;
    component.empresaId = 7;
    component.activarEmpresa();
    component.activarEmpresa(); // invocación adversarial mientras GET sigue pendiente
    expect(component.cargando).toBe(true);
    expect(component.error).toBe('');
    expect(confirmaciones).toBe(0);
    expect(TestBed.inject(TenantContextService).contextoVerificado()).toBeNull();
    const requests = http.match(`${environment.apiUrl}/tenant-context/7`);
    expect(requests).toHaveLength(1);
    requests[0].flush({
      success: true,
      data: { usuarioId: 3, empresaId: 7, rolId: 4, rolNombre: 'Operador', esAdministrador: false }
    });
    fixture.detectChanges();
    expect(confirmaciones).toBe(1);
    expect(component.cargando).toBe(false);
    expect(component.error).toBe('');
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(7);
  });

  it('C02-01.M05.06: no usa el listado de A tras sustituir el JWT por B', () => {
    localStorage.setItem('solqaryn_token', 'synthetic-session-a');
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [{ empresaId: 7, nombre: 'Empresa A' }, { empresaId: 8, nombre: 'Otra A' }]
    });
    http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/resolver`).flush({
      codigo: 'SIN_PREFERENCIA', empresaId: null, version: null
    });
    const component = fixture.componentInstance;
    component.empresaId = 7;
    expect(component.empresaValida()).toBe(true);
    localStorage.setItem('solqaryn_token', 'synthetic-session-b');
    fixture.detectChanges();
    expect(component.empresaValida()).toBe(false);
    const selector = fixture.nativeElement.querySelector('select#empresa-id') as HTMLSelectElement;
    expect(selector.disabled).toBe(true);
    expect(selector.textContent).not.toContain('Empresa A');
    expect(fixture.nativeElement.querySelector('button.retry')).not.toBeNull();
    component.activarEmpresa(); // direct call cannot bypass disabled UI
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
    expect(component.empresas).toEqual([]);
    expect(component.errorLista).toBe(true);
    let confirmed = 0;
    component.confirmado.subscribe(() => { confirmed++; });
    component.cargarEmpresas();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true, data: [{ empresaId: 11, nombre: 'Empresa B' }, { empresaId: 12, nombre: 'Otra B' }]
    });
    http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/resolver`).flush({
      codigo: 'SIN_PREFERENCIA', empresaId: null, version: null
    });
    component.empresaId = 11;
    component.activarEmpresa();
    component.activarEmpresa();
    const get = http.expectOne(`${environment.apiUrl}/tenant-context/11`);
    get.flush({ success: true, data: { usuarioId: 20, empresaId: 11, rolId: 4, rolNombre: 'Operador', esAdministrador: false } });
    http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/recordar`).flush({
      codigo: 'OK', empresaId: 11, version: 1
    });
    expect(confirmed).toBe(1);
    expect(TestBed.inject(TenantContextService).empresaIdVerificada()).toBe(11);
  });

  it('C02-01.M05.06: descarta consulta en vuelo al renovar la sesión', () => {
    localStorage.setItem('solqaryn_token', 'synthetic-session-a');
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/tenant-context/empresas`);
    localStorage.setItem('solqaryn_token', 'synthetic-session-b');
    request.flush({ success: true, data: [{ empresaId: 7, nombre: 'Empresa A' }] });
    const component = fixture.componentInstance;
    expect(component.empresas).toEqual([]);
    expect(component.errorLista).toBe(true);
    expect(component.empresaValida()).toBe(false);
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
    http.expectNone(`${environment.apiUrl}/tenant-context/preferencia/resolver`);
  });

  it('C02-01.M05.06: un cambio de JWT en otra pestaña invalida el listado incluso si se restaura A', () => {
    const tokenA = 'synthetic-session-a';
    const tokenB = 'synthetic-session-b';
    localStorage.setItem('solqaryn_token', tokenA);
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/tenant-context/empresas`).flush({
      success: true,
      data: [{ empresaId: 7, nombre: 'Empresa A' }, { empresaId: 8, nombre: 'Otra A' }]
    });
    http.expectOne(`${environment.apiUrl}/tenant-context/preferencia/resolver`).flush({
      codigo: 'SIN_PREFERENCIA', empresaId: null, version: null
    });
    const component = fixture.componentInstance;
    component.empresaId = 7;
    expect(component.empresaValida()).toBe(true);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'unrelated', oldValue: '1', newValue: '2', storageArea: localStorage
    }));
    expect(component.empresaValida()).toBe(true);
    localStorage.setItem('solqaryn_token', tokenB);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'solqaryn_token', oldValue: tokenA, newValue: tokenB, storageArea: localStorage
    }));
    expect(component.empresas).toEqual([]);
    expect(component.errorLista).toBe(true);
    localStorage.setItem('solqaryn_token', tokenA);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'solqaryn_token', oldValue: tokenB, newValue: tokenA, storageArea: localStorage
    }));
    fixture.detectChanges();
    expect(component.empresaValida()).toBe(false);
    expect(fixture.nativeElement.querySelector('button.retry')).not.toBeNull();
    component.empresaId = 7;
    component.activarEmpresa();
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
  });

  it('C02-01.M05.06: una consulta en vuelo no revive por restaurar el JWT anterior', () => {
    const tokenA = 'synthetic-session-a';
    const tokenB = 'synthetic-session-b';
    localStorage.setItem('solqaryn_token', tokenA);
    const fixture = TestBed.createComponent(TenantSelectorComponent);
    fixture.detectChanges();
    const request = http.expectOne(`${environment.apiUrl}/tenant-context/empresas`);
    localStorage.setItem('solqaryn_token', tokenB);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'solqaryn_token', oldValue: tokenA, newValue: tokenB, storageArea: localStorage
    }));
    localStorage.setItem('solqaryn_token', tokenA);
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'solqaryn_token', oldValue: tokenB, newValue: tokenA, storageArea: localStorage
    }));
    request.flush({ success: true, data: [{ empresaId: 7, nombre: 'Empresa A' }] });
    expect(fixture.componentInstance.empresas).toEqual([]);
    expect(fixture.componentInstance.empresaValida()).toBe(false);
    expect(fixture.componentInstance.errorLista).toBe(true);
    http.expectNone(`${environment.apiUrl}/tenant-context/preferencia/resolver`);
    http.expectNone(`${environment.apiUrl}/tenant-context/7`);
  });

});
