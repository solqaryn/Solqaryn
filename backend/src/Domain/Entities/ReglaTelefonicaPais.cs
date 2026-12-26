namespace Solqaryn.Domain.Entities;

/// <summary>Versión inmutable de una regla nacional de numeración respaldada por una fuente.</summary>
public sealed class ReglaTelefonicaPais
{
    public int Id { get; set; }
    public int PaisId { get; set; }
    public int PrefijoId { get; set; }
    public int Version { get; set; }
    public int FuenteId { get; set; }
    public DateTime FechaRegistroUtc { get; set; }
    public bool Sellada { get; private set; }
    public bool Activa { get; private set; }
    public int? ClaveActiva { get; private set; }
    public long Revision { get; private set; } = 1;

    public void Sellar() => Sellada=true;

    public void CambiarEstado(bool activa)
    {
        if (activa&&!Sellada)throw new InvalidOperationException("La regla no está sellada.");
        if (Activa == activa) return;
        Activa = activa;
        ClaveActiva = activa ? 1 : null;
        Revision = checked(Revision + 1);
    }
}

/// <summary>Rango nacional literal, sin expresión regular libre ni lógica arbitraria.</summary>
public sealed class RangoTelefonicoNacional
{
    public int Id { get; set; }
    public int ReglaId { get; set; }
    public string PrefijoNacional { get; set; } = "";
    public int LongitudMin { get; set; }
    public int LongitudMax { get; set; }
    public string Troncal { get; set; } = "";
}
