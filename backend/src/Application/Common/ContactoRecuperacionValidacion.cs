using System.Net.Mail;
using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Common;

public static class ContactoRecuperacionValidacion
{
    public static string CanonizarCorreo(string? entrada)
    {
        var valor=entrada?.Trim() ?? "";
        if(valor.Length is <3 or >160 || valor.Any(char.IsControl) || valor.Any(char.IsWhiteSpace))
            throw new ArgumentException("Correo no válido.");
        if(!MailAddress.TryCreate(valor,out var direccion) || !string.Equals(direccion.Address,valor,StringComparison.OrdinalIgnoreCase)
           || !string.IsNullOrEmpty(direccion.DisplayName))
            throw new ArgumentException("Correo no válido.");
        // Correo de recuperación no es usuario de login. Preservar caracteres del
        // local-part; dominio insensible a mayúscula. Sin Gmail-style rewrite.
        var arroba=valor.LastIndexOf('@');
        if(arroba<1 || arroba==valor.Length-1) throw new ArgumentException("Correo no válido.");
        return valor[..(arroba+1)]+valor[(arroba+1)..].ToLowerInvariant();
    }

    public static string Enmascarar(CanalContactoRecuperacion canal,string canonico)
    {
        if(canal==CanalContactoRecuperacion.Correo)
        {
            var i=canonico.LastIndexOf('@');
            if(i<1 || i==canonico.Length-1) return "***";
            // Exponer como máximo un carácter de cada parte y nunca dominio completo.
            return canonico[..1]+"***@"+canonico[(i+1)..(i+2)]+"***";
        }
        if(canal is CanalContactoRecuperacion.Sms or CanalContactoRecuperacion.WhatsApp)
        {
            if(canonico.Length is <5 or >16 || canonico[0]!='+' || canonico[1..].Any(c=>c is <'0' or >'9'))return "***";
            return "+***"+canonico[^2..];
        }
        return "***";
    }
}
