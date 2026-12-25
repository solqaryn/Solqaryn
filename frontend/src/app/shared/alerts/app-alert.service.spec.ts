import { of, EMPTY } from 'rxjs';
import { AppAlertData, AppAlertDialogComponent, AppAlertService } from './app-alert.service';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';

describe('Alerta institucional y rechazo seguro', () => {
  const base: AppAlertData={titulo:'Confirmación',mensaje:'Registro de prueba',detalle:'Efecto explícito'};
  const ref=()=>({id:'alerta-prueba',close:vi.fn()}) as unknown as MatDialogRef<AppAlertDialogComponent>;
  it('usa el icono de la acción y preserva las etiquetas accesibles',()=>{
    const editar=new AppAlertDialogComponent({...base,confirmarTexto:'Editar',cancelarTexto:'Volver'},ref());
    expect(editar.iconoConfirmar).toBe('edit');expect(editar.iconoCancelar).toBe('arrow_back');
    expect(editar.etiquetaConfirmar).toBe('Editar');expect(editar.etiquetaCancelar).toBe('Volver');
    const guardar=new AppAlertDialogComponent({...base,confirmarTexto:'Guardar cambios',cancelarTexto:'Continuar editando'},ref());
    expect(guardar.iconoConfirmar).toBe('save');expect(guardar.iconoCancelar).toBe('edit');
    const desactivar=new AppAlertDialogComponent({...base,confirmarTexto:'Desactivar'},ref());
    expect(desactivar.iconoConfirmar).toBe('block');expect(desactivar.iconoCancelar).toBe('close');
  });
  it('Escape rechaza sin activar la operación y no permite aceptar después',()=>{
    const r=ref();const c=new AppAlertDialogComponent(base,r);
    const e=new KeyboardEvent('keydown',{key:'Escape',cancelable:true});
    c.rechazarConEscape(e);c.confirmar();
    expect(e.defaultPrevented).toBe(true);expect(r.close).toHaveBeenCalledExactlyOnceWith(null);
  });
  it('aceptación única y validación de un motivo requerido',()=>{
    const r=ref();const c=new AppAlertDialogComponent({...base,entrada:{etiqueta:'Motivo',requerida:true}},r);
    c.valor=' ';c.confirmar();expect(r.close).not.toHaveBeenCalled();
    c.valor=' motivo ';c.confirmar();c.confirmar();c.cancelar();
    expect(r.close).toHaveBeenCalledExactlyOnceWith('motivo');
  });
  it('sólo aceptación explícita y diálogo accesible, con descripción única y foco seguro',async()=>{
    const open=vi.fn((_c:unknown,_cfg:unknown)=>({afterClosed:()=>of(true)}));
    const s=new AppAlertService({open} as unknown as MatDialog,document);expect(await s.confirmar(base)).toBe(true);
    const cfg=open.mock.calls[0][1] as {id:string;ariaDescribedBy:string;autoFocus:string;disableClose:boolean;restoreFocus:boolean};
    expect(cfg.ariaDescribedBy).toBe(cfg.id+'-mensaje '+cfg.id+'-detalle');
    expect(cfg.autoFocus).toBe('.app-alert__cancel');expect(cfg.disableClose).toBe(true);expect(cfg.restoreFocus).toBe(true);
    await s.confirmar(base);expect((open.mock.calls[1][1] as {id:string}).id).not.toBe(cfg.id);
  });
  it('cierre sin emisión o sin valor no equivale a consentimiento',async()=>{
    const open=vi.fn().mockReturnValueOnce({afterClosed:()=>EMPTY}).mockReturnValueOnce({afterClosed:()=>of(' ')});
    const s=new AppAlertService({open} as unknown as MatDialog,document);
    expect(await s.confirmar(base)).toBe(false);expect(await s.solicitarTexto({...base,entrada:{etiqueta:'Motivo'}})).toBeNull();
  });
  it('restaura foco al reactivarse el control después del rechazo',async()=>{
    const boton=document.createElement('button');document.body.appendChild(boton);boton.focus();
    const open=vi.fn(()=>{boton.disabled=true;return{afterClosed:()=>of(null)}});
    const s=new AppAlertService({open} as unknown as MatDialog,document);
    expect(await s.confirmar(base)).toBe(false);
    boton.disabled=false;
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    expect(document.activeElement).toBe(boton);boton.remove();
  });
  it('no roba foco después de nueva interacción del usuario',async()=>{
    const origen=document.createElement('button'),otro=document.createElement('button');document.body.append(origen,otro);origen.focus();
    const open=vi.fn(()=>{origen.disabled=true;return{afterClosed:()=>of(null)}});
    const s=new AppAlertService({open} as unknown as MatDialog,document);
    await s.confirmar(base);origen.disabled=false;
    otro.dispatchEvent(new Event('pointerdown',{bubbles:true}));otro.focus();
    await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    expect(document.activeElement).toBe(otro);origen.remove();otro.remove();
  });
});
