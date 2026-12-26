namespace Solqaryn.Domain.Entities;

/// <summary>
/// GEO-05: versión verificable de la unidad monetaria. El código ISO estable
/// vive en Moneda (GEO-01); jamás reetiqueta un importe histórico.
/// </summary>
public sealed class MonedaEspecificacion
{
    public int Id { get; set; }
    public int MonedaId { get; set; }
    public int Version { get; set; }
    public int FuenteId { get; set; }
    public string Simbolo { get; set; } = string.Empty;
    public int Decimales { get; set; }
    public DateTime FechaRegistroUtc { get; set; }
    public bool Activa { get; private set; }
    public long Revision { get; private set; } = 1;
    public int? ClaveActiva { get; private set; }
    public void CambiarEstado(bool activo)
    {
        if(Activa==activo)return;
        Activa=activo;ClaveActiva=activo?1:null;Revision=checked(Revision+1);
    }
}
