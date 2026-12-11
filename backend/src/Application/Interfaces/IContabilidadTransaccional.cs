using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Interfaces;

public interface IContabilidadTransaccional
{
    Task<T> EjecutarAsync<T>(ModuloSistema modulo, AccionPermiso accion, Func<Task<T>> operacion);
}

public static class ContabilidadEvidencia
{
    public const string MotivoTitularidad = "Titularidad contable de creacion confirmada";
}
