using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Solqaryn.API.Services;
using Solqaryn.Application.Exceptions;
using Solqaryn.Infrastructure.Services.Media;

namespace Solqaryn.API.Controllers;

[ApiController]
[Route("media-r2")]
[ResponseCache(NoStore=true,Location=ResponseCacheLocation.None)]
public sealed class MediaR2Controller(IServiceProvider services):ControllerBase
{
    [AllowAnonymous]
    [EnableRateLimiting("R2Visual")]
    [HttpGet("visual/{token}")]
    public async Task<IActionResult> Visual(string token,[FromQuery(Name="w")]int width=800,CancellationToken ct=default)
    {
        Response.Headers.CacheControl="private, no-store";
        Response.Headers["X-Content-Type-Options"]="nosniff";
        Response.Headers["Referrer-Policy"]="no-referrer";
        if(width is not (320 or 480 or 512 or 640 or 800))return NotFound();
        var capability=services.GetService<R2VisualCapability>();
        if(capability?.Open(token) is not { } grant)return NotFound();
        var authority=services.GetRequiredService<R2VisualAuthority>();
        var delivery=services.GetRequiredService<IR2VisualDelivery>();
        try
        {
            if(delivery.ParseReference("r2:v1:"+grant.Resource.Key)!=grant.Resource ||
                !await authority.AllowsAsync(grant,ct))return NotFound();
            var stream=await delivery.ReadWebpAsync(grant.Resource,width,ct);
            return stream is null?NotFound():File(stream,"image/webp",enableRangeProcessing:false);
        }
        catch(ForbiddenAccessException){return NotFound();}
    }
}
