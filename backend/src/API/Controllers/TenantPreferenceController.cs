using System.Globalization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.API.Controllers;

/// <summary>Personal preference, not an effective tenant context or permission.</summary>
[ApiController]
[Authorize(AuthenticationSchemes = JwtBearerDefaults.AuthenticationScheme)]
[EnableRateLimiting("AuthLogin")]
[Route("tenant-context/preferencia")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class TenantPreferenceController(IC0301PreferenciaEmpresaService preferences) : ControllerBase
{
    // POST because resolving can invalidate an expired/revoked stored hint.
    [HttpPost("resolver")]
    public async Task<IActionResult> Resolver(CancellationToken ct)
    {
        if (!Authority(out var actor, out var role, out var expiry)) return Unauthorized();
        return Result(await preferences.ResolverAsync(actor, role, expiry, ct));
    }

    [HttpPost("recordar")]
    public async Task<IActionResult> Recordar([FromBody] PreferenciaEmpresaSeleccion selection, CancellationToken ct)
    {
        if (!Authority(out var actor, out var role, out var expiry)) return Unauthorized();
        return Result(await preferences.GuardarAsync(actor, role, expiry, selection, ct));
    }

    private IActionResult Result(PreferenciaEmpresaResultado result) => result.Codigo switch
    {
        "OK" or "SIN_PREFERENCIA" => Ok(result),
        "INVALIDA" => BadRequest(result),
        "CONFLICTO" => Conflict(result),
        "DENEGADA" => Forbid(),
        _ => StatusCode(503)
    };

    private bool Authority(out int actor, out int role, out DateTimeOffset expiry)
    {
        actor = role = 0;
        expiry = default;
        if (User.Identity?.IsAuthenticated != true) return false;
        var ids = User.FindAll("id").ToArray();
        var roles = User.FindAll("rolId").ToArray();
        var expires = User.FindAll("exp").ToArray();
        if (ids.Length != 1 || roles.Length != 1 || expires.Length != 1 ||
            !CanonicalId(ids[0].Value, out actor) || !CanonicalId(roles[0].Value, out role) ||
            !long.TryParse(expires[0].Value, NumberStyles.None, CultureInfo.InvariantCulture, out var seconds) ||
            seconds <= 0 || seconds > 253402300799L) return false;
        expiry = DateTimeOffset.FromUnixTimeSeconds(seconds);
        return expiry > DateTimeOffset.UtcNow;
    }

    private static bool CanonicalId(string value, out int id) =>
        int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out id) && id > 0 &&
        value == id.ToString(CultureInfo.InvariantCulture);
}
