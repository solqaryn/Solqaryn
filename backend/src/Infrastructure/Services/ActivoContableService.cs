using System.Data;
using System.Data.Common;
using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.DTOs.Contabilidad;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Contabilidad;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Valoración patrimonial explícita. Toda escritura, asiento y auditoría se
/// confirma en una sola transacción del coordinador contable de la empresa.</summary>
public sealed class ActivoContableService(AppDbContext db,IContabilidadTransaccional transaccional,
    IUsuarioScopeService scope,IPermisoService permisos,ICurrentUserService current,IAuditoriaService auditoria,
    IMonedaBaseService monedas,TimeProvider reloj):IActivoContableService
{
    private const int Depreciacion=1,Baja=2,Reversion=3;
    private const string ContratoCols="ActivoFijoId,EmpresaId,CompraId,AsientoAdquisicionId,CuentaActivoId,CuentaAcumuladaId,CuentaGastoId,CuentaPerdidaId,PerfilFiscalId,PerfilFiscalVersion,ReferenciaRegla,Metodo,Inicio,VidaMeses,VidaUnidades,Moneda,Decimales,Redondeo,Costo,Residual,Acumulado,Mes,Avance,Dispuesto,Version";
    private const string EventoCols="Id,Tipo,Fecha,PeriodoId,AsientoId,ReversionDeId,EventoDisposicionId,Importe,AcumuladoAnterior,AcumuladoNuevo,AvanceAnterior,AvanceNuevo,MesAnterior,MesNuevo,DispuestoAnterior,DispuestoNuevo,VersionResultado,Motivo,Responsable,RegistroUtc";
    private static int I(DbDataReader r,int i)=>Convert.ToInt32(r.GetValue(i),CultureInfo.InvariantCulture);
    private static long L(DbDataReader r,int i)=>Convert.ToInt64(r.GetValue(i),CultureInfo.InvariantCulture);
    private static int? NI(DbDataReader r,int i)=>r.IsDBNull(i)?null:I(r,i);
    private static long? NL(DbDataReader r,int i)=>r.IsDBNull(i)?null:L(r,i);
    private static decimal M(DbDataReader r,int i)=>r.GetDecimal(i);
    private static DateOnly D(DbDataReader r,int i)=>DateOnly.FromDateTime(r.GetDateTime(i));
    private static bool B(DbDataReader r,int i)=>Convert.ToBoolean(r.GetValue(i),CultureInfo.InvariantCulture);
    private static string S(DbDataReader r,int i)=>r.GetString(i);
    private static string? NS(DbDataReader r,int i)=>r.IsDBNull(i)?null:S(r,i);
    private static string Hash<T>(T value)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(value)))).ToLowerInvariant();
    private static string Operacion(string? id)=>id is {Length:32}&&id.All(Uri.IsHexDigit)?id.ToLowerInvariant():throw new BusinessRuleException("Identificador de operación inválido.");
    private static string Texto(string? text,int max)
    {
        var t=text?.Trim();
        if(string.IsNullOrEmpty(t)||t.Length>max||t.Any(char.IsControl))throw new BusinessRuleException("Referencia o motivo inválido.");
        return t;
    }
    private static ActivoContableDto Contrato(DbDataReader r)=>new(I(r,0),I(r,1),NI(r,2),I(r,3),I(r,4),I(r,5),I(r,6),I(r,7),
        I(r,8),S(r,9),S(r,10),I(r,11),D(r,12),I(r,13),r.IsDBNull(14)?null:M(r,14),S(r,15),I(r,16),
        ((MidpointRounding)I(r,17)).ToString(),M(r,18),M(r,19),M(r,20),B(r,23)?0:M(r,18)-M(r,20),I(r,21),M(r,22),B(r,23),L(r,24));
    private static ActivoContableEventoDto Evento(DbDataReader r,ActivoContableDto c)=>new(L(r,0),c.EmpresaId,c.ActivoId,I(r,1),D(r,2),I(r,3),NI(r,4),NL(r,5),NL(r,6),M(r,7),
        M(r,8),M(r,9),B(r,14)?0:c.Costo-M(r,8),B(r,15)?0:c.Costo-M(r,9),M(r,10),M(r,11),I(r,12),I(r,13),B(r,14),B(r,15),L(r,16),S(r,17),S(r,18),r.GetDateTime(19));

    private async Task<int> Autorizar(int e,AccionPermiso patrimonio,AccionPermiso finanzas,bool escritura,CancellationToken ct)
    {
        if(e<=0||db.AuthorizedEmpresaId!=e||!current.EstaAutenticado||current.UsuarioId is not int usuario||
            await scope.ObtenerActualAsync(e,ct) is not { } a||a.EmpresaId!=e||a.UsuarioId!=usuario||usuario<=0||
            (escritura&&(a.EsRevisionPlataforma||current.RevisionPlataformaId is not null)))
            throw new ForbiddenAccessException("No hay autoridad patrimonial contable de esta empresa.");
        await permisos.VerificarPermisoAsync(e,ModuloSistema.ActivosFijos,AccionPermiso.Ver);
        await permisos.VerificarPermisoAsync(e,ModuloSistema.ActivosFijos,AccionPermiso.ConsultarHistorial);
        if(patrimonio!=AccionPermiso.ConsultarHistorial)await permisos.VerificarPermisoAsync(e,ModuloSistema.ActivosFijos,patrimonio);
        await permisos.VerificarPermisoAsync(e,ModuloSistema.Finanzas,AccionPermiso.Ver);
        if(finanzas!=AccionPermiso.Ver)await permisos.VerificarPermisoAsync(e,ModuloSistema.Finanzas,finanzas);
        return usuario;
    }
    private DbCommand Command(string sql,(string,object?)[] args)
    {
        var cmd=db.Database.GetDbConnection().CreateCommand();cmd.CommandText=sql;
        if(db.Database.CurrentTransaction is { } tx)cmd.Transaction=tx.GetDbTransaction();
        foreach(var (name,value) in args){var p=cmd.CreateParameter();p.ParameterName=name;p.Value=value switch{DateOnly d=>d.ToDateTime(TimeOnly.MinValue),null=>DBNull.Value,_=>value};cmd.Parameters.Add(p);}
        return cmd;
    }
    private async Task<List<T>> Query<T>(string sql,Func<DbDataReader,T> map,CancellationToken ct,params (string,object?)[] args)
    {
        var cn=db.Database.GetDbConnection();var own=cn.State!=ConnectionState.Open;if(own)await cn.OpenAsync(ct);
        try{await using var cmd=Command(sql,args);await using var r=await cmd.ExecuteReaderAsync(ct);var list=new List<T>();while(await r.ReadAsync(ct))list.Add(map(r));return list;}
        finally{if(own)await cn.CloseAsync();}
    }
    private async Task<T> Scalar<T>(string sql,Func<DbDataReader,T> map,CancellationToken ct,params (string,object?)[] args)=>(await Query(sql,map,ct,args)).Single();
    private async Task Exec(string sql,CancellationToken ct,params (string,object?)[] args)
    {
        if(db.Database.CurrentTransaction is null||db.ContabilidadEmpresaEscritura!=db.AuthorizedEmpresaId)
            throw new ForbiddenAccessException("Escritura patrimonial fuera de la transacción contable.");
        await using var cmd=Command(sql,args);if(await cmd.ExecuteNonQueryAsync(ct)!=1)throw new ConflictException("El registro patrimonial cambió.");
    }
    private async Task<ActivoContableDto?> Leer(int e,int a,CancellationToken ct)=>(await Query("SELECT "+ContratoCols+" FROM ActivosFijosContabilidad WHERE EmpresaId=@e AND ActivoFijoId=@a",Contrato,ct,("@e",e),("@a",a))).SingleOrDefault();
    public async Task<ActivoContableDto?> ObtenerAsync(int e,int a,CancellationToken ct)
    {
        await Autorizar(e,AccionPermiso.ConsultarHistorial,AccionPermiso.Ver,false,ct);
        if(a<=0||await Scalar("SELECT COUNT(*) FROM ActivosFijos WHERE EmpresaId=@e AND Id=@a",r=>L(r,0),ct,("@e",e),("@a",a))!=1)
            throw new ResourceNotFoundException("Activo no disponible.");
        return await Leer(e,a,ct);
    }
    public async Task<ActivoContableOpcionesDto> OpcionesAsync(int e,int a,CancellationToken ct)
    {
        var contrato=await ObtenerAsync(e,a,ct);
        var (hoy,zona)=await Calendario(e,ct);
        var datos=await Scalar("SELECT a.Moneda,c.PerfilFiscalRegionalId,p.Nombre,p.Version FROM ActivosFijos a JOIN ConfigEmpresas c ON c.EmpresaId=a.EmpresaId LEFT JOIN PerfilesFiscalesRegionales p ON p.Id=c.PerfilFiscalRegionalId AND p.Publicado=1 AND p.Retirado=0 AND p.VigenteDesdeUtc<=UTC_TIMESTAMP(6) AND (p.VigenteHastaUtc IS NULL OR p.VigenteHastaUtc>UTC_TIMESTAMP(6)) WHERE a.EmpresaId=@e AND a.Id=@a",
            r=>(Moneda:S(r,0),Perfil:NI(r,1),Nombre:NS(r,2),Version:NS(r,3)),ct,("@e",e),("@a",a));
        var periodos=await db.PeriodosContables.AsNoTracking().Where(p=>p.Estado==EstadoPeriodoContable.Abierto&&p.CerradoEnUtc==null)
            .OrderByDescending(p=>p.FechaInicio).Take(100).ToListAsync(ct);
        var ids=periodos.Select(p=>new PeriodoActivoContableDto(p.Id,CalendarioEmpresa.FechaCivil(CalendarioEmpresa.InstanteUtc(p.FechaInicio),zona),
            CalendarioEmpresa.FechaCivil(CalendarioEmpresa.InstanteUtc(p.FechaFin),zona))).ToList();
        var disposicion=await Scalar("SELECT MAX(f.Id) FROM ActivosFijosEventos f JOIN ActivosFijosCiclos c ON c.EmpresaId=f.EmpresaId AND c.ActivoFijoId=f.ActivoFijoId AND c.UltimoEventoId=f.Id WHERE f.EmpresaId=@e AND f.ActivoFijoId=@a AND f.Tipo=10 AND c.Estado=4",
            r=>NL(r,0),ct,("@e",e),("@a",a));
        var reversible=contrato is null?null:(await Query("SELECT f.Id FROM ActivosFijosContabilidadEventos f WHERE f.EmpresaId=@e AND f.ActivoFijoId=@a AND f.Tipo IN(1,2) AND NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos rev WHERE rev.EmpresaId=f.EmpresaId AND rev.ActivoFijoId=f.ActivoFijoId AND rev.ReversionDeId=f.Id) ORDER BY f.VersionResultado DESC LIMIT 1",
            r=>(long?)L(r,0),ct,("@e",e),("@a",a))).SingleOrDefault();
        return new(e,a,datos.Nombre is null?null:datos.Perfil,datos.Nombre,datos.Version,datos.Moneda,hoy,disposicion,reversible,ids);
    }

    public async Task<PagedResult<ReferenciaActivoContableDto>> ReferenciasAsync(int e,int a,string clase,string? q,int pagina,int tamano,CancellationToken ct)
    {
        await ObtenerAsync(e,a,ct);
        var buscar=(q??"").Trim();if(buscar.Length>80||pagina<1||pagina>10000||tamano<1||tamano>50)
            throw new BusinessRuleException("Consulta contable inválida.");
        if(clase is "activo" or "gasto")
        {
            var tipo=clase=="activo"?TipoCuentaContable.Activo:TipoCuentaContable.Gasto;
            var cuentas=db.Set<CuentaContable>().AsNoTracking().Where(c=>c.Tipo==tipo&&c.Activa&&c.AceptaMovimientos);
            if(buscar.Length>0)cuentas=cuentas.Where(c=>c.Codigo.Contains(buscar)||c.Nombre.Contains(buscar));
            var total=await cuentas.CountAsync(ct);
            var items=await cuentas.OrderBy(c=>c.Codigo).ThenBy(c=>c.Id).Skip((pagina-1)*tamano).Take(tamano)
                .Select(c=>new ReferenciaActivoContableDto(c.Id,c.Codigo+" — "+c.Nombre)).ToListAsync(ct);
            return new(){Items=items,Page=pagina,PageSize=tamano,TotalCount=total};
        }
        if(clase!="adquisicion")throw new BusinessRuleException("Referencia contable inválida.");
        var f=await Scalar("SELECT CompraId,ReferenciaOrigen FROM ActivosFijos WHERE EmpresaId=@e AND Id=@a",r=>(Compra:NI(r,0),Ref:NS(r,1)),ct,("@e",e),("@a",a));
        var asientos=db.AsientosContables.AsNoTracking().Where(x=>!db.AsientosContables.Any(y=>y.TipoDocumentoOrigen=="Contraasiento"&&y.DocumentoOrigenId==x.Id));
        asientos=f.Compra.HasValue?asientos.Where(x=>x.TipoDocumentoOrigen=="Compra"&&x.DocumentoOrigenId==f.Compra):
            asientos.Where(x=>x.TipoDocumentoOrigen==null&&x.Detalles.Any(d=>d.Debe>0&&d.Referencia==f.Ref));
        if(buscar.Length>0)asientos=asientos.Where(x=>(x.Numero!=null&&x.Numero.Contains(buscar))||x.Concepto.Contains(buscar));
        var tot=await asientos.CountAsync(ct);
        var rows=await asientos.OrderByDescending(x=>x.Fecha).ThenBy(x=>x.Id).Skip((pagina-1)*tamano).Take(tamano)
            .Select(x=>new{x.Id,x.Numero,x.Concepto,x.Fecha}).ToListAsync(ct);
        return new(){Items=rows.Select(x=>new ReferenciaActivoContableDto(x.Id,(x.Numero??"Asiento manual")+" — "+x.Concepto+" — "+x.Fecha.ToString("yyyy-MM-dd",CultureInfo.InvariantCulture))).ToList(),Page=pagina,PageSize=tamano,TotalCount=tot};
    }

    public async Task<PagedResult<ActivoContableEventoDto>> HistorialAsync(int e,int a,int pagina,int tamano,CancellationToken ct)
    {
        var c=await ObtenerAsync(e,a,ct);if(pagina<1||pagina>10000||tamano<1||tamano>50)throw new BusinessRuleException("Paginación inválida.");
        if(c is null)return new(){Items=[],Page=pagina,PageSize=tamano,TotalCount=0};
        var total=await Scalar("SELECT COUNT(*) FROM ActivosFijosContabilidadEventos WHERE EmpresaId=@e AND ActivoFijoId=@a",r=>I(r,0),ct,("@e",e),("@a",a));
        var rows=await Query("SELECT "+EventoCols+" FROM ActivosFijosContabilidadEventos WHERE EmpresaId=@e AND ActivoFijoId=@a ORDER BY VersionResultado DESC LIMIT @n OFFSET @o",r=>Evento(r,c),ct,("@e",e),("@a",a),("@n",tamano),("@o",(pagina-1)*tamano));
        return new(){Items=rows,Page=pagina,PageSize=tamano,TotalCount=total};
    }
    private async Task<T> Mutar<T>(int e,AccionPermiso pa,AccionPermiso fa,Func<int,Task<T>> work,CancellationToken ct)
    {
        int actor=await Autorizar(e,pa,fa,true,ct);
        try{return await transaccional.EjecutarAsync(ModuloSistema.Finanzas,fa,async()=>{
            if(await Autorizar(e,pa,fa,true,ct)!=actor)throw new ForbiddenAccessException("La autoridad patrimonial cambió.");
            return await work(actor);
        });}catch(MySqlException x) when(x.Number is 1062 or 1205 or 1213 or 1644)
        {throw new ConflictException("La operación patrimonial no pudo confirmarse; revise la identidad y sus dependencias.");}
    }
    private async Task<(DateOnly Hoy,TimeZoneInfo Zona)> Calendario(int e,CancellationToken ct)
    {
        var zona=await CalendarioEmpresa.ZonaAsync(db,e,true,ct);
        return (CalendarioEmpresa.FechaCivil(reloj.GetUtcNow(),zona),zona);
    }
    private async Task<(PeriodoContable Periodo,DateTime Instante)> Periodo(int e,DateOnly fecha,CancellationToken ct)
    {
        var (hoy,zona)=await Calendario(e,ct);
        if(fecha==default||fecha>hoy)throw new BusinessRuleException("Fecha contable fuera del calendario operativo.");
        var instante=TimeZoneInfo.ConvertTimeToUtc(fecha.ToDateTime(new TimeOnly(12,0)),zona);
        var p=await new PeriodoContableRepository(db).GetByDateAsync(instante,cancellationToken:ct);
        if(p is null||p.Estado!=EstadoPeriodoContable.Abierto||p.CerradoEnUtc.HasValue)
            throw new ConflictException("No hay período contable abierto para esa fecha.");
        return(p,instante);
    }
    private static ActivoContablePolicy.Contrato Policy(ActivoContableDto c)=>new(c.Metodo,c.Costo,c.Residual,c.VidaMeses,c.VidaUnidades,c.Decimales,Enum.Parse<MidpointRounding>(c.Redondeo),c.Inicio);
    private async Task Cuentas(int[] ids,CancellationToken ct)
    {
        if(ids.Any(x=>x<=0)||ids.Distinct().Count()!=4)throw new BusinessRuleException("Las cuatro cuentas contables deben ser distintas.");
        var cuentas=await db.Set<CuentaContable>().AsNoTracking().Where(x=>ids.Contains(x.Id)&&x.Activa&&x.AceptaMovimientos).ToListAsync(ct);
        if(cuentas.Count!=4||cuentas.Single(x=>x.Id==ids[0]).Tipo!=TipoCuentaContable.Activo||
            cuentas.Single(x=>x.Id==ids[1]).Tipo!=TipoCuentaContable.Activo||
            cuentas.Single(x=>x.Id==ids[2]).Tipo!=TipoCuentaContable.Gasto||cuentas.Single(x=>x.Id==ids[3]).Tipo!=TipoCuentaContable.Gasto)
            throw new BusinessRuleException("Las cuentas no pertenecen al plan vigente o no admiten el tipo de movimiento.");
    }
    private async Task<string> Actor(int e,int actor,CancellationToken ct)=>
        await Scalar("SELECT u.NombreCompleto FROM Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id WHERE m.EmpresaId=@e AND u.Id=@u AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0",r=>S(r,0),ct,("@e",e),("@u",actor));

    public Task<ActivoContableDto> ConfigurarAsync(int e,int a,ConfigurarActivoContableDto dto,CancellationToken ct)
    {
        var d=dto with{OperacionId=Operacion(dto.OperacionId),ReferenciaRegla=Texto(dto.ReferenciaRegla,250)};
        var hash=Hash(d);
        return Mutar(e,AccionPermiso.Editar,AccionPermiso.Crear,async actor=>{
            var previo=await Leer(e,a,ct);
            if(previo is not null)
            {
                var x=await Scalar("SELECT OperacionId,PayloadSha256,UsuarioId FROM ActivosFijosContabilidad WHERE EmpresaId=@e AND ActivoFijoId=@a",r=>(S(r,0),S(r,1),I(r,2)),ct,("@e",e),("@a",a));
                if(x==(d.OperacionId,hash,actor))return previo;
                throw new ConflictException("El activo ya tiene contrato contable inmutable.");
            }
            var f=(await Query("SELECT CompraId,ReferenciaOrigen,FechaAdquisicion,ValorAdquisicion,Moneda,Version,Activo FROM ActivosFijos WHERE EmpresaId=@e AND Id=@a FOR UPDATE",
                r=>(Compra:NI(r,0),Ref:NS(r,1),Fecha:D(r,2),Costo:M(r,3),Moneda:S(r,4),Version:L(r,5),Activo:B(r,6)),ct,("@e",e),("@a",a))).SingleOrDefault();
            if(f.Version<=0||!f.Activo||f.Version!=d.VersionActivo)throw new ConflictException("Activo no disponible o modificado.");
            var (hoy,_)=await Calendario(e,ct);
            if(d.Inicio<f.Fecha||d.Inicio>hoy)throw new BusinessRuleException("Inicio de valoración fuera de la adquisición.");
            var cfg=await Scalar("SELECT PaisMonedaBaseId,MonedaEspecificacionId,Moneda,PerfilFiscalRegionalId FROM ConfigEmpresas WHERE EmpresaId=@e FOR UPDATE",
                r=>(Pais:NI(r,0),Esp:NI(r,1),Moneda:S(r,2),Perfil:NI(r,3)),ct,("@e",e));
            var moneda=await monedas.ResumenReferenciaAsync(cfg.Pais,cfg.Esp,cfg.Moneda,ct);
            if(moneda.Legado||moneda.Codigo!=f.Moneda||cfg.Perfil!=d.PerfilFiscalEsperadoId||!cfg.Pais.HasValue)
                throw new ConflictException("Moneda o perfil fiscal vigente no coincide con el contrato.");
            var perfil=await db.Set<PerfilFiscalRegional>().FromSqlInterpolated($"SELECT * FROM PerfilesFiscalesRegionales WHERE Id={d.PerfilFiscalEsperadoId} FOR SHARE").AsNoTracking().SingleOrDefaultAsync(ct);
            var now=reloj.GetUtcNow().UtcDateTime;
            if(perfil is null||perfil.PaisId!=cfg.Pais||!perfil.Publicado||perfil.Retirado||perfil.VigenteDesdeUtc>now||perfil.VigenteHastaUtc<=now)
                throw new BusinessRuleException("El perfil fiscal seleccionado no está vigente para el país.");
            var fuente=await db.Set<FuenteNormativaFiscal>().AsNoTracking().SingleAsync(x=>x.Id==perfil.FuenteId,ct);
            if(!await db.Paises.AsNoTracking().AnyAsync(x=>x.Id==perfil.PaisId&&x.Activo,ct)||fuente.HuellaSha256.Length!=64)
                throw new BusinessRuleException("Falta fuente fiscal acreditada.");
            try{ActivoContablePolicy.Validar(new(d.Metodo,f.Costo,d.Residual,d.VidaMeses,d.VidaUnidades,moneda.Decimales,MidpointRounding.AwayFromZero,d.Inicio));}
            catch(ArgumentException ex){throw new BusinessRuleException(ex.Message);}
            await Cuentas([d.CuentaActivoId,d.CuentaAcumuladaId,d.CuentaGastoDepreciacionId,d.CuentaPerdidaBajaId],ct);
            var asiento=await db.AsientosContables.AsNoTracking().Include(x=>x.Detalles).SingleOrDefaultAsync(x=>x.Id==d.AsientoAdquisicionId,ct)
                ??throw new ResourceNotFoundException("Asiento de adquisición no disponible.");
            if(!asiento.EstaCuadrado()||await db.AsientosContables.AsNoTracking().AnyAsync(x=>x.TipoDocumentoOrigen=="Contraasiento"&&x.DocumentoOrigenId==asiento.Id,ct))
                throw new ConflictException("Asiento de adquisición no vigente.");
            if(f.Compra.HasValue)
            {
                var compra=(await Query("SELECT Id FROM Compras WHERE EmpresaId=@e AND Id=@id AND Estado='Confirmada' AND Eliminado=0 FOR UPDATE",r=>I(r,0),ct,("@e",e),("@id",f.Compra))).Count;
                if(compra!=1||asiento.TipoDocumentoOrigen!="Compra"||asiento.DocumentoOrigenId!=f.Compra)
                    throw new BusinessRuleException("La adquisición debe conciliar la compra confirmada ya contabilizada.");
            }
            else if(asiento.TipoDocumentoOrigen is not null||string.IsNullOrWhiteSpace(f.Ref)||
                !asiento.Detalles.Any(x=>x.CuentaContableId==d.CuentaActivoId&&x.Debe>0&&x.Referencia==f.Ref))
                throw new BusinessRuleException("El asiento manual debe acreditar la referencia documental de adquisición.");
            decimal saldo=asiento.Detalles.Where(x=>x.CuentaContableId==d.CuentaActivoId).Sum(x=>x.Debe-x.Haber);
            decimal asignado=await Scalar("SELECT COALESCE(SUM(Costo),0) FROM ActivosFijosContabilidad WHERE EmpresaId=@e AND AsientoAdquisicionId=@as AND CuentaActivoId=@cu",r=>M(r,0),ct,("@e",e),("@as",asiento.Id),("@cu",d.CuentaActivoId));
            if(saldo-asignado<f.Costo)throw new ConflictException("El importe de adquisición supera el saldo contable disponible.");
            await Exec("""
              INSERT INTO ActivosFijosContabilidad(EmpresaId,ActivoFijoId,CompraId,AsientoAdquisicionId,CuentaActivoId,CuentaAcumuladaId,CuentaGastoId,CuentaPerdidaId,
                PerfilFiscalId,PerfilFiscalVersion,PerfilFiscalFuenteSha256,ReferenciaRegla,Metodo,Inicio,VidaMeses,VidaUnidades,Moneda,Decimales,Redondeo,Costo,Residual,
                OperacionId,PayloadSha256,UsuarioId,Responsable,RegistroUtc)
              VALUES(@e,@a,@co,@as,@ca,@cc,@cg,@cp,@pf,@pv,@ph,@rr,@me,@ini,@vm,@vu,@mo,@de,1,@c,@r,@op,@h,@u,@n,UTC_TIMESTAMP(6))
              """,ct,("@e",e),("@a",a),("@co",f.Compra),("@as",asiento.Id),("@ca",d.CuentaActivoId),("@cc",d.CuentaAcumuladaId),("@cg",d.CuentaGastoDepreciacionId),("@cp",d.CuentaPerdidaBajaId),
              ("@pf",perfil.Id),("@pv",perfil.Version),("@ph",fuente.HuellaSha256),("@rr",d.ReferenciaRegla),("@me",d.Metodo),("@ini",d.Inicio),("@vm",d.VidaMeses),("@vu",d.VidaUnidades),("@mo",moneda.Codigo),("@de",moneda.Decimales),("@c",f.Costo),("@r",d.Residual),("@op",d.OperacionId),("@h",hash),("@u",actor),("@n",await Actor(e,actor,ct)));
            var nuevo=await Leer(e,a,ct)??throw new InvalidOperationException("Contrato no persistido.");
            await auditoria.RegistrarEstrictoAsync(ModuloSistema.ActivosFijos,AccionPermiso.Editar,"Configuró valoración contable de activo.",a,"ActivoFijo",valoresNuevos:nuevo);
            return nuevo;
        },ct);
    }

    private async Task<ActivoContableEventoDto?> Replay(int e,int a,string op,string hash,int actor,ActivoContableDto c,CancellationToken ct)
    {
        var row=(await Query("SELECT "+EventoCols+",PayloadSha256,UsuarioId FROM ActivosFijosContabilidadEventos WHERE EmpresaId=@e AND ActivoFijoId=@a AND OperacionId=@op",
            r=>(Evento:Evento(r,c),Hash:S(r,20),Actor:I(r,21)),ct,("@e",e),("@a",a),("@op",op))).SingleOrDefault();
        if(row.Evento is null)return null;
        if(row.Hash!=hash||row.Actor!=actor)throw new ConflictException("La clave de operación corresponde a otra solicitud.");
        return row.Evento;
    }
    private sealed record Saldos(decimal Acumulado,decimal Avance,int Mes,bool Dispuesto);
    private static Saldos Anterior(ActivoContableDto c)=>new(c.Acumulado,c.Avance,c.Mes,c.DispuestoContablemente);
    private async Task<ActivoContableDto> ExigirContrato(int e,int a,CancellationToken ct)=>await Leer(e,a,ct)
        ??throw new ResourceNotFoundException("El activo no tiene un contrato de valoración disponible.");
    private async Task ExigirVersionFecha(ActivoContableDto c,long version,DateOnly fecha,CancellationToken ct)
    {
        if(version!=c.Version)throw new ConflictException("La valoración cambió; recarga antes de continuar.");
        var ultima=await Scalar("SELECT MAX(Fecha) FROM ActivosFijosContabilidadEventos WHERE EmpresaId=@e AND ActivoFijoId=@a",
            r=>r.IsDBNull(0)?(DateOnly?)null:D(r,0),ct,("@e",c.EmpresaId),("@a",c.ActivoId));
        if(fecha<c.Inicio||ultima.HasValue&&fecha<ultima)throw new ConflictException("La fecha contable no puede retroceder.");
    }
    private async Task Vigencia(ActivoContableDto c,CancellationToken ct)
    {
        await Cuentas([c.CuentaActivoId,c.CuentaAcumuladaId,c.CuentaGastoDepreciacionId,c.CuentaPerdidaBajaId],ct);
        var vigente=await Scalar("SELECT COUNT(*) FROM ActivosFijos a WHERE a.EmpresaId=@e AND a.Id=@a AND a.Moneda=@m AND a.ValorAdquisicion=@v AND a.CompraId <=> @co",
            r=>L(r,0),ct,("@e",c.EmpresaId),("@a",c.ActivoId),("@m",c.Moneda),("@v",c.Costo),("@co",c.CompraId));
        if(vigente!=1)throw new ConflictException("La ficha de adquisición no coincide con su contrato.");
        var monedaCfg=await Scalar("SELECT PaisMonedaBaseId,MonedaEspecificacionId,Moneda FROM ConfigEmpresas WHERE EmpresaId=@e FOR UPDATE",
            r=>(NI(r,0),NI(r,1),S(r,2)),ct,("@e",c.EmpresaId));
        var moneda=await monedas.ResumenReferenciaAsync(monedaCfg.Item1,monedaCfg.Item2,monedaCfg.Item3,ct);
        if(moneda.Legado||moneda.Codigo!=c.Moneda||moneda.Decimales!=c.Decimales)
            throw new ConflictException("La moneda contable cambió; requiere conciliación antes de operar.");
        // El catálogo de referencia ya se resolvió con la configuración propia
        // bloqueada en esta transacción; capturar la unidad para SaveChanges
        // canónico de AsientosContables/AsientoDetalles, sin permiso extra de Configuración.
        db.CapturarMonedaOperacion(c.EmpresaId,moneda);
        // La versión fiscal queda congelada para historial. No aplicar una
        // versión diferente ni presumir una nueva regla tributaria.
        if(c.CompraId.HasValue&&await Scalar("SELECT COUNT(*) FROM Compras WHERE EmpresaId=@e AND Id=@co AND Estado='Confirmada' AND Eliminado=0",
            r=>L(r,0),ct,("@e",c.EmpresaId),("@co",c.CompraId))!=1)
            throw new ConflictException("La compra de adquisición no está confirmada.");
        if(await db.AsientosContables.AsNoTracking().AnyAsync(x=>x.TipoDocumentoOrigen=="Contraasiento"&&x.DocumentoOrigenId==c.AsientoAdquisicionId,ct))
            throw new ConflictException("La adquisición está revertida.");
    }
    private async Task<int?> Asiento(ActivoContableDto c,int tipo,DateTime fecha,string motivo,
        IReadOnlyList<CrearAsientoDetalleDto> detalles,int? original,CancellationToken ct)
    {
        if(detalles.Count==0)return null;
        var escritor=new AsientoContableWriter(db,auditoria,transaccional);
        string origen=tipo switch{Depreciacion=>AsientoContableWriter.DepreciacionPatrimonial,Baja=>AsientoContableWriter.BajaPatrimonial,
            Reversion=>AsientoContableWriter.ReversionPatrimonial,_=>throw new InvalidOperationException("Tipo contable inválido.")};
        var ret=await escritor.CrearPatrimonialAsync(new CrearAsientoContableDto{
            Fecha=fecha,Numero=FormattableString.Invariant($"PAT-{c.ActivoId}-{c.Version+1}"),
            Concepto=FormattableString.Invariant($"Activo {c.ActivoId}: {motivo}"),
            DocumentoOrigenId=original??c.ActivoId,TipoDocumentoOrigen=origen,Detalles=detalles.ToList()
        },ct);
        if(!ret.Created)throw new ConflictException("El asiento ya existe sin proyección patrimonial conciliada.");
        return ret.Id;
    }
    private static CrearAsientoDetalleDto Linea(int cuenta,decimal debe,decimal haber,int a)=>
        new(){CuentaContableId=cuenta,Debe=debe,Haber=haber,Referencia=FormattableString.Invariant($"Activo fijo {a}")};
    private async Task<ActivoContableEventoDto> Confirmar(ActivoContableDto c,int actor,int tipo,DateOnly fecha,int periodo,int? asiento,
        long? reversion,long? disposicion,decimal importe,Saldos n,string op,string hash,string motivo,AccionPermiso accion,CancellationToken ct)
    {
        var anterior=Anterior(c);
        await Exec("""
            INSERT INTO ActivosFijosContabilidadEventos(EmpresaId,ActivoFijoId,Tipo,Fecha,PeriodoId,AsientoId,ReversionDeId,EventoDisposicionId,Importe,
              AcumuladoAnterior,AcumuladoNuevo,AvanceAnterior,AvanceNuevo,MesAnterior,MesNuevo,DispuestoAnterior,DispuestoNuevo,
              VersionOrigen,VersionResultado,OperacionId,PayloadSha256,UsuarioId,Responsable,Motivo,RegistroUtc)
            VALUES(@e,@a,@t,@f,@p,@as,@rev,@dis,@im,@aa,@an,@va,@vn,@ma,@mn,@da,@dn,@vo,@vr,@op,@h,@u,@n,@m,UTC_TIMESTAMP(6))
            """,ct,("@e",c.EmpresaId),("@a",c.ActivoId),("@t",tipo),("@f",fecha),("@p",periodo),("@as",asiento),("@rev",reversion),("@dis",disposicion),("@im",importe),
            ("@aa",anterior.Acumulado),("@an",n.Acumulado),("@va",anterior.Avance),("@vn",n.Avance),("@ma",anterior.Mes),("@mn",n.Mes),("@da",anterior.Dispuesto),("@dn",n.Dispuesto),
            ("@vo",c.Version),("@vr",c.Version+1),("@op",op),("@h",hash),("@u",actor),("@n",await Actor(c.EmpresaId,actor,ct)),("@m",motivo));
        await Exec("UPDATE ActivosFijosContabilidad SET Acumulado=@ac,Avance=@av,Mes=@mes,Dispuesto=@dis,Version=Version+1 WHERE EmpresaId=@e AND ActivoFijoId=@a AND Version=@v",
            ct,("@ac",n.Acumulado),("@av",n.Avance),("@mes",n.Mes),("@dis",n.Dispuesto),("@e",c.EmpresaId),("@a",c.ActivoId),("@v",c.Version));
        var result=await Scalar("SELECT "+EventoCols+" FROM ActivosFijosContabilidadEventos WHERE EmpresaId=@e AND ActivoFijoId=@a AND OperacionId=@op",
            r=>Evento(r,c),ct,("@e",c.EmpresaId),("@a",c.ActivoId),("@op",op));
        var read=await ExigirContrato(c.EmpresaId,c.ActivoId,ct);
        if(Anterior(read)!=n||read.Version!=result.Version)throw new ConflictException("El historial no coincide con el saldo contable.");
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.ActivosFijos,accion,"Registró valoración patrimonial explícita.",
            c.ActivoId,"ActivoFijo",anterior,result,motivo);
        return result;
    }
    public Task<ActivoContableEventoDto> DepreciarAsync(int e,int a,RegistrarDepreciacionActivoDto dto,CancellationToken ct)
    {
        var d=dto with{OperacionId=Operacion(dto.OperacionId),Motivo=Texto(dto.Motivo,350)};
        var hash=Hash(new{Tipo=Depreciacion,Datos=d});
        return Mutar(e,AccionPermiso.CambiarEstado,AccionPermiso.Crear,async actor=>{
            var c=await ExigirContrato(e,a,ct);
            var replay=await Replay(e,a,d.OperacionId,hash,actor,c,ct);if(replay is not null)return replay;
            await ExigirVersionFecha(c,d.Version,d.Fecha,ct);
            if(c.DispuestoContablemente)throw new ConflictException("El activo ya fue dado de baja contablemente.");
            var bajaFisica=await Scalar("SELECT MAX(Fecha) FROM ActivosFijosEventos WHERE EmpresaId=@e AND ActivoFijoId=@a AND Tipo=10",
                r=>r.IsDBNull(0)?(DateOnly?)null:D(r,0),ct,("@e",e),("@a",a));
            if(bajaFisica.HasValue&&d.Fecha>bajaFisica.Value)throw new ConflictException("No se deprecia después de la disposición física.");
            var (p,instante)=await Periodo(e,d.Fecha,ct);
            await Vigencia(c,ct);
            ActivoContablePolicy.Depreciacion calculo;
            try
            {
                var contrato=Policy(c);
                calculo=c.Metodo==ActivoContablePolicy.LineaRectaMensual&&!d.Unidades.HasValue
                    ?ActivoContablePolicy.Mensual(contrato,c.Mes,c.Acumulado,d.Fecha)
                    :c.Metodo==ActivoContablePolicy.UnidadesProduccion&&d.Unidades.HasValue
                        ?ActivoContablePolicy.Unidades(contrato,c.Avance,c.Acumulado,d.Unidades.Value,d.Fecha)
                        :throw new ArgumentException("La operación no corresponde al método contratado.");
            }
            catch(ArgumentException ex){throw new BusinessRuleException(ex.Message);}
            List<CrearAsientoDetalleDto> lineas=calculo.Importe==0?[]:
                [Linea(c.CuentaGastoDepreciacionId,calculo.Importe,0,a),Linea(c.CuentaAcumuladaId,0,calculo.Importe,a)];
            int? asiento=await Asiento(c,Depreciacion,instante,d.Motivo,lineas,null,ct);
            return await Confirmar(c,actor,Depreciacion,d.Fecha,p.Id,asiento,null,null,calculo.Importe,
                new(calculo.Acumulado,calculo.Avance,calculo.Mes,false),d.OperacionId,hash,d.Motivo,AccionPermiso.CambiarEstado,ct);
        },ct);
    }
    public Task<ActivoContableEventoDto> DisponerAsync(int e,int a,RegistrarBajaContableActivoDto dto,CancellationToken ct)
    {
        var d=dto with{OperacionId=Operacion(dto.OperacionId),Motivo=Texto(dto.Motivo,350)};
        var hash=Hash(new{Tipo=Baja,Datos=d});
        return Mutar(e,AccionPermiso.Confirmar,AccionPermiso.Crear,async actor=>{
            var c=await ExigirContrato(e,a,ct);
            var replay=await Replay(e,a,d.OperacionId,hash,actor,c,ct);if(replay is not null)return replay;
            await ExigirVersionFecha(c,d.Version,d.Fecha,ct);
            if(c.DispuestoContablemente||d.EventoDisposicionId<=0)throw new ConflictException("La disposición contable no está disponible.");
            var fisica=await Query("""
                SELECT ev.Fecha FROM ActivosFijosEventos ev JOIN ActivosFijosCiclos ci ON ci.EmpresaId=ev.EmpresaId AND ci.ActivoFijoId=ev.ActivoFijoId AND ci.UltimoEventoId=ev.Id
                WHERE ev.EmpresaId=@e AND ev.ActivoFijoId=@a AND ev.Id=@id AND ev.Tipo=10 AND ci.Estado=4
                """,r=>D(r,0),ct,("@e",e),("@a",a),("@id",d.EventoDisposicionId));
            if(fisica.Count!=1||fisica.Single()>d.Fecha)throw new ConflictException("Primero acredita la disposición física del mismo activo.");
            var (p,instante)=await Periodo(e,d.Fecha,ct);
            await Vigencia(c,ct);
            var calculo=ActivoContablePolicy.Disponer(Policy(c),c.Acumulado);
            var lineas=new List<CrearAsientoDetalleDto>();
            if(calculo.DepreciacionAcumulada>0)lineas.Add(Linea(c.CuentaAcumuladaId,calculo.DepreciacionAcumulada,0,a));
            if(calculo.ValorLibro>0)lineas.Add(Linea(c.CuentaPerdidaBajaId,calculo.ValorLibro,0,a));
            lineas.Add(Linea(c.CuentaActivoId,0,calculo.Costo,a));
            var asiento=await Asiento(c,Baja,instante,d.Motivo,lineas,null,ct);
            return await Confirmar(c,actor,Baja,d.Fecha,p.Id,asiento,null,d.EventoDisposicionId,calculo.Costo,
                Anterior(c) with{Dispuesto=true},d.OperacionId,hash,d.Motivo,AccionPermiso.Confirmar,ct);
        },ct);
    }
    public Task<ActivoContableEventoDto> RevertirAsync(int e,int a,RevertirActivoContableDto dto,CancellationToken ct)
    {
        var d=dto with{OperacionId=Operacion(dto.OperacionId),Motivo=Texto(dto.Motivo,350)};
        var hash=Hash(new{Tipo=Reversion,Datos=d});
        return Mutar(e,AccionPermiso.Confirmar,AccionPermiso.Anular,async actor=>{
            var c=await ExigirContrato(e,a,ct);
            var replay=await Replay(e,a,d.OperacionId,hash,actor,c,ct);if(replay is not null)return replay;
            await ExigirVersionFecha(c,d.Version,d.Fecha,ct);
            var candidatos=await Query("SELECT "+EventoCols+" FROM ActivosFijosContabilidadEventos ev WHERE ev.EmpresaId=@e AND ev.ActivoFijoId=@a AND ev.Tipo IN(1,2) AND NOT EXISTS(SELECT 1 FROM ActivosFijosContabilidadEventos rev WHERE rev.EmpresaId=ev.EmpresaId AND rev.ActivoFijoId=ev.ActivoFijoId AND rev.ReversionDeId=ev.Id) ORDER BY ev.VersionResultado DESC LIMIT 1",
                r=>Evento(r,c),ct,("@e",e),("@a",a));
            var original=candidatos.SingleOrDefault();
            if(original is null||original.Id!=d.EventoId||original.Fecha>d.Fecha||
                Anterior(c)!=new Saldos(original.AcumuladoNuevo,original.AvanceNuevo,original.MesNuevo,original.DispuestoNuevo))
                throw new ConflictException("Sólo se puede revertir el último movimiento contable vigente.");
            var (p,instante)=await Periodo(e,d.Fecha,ct);
            await Vigencia(c,ct);
            var lineas=new List<CrearAsientoDetalleDto>();
            if(original.AsientoId.HasValue)
            {
                var asiento=await db.AsientosContables.AsNoTracking().Include(x=>x.Detalles).SingleOrDefaultAsync(x=>x.Id==original.AsientoId,ct)
                    ??throw new ResourceNotFoundException("Asiento original no disponible.");
                if(asiento.DocumentoOrigenId!=a||asiento.TipoDocumentoOrigen!=(original.Tipo==Baja?AsientoContableWriter.BajaPatrimonial:AsientoContableWriter.DepreciacionPatrimonial)||
                    !asiento.EstaCuadrado()||await db.AsientosContables.AnyAsync(x=>x.DocumentoOrigenId==asiento.Id&&(x.TipoDocumentoOrigen=="Contraasiento"||x.TipoDocumentoOrigen==AsientoContableWriter.ReversionPatrimonial),ct))
                    throw new ConflictException("Asiento original no conciliado o revertido.");
                lineas=asiento.Detalles.Select(x=>new CrearAsientoDetalleDto{CuentaContableId=x.CuentaContableId,Debe=x.Haber,Haber=x.Debe,Referencia=x.Referencia}).ToList();
            }
            var nuevo=await Asiento(c,Reversion,instante,d.Motivo,lineas,original.AsientoId,ct);
            return await Confirmar(c,actor,Reversion,d.Fecha,p.Id,nuevo,original.Id,null,original.Importe,
                new(original.AcumuladoAnterior,original.AvanceAnterior,original.MesAnterior,original.DispuestoAnterior),d.OperacionId,hash,d.Motivo,AccionPermiso.Confirmar,ct);
        },ct);
    }
}
