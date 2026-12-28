using Solqaryn.Domain.Common;
using Solqaryn.Domain.Enums.Cajas;

namespace Solqaryn.Domain.Entities.Cajas;

public class Caja : BaseEntity
{
    public string Nombre { get; private set; } = null!;
    public EstadoCaja Estado { get; private set; }
    public int? SesionActivaId { get; private set; }
    // NULL significa registro histórico sin asignación física acreditada.
    public string? Codigo { get; private set; }
    public int? SucursalId { get; private set; }
    public int? AlmacenId { get; private set; }
    public int? UbicacionAlmacenId { get; private set; }
    public int? ResponsableUsuarioId { get; private set; }
    public bool IdentidadFisicaCompleta => Codigo is not null && SucursalId is > 0 &&
        AlmacenId is > 0 && UbicacionAlmacenId is > 0 && ResponsableUsuarioId is > 0;

    protected Caja() { }

    public Caja(string nombre)
    {
        if (string.IsNullOrWhiteSpace(nombre))
            throw new ArgumentException("El nombre de la caja es requerido.", nameof(nombre));

        Nombre = nombre.Trim();
        Estado = EstadoCaja.Inactiva;
    }

    public static string NormalizarCodigo(string? codigo)
    {
        var valor = codigo?.Trim().ToUpperInvariant();
        if (string.IsNullOrWhiteSpace(valor) || valor.Length > 40)
            throw new ArgumentException("El código de la caja es requerido y admite hasta 40 caracteres.", nameof(codigo));
        return valor;
    }

    public void ConfigurarIdentidadFisica(string codigo, int sucursalId, int almacenId,
        int ubicacionAlmacenId, int responsableUsuarioId)
    {
        if (SesionActivaId.HasValue)
            throw new InvalidOperationException("No se puede modificar la identidad física con una sesión de caja activa.");
        var normalizado = NormalizarCodigo(codigo);
        if (sucursalId <= 0 || almacenId <= 0 || ubicacionAlmacenId <= 0 || responsableUsuarioId <= 0)
            throw new ArgumentException("La identidad física requiere sucursal, almacén, ubicación y responsable válidos.");
        Codigo = normalizado;
        SucursalId = sucursalId;
        AlmacenId = almacenId;
        UbicacionAlmacenId = ubicacionAlmacenId;
        ResponsableUsuarioId = responsableUsuarioId;
        FechaActualizacion = DateTime.UtcNow;
    }

    public void Activar()
    {
        Estado = EstadoCaja.Activa;
        FechaActualizacion = DateTime.UtcNow;
    }

    public void Desactivar()
    {
        if (SesionActivaId.HasValue)
            throw new InvalidOperationException("No se puede desactivar una caja con una sesión activa.");

        Estado = EstadoCaja.Inactiva;
        FechaActualizacion = DateTime.UtcNow;
    }

    public void RegistrarSesionActiva(int sesionId)
    {
        if (Estado != EstadoCaja.Activa)
            throw new InvalidOperationException("La caja debe estar activa para registrar una sesión.");
        if (sesionId <= 0)
            throw new ArgumentOutOfRangeException(nameof(sesionId), "La sesión debe estar persistida.");
        if (SesionActivaId.HasValue)
            throw new InvalidOperationException("La caja ya tiene una sesión activa.");

        SesionActivaId = sesionId;
        FechaActualizacion = DateTime.UtcNow;
    }

    public void LiberarSesionActiva(int sesionId)
    {
        if (!SesionActivaId.HasValue || SesionActivaId.Value != sesionId)
            throw new InvalidOperationException("La sesión indicada no coincide con la sesión activa de la caja.");

        SesionActivaId = null;
        FechaActualizacion = DateTime.UtcNow;
    }
}
