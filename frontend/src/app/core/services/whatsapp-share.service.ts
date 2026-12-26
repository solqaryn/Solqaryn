import { Injectable } from '@angular/core';

/** Estados que describen el handoff iniciado por el usuario; nunca delivery/read. */
export const WHATSAPP_HANDOFF_GENERATED = 'WHATSAPP_HANDOFF_GENERATED' as const;
export const WHATSAPP_CLIENT_OPEN_REQUESTED = 'WHATSAPP_CLIENT_OPEN_REQUESTED' as const;
export const WHATSAPP_AUDIT_FAILURE_MESSAGE = 'No fue posible registrar la auditoría del intento de apertura de WhatsApp.';
export type WhatsAppHandoffStatus =
  | typeof WHATSAPP_HANDOFF_GENERATED
  | typeof WHATSAPP_CLIENT_OPEN_REQUESTED;

export interface WhatsAppAuditPayload {
  canal: 'WhatsApp';
  destinatario: string;
  resultado: WhatsAppHandoffStatus;
}

interface WhatsAppAuditObservable {
  subscribe(handlers: { error: () => void }): unknown;
}

export interface FacturaWhatsAppHandoffDependencies {
  numero: string;
  mensaje: string;
  construirEnlace: (numero: string, mensaje: string) => string;
  abrir: (numero: string, mensaje: string) => boolean;
  registrarAuditoria: (payload: WhatsAppAuditPayload) => WhatsAppAuditObservable;
  onAuditError: () => void;
}

export interface FacturaWhatsAppHandoffResult {
  url: string;
  aperturaAceptada: boolean;
  payload: WhatsAppAuditPayload;
}

/** Structural international check. National values require a selected numbering rule. */
export function normalizarTelefonoWhatsApp(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (!/^\+[0-9 ()-]+$/.test(raw) || raw.length > 64) return '';
  const digits = raw.slice(1).replace(/[^0-9]/g, '');
  return /^[1-9][0-9]{1,14}$/.test(digits) ? `+${digits}` : '';
}

export function enmascararTelefonoWhatsApp(value: string): string {
  const digits = normalizarTelefonoWhatsApp(value);
  return !digits ? '' : digits.length<=5 ? '****' : `${'*'.repeat(digits.length-5)}${digits.slice(-4)}`;
}

export function construirEnlaceWhatsApp(numero: string, mensaje: string): string {
  const normalizado = normalizarTelefonoWhatsApp(numero);
  const texto = mensaje.trim();
  if (!normalizado || !texto || texto.length > 6000) return '';
  return `https://wa.me/${normalizado.slice(1)}?text=${encodeURIComponent(texto)}`;
}

/** Contract sent to the authenticated API; masking is deliberately backend-owned. */
export function crearPayloadAuditoriaWhatsApp(numero: string, resultado: WhatsAppHandoffStatus = WHATSAPP_CLIENT_OPEN_REQUESTED): WhatsAppAuditPayload {
  return { canal: 'WhatsApp', destinatario: normalizarTelefonoWhatsApp(numero), resultado };
}

/** Orchestrates the real invoice contract without coupling UI fallback to audit HTTP. */
export function ejecutarFacturaWhatsAppHandoff(deps: FacturaWhatsAppHandoffDependencies): FacturaWhatsAppHandoffResult | null {
  const payload = crearPayloadAuditoriaWhatsApp(deps.numero);
  const url = deps.construirEnlace(deps.numero, deps.mensaje);
  if (!payload.destinatario || !url) return null;

  const aperturaAceptada = deps.abrir(deps.numero, deps.mensaje);
  deps.registrarAuditoria(payload).subscribe({ error: deps.onAuditError });
  return { url, aperturaAceptada, payload };
}

@Injectable({ providedIn: 'root' })
export class WhatsAppShareService {
  normalizarTelefono(value: string | null | undefined): string {
    return normalizarTelefonoWhatsApp(value);
  }

  construirEnlace(numero: string, mensaje: string): string {
    return construirEnlaceWhatsApp(numero, mensaje);
  }

  /** Opens the official client/web URL and reports whether the browser accepted it. */
  abrir(numero: string, mensaje: string): boolean {
    const url = this.construirEnlace(numero, mensaje);
    if (!url) return false;
    return Boolean(window.open(url, '_blank', 'noopener,noreferrer'));
  }
}
