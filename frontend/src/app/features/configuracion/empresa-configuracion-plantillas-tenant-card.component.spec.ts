import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Subject } from 'rxjs';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService, type TenantContextoVerificado } from '../../core/auth/tenant-context.service';
import { EmpresaConfiguracionService, type ConfigEmpresaTenant } from '../../services/empresa-configuracion.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { EmpresaConfiguracionPlantillasTenantCardComponent } from './empresa-configuracion-plantillas-tenant-card.component';

describe('C01-03: plantillas del contexto verificado', () => {
  let fixture: ComponentFixture<EmpresaConfiguracionPlantillasTenantCardComponent>;
  const contexto = signal<TenantContextoVerificado | null>(null);
  const ver = signal(true);
  const editar = signal(true);
  const loads: { empresaId: number; reply: Subject<ApiResponse<ConfigEmpresaTenant>> }[] = [];
  const writes: { empresaId: number; version: number; reply: Subject<ApiResponse<ConfigEmpresaTenant>> }[] = [];

  function identity(empresaId: number): TenantContextoVerificado {
    return { empresaId, usuarioId: 1, rolId: 1, rolNombre: 'Operador', esAdministrador: false };
  }
  function response(empresaId: number, version: number): ApiResponse<ConfigEmpresaTenant> {
    return {
      success: true, message: '', errors: [],
      data: {
        empresaId, version, nombre: 'Empresa de prueba', moneda: 'HNL', zonaHoraria: 'UTC',
        impuestosJson: '{}', emisionJson: '{}', correoConfigurado: true,
        plantillasCorreo: [{ tipoPlantilla: 'FACTURA', asunto: 'Asunto ' + empresaId, cuerpo: 'Cuerpo ' + empresaId, activa: true }]
      }
    };
  }
  function send(req: Subject<ApiResponse<ConfigEmpresaTenant>>, res: ApiResponse<ConfigEmpresaTenant>): void {
    req.next(res);
    req.complete();
  }
  async function stable(): Promise<void> {
    await fixture.whenStable();
  }

  beforeEach(async () => {
    contexto.set(identity(11));
    ver.set(true);
    editar.set(true);
    loads.length = 0;
    writes.length = 0;
    await TestBed.configureTestingModule({
      imports: [EmpresaConfiguracionPlantillasTenantCardComponent],
      providers: [
        { provide: TenantContextService, useValue: {
          empresaIdVerificada: computed(() => contexto()?.empresaId ?? null),
          contextoParaPermisos: () => contexto()
        } },
        { provide: PermisosRuntimeService, useValue: {
          puede: (_: string, action: string) => action === 'Ver' ? ver() : editar()
        } },
        { provide: MatSnackBar, useValue: { open: () => undefined } },
        { provide: EmpresaConfiguracionService, useValue: {
          getTenant: (empresaId: number) => {
            const reply = new Subject<ApiResponse<ConfigEmpresaTenant>>();
            loads.push({ empresaId, reply }); return reply;
          },
          upsertTenantPlantilla: (empresaId: number, _tipo: string, value: { version: number }) => {
            const reply = new Subject<ApiResponse<ConfigEmpresaTenant>>();
            writes.push({ empresaId, version: value.version, reply }); return reply;
          }
        } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(EmpresaConfiguracionPlantillasTenantCardComponent);
    // La aplicación conserva Zone.js; la detección automática inicia ngOnInit
    // y permite estabilizar la vista antes de consumir el primer GET simulado.
    fixture.autoDetectChanges();
    await stable();
    expect(loads.map(request => request.empresaId)).toEqual([11]);
  });

  it('oculta lista y editor anteriores si el nuevo tenant falla o no coincide', async () => {
    const component = fixture.componentInstance;
    send(loads[0].reply, response(11, 3));
    await stable();
    component.editar(component.plantillas()[0]);
    await stable();
    expect(fixture.nativeElement.textContent).toContain('Asunto 11');
    contexto.set(identity(12));
    expect(component.datosVigentes()).toBe(false);
    component.guardar();
    await stable();
    expect(loads[1].empresaId).toBe(12);
    expect(component.form.getRawValue().cuerpo).toBe('');
    loads[1].reply.error({ status: 403 });
    await stable();
    expect(fixture.nativeElement.textContent).not.toContain('Asunto 11');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    component.cargar();
    send(loads[2].reply, response(11, 3));
    await stable();
    expect(component.plantillas()).toEqual([]);
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    expect(writes).toHaveLength(0);
  });

  it('distingue A/B/A y descarta una respuesta de escritura de la primera sesión', async () => {
    const component = fixture.componentInstance;
    send(loads[0].reply, response(11, 3));
    await stable();
    component.editar(component.plantillas()[0]);
    component.guardar();
    expect(writes[0].version).toBe(3);
    contexto.set(identity(12));
    await stable();
    send(loads[1].reply, response(12, 7));
    await stable();
    expect(component.plantillas()[0].asunto).toBe('Asunto 12');
    contexto.set(identity(11));
    await stable();
    send(loads[2].reply, response(11, 8));
    await stable();
    const late = response(11, 4);
    late.data.plantillasCorreo[0].asunto = 'Respuesta anterior';
    send(writes[0].reply, late);
    await stable();
    expect(component.plantillas()[0].asunto).toBe('Asunto 11');
    component.editar(component.plantillas()[0]);
    component.guardar();
    expect(writes[1].empresaId).toBe(11);
    expect(writes[1].version).toBe(8);
  });

  it('revoca la edición viva y no acepta una respuesta de carga anterior', async () => {
    const component = fixture.componentInstance;
    contexto.set(identity(12));
    await stable();
    send(loads[1].reply, response(12, 5));
    send(loads[0].reply, response(11, 3));
    await stable();
    expect(component.plantillas()[0].asunto).toBe('Asunto 12');
    component.editar(component.plantillas()[0]);
    editar.set(false);
    component.guardar();
    await stable();
    expect(component.form.disabled).toBe(true);
    expect(writes).toHaveLength(0);
    ver.set(false);
    await stable();
    expect(fixture.nativeElement.textContent).not.toContain('Asunto 12');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
  });
});
