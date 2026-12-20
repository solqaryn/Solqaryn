from pathlib import Path

def cambio(ruta,origen,nuevo):
    p=Path(ruta)
    s=p.read_text()
    assert s.count(origen)==1, ruta
    p.write_text(s.replace(origen,nuevo))

b='backend/src'
p=b+'/Application/Interfaces/ICajaRepository.cs'
h='    Task<IReadOnlyList<Caja>> ListarAsync();'
cambio(p,h,h+'\n    Task<IReadOnlyList<CajaSesion>> ListarSesionesAsync(int cajaId,int? anterior);')
p=b+'/Application/Interfaces/ICajaService.cs'
h='    Task<IReadOnlyList<CajaDto>> ListarAsync();'
cambio(p,h,h+'\n    Task<IReadOnlyList<CajaSesionDto>> HistorialAsync(int cajaId,int? anterior);')
p=b+'/Infrastructure/Repositories/CajaRepository.cs'
h='    public async Task<Caja?> GetCajaByIdAsync(int id, bool tracking = false)'
cambio(p,h,r'''    public async Task<IReadOnlyList<CajaSesion>> ListarSesionesAsync(int cajaId,int? anterior) =>
        await Sesiones.AsNoTracking().Where(s=>s.CajaId==cajaId &&
            (!anterior.HasValue || s.Id<anterior.Value)).OrderByDescending(s=>s.Id).Take(25).ToListAsync();

'''+h)
p=b+'/Application/Services/CajaService.cs'
h='    public async Task<CajaDto> GetCajaByIdAsync(int id)'
cambio(p,h,r'''    public async Task<IReadOnlyList<CajaSesionDto>> HistorialAsync(int cajaId,int? anterior)
    {
        await AutorizarAsync(AccionPermiso.Ver);
        ValidarId(cajaId, "caja");
        if(anterior.HasValue) ValidarId(anterior.Value,"cursor");
        _=await _repository.GetCajaByIdAsync(cajaId) ?? throw new ResourceNotFoundException("Caja no encontrada.");
        return (await _repository.ListarSesionesAsync(cajaId,anterior)).Select(Map).ToList();
    }

'''+h)
p=b+'/API/Controllers/CajasController.cs'
h='    [HttpGet("{id:int}/sesiones/activa")]'
cambio(p,h,r'''    [HttpGet("{id:int}/historial")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Historial(int id,[FromQuery] int? anterior) =>
        Ok(ApiResponse<IReadOnlyList<CajaSesionDto>>.Ok(await cajas.HistorialAsync(id,anterior)));

'''+h)
# Una repetición no vuelve a generar auditoría. El asiento y el registro de auditoría comparten transacción.
p=b+'/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task<int> TrasladarCajaBancoAsync'
cambio(p,h,'    Task<(int Id,bool Creado)> TrasladarCajaBancoAsync')
h='    Task RevertirTrasladoCajaBancoAsync'
cambio(p,h,'    Task<bool> RevertirTrasladoCajaBancoAsync')
p=b+'/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    public async Task<int> TrasladarCajaBancoAsync'
cambio(p,h,'    public async Task<(int Id,bool Creado)> TrasladarCajaBancoAsync')
h='            return anterior.Id;'
cambio(p,h,'            return (anterior.Id,false);')
h='await AddAsync(mov);await SaveChangesAsync();return mov.Id;'
cambio(p,h,'await AddAsync(mov);await SaveChangesAsync();return (mov.Id,true);')
h='    public async Task RevertirTrasladoCajaBancoAsync'
cambio(p,h,'    public async Task<bool> RevertirTrasladoCajaBancoAsync')
h='        if(banco.Estado==EstadoMovimientoFinanciero.Anulado && banco.MotivoAnulacion==motivo.Trim())\n            return;'
cambio(p,h,h.replace('return;','return false;'))
h='        inicial.MotivoAnulacion=motivo.Trim();inicial.AnuladoPorUsuarioId=actor;\n        await SaveChangesAsync();'
cambio(p,h,h+'\n        return true;')
p=b+'/Application/Bancos/OperacionBancariaService.cs'
h='            id=await _movimientoRepo.TrasladarCajaBancoAsync(dto.CajaSesionId,dto.CuentaId,dto.HaciaBanco,\n                dto.Monto,dto.Referencia,dto.Clave,usuarioId);'
cambio(p,h,r'''            var resultado=await _movimientoRepo.TrasladarCajaBancoAsync(dto.CajaSesionId,dto.CuentaId,dto.HaciaBanco,
                dto.Monto,dto.Referencia,dto.Clave,usuarioId);
            id=resultado.Id;
            if(resultado.Creado && _auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                    "Traslado de caja y banco completo.",id,entidad:"MovimientoFinanciero");''')
h='        _unitOfWork.ExecuteInTransactionAsync(()=>_movimientoRepo.RevertirTrasladoCajaBancoAsync(id,motivo,usuarioId));'
cambio(p,h,r'''        _unitOfWork.ExecuteInTransactionAsync(async ()=>{
            if(await _movimientoRepo.RevertirTrasladoCajaBancoAsync(id,motivo,usuarioId) && _auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Anular,
                    "Traslado de caja y banco revertido íntegramente.",id,entidad:"MovimientoFinanciero",motivo:motivo);
        });''')

p='frontend/src/app/features/caja/tesoreria-caja.component.ts'
h='type Api<T> = { success: boolean; data: T };'
cambio(p,h,h+r'''
type CuentaTraslado = {id:number;nombre:string;moneda:string};
type SolicitudTraslado = {cajaSesionId:number;cuentaId:number;haciaBanco:boolean;monto:number;referencia:string;clave:string};
''')
h='      @if (sesion()?.estado === 4) {'
cambio(p,h,r'''      <details (toggle)="historialAbierto($event)">
        <summary>Historial de la caja</summary>
        @if (historial().length === 0) { <p>No hay sesiones cargadas para esta caja.</p> }
        @for (h of historial(); track h.id) {
          <button type="button" [disabled]="busy()" (click)="leerSesion(h.id)">Turno {{h.id}} · {{etiquetaSesion(h.estado)}}</button>
        }
        @if (hayMas()) {
          <button type="button" [disabled]="busy()" (click)="cargarHistorial(false)">Ver sesiones anteriores</button>
        }
      </details>
      @if (puedeTrasladar() && sesion()?.estado === 2) {
        <details (toggle)="cuentasAbiertas($event)">
          <summary>Traslado entre caja y banco</summary>
          <div class="controls">
            <label>Sentido
              <select [ngModel]="haciaBanco" (ngModelChange)="haciaBanco=$event" [disabled]="busy() || trasladoPendiente() !== null">
                <option [ngValue]="true">De caja a banco</option>
                <option [ngValue]="false">De banco a caja</option>
              </select>
            </label>
            <label>Cuenta
              <select [(ngModel)]="cuentaBanco" [disabled]="busy() || trasladoPendiente() !== null">
                <option [ngValue]="null">Seleccionar cuenta</option>
                @for (c of cuentasBanco(); track c.id) { <option [ngValue]="c.id">{{c.nombre}} ({{c.moneda}})</option> }
              </select>
            </label>
            <label>Importe <input type="number" min=".01" step=".01" [(ngModel)]="montoTraslado" [disabled]="busy() || trasladoPendiente() !== null"></label>
            <label>Referencia <input maxlength="100" [(ngModel)]="refTraslado" [disabled]="busy() || trasladoPendiente() !== null"></label>
            <button type="button" [disabled]="busy() || !trasladoPendiente() && (!cuentaBanco || !montoTraslado || !refTraslado.trim())"
              (click)="trasladar()">{{trasladoPendiente() ? 'Reintentar el mismo traslado' : 'Registrar traslado'}}</button>
          </div>
        </details>
      }
'''+h)
h='  private accionSesion(ruta:string,datos:object,aviso:string):void {'
cambio(p,'s=>this.sesion.set(s));','s=>this.mostrarTurno(s));')
cambio(p,'x=>this.sesion.set(x),aviso);','x=>this.mostrarTurno(x),aviso);')
h="  readonly cajas=signal<CajaVista[]>([]);"
cambio(p,h,h+r'''
  readonly historial=signal<CajaSesionVista[]>([]);
  readonly hayMas=signal(false);
  readonly cuentasBanco=signal<CuentaTraslado[]>([]);
  readonly trasladoPendiente=signal<SolicitudTraslado|null>(null);
  readonly puedeTrasladar=computed(()=>this.ver()&&this.crear()&&this.permisos.puede('Finanzas','Crear')&&this.permisos.puede('Finanzas','Ver'));
  cuentaBanco:number|null=null;
  haciaBanco=true;
  montoTraslado:number|null=null;
  refTraslado='';
''')
h="      this.error.set('');this.aviso.set('');this.nombre='';"
cambio(p,h,h+"\n      this.historial.set([]);this.hayMas.set(false);this.cuentasBanco.set([]);this.trasladoPendiente.set(null);\n      this.cuentaBanco=null;this.montoTraslado=null;this.refTraslado='';")
h='    this.caja.set(caja);this.sesion.set(null);'
cambio(p,h,"    this.caja.set(caja);this.mostrarTurno(null);this.historial.set([]);this.hayMas.set(false);")
h='  private accionSesion(ruta:string,datos:object,aviso:string):void {'
cambio(p,h,r'''  etiquetaSesion(estado:number):string{
    return ['','Apertura','Operaciones','Arqueo','Cerrada'][estado]||'Estado no disponible';
  }
  historialAbierto(e:Event):void{
    if(e.target instanceof HTMLDetailsElement&&e.target.open)this.cargarHistorial(true);
  }
  cargarHistorial(inicial:boolean):void{
    const c=this.caja();if(!c)return;
    const anterior=inicial?null:this.historial().at(-1)?.id;
    const url=`${this.api}/${c.id}/historial${anterior?'?anterior='+anterior:''}`;
    this.ejecutar(this.http.get<Api<CajaSesionVista[]>>(url),r=>{
      this.historial.set(inicial?r:[...this.historial(),...r]);this.hayMas.set(r.length===25);
    });
  }
  leerSesion(id:number):void{
    if(!this.historial().some(s=>s.id===id))return;
    this.ejecutar(this.http.get<Api<CajaSesionVista>>(`${this.api}/sesiones/${id}`),r=>this.mostrarTurno(r));
  }
  cuentasAbiertas(e:Event):void{
    if(!(e.target instanceof HTMLDetailsElement)||!e.target.open||!this.puedeTrasladar())return;
    this.ejecutar(this.http.get<CuentaTraslado[]>(`${environment.apiUrl}/cuentas-bancarias/activas`).pipe(
      map(data=>({success:Array.isArray(data),data}))),r=>this.cuentasBanco.set(r));
  }
  private mostrarTurno(s:CajaSesionVista|null):void{
    const anterior=this.sesion()?.id;
    this.sesion.set(s);
    this.trasladoPendiente.set(null);
    if(anterior!==s?.id){
      this.cuentaBanco=null;this.montoTraslado=null;this.refTraslado='';
    }
    const ctx=this.tenant.contextoVerificado();
    if(!ctx||!s||s.estado!==2)return;
    try{
      const bruto=sessionStorage.getItem(`qa-tesoreria-traslado:${ctx.empresaId}:${s.id}`);
      if(!bruto)return;
      const dto=JSON.parse(bruto) as SolicitudTraslado;
      if(dto.cajaSesionId!==s.id||!Number.isSafeInteger(dto.cuentaId)||dto.cuentaId<1||
        typeof dto.haciaBanco!=='boolean'||!Number.isFinite(dto.monto)||dto.monto<=0||
        typeof dto.referencia!=='string'||!dto.referencia.trim()||
        typeof dto.clave!=='string'||!dto.clave)return;
      this.trasladoPendiente.set(dto);this.cuentaBanco=dto.cuentaId;
      this.haciaBanco=dto.haciaBanco;this.montoTraslado=dto.monto;this.refTraslado=dto.referencia;
    }catch{this.error.set('No se pudo recuperar la misma solicitud de traslado.');}
  }
  trasladar():void{
    const s=this.sesion(),ctx=this.tenant.contextoVerificado();
    if(!s||s.estado!==2||!ctx||!this.puedeTrasladar()||this.busy())return;
    const key=`qa-tesoreria-traslado:${ctx.empresaId}:${s.id}`;
    let dto:SolicitudTraslado|null=this.trasladoPendiente();
    try{
      const anterior=sessionStorage.getItem(key);
      if(!dto&&anterior)dto=JSON.parse(anterior) as SolicitudTraslado;
      if(!dto){
        if(!this.cuentaBanco||!this.cuentasBanco().some(x=>x.id===this.cuentaBanco)||!this.montoTraslado||
          this.montoTraslado<=0||!this.refTraslado.trim())return;
        dto={cajaSesionId:s.id,cuentaId:this.cuentaBanco,haciaBanco:this.haciaBanco,monto:this.montoTraslado,referencia:this.refTraslado.trim(),
          clave:globalThis.crypto.randomUUID()};
        sessionStorage.setItem(key,JSON.stringify(dto));
      }
    }catch{this.error.set('No se pudo recuperar la misma solicitud de traslado.');return;}
    if(dto.cajaSesionId!==s.id)return;
    this.trasladoPendiente.set(dto);
    this.ejecutar(this.http.post<{movimientoBancarioId:number}>(`${environment.apiUrl}/operaciones-bancarias/traslados-caja`,dto)
      .pipe(map(data=>({success:Number.isSafeInteger(data.movimientoBancarioId)&&data.movimientoBancarioId>0,data}))),()=>{
        try{sessionStorage.removeItem(key);}catch{/* El reintento exacto es seguro en el servidor. */}
        this.trasladoPendiente.set(null);this.montoTraslado=null;this.refTraslado='';
        this.ejecutar(this.http.get<Api<CajaSesionVista>>(`${this.api}/sesiones/${s.id}`),x=>this.sesion.set(x));
      },'Traslado confirmado.');
  }

'''+h)
h="import { takeUntilDestroyed } from '@angular/core/rxjs-interop';"
cambio(p,h,h+"\nimport { map } from 'rxjs';")

p='backend/src/Application/Common/CatalogoPermisosBase.cs'
h='            AccionPermiso.Desactivar, AccionPermiso.Actualizar, AccionPermiso.Cerrar\n        }),\n        (ModuloSistema.Auditoria'
cambio(p,h,h.replace('AccionPermiso.Cerrar','AccionPermiso.Cerrar, AccionPermiso.Anular'))

p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
permisos='        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Anular);\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);\n'
cambio(p,permisos+'        var sesion=await BloquearSesionTesoreriaAsync(caja.CajaSesionId,actor);','        var sesion=await BloquearSesionTesoreriaAsync(caja.CajaSesionId,actor);')
h='        var inicial=await GetByIdAsync(movimientoBanco);'
cambio(p,h,permisos+h)
