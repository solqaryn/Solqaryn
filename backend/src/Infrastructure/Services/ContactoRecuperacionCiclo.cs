using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Infrastructure.Services;

// Core de ciclo de vida. No resuelve dueños ni escribe por sí solo: el
// servicio transaccional carga exclusivamente contactos y desafíos propios.
internal sealed class ContactoRecuperacionCiclo(ContactoRecuperacionClaves claves)
{
    private const PropositoContactoRecuperacion Proposito=PropositoContactoRecuperacion.RecuperarContrasena;
    internal static ContactoRecuperacionCrypto.Contexto Contexto(int empresa,int owner,
        CanalContactoRecuperacion canal,Guid? id=null)=>new(empresa,owner,canal,Proposito,id);

    private static ContactoRecuperacionCrypto.Protegido Leer(IDestinoRecuperacionProtegido d)
        =>new(d.ClaveVersion??throw new InvalidOperationException("Contacto no disponible."),
            d.DestinoNonce??throw new InvalidOperationException("Contacto no disponible."),
            d.DestinoCifrado??throw new InvalidOperationException("Contacto no disponible."),
            d.DestinoTag??throw new InvalidOperationException("Contacto no disponible."));
    private static void Guardar(IDestinoRecuperacionProtegido d,ContactoRecuperacionCrypto.Protegido p)
    {d.ClaveVersion=p.Version;d.DestinoNonce=p.Nonce;d.DestinoCifrado=p.TextoCifrado;d.DestinoTag=p.Tag;}
    private static void Limpiar(IDestinoRecuperacionProtegido d)
    {d.ClaveVersion=null;d.DestinoNonce=null;d.DestinoCifrado=null;d.DestinoTag=null;}

    internal static void Cerrar(IDesafioContactoRecuperacion d,EstadoDesafioContacto estado,DateTime ahora)
    {
        if(d.Estado!=EstadoDesafioContacto.Pendiente)return;
        if(estado==EstadoDesafioContacto.Pendiente)throw new ArgumentException("Estado terminal requerido.");
        d.Estado=estado;d.CerradoUtc=ahora;d.Version=checked(d.Version+1);
        Limpiar(d);d.ComprobanteHmac=null;
    }

    internal static void Revocar(IContactoRecuperacion? c,DateTime ahora)
    {
        if(c is null||c.RevocadoUtc.HasValue)return;
        c.RevocadoUtc=ahora;c.Version=checked(c.Version+1);Limpiar(c);
    }

    internal (DesafioContactoDto Dto,string Comprobante) Crear(IDesafioContactoRecuperacion d,
        int empresa,int owner,CanalContactoRecuperacion canal,string destino,string consentimiento,DateTime ahora)
    {
        if(!Enum.IsDefined(canal))throw new BusinessRuleException("Canal inválido.");
        d.Id=Guid.NewGuid();d.Canal=canal;d.Proposito=Proposito;d.Version=1;
        d.Estado=EstadoDesafioContacto.Pendiente;d.Intentos=0;d.ConsentimientoUtc=ahora;
        d.ConsentimientoVersion=consentimiento;d.ExpiraUtc=ahora+VerificacionContactoPolitica.Vigencia;
        var version=claves.VersionActiva();using var llaves=claves.Obtener(version);
        var ctx=Contexto(empresa,owner,canal,d.Id);
        Guardar(d,ContactoRecuperacionCrypto.Cifrar(destino,ctx,version,llaves.Cifrado));
        var codigo=ContactoRecuperacionCrypto.GenerarComprobante();
        d.ComprobanteHmac=ContactoRecuperacionCrypto.HuellaComprobante(codigo,ctx,version,llaves.Comprobante);
        return (new(d.Id,canal,ContactoRecuperacionValidacion.Enmascarar(canal,destino),d.ExpiraUtc),codigo);
    }

    internal bool Confirmar(IDesafioContactoRecuperacion d,IContactoRecuperacion c,int empresa,int owner,
        bool autoridadVigente,string comprobante,DateTime ahora)
    {
        if(d.Estado!=EstadoDesafioContacto.Pendiente)return false;
        // No abrir material cifrado si la referencia ya perdió autoridad o vigencia.
        var permitido=autoridadVigente&&d.ExpiraUtc>ahora&&d.Intentos<VerificacionContactoPolitica.IntentosMaximos;
        var igual=false;string? destino=null;
        if(permitido)
        {
            var cifrado=Leer(d);using var llaves=claves.Obtener(cifrado.Version);
            var ctx=Contexto(empresa,owner,d.Canal,d.Id);
            igual=ContactoRecuperacionCrypto.VerificarComprobante(comprobante,d.ComprobanteHmac??[],ctx,cifrado.Version,llaves.Comprobante);
            if(igual)destino=ContactoRecuperacionCrypto.Descifrar(cifrado,ctx,llaves.Cifrado);
        }
        var r=VerificacionContactoPolitica.Evaluar(d.Estado,d.Intentos,d.ExpiraUtc,ahora,autoridadVigente,igual);
        d.Intentos=r.Intentos;
        if(r.Aceptado)
        {
            var version=claves.VersionActiva();using var llaves=claves.Obtener(version);
            c.Canal=d.Canal;c.Proposito=d.Proposito;c.ConsentimientoUtc=d.ConsentimientoUtc;
            c.ConsentimientoVersion=d.ConsentimientoVersion;c.VerificadoUtc=ahora;c.RevocadoUtc=null;
            c.Version=checked(c.Version+1);
            Guardar(c,ContactoRecuperacionCrypto.Cifrar(destino!,Contexto(empresa,owner,d.Canal),version,llaves.Cifrado));
        }
        if(r.Estado!=EstadoDesafioContacto.Pendiente)Cerrar(d,r.Estado,ahora);
        else d.Version=checked(d.Version+1);
        return r.Aceptado;
    }

    internal ContactoRecuperacionDto Resumen(IContactoRecuperacion? c,int empresa,int owner,
        CanalContactoRecuperacion canal,bool entrega)
    {
        if(c is null||c.RevocadoUtc.HasValue)return new(canal,Proposito,false,false,entrega,null,null,null);
        try
        {
            var dato=Leer(c);using var llaves=claves.Obtener(dato.Version);
            string destino=ContactoRecuperacionCrypto.Descifrar(dato,Contexto(empresa,owner,canal),llaves.Cifrado);
            return new(canal,Proposito,true,entrega,entrega,ContactoRecuperacionValidacion.Enmascarar(canal,destino),c.VerificadoUtc,c.ConsentimientoUtc);
        }
        catch(InvalidOperationException){return new(canal,Proposito,true,false,entrega,null,c.VerificadoUtc,c.ConsentimientoUtc);}
        catch(System.Security.Cryptography.CryptographicException){return new(canal,Proposito,true,false,entrega,null,c.VerificadoUtc,c.ConsentimientoUtc);}
    }
}
