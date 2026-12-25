namespace Solqaryn.Domain.Entities;

/// Sesión revocable de revisión con empresa objetivo inequívoca.
/// No almacena JWT ni contraseñas; los grants vigentes se consultan en cada operación.
public sealed class SesionRevisionPlataforma
{
    private SesionRevisionPlataforma() { }

    public SesionRevisionPlataforma(int usuarioId, int empresaObjetivoId, string motivo, DateTime ahoraUtc)
    {
        if (usuarioId <= 0 || empresaObjetivoId <= 0) throw new ArgumentOutOfRangeException(nameof(empresaObjetivoId));
        if (string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length > 250) throw new ArgumentException("Motivo de revisión obligatorio, hasta 250 caracteres.", nameof(motivo));
        Id = Guid.NewGuid().ToString("N");
        UsuarioId = usuarioId;
        EmpresaObjetivoId = empresaObjetivoId;
        Motivo = motivo.Trim();
        CreadaUtc = ahoraUtc;
        ExpiraUtc = ahoraUtc.AddMinutes(20);
    }

    public string Id { get; private set; } = "";
    public int UsuarioId { get; private set; }
    public int EmpresaObjetivoId { get; private set; }
    public string Motivo { get; private set; } = "";
    public DateTime CreadaUtc { get; private set; }
    public DateTime ExpiraUtc { get; private set; }
    public DateTime? RevocadaUtc { get; private set; }

    public bool Vigente(DateTime ahoraUtc) => RevocadaUtc is null && ahoraUtc >= CreadaUtc && ahoraUtc < ExpiraUtc;
    public void Revocar(DateTime ahoraUtc)
    {
        if (ahoraUtc < CreadaUtc) throw new ArgumentOutOfRangeException(nameof(ahoraUtc));
        RevocadaUtc ??= ahoraUtc;
    }
}
