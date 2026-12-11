namespace Solqaryn.Application.Interfaces;

/// <summary>Conserva la evidencia de una creación financiera en la misma transacción.
/// Sólo para solicitudes con clave explícita, bajo empresa y actor autorizados.</summary>
public interface IFinanzasRegistroAtomico
{
    Task<T> EjecutarAsync<T>(string entidad, int usuarioId, string claveHash, string huella,
        Func<Task<T>> crear, Func<int, Task<T?>> consultar, Func<T, int> obtenerId) where T : class;
}
