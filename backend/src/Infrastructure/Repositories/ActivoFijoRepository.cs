using System.Data;
using System.Data.Common;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

/// <summary>SQL de superficie cerrada con parámetros y autoridad por empresa en cada consulta.</summary>
public sealed class ActivoFijoRepository(AppDbContext db,IMonedaBaseService monedas,TimeProvider hora):IActivoFijoRepository
{
    private const string TipoCols="Id,Codigo,Nombre,Clase,ExigeSerie,ExigePlaca,Activo,Version,EmpresaId";
    private const string ActivoCols="""
      a.Id,a.TipoId,t.Nombre,a.Codigo,a.Nombre,a.Serie,a.Placa,a.FechaAdquisicion,a.ValorAdquisicion,a.Moneda,a.Condicion,
      a.SucursalId,s.Nombre,a.AlmacenId,w.Nombre,a.UbicacionAlmacenId,l.Nombre,a.CustodioUsuarioId,u.NombreCompleto,
      a.GarantiaHasta,a.CompraId,c.NumeroCompra,a.ReferenciaOrigen,a.Descripcion,a.Activo,a.Version,a.EmpresaId
      """;
    private const string ActivoJoins="""
      FROM ActivosFijos a
      JOIN TiposActivosFijos t ON t.EmpresaId=a.EmpresaId AND t.Id=a.TipoId
      JOIN Sucursales s ON s.EmpresaId=a.EmpresaId AND s.Id=a.SucursalId
      JOIN UsuarioEmpresas m ON m.EmpresaId=a.EmpresaId AND m.UsuarioId=a.CustodioUsuarioId
      JOIN Usuarios u ON u.Id=m.UsuarioId
      LEFT JOIN Almacenes w ON w.Id=a.AlmacenId AND w.SucursalId=s.Id
      LEFT JOIN UbicacionesAlmacen l ON l.Id=a.UbicacionAlmacenId AND l.AlmacenId=w.Id
      LEFT JOIN Compras c ON c.EmpresaId=a.EmpresaId AND c.Id=a.CompraId
      """;
    private static readonly string TipoBusqueda=" WHERE EmpresaId=@e AND (@q='' OR LOCATE(@q,Codigo)>0 OR LOCATE(@q,Nombre)>0)";
    private static readonly string ActivoBusqueda=" WHERE a.EmpresaId=@e AND (@q='' OR LOCATE(@q,a.Codigo)>0 OR LOCATE(@q,a.Nombre)>0 OR LOCATE(@q,COALESCE(a.Serie,''))>0 OR LOCATE(@q,COALESCE(a.Placa,''))>0)";
    private void Scope(int e)
    {if(e<=0||db.AuthorizedEmpresaId!=e)throw new ForbiddenAccessException("No hay contexto patrimonial autorizado.");}
    private static (string,object?)[] P(params (string,object?)[] p)=>p;
    private DbCommand Command(string sql,(string,object?)[] parameters)
    {
        var cmd=db.Database.GetDbConnection().CreateCommand();cmd.CommandText=sql;
        if(db.Database.CurrentTransaction is { } tx)cmd.Transaction=tx.GetDbTransaction();
        foreach(var (name,value) in parameters){var p=cmd.CreateParameter();p.ParameterName=name;p.Value=value switch{DateOnly d=>d.ToDateTime(TimeOnly.MinValue),null=>DBNull.Value,_=>value};cmd.Parameters.Add(p);}
        return cmd;
    }
    private async Task<List<T>> Query<T>(string sql,Func<DbDataReader,T> map,CancellationToken ct,params (string,object?)[] args)
    {
        var cn=db.Database.GetDbConnection();var own=cn.State!=ConnectionState.Open;if(own)await cn.OpenAsync(ct);
        try{await using var cmd=Command(sql,args);await using var rd=await cmd.ExecuteReaderAsync(ct);var list=new List<T>();
            while(await rd.ReadAsync(ct))list.Add(map(rd));return list;}
        finally{if(own)await cn.CloseAsync();}
    }
    private async Task<int> Exec(string sql,CancellationToken ct,params (string,object?)[] args)
    {if(db.Database.CurrentTransaction is null)throw new InvalidOperationException("Escritura patrimonial sin transacción.");
        await using var cmd=Command(sql,args);return await cmd.ExecuteNonQueryAsync(ct);}
    private async Task<T> Scalar<T>(string sql,Func<DbDataReader,T> mapper,CancellationToken ct,params (string,object?)[] args)=>
        (await Query(sql,mapper,ct,args)).Single();
    private static int I(DbDataReader r,int i)=>Convert.ToInt32(r.GetValue(i),CultureInfo.InvariantCulture);
    private static long L(DbDataReader r,int i)=>Convert.ToInt64(r.GetValue(i),CultureInfo.InvariantCulture);
    private static string S(DbDataReader r,int i)=>r.GetString(i);
    private static string? NS(DbDataReader r,int i)=>r.IsDBNull(i)?null:S(r,i);
    private static int? NI(DbDataReader r,int i)=>r.IsDBNull(i)?null:I(r,i);
    private static DateOnly D(DbDataReader r,int i)=>DateOnly.FromDateTime(r.GetDateTime(i));
    private static DateOnly? ND(DbDataReader r,int i)=>r.IsDBNull(i)?null:D(r,i);
    private static bool B(DbDataReader r,int i)=>Convert.ToBoolean(r.GetValue(i),CultureInfo.InvariantCulture);
    private static TipoActivoFijoDto MapTipo(DbDataReader r)=>new(I(r,0),S(r,1),S(r,2),I(r,3),B(r,4),B(r,5),B(r,6),L(r,7),I(r,8));
    private static ActivoFijoDto MapActivo(DbDataReader r)=>new(I(r,0),I(r,1),S(r,2),S(r,3),S(r,4),NS(r,5),NS(r,6),D(r,7),r.GetDecimal(8),S(r,9),I(r,10),
        I(r,11),S(r,12),NI(r,13),NS(r,14),NI(r,15),NS(r,16),I(r,17),S(r,18),ND(r,19),NI(r,20),NS(r,21),NS(r,22),NS(r,23),B(r,24),L(r,25),I(r,26));
    private async Task<TipoActivoFijoDto?> Tipo(int e,int id,CancellationToken ct)=>(await Query(
        "SELECT "+TipoCols+" FROM TiposActivosFijos WHERE EmpresaId=@e AND Id=@id",MapTipo,ct,("@e",e),("@id",id))).SingleOrDefault();
    public async Task<TipoActivoFijoDto?> ObtenerTipoAsync(int e,int id,CancellationToken ct){Scope(e);return await Tipo(e,id,ct);}
    public async Task<ActivoFijoDto?> ObtenerAsync(int e,int id,CancellationToken ct)
    {Scope(e);return (await Query("SELECT "+ActivoCols+" "+ActivoJoins+" WHERE a.EmpresaId=@e AND a.Id=@id",MapActivo,ct,("@e",e),("@id",id))).SingleOrDefault();}
    public async Task<PagedResult<TipoActivoFijoDto>> TiposAsync(int e,int pagina,int tamano,string q,CancellationToken ct)
    {
        Scope(e);int total=await Scalar("SELECT COUNT(*) FROM TiposActivosFijos"+TipoBusqueda,r=>I(r,0),ct,("@e",e),("@q",q));
        var items=await Query("SELECT "+TipoCols+" FROM TiposActivosFijos"+TipoBusqueda+" ORDER BY Nombre,Id LIMIT @n OFFSET @o",MapTipo,ct,("@e",e),("@q",q),("@n",tamano),("@o",(pagina-1)*tamano));
        return new(){Items=items,Page=pagina,PageSize=tamano,TotalCount=total};
    }
    public async Task<PagedResult<ActivoFijoDto>> PaginaAsync(int e,int pagina,int tamano,string q,CancellationToken ct)
    {
        Scope(e);int total=await Scalar("SELECT COUNT(*) FROM ActivosFijos a"+ActivoBusqueda,r=>I(r,0),ct,("@e",e),("@q",q));
        var items=await Query("SELECT "+ActivoCols+" "+ActivoJoins+ActivoBusqueda+" ORDER BY a.Codigo,a.Id LIMIT @n OFFSET @o",MapActivo,ct,("@e",e),("@q",q),("@n",tamano),("@o",(pagina-1)*tamano));
        return new(){Items=items,Page=pagina,PageSize=tamano,TotalCount=total};
    }
    public async Task<ReferenciasActivoFijoDto> ReferenciasAsync(int e,string clase,int? padre,int? seleccionado,int pagina,int tamano,string q,CancellationToken ct)
    {
        Scope(e);
        var (id,nombre,padreExpr,from,where)=clase switch{
            "sucursales"=>("s.Id","s.Nombre","NULL","Sucursales s","s.EmpresaId=@e AND s.Activa=1 AND s.Eliminado=0"),
            "almacenes"=>("a.Id","a.Nombre","a.SucursalId","Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId","s.EmpresaId=@e AND s.Activa=1 AND s.Eliminado=0 AND a.Activo=1 AND a.Eliminado=0 AND a.SucursalId=@padre"),
            "ubicaciones"=>("u.Id","u.Nombre","u.AlmacenId","UbicacionesAlmacen u JOIN Almacenes a ON a.Id=u.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId","s.EmpresaId=@e AND s.Activa=1 AND s.Eliminado=0 AND a.Activo=1 AND a.Eliminado=0 AND u.Activa=1 AND u.Eliminado=0 AND u.AlmacenId=@padre"),
            "custodios"=>("u.Id","u.NombreCompleto","NULL","Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id","m.EmpresaId=@e AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0"),
            "compras"=>("c.Id","c.NumeroCompra","NULL","Compras c","c.EmpresaId=@e AND c.Estado='Confirmada' AND c.Eliminado=0"),
            _=>throw new BusinessRuleException("Referencia inválida.")};
        var pred=" FROM "+from+" WHERE ("+where+")";
        var busca=pred+" AND (@q='' OR LOCATE(@q,"+nombre+")>0)";
        var projection="SELECT "+id+","+nombre+","+padreExpr;
        OpcionActivoFijoDto Map(DbDataReader r)=>new(I(r,0),S(r,1),NI(r,2));
        var total=await Scalar("SELECT COUNT(*)"+busca,r=>I(r,0),ct,("@e",e),("@padre",padre),("@q",q));
        var rows=await Query(projection+busca+" ORDER BY "+nombre+","+id+" LIMIT @n OFFSET @o",Map,ct,("@e",e),("@padre",padre),("@q",q),("@n",tamano),("@o",(pagina-1)*tamano));
        var selected=seleccionado is null?null:(await Query(projection+pred+" AND "+id+"=@sel",Map,ct,("@e",e),("@padre",padre),("@sel",seleccionado))).SingleOrDefault();
        return new(new(){Items=rows,Page=pagina,PageSize=tamano,TotalCount=total},selected);
    }
    public async Task<OpcionesActivoFijoDto> OpcionesAsync(int e,CancellationToken ct)
    {
        Scope(e);var suc=await Query("SELECT Id,Nombre FROM Sucursales WHERE EmpresaId=@e AND Activa=1 AND Eliminado=0 ORDER BY Nombre,Id LIMIT 50",r=>new OpcionActivoFijoDto(I(r,0),S(r,1)),ct,("@e",e));
        var alm=await Query("SELECT a.Id,a.Nombre,a.SucursalId FROM Almacenes a JOIN Sucursales s ON s.Id=a.SucursalId WHERE s.EmpresaId=@e AND s.Activa=1 AND s.Eliminado=0 AND a.Activo=1 AND a.Eliminado=0 ORDER BY a.Nombre,a.Id LIMIT 50",r=>new OpcionActivoFijoDto(I(r,0),S(r,1),I(r,2)),ct,("@e",e));
        var ubi=await Query("SELECT u.Id,u.Nombre,u.AlmacenId FROM UbicacionesAlmacen u JOIN Almacenes a ON a.Id=u.AlmacenId JOIN Sucursales s ON s.Id=a.SucursalId WHERE s.EmpresaId=@e AND s.Activa=1 AND s.Eliminado=0 AND a.Activo=1 AND a.Eliminado=0 AND u.Activa=1 AND u.Eliminado=0 ORDER BY u.Nombre,u.Id LIMIT 50",r=>new OpcionActivoFijoDto(I(r,0),S(r,1),I(r,2)),ct,("@e",e));
        var cus=await Query("SELECT u.Id,u.NombreCompleto FROM Usuarios u JOIN UsuarioEmpresas m ON m.UsuarioId=u.Id WHERE m.EmpresaId=@e AND m.Activa=1 AND u.Activo=1 AND u.Eliminado=0 AND u.Bloqueado=0 ORDER BY u.NombreCompleto,u.Id LIMIT 50",r=>new OpcionActivoFijoDto(I(r,0),S(r,1)),ct,("@e",e));
        return new(suc,alm,ubi,cus,(await monedas.ResolverEmpresaAsync(e,ct)).Codigo);
    }
    private async Task<T> Mutar<T>(int e,Func<CancellationToken,Task> autorizar,Func<Task<T>> f,CancellationToken ct)
    {
        Scope(e);await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        try{
            var guard=await Query("SELECT Id FROM Empresas WHERE Id=@e AND Activa=1 AND Eliminado=0 FOR UPDATE",r=>I(r,0),ct,("@e",e));
            if(guard.Count!=1)throw new ForbiddenAccessException("Empresa patrimonial no disponible.");
            await autorizar(ct);Scope(e);
            var result=await f();await tx.CommitAsync(ct);return result;
        }catch(MySqlException x) when(x.Number is 1062 or 1205 or 1213){
            throw new ConflictException("Identificador registrado o versión modificada; recarga antes de guardar.");
        }
    }
    private static void Version(long? recibida,long actual)
    {if((recibida??0)!=actual)throw new ConflictException("El registro cambió; recarga antes de guardar.");}
    private async Task<int> NuevoId(CancellationToken ct)=>await Scalar("SELECT LAST_INSERT_ID()",r=>I(r,0),ct);
    private static void Uno(int n){if(n!=1)throw new ConflictException("Registro modificado; recarga antes de guardar.");}
    public Task<TipoActivoFijoDto> GuardarTipoAsync(int e,int? id,GuardarTipoActivoFijoDto dto,Func<CancellationToken,Task> auth,Func<TipoActivoFijoDto?,TipoActivoFijoDto,Task> audit,CancellationToken ct)=>
        Mutar(e,auth,async()=>{
            var previo=id.HasValue?await Tipo(e,id.Value,ct):null;
            if(id.HasValue&&previo is null)throw new BusinessRuleException("Categoría no disponible.");
            Version(dto.Version,previo?.Version??0);
            if(previo is not null&&!previo.Activo)throw new BusinessRuleException("Activa la categoría antes de editarla.");
            if(previo is not null&&(previo.Clase!=dto.Clase||previo.ExigeSerie!=dto.ExigeSerie||previo.ExigePlaca!=dto.ExigePlaca)&&
               await Scalar("SELECT COUNT(*) FROM ActivosFijos WHERE EmpresaId=@e AND TipoId=@id",r=>L(r,0),ct,("@e",e),("@id",id))!=0)
                throw new BusinessRuleException("La categoría tiene activos históricos; no se cambia su contrato de identidad.");
            if(id is null){Uno(await Exec("INSERT INTO TiposActivosFijos(EmpresaId,Codigo,Nombre,Clase,ExigeSerie,ExigePlaca,Activo,Version,FechaCreacion,FechaActualizacion) VALUES(@e,@c,@n,@cl,@s,@p,1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))",ct,("@e",e),("@c",dto.Codigo),("@n",dto.Nombre),("@cl",dto.Clase),("@s",dto.ExigeSerie),("@p",dto.ExigePlaca)));id=await NuevoId(ct);}
            else Uno(await Exec("UPDATE TiposActivosFijos SET Codigo=@c,Nombre=@n,Clase=@cl,ExigeSerie=@s,ExigePlaca=@p,Version=Version+1,FechaActualizacion=UTC_TIMESTAMP(6) WHERE EmpresaId=@e AND Id=@id AND Version=@v",ct,("@e",e),("@id",id),("@c",dto.Codigo),("@n",dto.Nombre),("@cl",dto.Clase),("@s",dto.ExigeSerie),("@p",dto.ExigePlaca),("@v",dto.Version)));
            var nuevo=await Tipo(e,id!.Value,ct)??throw new InvalidOperationException("Categoría no persistida.");await audit(previo,nuevo);return nuevo;
        },ct);
    public Task<TipoActivoFijoDto> EstadoTipoAsync(int e,int id,bool activo,long version,Func<CancellationToken,Task> auth,Func<TipoActivoFijoDto?,TipoActivoFijoDto,Task> audit,CancellationToken ct)=>
        Mutar(e,auth,async()=>{
            var previo=await Tipo(e,id,ct)??throw new BusinessRuleException("Categoría no disponible.");
            if(previo.Activo==activo)return previo;Version(version,previo.Version);
            if(!activo&&await Scalar("SELECT COUNT(*) FROM ActivosFijos WHERE EmpresaId=@e AND TipoId=@id AND Activo=1",r=>L(r,0),ct,("@e",e),("@id",id))>0)
                throw new BusinessRuleException("La categoría tiene activos habilitados.");
            Uno(await Exec("UPDATE TiposActivosFijos SET Activo=@a,Version=Version+1,FechaActualizacion=UTC_TIMESTAMP(6) WHERE EmpresaId=@e AND Id=@id AND Version=@v",ct,("@e",e),("@id",id),("@a",activo),("@v",version)));
            var nuevo=await Tipo(e,id,ct)??throw new InvalidOperationException("Categoría no persistida.");await audit(previo,nuevo);return nuevo;
        },ct);
    private async Task ValidarRelaciones(int e,GuardarActivoFijoDto d,TipoActivoFijoDto t,string moneda,CancellationToken ct)
    {
        if(!t.Activo)throw new BusinessRuleException("Categoría no disponible.");
        var fecha=CalendarioEmpresa.FechaCivil(hora.GetUtcNow(),await CalendarioEmpresa.ZonaAsync(db,e,true,ct));
        try{ActivoFijoPolicy.ValidarActivo(t.Clase,t.ExigeSerie,t.ExigePlaca,d.Serie,d.Placa,d.FechaAdquisicion,fecha,d.GarantiaHasta,d.ValorAdquisicion,moneda,moneda,d.Condicion,d.SucursalId,d.AlmacenId,d.UbicacionAlmacenId,d.CustodioUsuarioId,d.CompraId,d.ReferenciaOrigen);}
        catch(ArgumentException x){throw new BusinessRuleException(x.Message);}
        var suc=await db.Set<Sucursal>().AsNoTracking().AnyAsync(x=>x.Id==d.SucursalId && x.EmpresaId==e && x.Activa && !x.Eliminado,ct);
        var ubi=!d.UbicacionAlmacenId.HasValue||await db.Set<UbicacionAlmacen>().AsNoTracking().AnyAsync(x=>x.Id==d.UbicacionAlmacenId&&x.AlmacenId==d.AlmacenId&&x.Activa&&!x.Eliminado&&x.Almacen.SucursalId==d.SucursalId&&x.Almacen.Activo&&!x.Almacen.Eliminado&&x.Almacen.Sucursal.EmpresaId==e,ct);
        var cust=await Scalar("SELECT COUNT(*) FROM UsuarioEmpresas m JOIN Usuarios u ON u.Id=m.UsuarioId WHERE m.EmpresaId=@e AND m.UsuarioId=@u AND m.Activa=1 AND u.Activo=1 AND u.Bloqueado=0 AND u.Eliminado=0",r=>L(r,0),ct,("@e",e),("@u",d.CustodioUsuarioId))==1;
        var compra=!d.CompraId.HasValue||await db.Set<Compra>().AsNoTracking().AnyAsync(x=>x.Id==d.CompraId&&EF.Property<int?>(x,"EmpresaId")==e&&x.Estado==EstadoDocumento.Confirmada&&!x.Eliminado,ct);
        if(!suc||!ubi||!cust||!compra)throw new BusinessRuleException("La ubicación, custodio o documento no está disponible en esta empresa.");
        if(d.Serie is not null&&await db.Set<SerieInventario>().AsNoTracking().AnyAsync(x=>x.NumeroSerie==d.Serie&&EF.Property<int?>(x.ProductoVariante,"EmpresaId")==e,ct))
            throw new BusinessRuleException("Esta serie pertenece al inventario; se requiere una conversión causal acreditada, no un alta patrimonial independiente.");
    }
    private static (string,object?)[] Datos(int e,int? id,GuardarActivoFijoDto d,string moneda)=>P(
        ("@e",e),("@id",id),("@t",d.TipoId),("@c",d.Codigo),("@n",d.Nombre),("@s",d.Serie),("@p",d.Placa),
        ("@f",d.FechaAdquisicion),("@val",d.ValorAdquisicion),("@m",moneda),("@cond",d.Condicion),("@suc",d.SucursalId),("@alm",d.AlmacenId),
        ("@ubi",d.UbicacionAlmacenId),("@cus",d.CustodioUsuarioId),("@gar",d.GarantiaHasta),("@comp",d.CompraId),("@ref",d.ReferenciaOrigen),("@desc",d.Descripcion),("@v",d.Version));
    public Task<ActivoFijoDto> GuardarAsync(int e,int? id,GuardarActivoFijoDto d,Func<CancellationToken,Task> auth,Func<ActivoFijoDto?,ActivoFijoDto,Task> audit,CancellationToken ct)=>
        Mutar(e,auth,async()=>{
            var previo=id.HasValue?await ObtenerAsync(e,id.Value,ct):null;
            if(id.HasValue&&previo is null)throw new BusinessRuleException("Activo no disponible.");
            Version(d.Version,previo?.Version??0);
            if(previo is not null&&!previo.Activo)throw new BusinessRuleException("Activa el registro antes de editar.");
            var t=await Tipo(e,d.TipoId,ct)??throw new BusinessRuleException("Categoría no disponible.");
            var moneda=previo?.Moneda??(await monedas.ResolverEmpresaAsync(e,ct)).Codigo;
            await ValidarRelaciones(e,d,t,moneda,ct);
            if(id is null){Uno(await Exec("""
                INSERT INTO ActivosFijos(EmpresaId,TipoId,Codigo,Nombre,Serie,Placa,FechaAdquisicion,ValorAdquisicion,Moneda,Condicion,SucursalId,AlmacenId,UbicacionAlmacenId,CustodioUsuarioId,GarantiaHasta,CompraId,ReferenciaOrigen,Descripcion,Activo,Version,FechaCreacion,FechaActualizacion)
                VALUES(@e,@t,@c,@n,@s,@p,@f,@val,@m,@cond,@suc,@alm,@ubi,@cus,@gar,@comp,@ref,@desc,1,1,UTC_TIMESTAMP(6),UTC_TIMESTAMP(6))
                """,ct,Datos(e,id,d,moneda)));id=await NuevoId(ct);}
            else Uno(await Exec("""
                UPDATE ActivosFijos SET TipoId=@t,Codigo=@c,Nombre=@n,Serie=@s,Placa=@p,FechaAdquisicion=@f,ValorAdquisicion=@val,Condicion=@cond,
                 SucursalId=@suc,AlmacenId=@alm,UbicacionAlmacenId=@ubi,CustodioUsuarioId=@cus,GarantiaHasta=@gar,CompraId=@comp,ReferenciaOrigen=@ref,Descripcion=@desc,
                 Version=Version+1,FechaActualizacion=UTC_TIMESTAMP(6) WHERE EmpresaId=@e AND Id=@id AND Version=@v
                """,ct,Datos(e,id,d,moneda)));
            var nuevo=await ObtenerAsync(e,id!.Value,ct)??throw new InvalidOperationException("Activo no persistido.");await audit(previo,nuevo);return nuevo;
        },ct);
    public Task<ActivoFijoDto> EstadoAsync(int e,int id,bool activo,long version,Func<CancellationToken,Task> auth,Func<ActivoFijoDto?,ActivoFijoDto,Task> audit,CancellationToken ct)=>
        Mutar(e,auth,async()=>{
            var previo=await ObtenerAsync(e,id,ct)??throw new BusinessRuleException("Activo no disponible.");
            if(previo.Activo==activo)return previo;Version(version,previo.Version);
            if(activo){
                var t=await Tipo(e,previo.TipoId,ct)??throw new BusinessRuleException("Categoría no disponible.");
                var d=new GuardarActivoFijoDto(previo.TipoId,previo.Codigo,previo.Nombre,previo.Serie,previo.Placa,previo.FechaAdquisicion,previo.ValorAdquisicion,previo.Condicion,previo.SucursalId,previo.AlmacenId,previo.UbicacionAlmacenId,previo.CustodioUsuarioId,previo.GarantiaHasta,previo.CompraId,previo.ReferenciaOrigen,previo.Descripcion,previo.Version);
                await ValidarRelaciones(e,d,t,previo.Moneda,ct);
            }
            Uno(await Exec("UPDATE ActivosFijos SET Activo=@a,Version=Version+1,FechaActualizacion=UTC_TIMESTAMP(6) WHERE EmpresaId=@e AND Id=@id AND Version=@v",ct,("@e",e),("@id",id),("@a",activo),("@v",version)));
            var nuevo=await ObtenerAsync(e,id,ct)??throw new InvalidOperationException("Activo no persistido.");await audit(previo,nuevo);return nuevo;
        },ct);
}
