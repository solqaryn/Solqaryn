namespace Solqaryn.Domain.Entities;

/// <summary>Prueba estructurada de conversión voluntaria de identidad global
/// a empresa. La autoridad vigente sigue en UsuarioEmpresa y UsuarioRolPlataforma.</summary>
public sealed class ConversionIdentidadEmpresa
{
    private ConversionIdentidadEmpresa(){}
    public ConversionIdentidadEmpresa(int usuarioEmpresaId,int autorizadoPorUsuarioId,DateTime fechaUtc,string motivo)
    {
        if(usuarioEmpresaId<=0 || autorizadoPorUsuarioId<=0)throw new ArgumentOutOfRangeException(nameof(usuarioEmpresaId));
        if(string.IsNullOrWhiteSpace(motivo)||motivo.Trim().Length>250)throw new ArgumentException("Motivo obligatorio, hasta 250 caracteres.",nameof(motivo));
        UsuarioEmpresaId=usuarioEmpresaId;AutorizadoPorUsuarioId=autorizadoPorUsuarioId;FechaUtc=fechaUtc;Motivo=motivo.Trim();
    }
    public int UsuarioEmpresaId {get;private set;}
    public int AutorizadoPorUsuarioId {get;private set;}
    public DateTime FechaUtc {get;private set;}
    public string Motivo {get;private set;}="";
}
