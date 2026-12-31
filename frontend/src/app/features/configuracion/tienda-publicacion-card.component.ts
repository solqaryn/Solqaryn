import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { defaultIfEmpty, take } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AppAlertService } from '../../shared/alerts/app-alert.service';
import { PermisosRuntimeService } from '../../core/auth/permisos-runtime.service';
import { TenantContextService } from '../../core/auth/tenant-context.service';
import { ApiResponse } from '../../core/models/api-response.model';
import { PublicacionEmpresaVista } from '../../services/empresa.service';

@Component({
  selector:'app-tienda-publicacion-card',
  imports:[MatIconModule,MatButtonModule,MatTooltipModule],
  changeDetection:ChangeDetectionStrategy.OnPush,
  template:`
    @if(tenant.contextoVerificado() && puedeVer()) {
      <section class="card publicacion-card" aria-labelledby="registro-tienda-titulo" [attr.aria-busy]="ocupado()">
        <header><div><h2 id="registro-tienda-titulo">Modalidades de publicación contratadas</h2>
          <p>Consulta las rutas autorizadas por SOLQARYN. La empresa no puede modificar las modalidades ni la dirección principal.</p></div>
          <button mat-icon-button type="button" (click)="recargar()" [disabled]="ocupado()" aria-label="Recargar publicación" title="Recargar publicación" matTooltip="Recargar publicación"><mat-icon aria-hidden="true">refresh</mat-icon></button></header>
        @if(ocupado()){<p role="status">Cargando publicación…</p>}
        @if(registro();as r){
          @if(!r.slugAutorizado && !r.subdominioAutorizado && !r.dominioPropioAutorizado){
            <p class="hint">No hay modalidades de publicación autorizadas.</p>
          }@else{
            <div class="modalidades">
              @if(r.slugAutorizado){<article><h3>Slug</h3><small>{{r.slugHabilitado?'Público habilitado':'Público no habilitado'}}</small><small>{{r.slugPrivadoHabilitado?'Acceso privado habilitado':'Acceso privado no habilitado'}}</small><p>{{r.slug}}</p>@if(r.principal==='slug'){<small>Dirección principal</small>}</article>}
              @if(r.subdominioAutorizado){<article><h3>Subdominio</h3><small>{{r.subdominioHabilitado?'Público habilitado':'Público no habilitado'}}</small><small>{{r.subdominioPrivadoHabilitado?'Acceso privado habilitado':'Acceso privado no habilitado'}}</small><p>{{r.slug}}</p>@if(r.principal==='subdominio'){<small>Dirección principal</small>}</article>}
              @if(r.dominioPropioAutorizado){<article><h3>Dominio propio</h3><small>{{r.dominioPropioHabilitado?'Público habilitado':'Público no habilitado'}}</small><small>{{r.dominioPropioPrivadoHabilitado?'Acceso privado habilitado':'Acceso privado no habilitado'}}</small><p>{{r.dominioPropio || 'Pendiente de asignación'}}</p>
                <small>{{r.estadoDominio==='verificado'?'Verificado':'Pendiente de verificación'}}</small>
                @if(r.principal==='dominio'){<small>Dirección principal</small>}</article>}
            </div>
            <p class="hint">{{r.publicada&&r.principal!=='ninguna'?'Publicación disponible':'Publicación no disponible'}}</p>
          }
        }
      </section>
    }
  `,
  styles:[`
    :host{display:block;min-width:0}.publicacion-card{margin-block:1rem;padding:clamp(12px,3vw,24px);border:1px solid var(--color-border);border-radius:12px}
    header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}h2,h3,p{margin:0 0 8px;overflow-wrap:anywhere}h2{font-size:1.15rem}h3{font-size:1rem}
    .modalidades{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px}.modalidades article{border:1px solid var(--color-border);border-radius:8px;padding:12px;min-width:0}
    small{display:block;color:var(--color-text-muted);margin-top:4px}.hint{margin-top:12px}

    .publicacion-card{margin:0;padding:clamp(12px,2vw,20px);width:100%;box-sizing:border-box}header{flex-wrap:wrap}header>div{flex:1 1 12rem;min-width:0}.modalidades{gap:.75rem}.modalidades article{border-radius:10px;background:var(--color-surface)}
`]
})
export class TiendaPublicacionCardComponent {
  readonly tenant=inject(TenantContextService);
  private readonly http=inject(HttpClient);
  private readonly destroy=inject(DestroyRef);
  private readonly permisos=inject(PermisosRuntimeService);
  private readonly alerts=inject(AppAlertService);
  private readonly revision=signal(0);
  readonly registro=signal<PublicacionEmpresaVista|null>(null);
  readonly ocupado=signal(false);
  readonly error=signal('');
  readonly puedeVer=computed(()=>this.permisos.puede('Configuracion','Ver'));
  constructor(){
    effect(onCleanup=>{
      this.revision();
      const ctx=this.tenant.contextoVerificado();
      this.registro.set(null);this.ocupado.set(false);this.error.set('');
      if(!ctx||!this.puedeVer())return;
      this.ocupado.set(true);
      const vigente=()=>!this.destroy.destroyed&&this.tenant.contextoVerificado()===ctx&&this.puedeVer();
      const sub=this.http.get<ApiResponse<PublicacionEmpresaVista>>(`${environment.apiUrl}/empresa-configuracion/tenant/${ctx.empresaId}/tienda-publicada`)
        .pipe(take(1),defaultIfEmpty(null),takeUntilDestroyed(this.destroy)).subscribe({
          next:r=>{if(!vigente())return;this.ocupado.set(false);const d=r?.data;
            if(r?.success!==true||!d||typeof d.slugAutorizado!=='boolean'||typeof d.subdominioAutorizado!=='boolean'||typeof d.dominioPropioAutorizado!=='boolean'||typeof d.slugPrivadoHabilitado!=='boolean'||typeof d.subdominioPrivadoHabilitado!=='boolean'||typeof d.dominioPropioPrivadoHabilitado!=='boolean'||typeof d.slugHabilitado!=='boolean'||typeof d.subdominioHabilitado!=='boolean'||typeof d.dominioPropioHabilitado!=='boolean'){
              void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se pudo verificar la publicación autorizada.',tipo:'error'});return;
            }
            this.registro.set({ ...d, slug:d.slugAutorizado||d.subdominioAutorizado?d.slug:'', dominioPropio:d.dominioPropioAutorizado?d.dominioPropio:null, desafioNombre:null,desafioValor:null,version:null });
          },error:()=>{if(vigente()){void this.alerts.notificar({titulo:'Consulta no confirmada',mensaje:'No se pudo consultar la publicación autorizada.',tipo:'error'});this.ocupado.set(false);}}
        });
      onCleanup(()=>sub.unsubscribe());
    });
  }
  recargar():void{if(!this.ocupado())this.revision.update(n=>n+1);}
}
