using System.Security.Cryptography;
using System.Text;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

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

public sealed class AccesoEmpresaPublicaService(AppDbContext db, IJwtService jwt, EntradasEmpresaPublica entradas, TiendaDireccionResolver resolver)
{
    public static string Origen(ModalidadDireccionTienda modalidad, string direccion) => modalidad switch
    {
        ModalidadDireccionTienda.Slug => "https://solqarynqa.cloud",
        ModalidadDireccionTienda.Subdominio => "https://" + direccion + ".solqarynqa.cloud",
        ModalidadDireccionTienda.Dominio => "https://" + direccion,
        _ => throw new ArgumentOutOfRangeException(nameof(modalidad))
    };

    // Even an inactive membership is an identity collision, not a reason to
    // silently prefer a different customer identity for the same identifier.
    public Task<List<Usuario>> BuscarPersonalAsync(int empresa, string identificador, CancellationToken ct) =>
        (from m in db.UsuarioEmpresas.AsNoTracking()
         join u in db.Usuarios.AsNoTracking() on m.UsuarioId equals u.Id
         where m.EmpresaId == empresa && !u.Eliminado && u.NombreUsuario.ToLower() == identificador
         select u).Take(2).ToListAsync(ct);

    public async Task<string?> CrearEntradaAsync(Usuario usuario, int empresa, ModalidadDireccionTienda modalidad, string direccion, string clave, CancellationToken ct)
    {
        if (!VerificarClave(clave, usuario.PasswordHash) || !usuario.Activo || usuario.Bloqueado || usuario.Eliminado) return null;
        var contexto = await UsuarioScopeService.ContextosTenantValidos(db, usuario.Id, empresa).SingleOrDefaultAsync(ct);
        if (contexto is null) return null;
        return entradas.Emitir(usuario.Id, empresa, modalidad, direccion, Origen(modalidad, direccion), usuario.PasswordHash);
    }

    public bool Preparar(string? codigo, string? origen) => entradas.Leer(codigo, origen, false) is not null;

    public async Task<LoginResponseDto?> CanjearAsync(string? codigo, string? origen, CancellationToken ct)
    {
        var ticket = entradas.Leer(codigo, origen, true);
        if (ticket is null) return null;
        var direccion = await resolver.ResolverAsync(ticket.Modalidad, ticket.Direccion, ct);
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
