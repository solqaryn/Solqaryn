namespace Solqaryn.Domain.Entities;

/// <summary>Calendario versionado independiente del tema base. Id=0 para plataforma; para empresa Id==EmpresaId.</summary>
public sealed class TemaCalendario
{
    public int Id { get; set; }
    public int? EmpresaId { get; set; }
    public long Version { get; set; }
    public string ProgramacionesJson { get; set; } = "[]";
    public string HistorialJson { get; set; } = "[]";
    public DateTime ActualizadaUtc { get; set; }
}
