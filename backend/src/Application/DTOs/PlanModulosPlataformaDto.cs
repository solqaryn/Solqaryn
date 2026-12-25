namespace Solqaryn.Application.DTOs;
public sealed class PlanModulosPlataformaDto
{
    public int Id {get;set;}
    public string Codigo {get;set;}="";
    public string Nombre {get;set;}="";
    public bool Activo {get;set;}=true;
    public List<string> Modulos {get;set;}=new();
}
public sealed record AsignarPlanPlataformaDto(int PlanId);
