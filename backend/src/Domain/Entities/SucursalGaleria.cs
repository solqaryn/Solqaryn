namespace Solqaryn.Domain.Entities;

/// <summary>Galería privada de una sucursal, sin URLs de entrega públicas.</summary>
public sealed class SucursalGaleria
{
    public int EmpresaId { get; set; }
    public int SucursalId { get; set; }
    public string Version { get; set; } = string.Empty;
    public string ImagenesJson { get; set; } = "[]";
    // Una retirada deja de ser visible al confirmar el cambio. Los IDs se conservan
    // hasta comprobar la eliminación física del objeto privado.
    public string PendientesRetiroJson { get; set; } = "[]";
}
