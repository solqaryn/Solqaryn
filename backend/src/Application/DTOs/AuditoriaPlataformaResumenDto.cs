namespace Solqaryn.Application.DTOs;
public sealed record AuditoriaPlataformaResumenDto(int Id,DateTime Fecha,string NombreUsuario,int? EmpresaId,string Modulo,string Accion,string Resultado);
