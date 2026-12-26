namespace Solqaryn.Domain.Security;

public sealed class UsuarioEstadoIntentos
{
    public int UsuarioId {get;private set;}
    public PropositoIntento Proposito {get;private set;}
    public int Fallos {get;private set;}
    public DateTime? InicioVentanaUtc {get;private set;}
    public DateTime? BloqueadoHastaUtc {get;private set;}
    public int Ciclos {get;private set;}
    public long RevisionGlobal {get;private set;}
    public long Revision {get;private set;}
    private UsuarioEstadoIntentos(){}
    public UsuarioEstadoIntentos(int usuario,PropositoIntento proposito,long revisionGlobal)
    {
        if(usuario<=0||!Enum.IsDefined(proposito)||revisionGlobal<=0)throw new ArgumentException("Identidad o política inválida.");
        UsuarioId=usuario;Proposito=proposito;RevisionGlobal=revisionGlobal;Revision=1;
    }
    public EstadoIntentos Obtener()=>new(Fallos,InicioVentanaUtc,BloqueadoHastaUtc,Ciclos,RevisionGlobal);
    // No cambiar identidad ni política administrativa de Usuario; únicamente estado temporal.
    public void Aplicar(DecisionIntento decision,long revisionGlobal,long revision)
    {
        if(revision!=Revision)throw new InvalidOperationException("Estado de intentos desactualizado.");
        if(!decision.Mutado)return;
        if(revisionGlobal<=0||decision.Estado.VersionPolitica!=revisionGlobal)throw new ArgumentException("Versión de política no acreditada.");
        Fallos=decision.Estado.Fallos;InicioVentanaUtc=decision.Estado.InicioVentanaUtc;
        BloqueadoHastaUtc=decision.Estado.BloqueadoHastaUtc;Ciclos=decision.Estado.Ciclos;RevisionGlobal=revisionGlobal;
        Revision=checked(Revision+1);
    }
}

public sealed class CuentaClienteEstadoIntentos
{
    public int EmpresaId {get;private set;}
    public int CuentaClienteId {get;private set;}
    public PropositoIntento Proposito {get;private set;}
    public int Fallos {get;private set;}
    public DateTime? InicioVentanaUtc {get;private set;}
    public DateTime? BloqueadoHastaUtc {get;private set;}
    public int Ciclos {get;private set;}
    public long RevisionGlobal {get;private set;}
    public long? RevisionEmpresa {get;private set;}
    public long Revision {get;private set;}
    private CuentaClienteEstadoIntentos(){}
    public CuentaClienteEstadoIntentos(int empresa,int cuenta,PropositoIntento proposito,long revisionGlobal,long? revisionEmpresa)
    {
        if(empresa<=0||cuenta<=0||!Enum.IsDefined(proposito)||revisionGlobal<=0||revisionEmpresa is <=0)
            throw new ArgumentException("Identidad o política inválida.");
        EmpresaId=empresa;CuentaClienteId=cuenta;Proposito=proposito;RevisionGlobal=revisionGlobal;RevisionEmpresa=revisionEmpresa;Revision=1;
    }
    public EstadoIntentos Obtener()=>new(Fallos,InicioVentanaUtc,BloqueadoHastaUtc,Ciclos,RevisionGlobal);
    // Revisiones global y local distintas, sin asumir igualdad ni concatenarlas en un entero.
    public void Aplicar(DecisionIntento decision,long global,long? empresa,long revision)
    {
        if(revision!=Revision)throw new InvalidOperationException("Estado de intentos desactualizado.");
        if(!decision.Mutado)return;
        if(global<=0||empresa is <=0||decision.Estado.VersionPolitica!=global)throw new ArgumentException("Versión de política no acreditada.");
        Fallos=decision.Estado.Fallos;InicioVentanaUtc=decision.Estado.InicioVentanaUtc;
        BloqueadoHastaUtc=decision.Estado.BloqueadoHastaUtc;Ciclos=decision.Estado.Ciclos;RevisionGlobal=global;
        RevisionEmpresa=empresa;Revision=checked(Revision+1);
    }
}
