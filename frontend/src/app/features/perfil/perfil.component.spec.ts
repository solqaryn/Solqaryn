import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';
import { EMPTY, Subject, of, throwError } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PerfilComponent } from './perfil.component';
import { PerfilService } from '../../services/perfil.service';
import { AuthService } from '../../core/auth/auth.service';
import { Perfil } from '../../core/models/perfil.model';
import { ApiResponse } from '../../core/models/api-response.model';

const ok = <T>(data: T): ApiResponse<T> => ({success: true, data, message: '', errors: []});
const current: Perfil = {id: 25, nombreUsuario: 'cuenta.qa', nombreCompleto: 'Cuenta QA',
  rol: 'Operador', fechaCreacion: '2026-12-01T00:00:00Z'};
const tokenFor = (id: number) => 'fixture.' + btoa(JSON.stringify({id: String(id)})).replace(/=+$/, '') + '.fixture';

describe('Perfil: identidad, lectura independiente y recuperacion', () => {
  let c: PerfilComponent;
  const generation = signal(0), authenticated = signal(true), token = signal(tokenFor(25));
  const auth = {generacionSesion: generation, isAuthenticated: authenticated, getToken: token,
    nombreCompleto: () => 'Cuenta QA', actualizarIdentidad: vi.fn()};
  const api = {get: vi.fn(), update: vi.fn(), actualizarFoto: vi.fn(), eliminarFoto: vi.fn(), cambiarPassword: vi.fn()};
  const snack = {open: vi.fn()};
  const alerts = {confirmar: vi.fn()};
  beforeEach(() => {
    vi.resetAllMocks();
    generation.set(0); authenticated.set(true); token.set(tokenFor(25));
    api.get.mockReturnValue(of(ok(current)));
    alerts.confirmar.mockResolvedValue(true);
    TestBed.configureTestingModule({providers: [
      {provide: PerfilService, useValue: api}, {provide: AuthService, useValue: auth},
      {provide: MatSnackBar, useValue: snack}, {provide: AppAlertService, useValue: alerts}
    ]});
    c = TestBed.runInInjectionContext(() => new PerfilComponent(api as unknown as PerfilService,
      auth as unknown as AuthService, snack as unknown as MatSnackBar));
    c.ngOnInit();
  });

  it('rechaza la primera respuesta de otra identidad y no modifica la cabecera', async () => {
    auth.actualizarIdentidad.mockClear();
    api.get.mockReturnValue(of(ok({...current, id: 26})));
    c.cargarPerfil();
    expect(c.perfil()).toBeNull();
    expect(c.loading()).toBe(false);
    expect(auth.actualizarIdentidad).not.toHaveBeenCalled();
    await c.guardarPerfil();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('exige un acuse coherente y una lectura independiente antes del exito', async () => {
    const saved = {...current, nombreCompleto: 'Cuenta renovada'};
    c.formPerfil.patchValue({nombreCompleto: 'Cuenta   renovada'});
    api.update.mockReturnValue(of(ok(saved)));
    api.get.mockReturnValue(of(ok(saved)));
    await c.guardarPerfil();
    expect(api.update).toHaveBeenCalledWith({nombreUsuario: current.nombreUsuario, nombreCompleto: 'Cuenta renovada'});
    expect(c.perfil()).toEqual(saved);
    expect(c.successMessage()).toBeTruthy();
    expect(snack.open).toHaveBeenCalledTimes(1);
    expect(c.saving()).toBe(false);
  });

  it('no acepta un acuse ajeno ni un readback desactualizado y exige recarga', async () => {
    const saved = {...current, nombreCompleto: 'Cuenta renovada'};
    c.formPerfil.patchValue({nombreCompleto: saved.nombreCompleto});
    api.update.mockReturnValue(of(ok(saved)));
    await c.guardarPerfil();
    expect(c.perfil()).toBeNull();
    expect(c.successMessage()).toBeNull();
    expect(snack.open).not.toHaveBeenCalled();
    await c.guardarPerfil();
    expect(api.update).toHaveBeenCalledTimes(1);
    api.get.mockReturnValue(of(ok(saved)));
    c.cargarPerfil();
    expect(c.perfil()).toEqual(saved);
    c.formPerfil.patchValue({nombreCompleto: 'Nombre siguiente'});
    api.update.mockReturnValue(of(ok({...saved, id: 26, nombreCompleto: 'Nombre siguiente'})));
    await c.guardarPerfil();
    expect(c.perfil()).toBeNull();
    expect(snack.open).not.toHaveBeenCalled();
  });

  it('no muestra éxito ni queda bloqueado cuando el observable termina sin respuesta', async () => {
    api.get.mockReturnValue(EMPTY);
    c.cargarPerfil();
    expect(c.loading()).toBe(false);
    expect(c.errorMessage()).toBeTruthy();
    expect(c.perfil()).toBeNull();
    api.get.mockReturnValue(of(ok(current)));
    c.cargarPerfil();
    api.update.mockReturnValue(EMPTY);
    await c.guardarPerfil();
    expect(c.saving()).toBe(false);
    expect(c.perfil()).toBeNull();
    expect(c.successMessage()).toBeNull();
  });

  it('revoca la visibilidad al cambiar de sesion y descarta una respuesta tardia', async () => {
    const pending = new Subject<ApiResponse<Perfil>>();
    api.update.mockReturnValue(pending);
    c.formPerfil.patchValue({nombreCompleto: 'Cuenta antigua'});
    const escritura = c.guardarPerfil();
    await Promise.resolve();
    generation.set(1);
    token.set(tokenFor(26));
    expect(c.perfil()).toBeNull();
    expect(c.fotoVisible()).toBeNull();
    auth.actualizarIdentidad.mockClear();
    pending.next(ok({...current, nombreCompleto: 'Cuenta antigua'})); pending.complete(); await escritura;
    expect(auth.actualizarIdentidad).not.toHaveBeenCalled();
    expect(snack.open).not.toHaveBeenCalled();
  });

  it('descarta una foto vacia y una extension incompatible antes de subir', async () => {
    const input = {files: [new File([], 'foto.png', {type: 'image/png'})], value: 'foto.png'};
    c.seleccionarFoto({target: input} as unknown as Event);
    expect(c.fotoSeleccionada()).toBeNull();
    expect(input.value).toBe('');
    expect(c.errorFoto()).toBeTruthy();
    input.files = [new File(['dato'], 'foto.txt', {type: 'image/png'})];
    c.seleccionarFoto({target: input} as unknown as Event);
    await c.subirFoto();
    expect(api.actualizarFoto).not.toHaveBeenCalled();
  });

  it('valida la fotografia devuelta y conserva la ausencia de exito si no se persistio', async () => {
    const foto = new File(['imagen fixture'], 'foto.png', {type: 'image/png'});
    c.fotoSeleccionada.set(foto);
    api.actualizarFoto.mockReturnValue(of(ok({...current, fotoPerfilUrl: 'https://example.invalid/photo.png'})));
    await c.subirFoto();
    expect(c.perfil()).toBeNull();
    expect(c.fotoSeleccionada()).toBeNull();
    expect(snack.open).not.toHaveBeenCalled();
    expect(c.subiendoFoto()).toBe(false);
  });

  it('confirma subida y retiro de fotografia con una lectura independiente', async () => {
    const foto = new File(['fixture'], 'foto.png', {type: 'image/png'});
    const saved = {...current, fotoPerfilUrl: 'https://example.invalid/photo.png'};
    c.fotoSeleccionada.set(foto);
    api.actualizarFoto.mockReturnValue(of(ok(saved)));
    api.get.mockReturnValue(of(ok(saved)));
    await c.subirFoto();
    expect(api.actualizarFoto).toHaveBeenCalledWith(foto);
    expect(c.perfil()).toEqual(saved);
    expect(c.fotoVisible()).toBe(saved.fotoPerfilUrl);
    expect(c.subiendoFoto()).toBe(false);
    expect(snack.open).toHaveBeenCalledWith('Fotografía actualizada.', 'Cerrar', {duration: 4000});
    api.eliminarFoto.mockReturnValue(of(ok(current)));
    api.get.mockReturnValue(of(ok(current)));
    await c.eliminarFoto();
    expect(api.eliminarFoto).toHaveBeenCalledTimes(1);
    expect(c.perfil()).toEqual(current);
    expect(c.fotoVisible()).toBeNull();
    expect(c.eliminandoFoto()).toBe(false);
    expect(snack.open).toHaveBeenCalledWith('Fotografía eliminada.', 'Cerrar', {duration: 4000});
  });

  it('no repite una eliminacion que no pudo confirmarse mediante lectura', async () => {
    const photo = {...current, fotoPerfilUrl: 'https://example.invalid/photo.png'};
    api.get.mockReturnValue(of(ok(photo)));
    c.cargarPerfil();
    api.eliminarFoto.mockReturnValue(of(ok(current)));
    await c.eliminarFoto();
    expect(c.perfil()).toBeNull();
    await c.eliminarFoto();
    expect(api.eliminarFoto).toHaveBeenCalledTimes(1);
    expect(snack.open).not.toHaveBeenCalled();
  });

  it('elimina secretos del formulario incluso cuando falla el cambio de contraseña', async () => {
    c.formPassword.patchValue({passwordActual: 'Fixture#1234', passwordNueva: 'Fixture#5678', passwordConfirmacion: 'Fixture#5678'});
    api.cambiarPassword.mockReturnValue(throwError(() => ({status: 503})));
    await c.cambiarPassword();
    expect(c.cambiandoPassword()).toBe(false);
    expect(c.formPassword.getRawValue()).toEqual({passwordActual: null, passwordNueva: null, passwordConfirmacion: null});
    expect(c.successPassword()).toBeNull();
    expect(c.errorPassword()).toBeTruthy();
  });
  it('rechaza cambios de perfil, fotografía y contraseña sin ninguna escritura', async () => {
    alerts.confirmar.mockResolvedValue(false);
    c.formPerfil.patchValue({nombreCompleto: 'Borrador'});
    const foto = new File(['fixture'], 'foto.png', {type: 'image/png'});
    c.fotoSeleccionada.set(foto);
    c.formPassword.patchValue({passwordActual: 'Fixture#1234', passwordNueva: 'Fixture#5678', passwordConfirmacion: 'Fixture#5678'});
    await c.guardarPerfil(); await c.subirFoto(); await c.cancelarFoto(); await c.cambiarPassword();
    expect(alerts.confirmar).toHaveBeenCalledTimes(4);
    expect(api.update).not.toHaveBeenCalled();
    expect(api.actualizarFoto).not.toHaveBeenCalled();
    expect(api.cambiarPassword).not.toHaveBeenCalled();
    expect(c.fotoSeleccionada()).toBe(foto);
    expect(c.formPerfil.controls.nombreCompleto.value).toBe('Borrador');
    expect(JSON.stringify(alerts.confirmar.mock.calls)).not.toContain('Fixture#');
  });

  it('no envía la escritura si se pierde la sesión durante el diálogo', async () => {
    let aceptar!: (value: boolean) => void;
    alerts.confirmar.mockReturnValueOnce(new Promise<boolean>(resolve => aceptar = resolve));
    const operacion = c.guardarPerfil();
    expect(api.update).not.toHaveBeenCalled();
    generation.set(1); token.set(tokenFor(26));
    aceptar(true); await operacion;
    expect(api.update).not.toHaveBeenCalled();
    expect(c.perfil()).toBeNull();
  });

});
