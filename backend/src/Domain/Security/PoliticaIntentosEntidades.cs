namespace Solqaryn.Domain.Security;

public enum PropositoIntento { Login=1, SolicitudRecuperacion=2, ComprobanteRecuperacion=3, VerificacionContacto=4 }
public sealed class PoliticaIntentosGlobal
{
    public PropositoIntento Proposito {get;private set;}
    public int Umbral {get;private set;}
    public int VentanaSegundos {get;private set;}
    public int BloqueoBaseSegundos {get;private set;}
    public int BloqueoMaximoSegundos {get;private set;}
    public long Revision {get;private set;}
    public DateTime ActualizadaUtc {get;private set;}
    private PoliticaIntentosGlobal(){}
    public PoliticaIntentosGlobal(PropositoIntento proposito,PoliticaIntentos valores,DateTime ahora)
    {
        if(!Enum.IsDefined(proposito)||ahora.Kind!=DateTimeKind.Utc)throw new ArgumentException("Política inválida.");
        Proposito=proposito;Aplicar(valores,ahora,1);
    }
    public void Actualizar(PoliticaIntentos valores,long revision,DateTime ahora)
    {
        if(revision!=Revision)throw new InvalidOperationException("Política desactualizada.");
        Aplicar(valores,ahora,checked(Revision+1));
    }
    private void Aplicar(PoliticaIntentos p,DateTime ahora,long siguiente)
    {
        p.Validar();if(ahora.Kind!=DateTimeKind.Utc)throw new ArgumentException("Reloj inválido.");
        Umbral=p.Umbral;VentanaSegundos=checked((int)p.Ventana.TotalSeconds);BloqueoBaseSegundos=checked((int)p.BloqueoBase.TotalSeconds);
        BloqueoMaximoSegundos=checked((int)p.BloqueoMaximo.TotalSeconds);Revision=siguiente;ActualizadaUtc=ahora;
    }
    public PoliticaIntentos Obtener()=>new(Umbral,TimeSpan.FromSeconds(VentanaSegundos),TimeSpan.FromSeconds(BloqueoBaseSegundos),TimeSpan.FromSeconds(BloqueoMaximoSegundos),Revision);
}
/* El diseño de override empresarial debe adquirir lock de política global,
   validar sus límites y revision, y no tocar política de personal. No modelar como herencia EF
   con discriminator compartido: dominio global/tenant son tablas y autoridades independientes. */
public sealed class PoliticaIntentosEmpresa
{
    public int EmpresaId {get;private set;}
    public PropositoIntento Proposito {get;private set;}
    public int Umbral {get;private set;}
    public int VentanaSegundos {get;private set;}
    public int BloqueoBaseSegundos {get;private set;}
    public int BloqueoMaximoSegundos {get;private set;}
    public long Revision {get;private set;}
    public long RevisionGlobal {get;private set;}
    public DateTime ActualizadaUtc {get;private set;}
    private PoliticaIntentosEmpresa(){}
    public PoliticaIntentosEmpresa(int empresa,PropositoIntento proposito,PoliticaIntentos p,PoliticaIntentos global,DateTime ahora)
    {
        if(empresa<=0||!Enum.IsDefined(proposito))throw new ArgumentException("Ámbito inválido.");
        EmpresaId=empresa;Proposito=proposito;Aplicar(p,global,ahora,1);
    }
    public void Actualizar(PoliticaIntentos p,PoliticaIntentos global,long revision,DateTime ahora)
    {
        if(Revision!=revision)throw new InvalidOperationException("Política desactualizada.");
        Aplicar(p,global,ahora,checked(Revision+1));
    }
    public PoliticaIntentos Obtener()=>new(Umbral,TimeSpan.FromSeconds(VentanaSegundos),TimeSpan.FromSeconds(BloqueoBaseSegundos),TimeSpan.FromSeconds(BloqueoMaximoSegundos),Revision);
    private void Aplicar(PoliticaIntentos p,PoliticaIntentos global,DateTime ahora,long siguiente)
    {
        p.Validar();global.Validar();if(ahora.Kind!=DateTimeKind.Utc)throw new ArgumentException("Reloj inválido.");
        // Propuesta estricta: empresa puede ser más restrictiva, no relajar las guardas globales.
        if(p.Umbral>global.Umbral||p.Ventana<global.Ventana||p.BloqueoBase<global.BloqueoBase||p.BloqueoMaximo!=global.BloqueoMaximo)
            throw new ArgumentException("Política fuera de límites de plataforma.");
        Umbral=p.Umbral;VentanaSegundos=checked((int)p.Ventana.TotalSeconds);BloqueoBaseSegundos=checked((int)p.BloqueoBase.TotalSeconds);
        BloqueoMaximoSegundos=checked((int)p.BloqueoMaximo.TotalSeconds);Revision=siguiente;RevisionGlobal=global.Version;ActualizadaUtc=ahora;
    }
}
