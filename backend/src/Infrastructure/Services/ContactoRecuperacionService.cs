using System.Data;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class EntregaVerificacionContactoDeshabilitada : IEntregaVerificacionContacto
{
    public bool Habilitada(CanalContactoRecuperacion canal,int? empresaId)=>false;
    public Task EntregarAsync(CanalContactoRecuperacion canal,int? empresaId,string destinoCanonico,Guid desafioId,string comprobante,CancellationToken ct)
        =>throw new BusinessRuleException("El canal de verificación aún no está disponible.");
}

public sealed class ContactoRecuperacionService(
    AppDbContext db,ICurrentUserService current,IHttpContextAccessor http,
    IContactoTelefonicoService telefonia,ContactoRecuperacionClaves claves,
    IEntregaVerificacionContacto entrega,TimeProvider reloj)
    : IContactoRecuperacionPersonalService,IContactoRecuperacionClienteService
{
    private const string ConsentimientoVigente="recuperacion-contacto-v1";
    private ContactoRecuperacionCiclo Ciclo=>new(claves);
    private DateTime Ahora=>reloj.GetUtcNow().UtcDateTime;
    private sealed record Dueño(int Empresa,int Id,int Sesion,string Hash);
    private IsolationLevel Aislamiento=>db.Database.ProviderName?.Contains("Sqlite",StringComparison.OrdinalIgnoreCase)==true?IsolationLevel.Serializable:IsolationLevel.ReadCommitted;
    private static ForbiddenAccessException Denegado()=>new("Identidad de recuperación no autorizada.");
    private static BusinessRuleException NoConfirmado()=>new("No se pudo confirmar el contacto. Solicita una nueva verificación si corresponde.");

    // El lock serializa todos los cambios de un propietario, incluso canales distintos.
    // La consulta usa exclusivamente tablas y columnas constantes y parámetros.
    private async Task BloquearAsync(int empresa,int id,CancellationToken ct)
    {
        if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)!=true &&
           db.Database.ProviderName?.Contains("MySql",StringComparison.OrdinalIgnoreCase)!=true)return;
        await using var cmd=db.Database.GetDbConnection().CreateCommand();
        cmd.Transaction=db.Database.CurrentTransaction?.GetDbTransaction()??throw new InvalidOperationException("Transacción requerida.");
        cmd.CommandText=empresa==0
            ?"SELECT Id FROM Usuarios WHERE Id=@id FOR UPDATE"
            :"SELECT Id FROM TiendaCuentasCliente WHERE EmpresaId=@empresa AND Id=@id FOR UPDATE";
        var p=cmd.CreateParameter();p.ParameterName="@id";p.Value=id;cmd.Parameters.Add(p);
        if(empresa>0){p=cmd.CreateParameter();p.ParameterName="@empresa";p.Value=empresa;cmd.Parameters.Add(p);}
        if(await cmd.ExecuteScalarAsync(ct) is null)throw Denegado();
    }

    private async Task<Dueño> ResolverPersonalAsync(bool lockOwner,CancellationToken ct)
    {
        var u=current.UsuarioId;
        var claims=http.HttpContext?.User;
        if(!current.EstaAutenticado||u is not >0||claims?.Identity?.IsAuthenticated!=true||
           claims.FindAll("id").Count()!=1||claims.FindFirst("id")?.Value!=u.Value.ToString(System.Globalization.CultureInfo.InvariantCulture)||
           claims.FindAll("versionSesion").Count()!=1||!int.TryParse(claims.FindFirst("versionSesion")?.Value,out var sesion)||sesion<1)
            throw Denegado();
        if(lockOwner)await BloquearAsync(0,u.Value,ct);
        var persona=await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==u.Value&&x.Activo&&!x.Bloqueado&&!x.Eliminado&&x.VersionSesion==sesion,ct)
            ??throw Denegado();
        db.AutorizarContactoPersonal(persona.Id);
        return new(0,persona.Id,sesion,persona.PasswordHash);
    }

    private async Task<Dueño> ResolverClienteAsync(AutoridadContactoCliente a,bool lockOwner,CancellationToken ct)
    {
        var req=http.HttpContext?.Request;
        if(req is null||db.PublicStoreEmpresaId!=a.EmpresaId||a.EmpresaId<=0||a.CuentaClienteId<=0||a.SesionClienteId<=0||
           req.Headers["X-Storefront-Session"].Count!=1)throw Denegado();
        var token=req.Headers["X-Storefront-Session"].FirstOrDefault()?.Trim()??"";
        if(token.Length is <32 or >128||token.Any(x=>!(char.IsLetterOrDigit(x)||x is '-' or '_')))throw Denegado();
        var hash=Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(token))).ToLowerInvariant();
        if(lockOwner)
        {
            await BloquearAsync(a.EmpresaId,a.CuentaClienteId,ct);
            if(db.Database.ProviderName?.Contains("MySQL",StringComparison.OrdinalIgnoreCase)==true)
            {
                await using var cmd=db.Database.GetDbConnection().CreateCommand();
                cmd.Transaction=db.Database.CurrentTransaction!.GetDbTransaction();
                cmd.CommandText="SELECT Id FROM TiendaSesionesCliente WHERE CuentaClienteId=@cuenta AND Id=@sesion FOR UPDATE";
                var p=cmd.CreateParameter();p.ParameterName="@cuenta";p.Value=a.CuentaClienteId;cmd.Parameters.Add(p);
                p=cmd.CreateParameter();p.ParameterName="@sesion";p.Value=a.SesionClienteId;cmd.Parameters.Add(p);
                if(await cmd.ExecuteScalarAsync(ct) is null)throw Denegado();
            }
        }
        var ahora=Ahora;
        var sesion=await db.TiendaSesionesCliente.AsNoTracking().Include(x=>x.CuentaCliente)
            .SingleOrDefaultAsync(x=>x.Id==a.SesionClienteId&&x.CuentaClienteId==a.CuentaClienteId&&
                x.CuentaCliente.EmpresaId==a.EmpresaId&&x.TokenHash==hash&&x.RevocadaUtc==null&&x.ExpiraUtc>ahora&&
                x.CuentaCliente.Activa&&db.Clientes.Any(c=>c.Id==x.CuentaCliente.ClienteId&&c.Activo),ct)??throw Denegado();
        db.AutorizarContactoCliente(a.EmpresaId,a.CuentaClienteId,a.SesionClienteId);
        return new(a.EmpresaId,a.CuentaClienteId,sesion.Id,sesion.CuentaCliente.PasswordHash);
    }

    private static void Reautenticar(Dueño d,string? password)
    {
        if(string.IsNullOrEmpty(password)||password.Length>256||!BCrypt.Net.BCrypt.Verify(password,d.Hash))
            throw new BusinessRuleException("La contraseña actual no es correcta.");
    }
    private bool Habilitada(Dueño d,CanalContactoRecuperacion c)=>entrega is IColaVerificacionContacto cola?
        cola.HabilitadaTitular(c,d.Empresa,d.Id):entrega.Habilitada(c,d.Empresa==0?null:d.Empresa);
    private Task CancelarEntregaAsync(IDesafioContactoRecuperacion desafio,DateTime ahora,CancellationToken ct)
        =>entrega is IColaVerificacionContacto cola?cola.CancelarAsync(desafio,ahora,ct):Task.CompletedTask;
    private async Task<string> CanonizarAsync(SolicitarVerificacionContactoDto dto,CancellationToken ct)
    {
        if(!dto.Consentimiento||dto.ConsentimientoVersion!=ConsentimientoVigente||!Enum.IsDefined(dto.Canal))
            throw new BusinessRuleException("Confirma el uso del contacto para recuperación.");
        if(dto.Canal==CanalContactoRecuperacion.Correo)
        {
            if(dto.Telefono is not null)throw new BusinessRuleException("Canal y destino incompatibles.");
            try{return ContactoRecuperacionValidacion.CanonizarCorreo(dto.Correo);}
            catch(ArgumentException){throw new BusinessRuleException("Correo no válido.");}
        }
        if(!string.IsNullOrEmpty(dto.Correo)||dto.Telefono is null)throw new BusinessRuleException("Canal y destino incompatibles.");
        return (await telefonia.NormalizarAsync(dto.Telefono,true,ct))?.E164??throw new BusinessRuleException("Teléfono no válido.");
    }

    private async Task<List<IContactoRecuperacion>> ContactosAsync(Dueño d,CancellationToken ct)
        =>d.Empresa==0
            ?(await db.Set<UsuarioContactoRecuperacion>().Where(x=>x.UsuarioId==d.Id).ToListAsync(ct)).Cast<IContactoRecuperacion>().ToList()
            :(await db.Set<CuentaClienteContactoRecuperacion>().Where(x=>x.EmpresaId==d.Empresa&&x.CuentaClienteId==d.Id).ToListAsync(ct)).Cast<IContactoRecuperacion>().ToList();
    private async Task<List<IDesafioContactoRecuperacion>> DesafiosAsync(Dueño d,DateTime ahora,Guid? id,CancellationToken ct)
        =>d.Empresa==0
            ?(await db.Set<UsuarioDesafioContacto>().Where(x=>x.UsuarioId==d.Id&&(x.Estado==EstadoDesafioContacto.Pendiente||x.ConsentimientoUtc>ahora.AddMinutes(-10)||x.Id==id)).ToListAsync(ct)).Cast<IDesafioContactoRecuperacion>().ToList()
            :(await db.Set<CuentaClienteDesafioContacto>().Where(x=>x.EmpresaId==d.Empresa&&x.CuentaClienteId==d.Id&&(x.Estado==EstadoDesafioContacto.Pendiente||x.ConsentimientoUtc>ahora.AddMinutes(-10)||x.Id==id)).ToListAsync(ct)).Cast<IDesafioContactoRecuperacion>().ToList();
    private IDesafioContactoRecuperacion NuevoDesafio(Dueño d)=>d.Empresa==0
        ?new UsuarioDesafioContacto{UsuarioId=d.Id,VersionSesion=d.Sesion}
        :new CuentaClienteDesafioContacto{EmpresaId=d.Empresa,CuentaClienteId=d.Id,SesionClienteId=d.Sesion};
    private IContactoRecuperacion NuevoContacto(Dueño d)=>d.Empresa==0
        ?new UsuarioContactoRecuperacion{UsuarioId=d.Id,Version=0}
        :new CuentaClienteContactoRecuperacion{EmpresaId=d.Empresa,CuentaClienteId=d.Id,Version=0};
    private static bool MismaSesion(Dueño d,IDesafioContactoRecuperacion desafio)=>desafio switch
    {
        UsuarioDesafioContacto u=>d.Empresa==0&&u.UsuarioId==d.Id&&u.VersionSesion==d.Sesion,
        CuentaClienteDesafioContacto c=>d.Empresa==c.EmpresaId&&d.Id==c.CuentaClienteId&&d.Sesion==c.SesionClienteId,
        _=>false
    };

    // Evento minimizado en la bitácora central. Sin destino, código, contraseña, IP o hash.
    // Los nuevos orígenes son explícitos, nunca se simula una membresía ERP.
    private void Auditar(Dueño d,CanalContactoRecuperacion canal,string operacion,bool exito)
    {
        db.RegistrosAuditoria.Add(new RegistroAuditoria{
            Fecha=Ahora,UsuarioId=d.Empresa==0?d.Id:null,NombreUsuario=d.Empresa==0?"Autogestión personal":"Cuenta cliente",
            EmpresaId=d.Empresa==0?null:d.Empresa,
            AmbitoAutoridad=d.Empresa==0?AmbitoAutorizacion.Plataforma:AmbitoAutorizacion.Empresa,
            OrigenAutorizacion=d.Empresa==0?OrigenAutorizacion.AutogestionPersonal:OrigenAutorizacion.CuentaCliente,
            Modulo=ModuloSistema.Usuarios,Accion=AccionPermiso.Editar,Entidad="ContactoRecuperacion",ReferenciaId=d.Id,
            Descripcion=$"Contacto de recuperación: {operacion}; canal {canal}.",Resultado=exito?"Exito":"Error",
            CorrelationId=http.HttpContext?.TraceIdentifier
        });
    }

    private async Task<IReadOnlyList<ContactoRecuperacionDto>> ListarAsync(Func<bool,CancellationToken,Task<Dueño>> resolver,CancellationToken ct)
    {
        var d=await resolver(false,ct);var contactos=await ContactosAsync(d,ct);
        return Enum.GetValues<CanalContactoRecuperacion>().Select(c=>Ciclo.Resumen(contactos.SingleOrDefault(x=>x.Canal==c),d.Empresa,d.Id,c,Habilitada(d,c))).ToArray();
    }

    private async Task<DesafioContactoDto> SolicitarAsync(Func<bool,CancellationToken,Task<Dueño>> resolver,SolicitarVerificacionContactoDto dto,CancellationToken ct)
    {
        // Strict order: authority, reauthentication, consent/normalization, channel availability,
        // limits, then persisted challenge. No credential or OTP as part of the response.
        await using var tx=await db.Database.BeginTransactionAsync(Aislamiento,ct);
        var d=await resolver(true,ct);Reautenticar(d,dto.PasswordActual);
        var destino=await CanonizarAsync(dto,ct);
        if(!Habilitada(d,dto.Canal))throw new BusinessRuleException("El canal de verificación aún no está disponible.");
        var ahora=Ahora;var desafios=await DesafiosAsync(d,ahora,null,ct);
        if(desafios.Any(x=>x.ConsentimientoUtc>ahora-VerificacionContactoPolitica.ReemisionMinima)||desafios.Count(x=>x.ConsentimientoUtc>ahora.AddMinutes(-10))>=5)
            throw new BusinessRuleException("Espera antes de solicitar otra verificación.");
        foreach(var x in desafios.Where(x=>x.Canal==dto.Canal))
        {
            ContactoRecuperacionCiclo.Cerrar(x,EstadoDesafioContacto.Revocado,ahora);
            await CancelarEntregaAsync(x,ahora,ct);
        }
        var nuevo=NuevoDesafio(d);
        var (resultado,comprobante)=Ciclo.Crear(nuevo,d.Empresa,d.Id,dto.Canal,destino,ConsentimientoVigente,ahora);
        db.Add(nuevo);
        var cola=entrega as IColaVerificacionContacto;
        cola?.Preparar(nuevo,destino,comprobante,ahora);
        Auditar(d,dto.Canal,"solicitud",true);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        // Una reserva cifrada no acredita entrega. El proceso privado transmite.
        // El adaptador en memoria heredado sólo se usa en ensayos unitarios/aislados.
        if(cola is null)
        {
            try{await entrega.EntregarAsync(dto.Canal,d.Empresa==0?null:d.Empresa,destino,resultado.Referencia,comprobante,ct);}
            catch(Exception) when(!ct.IsCancellationRequested){throw new BusinessRuleException("No se confirmó la entrega de la verificación. Espera antes de reintentar.");}
        }
        return resultado;
    }

    private async Task<ContactoRecuperacionDto> ConfirmarAsync(Func<bool,CancellationToken,Task<Dueño>> resolver,ConfirmarContactoDto dto,CancellationToken ct)
    {
        await using var tx=await db.Database.BeginTransactionAsync(Aislamiento,ct);
        var d=await resolver(true,ct);var ahora=Ahora;
        var desafios=await DesafiosAsync(d,ahora,dto.Referencia,ct);
        var desafio=desafios.SingleOrDefault(x=>x.Id==dto.Referencia)??throw NoConfirmado();
        if(desafio.Estado!=EstadoDesafioContacto.Pendiente)throw NoConfirmado();
        var contactos=await ContactosAsync(d,ct);var anterior=contactos.SingleOrDefault(x=>x.Canal==desafio.Canal);
        var contacto=anterior??NuevoContacto(d);
        var aceptado=Ciclo.Confirmar(desafio,contacto,d.Empresa,d.Id,MismaSesion(d,desafio)&&Habilitada(d,desafio.Canal),dto.Comprobante??"",ahora);
        if(desafio.Estado!=EstadoDesafioContacto.Pendiente)await CancelarEntregaAsync(desafio,ahora,ct);
        if(aceptado)
        {
            if(anterior is null)db.Add(contacto);
            foreach(var otro in desafios.Where(x=>x.Id!=desafio.Id&&x.Canal==desafio.Canal))
            {
                ContactoRecuperacionCiclo.Cerrar(otro,EstadoDesafioContacto.Revocado,ahora);
                await CancelarEntregaAsync(otro,ahora,ct);
            }
        }
        Auditar(d,desafio.Canal,"confirmación",aceptado);
        await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
        // Failed tries must persist; throw only after committing the counter.
        if(!aceptado)throw NoConfirmado();
        return Ciclo.Resumen(contacto,d.Empresa,d.Id,desafio.Canal,Habilitada(d,desafio.Canal));
    }

    private async Task RevocarAsync(Func<bool,CancellationToken,Task<Dueño>> resolver,RevocarContactoDto dto,CancellationToken ct)
    {
        if(!Enum.IsDefined(dto.Canal))throw new BusinessRuleException("Canal inválido.");
        await using var tx=await db.Database.BeginTransactionAsync(Aislamiento,ct);
        var d=await resolver(true,ct);Reautenticar(d,dto.PasswordActual);var ahora=Ahora;
        var contactos=await ContactosAsync(d,ct);var desafios=await DesafiosAsync(d,ahora,null,ct);
        ContactoRecuperacionCiclo.Revocar(contactos.SingleOrDefault(x=>x.Canal==dto.Canal),ahora);
        foreach(var x in desafios.Where(x=>x.Canal==dto.Canal))
        {
            ContactoRecuperacionCiclo.Cerrar(x,EstadoDesafioContacto.Revocado,ahora);
            await CancelarEntregaAsync(x,ahora,ct);
        }
        Auditar(d,dto.Canal,"revocación",true);await db.SaveChangesAsync(ct);await tx.CommitAsync(ct);
    }
    public Task<IReadOnlyList<ContactoRecuperacionDto>> ListarPropiosAsync(CancellationToken ct)=>ListarAsync(ResolverPersonalAsync,ct);
    public Task<DesafioContactoDto> SolicitarVerificacionPropiaAsync(SolicitarVerificacionContactoDto dto,CancellationToken ct)=>SolicitarAsync(ResolverPersonalAsync,dto,ct);
    public Task<ContactoRecuperacionDto> ConfirmarPropioAsync(ConfirmarContactoDto dto,CancellationToken ct)=>ConfirmarAsync(ResolverPersonalAsync,dto,ct);
    public Task RevocarPropioAsync(RevocarContactoDto dto,CancellationToken ct)=>RevocarAsync(ResolverPersonalAsync,dto,ct);
    public Task<IReadOnlyList<ContactoRecuperacionDto>> ListarPropiosAsync(AutoridadContactoCliente a,CancellationToken ct)=>ListarAsync((b,t)=>ResolverClienteAsync(a,b,t),ct);
    public Task<DesafioContactoDto> SolicitarVerificacionPropiaAsync(AutoridadContactoCliente a,SolicitarVerificacionContactoDto dto,CancellationToken ct)=>SolicitarAsync((b,t)=>ResolverClienteAsync(a,b,t),dto,ct);
    public Task<ContactoRecuperacionDto> ConfirmarPropioAsync(AutoridadContactoCliente a,ConfirmarContactoDto dto,CancellationToken ct)=>ConfirmarAsync((b,t)=>ResolverClienteAsync(a,b,t),dto,ct);
    public Task RevocarPropioAsync(AutoridadContactoCliente a,RevocarContactoDto dto,CancellationToken ct)=>RevocarAsync((b,t)=>ResolverClienteAsync(a,b,t),dto,ct);
}
