// AUTH-03: candidato local, pendiente de validación causal en QA.
using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;
using Solqaryn.Application.Services;

namespace Solqaryn.Infrastructure.Services;

internal enum OrigenRecuperacion { Plataforma=1, Publica=2, PrivadaPersonal=3 }

/// <summary>Una dirección no otorga un grant. El tipo se obtiene de la ruta
/// HTTP exacta y la empresa del resolver vigente, no de campos EmpresaId ni
/// cabeceras no verificadas. Revalidar bajo lock en solicitud/comprobación.</summary>
internal sealed record ContextoRutaRecuperacion(OrigenRecuperacion Origen,int EmpresaEntrada,
    ModalidadDireccionTienda? Modalidad,string? Direccion)
{
    public byte[] Huella()
    {
        if(!Enum.IsDefined(Origen)||EmpresaEntrada<0||
            (Origen==OrigenRecuperacion.Plataforma
                ?EmpresaEntrada!=0||Modalidad.HasValue||Direccion is not null
                :EmpresaEntrada<=0||!Modalidad.HasValue||!Enum.IsDefined(Modalidad.Value)||
                    string.IsNullOrWhiteSpace(Direccion)||Direccion.Length>253))
            throw new ArgumentException("Ruta no acreditada.");
        byte[] etiqueta=Encoding.ASCII.GetBytes("SOLQARYN/recuperacion/ruta/v1/");
        byte[] direccion=Encoding.UTF8.GetBytes(Direccion??"");
        byte[] b=new byte[etiqueta.Length+16+direccion.Length];etiqueta.CopyTo(b,0);
        var span=b.AsSpan(etiqueta.Length);
        BinaryPrimitives.WriteInt32BigEndian(span,(int)Origen);
        BinaryPrimitives.WriteInt32BigEndian(span[4..],EmpresaEntrada);
        BinaryPrimitives.WriteInt32BigEndian(span[8..],Modalidad.HasValue?(int)Modalidad.Value:-1);
        BinaryPrimitives.WriteInt32BigEndian(span[12..],direccion.Length);
        direccion.CopyTo(span[16..]);
        return SHA256.HashData(b);
    }
}

internal sealed class ResolverRutaRecuperacion(TiendaDireccionResolver resolver)
{
    public static ContextoRutaRecuperacion Plataforma()=>new(OrigenRecuperacion.Plataforma,0,null,null);

    public async Task<ContextoRutaRecuperacion?> PublicaAsync(ModalidadDireccionTienda modo,string direccion,
        int empresaVerificadaRegistro,int empresaVerificadaPublica,CancellationToken ct)
    {
        if(empresaVerificadaRegistro<=0||empresaVerificadaRegistro!=empresaVerificadaPublica)return null;
        var r=await resolver.ResolverAsync(modo,direccion,ct);
        return r?.EmpresaId==empresaVerificadaRegistro
            ?new(OrigenRecuperacion.Publica,r.EmpresaId,modo,direccion):null;
    }

    public async Task<ContextoRutaRecuperacion?> PrivadaAsync(ModalidadDireccionTienda modo,string direccion,CancellationToken ct)
    {
        var r=await resolver.ResolverPrivadaAsync(modo,direccion,ct);
        return r is null?null:new(OrigenRecuperacion.PrivadaPersonal,r.EmpresaId,modo,direccion);
    }

    public async Task<bool> SigueVigenteAsync(ContextoRutaRecuperacion c,bool personal,CancellationToken ct)
    {
        if(c.Origen==OrigenRecuperacion.Plataforma)return personal&&c.EmpresaEntrada==0&&!c.Modalidad.HasValue&&c.Direccion is null;
        if(!c.Modalidad.HasValue||c.Direccion is null||c.EmpresaEntrada<=0)return false;
        if(c.Origen==OrigenRecuperacion.PrivadaPersonal&&!personal)return false;
        if(c.Origen==OrigenRecuperacion.Publica)
        {
            var p=await resolver.ResolverAsync(c.Modalidad.Value,c.Direccion,ct);
            if(p?.EmpresaId!=c.EmpresaEntrada)return false;
            if(!personal)return true;
        }
        var privada=await resolver.ResolverPrivadaAsync(c.Modalidad.Value,c.Direccion,ct);
        return privada?.EmpresaId==c.EmpresaEntrada;
    }
}
