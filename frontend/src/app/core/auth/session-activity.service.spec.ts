import { NgZone } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Subject } from 'rxjs';
import { AuthService } from './auth.service';
import { PermisosRuntimeService } from './permisos-runtime.service';
import { SessionActivityService } from './session-activity.service';

describe('QA session activity: renewal lifecycle', () => {
  const auth = { getToken: vi.fn(), isTokenExpired: vi.fn(), generacionSesion: vi.fn(), renovarSesion: vi.fn(), logout: vi.fn() };
  const permissions = { limpiar: vi.fn() };
  const events = new Subject();
  const router = { events, navigate: vi.fn() };
  const zone = { run: <T>(fn: () => T) => fn(), runOutsideAngular: <T>(fn: () => T) => fn() };
  let activity: SessionActivityService;
  beforeEach(() => {
    vi.useFakeTimers(); vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear();
    auth.getToken.mockReturnValue('current'); auth.isTokenExpired.mockReturnValue(false); auth.generacionSesion.mockReturnValue(1);
    router.navigate.mockResolvedValue(true);
    activity = new SessionActivityService(auth as unknown as AuthService, permissions as unknown as PermisosRuntimeService,
      router as unknown as Router, zone as unknown as NgZone);
    activity.iniciar();
    localStorage.setItem('solqaryn_last_renew', String(Date.now() - 360000));
  });
  afterEach(() => { activity.detener(); vi.useRealTimers(); localStorage.clear(); sessionStorage.clear(); });

  it('stopping unsubscribes renewal and permits a new session to renew', () => {
    const old = new Subject(); const next = new Subject();
    auth.renovarSesion.mockReturnValueOnce(old).mockReturnValueOnce(next);
    vi.advanceTimersByTime(15000); expect(old.observed).toBe(true);
    activity.detener(); expect(old.observed).toBe(false);
    activity.iniciar(); vi.advanceTimersByTime(15000);
    expect(next.observed).toBe(true); expect(auth.renovarSesion).toHaveBeenCalledTimes(2);
  });

  it('an empty obsolete completion cannot leave renewal permanently blocked', () => {
    auth.renovarSesion.mockReturnValue(EMPTY);
    vi.advanceTimersByTime(30000);
    expect(auth.renovarSesion).toHaveBeenCalledTimes(2);
  });

  it('a rejected renewal does not record a successful renewal time', () => {
    const response = new Subject(); auth.renovarSesion.mockReturnValue(response);
    const previous = localStorage.getItem('solqaryn_last_renew');
    vi.advanceTimersByTime(15000); response.next({ success: false }); response.complete();
    expect(localStorage.getItem('solqaryn_last_renew')).toBe(previous);
  });

  it('a 401 from an old token cannot close the current session', () => {
    const response = new Subject(); auth.renovarSesion.mockReturnValue(response);
    vi.advanceTimersByTime(15000); auth.getToken.mockReturnValue('new'); response.error({ status: 401 });
    expect(auth.logout).not.toHaveBeenCalled(); expect(router.navigate).not.toHaveBeenCalled();
  });

  it('current renewal rejection still revokes permissions and closes the session', async () => {
    const response = new Subject(); auth.renovarSesion.mockReturnValue(response);
    vi.advanceTimersByTime(15000); response.error({ status: 401 }); await Promise.resolve();
    expect(auth.logout).toHaveBeenCalledTimes(1); expect(permissions.limpiar).toHaveBeenCalledTimes(1);
    expect(router.navigate).toHaveBeenCalledWith(['/login']);
  });
});
