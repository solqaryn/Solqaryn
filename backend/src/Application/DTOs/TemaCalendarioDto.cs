namespace Solqaryn.Application.DTOs;

public sealed class TemaProgramacionEntradaDto
{
    public Guid Id { get; set; }
    public string Nombre { get; set; } = "";
    public string InicioLocal { get; set; } = "";
    public string FinLocal { get; set; } = "";
    public string ZonaHoraria { get; set; } = "";
    public int Prioridad { get; set; }
    public bool Activa { get; set; }
    public TemaVisualDto? Tema { get; set; }
}

public sealed record TemaProgramacionDto(Guid Id, string Nombre, string InicioLocal, string FinLocal,
    string ZonaHoraria, DateTimeOffset InicioUtc, DateTimeOffset FinUtc, int Prioridad, bool Activa, TemaVisualDto Tema);
public sealed record TemaCalendarioRevisionDto(long Version, DateTime ActualizadaUtc, List<TemaProgramacionDto> Programaciones);
public sealed record TemaCalendarioDto(long Version, string ZonaHoraria, DateTimeOffset AhoraUtc,
    List<TemaProgramacionDto> Programaciones, List<long> VersionesRestaurables, Guid? ProgramacionVigente);
public sealed class ActualizarTemaCalendarioDto
{
    public long Version { get; set; }
    public List<TemaProgramacionEntradaDto>? Programaciones { get; set; }
}
public sealed record RestaurarTemaCalendarioDto(long Version, long VersionAnterior);
