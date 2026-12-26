namespace Solqaryn.Domain.Entities;

/// <summary>
/// Autoridad de serialización por dirección. No es una cuenta bancaria.
/// Origen y destino referencian especificaciones inmutables de GEO-05.
/// </summary>
public sealed class ParTipoCambio
{
    private ParTipoCambio() { }
    public int Id { get; private set; }
    public int OrigenEspecificacionId { get; private set; }
    public int DestinoEspecificacionId { get; private set; }
    public long Revision { get; private set; } = 1;
    public ParTipoCambio(int origen, int destino)
    {
        if(origen<=0||destino<=0||origen==destino)throw new ArgumentOutOfRangeException(nameof(origen),"El par dirigido requiere dos unidades distintas.");
        OrigenEspecificacionId=origen;
        DestinoEspecificacionId=destino;
    }
    public void RegistrarCambio() => Revision=checked(Revision+1);
}
