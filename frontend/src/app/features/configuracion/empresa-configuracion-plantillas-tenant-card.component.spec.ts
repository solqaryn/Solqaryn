import { TestBed } from '@angular/core/testing';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { FormBuilder } from '@angular/forms';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY } from 'rxjs';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { EmpresaConfiguracionService } from '../../services/empresa-configuracion.service';
import { EmpresaConfiguracionPlantillasTenantCardComponent } from './empresa-configuracion-plantillas-tenant-card.component';

describe('QA-UI-04: plantillas de la empresa', () => {
  it('126: muestra el aviso si la consulta termina sin emitir configuración', () => {
    const contexto={empresaId:1};
    const getTenant=vi.fn(() => EMPTY);
    TestBed.configureTestingModule({providers:[
      FormBuilder,
      {provide:TenantContextService,useValue:{contextoVerificado:()=>contexto}},
      {provide:PermisosRuntimeService,useValue:{puede:()=>true}},
      {provide:EmpresaConfiguracionService,useValue:{getTenant}},
      {provide:MatSnackBar,useValue:{open:vi.fn()}},
      {provide:AppAlertService,useValue:{confirmar:vi.fn()}}
    ]});
    const c=TestBed.runInInjectionContext(()=>new EmpresaConfiguracionPlantillasTenantCardComponent());
    c.cargar();
    expect(getTenant).toHaveBeenCalledExactlyOnceWith(1);
    expect(c.loading()).toBe(false);
    expect(c.error()).toBe('No se pudieron cargar las plantillas de la empresa.');
  });
});
