using System.Text.RegularExpressions;
using Solqaryn.Application.Exceptions;

namespace Solqaryn.Application.Common;

/// <summary>Reglas únicas de identidad para altas globales y empresariales.</summary>
public static class ValidacionIdentidadUsuario
{
    private static readonly Regex UsuarioValido = new("^[a-zA-Z0-9._-]{3,50}$", RegexOptions.Compiled | RegexOptions.CultureInvariant);
    public static string NormalizarNombreUsuario(string? valor)
    {
        var normalizado = valor?.Trim() ?? string.Empty;
        if (!UsuarioValido.IsMatch(normalizado))
            throw new BusinessRuleException("El nombre de usuario debe tener entre 3 y 50 caracteres y usar únicamente letras, números, punto, guion o guion bajo.");
        return normalizado;
    }

    public static string NormalizarNombreCompleto(string? valor)
    {
        var normalizado = Regex.Replace(valor?.Trim() ?? string.Empty, "\\s+", " ");
        if (normalizado.Length < 3 || normalizado.Length > 150)
            throw new BusinessRuleException("El nombre completo debe tener entre 3 y 150 caracteres.");
        return normalizado;
    }

    public static void ValidarPasswordSegura(string password)
    {
        if (string.IsNullOrWhiteSpace(password) || password.Length < 10 || password.Length > 128)
            throw new BusinessRuleException("La contraseña debe tener entre 10 y 128 caracteres.");
        if (System.Text.Encoding.UTF8.GetByteCount(password)>72)
            throw new BusinessRuleException("La contraseña no puede exceder 72 bytes UTF-8.");
        if (!password.Any(char.IsUpper) || !password.Any(char.IsLower) || !password.Any(char.IsDigit) || !password.Any(c => !char.IsLetterOrDigit(c)))
            throw new BusinessRuleException("La contraseña debe incluir mayúscula, minúscula, número y símbolo.");
    }

    public static string HashPassword(string password)
    {
        ValidarPasswordSegura(password);
        return BCrypt.Net.BCrypt.HashPassword(password, workFactor: 12);
    }
}
