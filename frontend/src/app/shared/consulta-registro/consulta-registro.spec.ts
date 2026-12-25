import { Component, TemplateRef, ViewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { ConsultaRegistroDialog, ConsultaRegistroDirective, mostrarValorConsulta, estadoBinarioConsulta } from './consulta-registro';

@Component({
  standalone: true,
  imports: [ConsultaRegistroDirective],
  template: '<ng-template #galeria>Galería de prueba</ng-template><button type="button" [appConsultaRegistro]="registro">Ver</button>'
})
class ConsultaHost {
  @ViewChild('galeria', { static: true }) galeria!: TemplateRef<unknown>;
  registro: import('./consulta-registro').ConsultaRegistro = { titulo: 'Registro de prueba', campos: { Nombre: 'Ana', Activo: true, Cantidad: 0 } };
}

describe('Consulta de registros', () => {
  it('representa valores ausentes, booleanos, cero y listas sin perder información', () => {
    expect(mostrarValorConsulta(null)).toBe('—');
    expect(mostrarValorConsulta(false)).toBe('No');
    expect(mostrarValorConsulta(true)).toBe('Sí');
    expect(mostrarValorConsulta(0)).toBe('0');
    expect(mostrarValorConsulta(['A', 'B'])).toBe('A, B');
  });

  it('distingue activación binaria de estados comerciales y otros booleanos', () => {
    expect(estadoBinarioConsulta(['Estado',true])).toBe(true);
    expect(estadoBinarioConsulta(['Activa',false])).toBe(false);
    expect(estadoBinarioConsulta(['Estado','Aprobado'])).toBeNull();
    expect(estadoBinarioConsulta(['Estado','Activa'])).toBeNull();
    expect(estadoBinarioConsulta(['Vigente',true])).toBeNull();
    expect(estadoBinarioConsulta(['Predeterminado',false])).toBeNull();
  });

  it('abre únicamente con empresa verificada y transmite una copia de los campos declarados', () => {
    let autorizado = false;
    const open = vi.fn();
    TestBed.configureTestingModule({
      imports: [ConsultaHost],
      providers: [
        { provide: TenantContextService, useValue: { tieneContextoVerificado: () => autorizado } },
        { provide: MatDialog, useValue: { open } }
      ]
    });
    const fixture = TestBed.createComponent(ConsultaHost);
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();
    expect(open).not.toHaveBeenCalled();
    autorizado = true;
    button.click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(open).toHaveBeenCalledWith(ConsultaRegistroDialog, expect.objectContaining({
      data: fixture.componentInstance.registro, restoreFocus: true, closeOnNavigation: true, disableClose: true, width: '640px'
    }));
    expect(open.mock.calls[0][1].data.campos).not.toBe(fixture.componentInstance.registro.campos);
    fixture.componentInstance.registro = { ...fixture.componentInstance.registro, galeriaPrivada: fixture.componentInstance.galeria };
    fixture.detectChanges();
    button.click();
    expect(open).toHaveBeenCalledTimes(2);
    expect(open).toHaveBeenLastCalledWith(ConsultaRegistroDialog, expect.objectContaining({
      width: '960px', data: expect.objectContaining({ galeriaPrivada: fixture.componentInstance.galeria })
    }));
  });
});
