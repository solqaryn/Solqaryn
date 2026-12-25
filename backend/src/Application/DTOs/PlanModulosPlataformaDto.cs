namespace Solqaryn.Application.DTOs;
public sealed class PlanModulosPlataformaDto
{
    public int Id {get;set;}
    public string Codigo {get;set;}="";
    public string Nombre {get;set;}="";
    public bool Activo {get;set;}=true;
    public bool Asignado {get;set;}
    public List<string> Modulos {get;set;}=new();
    public RespaldoPlanPlataformaDto? Respaldos {get;set;}
}
public sealed record RespaldoPlanPlataformaDto(bool Habilitado,int? RetencionSemanas=null,int? MaxMiB=null);
public sealed record AsignarPlanPlataformaDto(int PlanId,int? SuscripcionEsperadaId=null,bool VerificarAsignacion=false);
public sealed record PlanActualEmpresaPlataformaDto(int EmpresaId,int? PlanId,string? PlanNombre,bool? PlanActivo,int? SuscripcionId);
