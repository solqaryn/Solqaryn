using System.Security.Cryptography;
using System.Text;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;

namespace Solqaryn.Infrastructure.Services;

// A short-lived bearer ticket (not an ERP session); digests only, bounded and
// atomically consumed. A restart or expiry fails closed; no persistent schema change.
public sealed record EntradaEmpresaTicket(int UsuarioId, int EmpresaId, ModalidadDireccionTienda Modalidad, string Direccion, string Origen, string PasswordFingerprint, DateTimeOffset Expira);
public sealed class EntradasEmpresaPublica(TimeProvider reloj)
{
    private readonly Dictionary<string, EntradaEmpresaTicket> _tickets = new();
    private readonly object _lock = new();
    internal static string Hash(string code) => Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(code)));
    private static bool CodigoValido(string? c) => c is { Length: 64 } && c.All(Uri.IsHexDigit) && c == c.ToLowerInvariant();
    public string? Emitir(int usuario, int empresa, ModalidadDireccionTienda modalidad, string direccion, string origen, string passwordHash)
    {
        lock (_lock)
        {
            var now = reloj.GetUtcNow();
            foreach (var key in _tickets.Where(x => x.Value.Expira <= now).Select(x => x.Key).ToArray()) _tickets.Remove(key);
            if (_tickets.Count >= 4096) return null;
            var code = Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();
            _tickets.Add(Hash(code), new(usuario, empresa, modalidad, direccion, origen, Hash(passwordHash), now.AddMinutes(2)));
            return code;
        }
    }
    public EntradaEmpresaTicket? Leer(string? code, string? origen, bool consumir)
    {
        if (!CodigoValido(code) || string.IsNullOrEmpty(origen)) return null;
        lock (_lock)
        {
            var key = Hash(code!);
            if (!_tickets.TryGetValue(key, out var t)) return null;
            if (t.Expira <= reloj.GetUtcNow()) { _tickets.Remove(key); return null; }
            if (!string.Equals(t.Origen, origen, StringComparison.Ordinal)) return null;
            if (consumir) _tickets.Remove(key);
            return t;
        }
    }
}

public sealed class AccesoEmpresaPublicaService(AppDbContext db, IJwtService jwt, EntradasEmpresaPublica entradas, TiendaDireccionResolver resolver, IConfiguration? cfg=null,IIntentosAccesoService? intentos=null)
{
    public static string Origen(ModalidadDireccionTienda modalidad, string direccion, string raiz="solqarynqa.cloud") => modalidad switch
    {
        ModalidadDireccionTienda.Slug => "https://" + raiz,
        ModalidadDireccionTienda.Subdominio => "https://" + direccion + "." + raiz,
        ModalidadDireccionTienda.Dominio => "https://" + direccion,
        _ => throw new ArgumentOutOfRangeException(nameof(modalidad))
    };

    private string RaizPublica()
    {
        if(cfg is not null && Solqaryn.Infrastructure.Services.Media.R2QaRuntimeBinding.IsSharedRenderQa(cfg))return "solqarynqapublica.vercel.app";
        if(cfg?["TiendaPublicacion:ProveedorHosting"]!="hostinger-vps")return "solqarynqa.cloud";
        var raiz=cfg["TiendaPublicacion:VpsPublicHost"];
        if(string.IsNullOrWhiteSpace(raiz)||raiz!=raiz.ToLowerInvariant()||
            Uri.CheckHostName(raiz)!=UriHostNameType.Dns||!raiz.Contains('.')||
            raiz=="solqaryn.com"||raiz.EndsWith(".solqaryn.com",StringComparison.Ordinal)||
            raiz.EndsWith(".vercel.app",StringComparison.Ordinal)||raiz.EndsWith(".onrender.com",StringComparison.Ordinal))
            throw new InvalidOperationException("Raíz pública del VPS QA no autorizada.");
        return raiz;
    }

    // Even an inactive membership is an identity collision, not a reason to
    // silently prefer a different customer identity for the same identifier.
    public Task<List<Usuario>> BuscarPersonalAsync(int empresa, string identificador, CancellationToken ct) =>
        (from m in db.UsuarioEmpresas.AsNoTracking()
         join u in db.Usuarios.AsNoTracking() on m.UsuarioId equals u.Id
         where m.EmpresaId == empresa && !u.Eliminado && u.NombreUsuario.ToLower() == identificador
         select u).Take(2).ToListAsync(ct);

    public async Task<string?> CrearEntradaAsync(Usuario usuario, int empresa, ModalidadDireccionTienda modalidad, string direccion, string clave, CancellationToken ct)
    {
        if ((await resolver.ResolverPrivadaAsync(modalidad,direccion,ct))?.EmpresaId!=empresa) return null;
        if(intentos is not null)
        {
            var r=await intentos.PersonalAsync<string>(usuario.Id,empresa,clave,async (actual,cancel)=>{
                if((await resolver.ResolverPrivadaAsync(modalidad,direccion,cancel))?.EmpresaId!=empresa)return null;
                var actualContexto=await UsuarioScopeService.ContextosTenantValidos(db,actual.Id,empresa).SingleOrDefaultAsync(cancel);
                return actualContexto is null?null:entradas.Emitir(actual.Id,empresa,modalidad,direccion,Origen(modalidad,direccion,RaizPublica()),actual.PasswordHash);
            },ct);
            return r.Resultado;
        }
        if(db.RequierePoliticaIntentos&&intentos is null)throw new InvalidOperationException("Política de acceso no disponible.");
        if (!VerificarClave(clave, usuario.PasswordHash) || !usuario.Activo || usuario.Bloqueado || usuario.Eliminado) return null;
        var contexto = await UsuarioScopeService.ContextosTenantValidos(db, usuario.Id, empresa).SingleOrDefaultAsync(ct);
        if (contexto is null) return null;
        return entradas.Emitir(usuario.Id, empresa, modalidad, direccion, Origen(modalidad, direccion, RaizPublica()), usuario.PasswordHash);
    }

    private static readonly Lazy<string> HashSimuladoPrivado=new(()=>BCrypt.Net.BCrypt.HashPassword(Guid.NewGuid().ToString(),workFactor:12));
    public async Task<string?> IniciarPrivadaAsync(ModalidadDireccionTienda modalidad,string direccion,string identificador,string clave,CancellationToken ct)
    {
        var destino=await resolver.ResolverPrivadaAsync(modalidad,direccion,ct);
        if(destino is null) return null;
        var personal=await BuscarPersonalAsync(destino.EmpresaId,identificador,ct);
        if(personal.Count!=1 || await db.TiendaCuentasCliente.AnyAsync(c=>c.EmpresaId==destino.EmpresaId&&c.CorreoNormalizado==identificador,ct))
        {
            VerificarClave(clave,HashSimuladoPrivado.Value);return null;
        }
        return await CrearEntradaAsync(personal[0],destino.EmpresaId,modalidad,direccion,clave,ct);
    }

    public bool Preparar(string? codigo, string? origen) => entradas.Leer(codigo, origen, false) is not null;

    public async Task<LoginResponseDto?> CanjearAsync(string? codigo, string? origen, CancellationToken ct)
    {
        var ticket = entradas.Leer(codigo, origen, true);
        if (ticket is null) return null;
        var direccion = await resolver.ResolverPrivadaAsync(ticket.Modalidad, ticket.Direccion, ct);
        if (direccion?.EmpresaId != ticket.EmpresaId) return null;
        var nombre = await db.Usuarios.AsNoTracking().Where(u => u.Id == ticket.UsuarioId).Select(u => u.NombreUsuario.ToLower()).SingleOrDefaultAsync(ct);
        if (nombre is null || await db.TiendaCuentasCliente.AnyAsync(c => c.EmpresaId == ticket.EmpresaId && c.CorreoNormalizado == nombre, ct)) return null;
        return await CrearSesionAsync(ticket.UsuarioId, ticket.EmpresaId, ticket.PasswordFingerprint, ct);
    }

    public Task<LoginResponseDto?> RenovarAsync(int usuario, int empresa, CancellationToken ct) => CrearSesionAsync(usuario, empresa, null, ct);

    private async Task<LoginResponseDto?> CrearSesionAsync(int usuarioId, int empresa, string? hash, CancellationToken ct)
    {
        var usuario = await db.Usuarios.AsNoTracking().SingleOrDefaultAsync(u => u.Id == usuarioId, ct);
        if (usuario is null || !usuario.Activo || usuario.Bloqueado || usuario.Eliminado ||
            (hash is not null && !string.Equals(EntradasEmpresaPublica.Hash(usuario.PasswordHash), hash, StringComparison.Ordinal))) return null;
        var contexto = await UsuarioScopeService.ContextosTenantValidos(db, usuarioId, empresa).SingleOrDefaultAsync(ct);
        if (contexto is null) return null;
        var (token, expira) = jwt.GenerarTokenEmpresa(usuario, contexto);
        return new LoginResponseDto { Token = token, NombreUsuario = usuario.NombreUsuario,
            NombreCompleto = usuario.NombreCompleto, Rol = contexto.RolNombre, FotoPerfilUrl = usuario.FotoPerfilUrl,
            ExpiraEn = expira, EmpresaEntradaId = contexto.EmpresaId };
    }

    public static bool VerificarClave(string clave, string hash)
    {
        try { return BCrypt.Net.BCrypt.Verify(clave, hash); }
        catch (Exception ex) when (ex is BCrypt.Net.SaltParseException or ArgumentException) { return false; }
    }
}
