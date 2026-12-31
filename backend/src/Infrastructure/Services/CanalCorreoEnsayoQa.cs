using System.Globalization;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services;

// AUTH-10: opt-in temporal QA. Ruta habilitada no equivale a titular autorizado.
// No se activa desde un valor de cliente ni desde configuración comercial.
internal sealed class CanalCorreoEnsayoQa : ICanalMotorRecuperacion
{
    private readonly TimeProvider reloj;
    private readonly DateTimeOffset hasta;
    private readonly HashSet<(int Entrada,int Titular)> personal = [];
    private readonly HashSet<(int Entrada,int Titular)> clientes = [];
    private readonly bool acreditado;
    internal static bool Configurado(IConfiguration cfg) =>
        cfg["EnsayoCorreoQa:Activo"] is not null; // cualquier valor presente exige fail-closed del ensayo
    internal CanalCorreoEnsayoQa(IConfiguration cfg, TimeProvider reloj)
    {
        this.reloj=reloj;
        var now=reloj.GetUtcNow();
        if(!bool.TryParse(cfg["EnsayoCorreoQa:Activo"],out var activo)||!activo||
            !DateTimeOffset.TryParse(cfg["EnsayoCorreoQa:VenceUtc"],CultureInfo.InvariantCulture,DateTimeStyles.None,out var vence)||
            vence.Offset!=TimeSpan.Zero||vence<=now||vence-now>TimeSpan.FromMinutes(90))return;
        if(!Leer(cfg["EnsayoCorreoQa:UsuariosPorEntrada"],personal,true)||
           !Leer(cfg["EnsayoCorreoQa:ClientesPorEmpresa"],clientes,false)||
           personal.Count+clientes.Count is <1 or >8)return;
        hasta=vence;acreditado=true;
    }
    private static bool Leer(string? raw,HashSet<(int Entrada,int Titular)> salida,bool permitePlataforma)
    {
        if(string.IsNullOrEmpty(raw))return true;
        if(raw.Length>180)return false;
        foreach(var parte in raw.Split(','))
        {
            var v=parte.Split(':');
            if(v.Length!=2||
                !int.TryParse(v[0],NumberStyles.None,CultureInfo.InvariantCulture,out var entrada)||
                !int.TryParse(v[1],NumberStyles.None,CultureInfo.InvariantCulture,out var titular)||
                entrada<(permitePlataforma?0:1)||titular<=0||!salida.Add((entrada,titular)))return false;
        }
        return true;
    }
    public bool Habilitado(CanalContactoRecuperacion canal,int empresaEntrada,bool esPersonal)=>
        acreditado&&reloj.GetUtcNow()<hasta&&canal==CanalContactoRecuperacion.Correo&&
        (esPersonal?personal:clientes).Any(x=>x.Entrada==empresaEntrada);
    // El contacto personal es global aunque el usuario haya entrado por una empresa.
    // Conserva sólo titulares personales explícitos y la misma caducidad del ensayo.
    internal bool PermiteUsuarioGlobalVerificacion(int usuario)=>
        acreditado&&reloj.GetUtcNow()<hasta&&usuario>0&&personal.Any(x=>x.Titular==usuario);
    internal bool PermiteTitular(CanalContactoRecuperacion canal,int entrada,int? usuario,int? empresa,int? cuenta)
    {
        if(!Habilitado(canal,entrada,usuario.HasValue))return false;
        return usuario.HasValue
            ? !empresa.HasValue&&!cuenta.HasValue&&personal.Contains((entrada,usuario.Value))
            : empresa==entrada&&cuenta.HasValue&&clientes.Contains((entrada,cuenta.Value));
    }
}
