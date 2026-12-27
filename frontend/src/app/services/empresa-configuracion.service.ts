import type {LocalizacionEntrada,LocalizacionResumen} from "../shared/localizacion/localizacion.model";
import type { DireccionGeograficaEntrada } from "../shared/direcciones/direccion-selector.component";
import { MonedaBaseEntrada, MonedaBaseResumen } from '../shared/monedas/moneda-selector.component';
import { DocumentoEntrada, DocumentoIdentidadResumen } from '../shared/documentos/documento-reglas';
import { TelefonoEntrada } from '../shared/telefonia/telefono-reglas';
import { TemaVisual } from '../core/models/tema-visual.model';
import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { ApiResponse } from '../core/models/api-response.model';
import { ActualizarEmpresaConfiguracionValue, EmpresaConfiguracion } from '../core/models/empresa-configuracion.model';

export interface CapacidadesConfiguracionPlataforma {
  ver: boolean;
  editar: boolean;
  crear: boolean;
  activar: boolean;
  desactivar: boolean;
  eliminar?: boolean;
}

export interface IdentidadShellEmpresa {
  monedaBase?:MonedaBaseResumen|null;
  empresaId: number;
  nombre: string;
  logoUrl?: string | null;
  moneda?: string | null;
  zonaHoraria?: string | null;
  localizacion?:LocalizacionResumen|null;
  localizacionEntrada?:LocalizacionEntrada|null;
  locale?:string|null;
  facebook?: string | null;
  instagram?: string | null;
  whatsApp?: string | null;
  tikTok?: string | null;
}

export interface WhatsAppPublico {
  numeroTelefonoE164: string | null;
  disponible: boolean;
}

export interface PlantillaCorreoEmpresa {
  tipoPlantilla: string;
  asunto: string;
  cuerpo: string;
  activa: boolean;
}

export interface IdentidadVisualEmpresa {
  piePaginaActivo?: boolean | null;
  piePaginaTexto?: string | null;
  mostrarCopyright?: boolean | null;
  copyright?: string | null;
  usarAnioAutomaticoCopyright?: boolean | null;
  sitioWeb?: string | null;
  facebook?: string | null;
  instagram?: string | null;
  whatsApp?: string | null;
  tikTok?: string | null;
  tema?: Partial<TemaVisual> | null;
}

export interface ConfigEmpresaTenant {
  monedaBase?:MonedaBaseResumen|null;
  documentoRegistrado?:boolean; documentoResumen?:DocumentoIdentidadResumen;
  telefonoE164?:string|null; telefonoReglaId?:number|null; telefonoPublico?:boolean; whatsAppE164?:string|null; whatsAppReglaId?:number|null;
  identidadVisual?: IdentidadVisualEmpresa | null;
  empresaId: number;
  nombre: string;
  razonSocial?: string | null;
  correoContacto?: string | null;
  rtn?: string | null;
  direccion?: string | null;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  logoUrl?: string | null;
  moneda: string;
  zonaHoraria: string;
  localizacion?:LocalizacionResumen|null;
  localizacionEntrada?:LocalizacionEntrada|null;
  locale?:string|null;
  impuestosJson: string;
  emisionJson: string;
  correoRemitente?: string | null;
  correoNombreRemitente?: string | null;
  correoConfigurado: boolean;
  version: number;
  plantillasCorreo: PlantillaCorreoEmpresa[];
}

export interface ActualizarConfigEmpresaTenant {
  monedaBaseEntrada?:MonedaBaseEntrada;
  documentoEntrada?:DocumentoEntrada;
  telefonoEntrada?:TelefonoEntrada; telefonoPublico?:boolean; whatsAppEntrada?:TelefonoEntrada;
  seccion?: string;
  identidadVisual?: IdentidadVisualEmpresa;
  nombre: string;
  razonSocial?: string | null;
  correoContacto?: string | null;
  rtn?: string | null;
  direccion?: string | null;
  direccionGeografica?:DireccionGeograficaEntrada|null;
  direccionEntrada?:DireccionGeograficaEntrada|null;
  moneda: string;
  zonaHoraria: string;
  localizacion?:LocalizacionResumen|null;
  localizacionEntrada?:LocalizacionEntrada|null;
  locale?:string|null;
  impuestosJson: string;
  emisionJson: string;
  correoRemitente?: string | null;
  correoNombreRemitente?: string | null;
  version: number;
}

export interface ActualizarPlantillaCorreoEmpresa {
  asunto: string;
  cuerpo: string;
  activa: boolean;
  version: number;
}

@Injectable({ providedIn: 'root' })
export class EmpresaConfiguracionService {
  private readonly apiUrl = `${environment.apiUrl}/empresa-configuracion`;

  constructor(private http: HttpClient) {}

  get(): Observable<ApiResponse<EmpresaConfiguracion>> {
    return this.http.get<ApiResponse<EmpresaConfiguracion>>(this.apiUrl);
  }

  capacidadesPlataforma(): Observable<ApiResponse<CapacidadesConfiguracionPlataforma>> {
    return this.http.get<ApiResponse<CapacidadesConfiguracionPlataforma>>(`${this.apiUrl}/plataforma/capacidades`);
  }

  getPublica(): Observable<ApiResponse<EmpresaConfiguracion>> {
    return this.http.get<ApiResponse<EmpresaConfiguracion>>(`${this.apiUrl}/publica`);
  }

  getIdentidadTenant(empresaId: number): Observable<ApiResponse<IdentidadShellEmpresa>> {
    return this.http.get<ApiResponse<IdentidadShellEmpresa>>(`${environment.apiUrl}/tenant-context/${empresaId}/identidad`);
  }

  getWhatsAppPublico(): Observable<WhatsAppPublico> {
    return this.http.get<WhatsAppPublico>(`${environment.apiUrl}/whatsapp/publico`);
  }

  update(valor: ActualizarEmpresaConfiguracionValue): Observable<ApiResponse<EmpresaConfiguracion>> {
    return this.http.put<ApiResponse<EmpresaConfiguracion>>(this.apiUrl, valor);
  }

  updateLogo(file: File): Observable<ApiResponse<EmpresaConfiguracion>> {
    const formData = new FormData();
    formData.append('logo', file);
    return this.http.post<ApiResponse<EmpresaConfiguracion>>(`${this.apiUrl}/logo`, formData);
  }

  restaurarLogo(): Observable<ApiResponse<EmpresaConfiguracion>> {
    return this.http.delete<ApiResponse<EmpresaConfiguracion>>(`${this.apiUrl}/logo`);
  }

  getTenant(empresaId: number): Observable<ApiResponse<ConfigEmpresaTenant>> {
    return this.http.get<ApiResponse<ConfigEmpresaTenant>>(`${this.apiUrl}/tenant/${empresaId}`);
  }

  updateTenant(empresaId: number, valor: ActualizarConfigEmpresaTenant): Observable<ApiResponse<ConfigEmpresaTenant>> {
    return this.http.put<ApiResponse<ConfigEmpresaTenant>>(`${this.apiUrl}/tenant/${empresaId}`, valor);
  }

  updateTenantLogo(empresaId: number, file: File): Observable<ApiResponse<ConfigEmpresaTenant>> {
    const formData = new FormData();
    formData.append('logo', file);
    return this.http.post<ApiResponse<ConfigEmpresaTenant>>(`${this.apiUrl}/tenant/${empresaId}/logo`, formData);
  }

  restaurarTenantLogo(empresaId: number): Observable<ApiResponse<ConfigEmpresaTenant>> {
    return this.http.delete<ApiResponse<ConfigEmpresaTenant>>(`${this.apiUrl}/tenant/${empresaId}/logo`);
  }

  upsertTenantPlantilla(
    empresaId: number,
    tipoPlantilla: string,
    valor: ActualizarPlantillaCorreoEmpresa
  ): Observable<ApiResponse<ConfigEmpresaTenant>> {
    const tipo = encodeURIComponent(tipoPlantilla.trim());
    return this.http.put<ApiResponse<ConfigEmpresaTenant>>(
      `${this.apiUrl}/tenant/${empresaId}/plantillas/${tipo}`,
      valor
    );
  }

  desactivarTenantPlantilla(
    empresaId: number,
    tipoPlantilla: string,
    version: number
  ): Observable<ApiResponse<ConfigEmpresaTenant>> {
    const tipo = encodeURIComponent(tipoPlantilla.trim());
    return this.http.delete<ApiResponse<ConfigEmpresaTenant>>(
      `${this.apiUrl}/tenant/${empresaId}/plantillas/${tipo}?version=${encodeURIComponent(String(version))}`
    );
  }
}
