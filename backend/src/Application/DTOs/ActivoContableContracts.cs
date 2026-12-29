using System.ComponentModel.DataAnnotations;

namespace Solqaryn.Application.DTOs;

/// <summary>Datos explícitos del contrato de valoración; el servidor determina empresa,
/// moneda, identidad de activo, costo, compra, perfil vigente y actor.</summary>
public sealed record ConfigurarActivoContableDto(
    int AsientoAdquisicionId,
    int CuentaActivoId,
    int CuentaAcumuladaId,
    int CuentaGastoDepreciacionId,
    int CuentaPerdidaBajaId,
    int Metodo,
    DateOnly Inicio,
    int VidaMeses,
    decimal? VidaUnidades,
    decimal Residual,
    int PerfilFiscalEsperadoId,
    [Required, MaxLength(250)] string ReferenciaRegla,
    [Required, MaxLength(32)] string OperacionId,
    long VersionActivo);

public sealed record RegistrarDepreciacionActivoDto(
    DateOnly Fecha,
    decimal? Unidades,
    [Required, MaxLength(32)] string OperacionId,
    long Version,
    [Required, MaxLength(350)] string Motivo);

public sealed record RegistrarBajaContableActivoDto(
    DateOnly Fecha,
    long EventoDisposicionId,
    [Required, MaxLength(32)] string OperacionId,
    long Version,
    [Required, MaxLength(350)] string Motivo);

public sealed record RevertirActivoContableDto(
    DateOnly Fecha,
    long EventoId,
    [Required, MaxLength(32)] string OperacionId,
    long Version,
    [Required, MaxLength(350)] string Motivo);

public sealed record ActivoContableDto(
    int ActivoId, int EmpresaId, int? CompraId, int AsientoAdquisicionId,
    int CuentaActivoId, int CuentaAcumuladaId, int CuentaGastoDepreciacionId,
    int CuentaPerdidaBajaId, int PerfilFiscalId, string PerfilFiscalVersion,
    string ReferenciaRegla, int Metodo, DateOnly Inicio, int VidaMeses,
    decimal? VidaUnidades, string Moneda, int Decimales, string Redondeo,
    decimal Costo, decimal Residual, decimal Acumulado, decimal ValorLibro,
    int Mes, decimal Avance, bool DispuestoContablemente, long Version);

public sealed record ActivoContableEventoDto(
    long Id, int EmpresaId, int ActivoId, int Tipo, DateOnly Fecha, int PeriodoId, int? AsientoId,
    long? ReversionDeId, long? EventoDisposicionId, decimal Importe,
    decimal AcumuladoAnterior, decimal AcumuladoNuevo,
    decimal ValorLibroAnterior, decimal ValorLibroNuevo,
    decimal AvanceAnterior, decimal AvanceNuevo, int MesAnterior, int MesNuevo,
    bool DispuestoAnterior, bool DispuestoNuevo, long Version,
    string Motivo, string Responsable, DateTime RegistroUtc);

public sealed record ActivoContableOpcionesDto(int EmpresaId,int ActivoId,int? PerfilFiscalId,
    string? PerfilNombre,string? PerfilVersion,string Moneda,DateOnly FechaCivil,
    long? EventoDisposicionId,long? EventoReversibleId,IReadOnlyList<PeriodoActivoContableDto> Periodos);
public sealed record PeriodoActivoContableDto(int Id,DateOnly Desde,DateOnly Hasta);
public sealed record ReferenciaActivoContableDto(int Id,string Etiqueta);
