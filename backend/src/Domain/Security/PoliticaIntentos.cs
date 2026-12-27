namespace Solqaryn.Domain.Security;

public sealed record PoliticaIntentos(int Umbral,TimeSpan Ventana,TimeSpan BloqueoBase,TimeSpan BloqueoMaximo,long Version)
{
    public void Validar()
    {
        if(Umbral is not (3 or 5 or 10)||Ventana<TimeSpan.FromMinutes(1)||Ventana>TimeSpan.FromHours(24)||
           BloqueoBase<TimeSpan.FromSeconds(30)||BloqueoMaximo<BloqueoBase||BloqueoMaximo>TimeSpan.FromHours(24)||Version<=0)
            throw new ArgumentException("Política inválida.");
    }
}
public sealed record EstadoIntentos(int Fallos,DateTime? InicioVentanaUtc,DateTime? BloqueadoHastaUtc,int Ciclos,long VersionPolitica);
public sealed record DecisionIntento(EstadoIntentos Estado,bool AutorizarCredenciales,bool Mutado);

public static class EvaluadorIntentos
{
    // Desbloqueo administrativo explícito: nunca autoriza una credencial,
    // nunca modifica un estado que no tenga bloqueo temporal vigente.
    public static DecisionIntento DesbloquearTemporal(PoliticaIntentos p,EstadoIntentos e,DateTime ahoraUtc)
    {
        p.Validar();
        if(ahoraUtc.Kind!=DateTimeKind.Utc||e.Fallos<0||e.Ciclos<0)throw new ArgumentException("Estado o reloj inválido.");
        if(e.BloqueadoHastaUtc is not DateTime hasta||hasta<=ahoraUtc)return new(e,false,false);
        return new(new(0,null,null,0,p.Version),false,true);
    }

    // Invariantes puras: llamada bajo lock del propietario, una vez por solicitud.
    // "Correcto" significa credencial y autoridad válidas; NUNCA solo contraseña.
    public static DecisionIntento Aplicar(PoliticaIntentos p,EstadoIntentos e,DateTime ahoraUtc,bool correcto)
    {
        p.Validar();
        if(ahoraUtc.Kind!=DateTimeKind.Utc||e.Fallos<0||e.Ciclos<0)throw new ArgumentException("Estado o reloj inválido.");
        if(e.BloqueadoHastaUtc is DateTime hasta&&hasta>ahoraUtc)
            return new(e,false,false); // Ningún intento extiende el bloqueo vigente.
        if(correcto)return new(new(0,null,null,0,p.Version),true,true);
        bool nueva=e.InicioVentanaUtc is null||e.InicioVentanaUtc.Value+p.Ventana<=ahoraUtc||e.BloqueadoHastaUtc.HasValue;
        var inicio=nueva?ahoraUtc:e.InicioVentanaUtc!.Value;
        var fallos=nueva?1:checked(e.Fallos+1);
        // Cuando la política cambia, un umbral reducido aplica al siguiente fallo,
        // sin inventar intentos históricos. El nivel progresivo sólo persiste si
        // el bloqueo acaba de expirar o su ventana anterior sigue vigente.
        var ciclos=nueva&&!e.BloqueadoHastaUtc.HasValue?0:e.Ciclos;
        if(fallos<p.Umbral)return new(new(fallos,inicio,null,ciclos,p.Version),false,true);
        int nivel=Math.Clamp(ciclos,0,10);
        var duracion=TimeSpan.FromTicks(Math.Min(p.BloqueoMaximo.Ticks,checked(p.BloqueoBase.Ticks*(1L<<nivel))));
        return new(new(p.Umbral,inicio,ahoraUtc+duracion,Math.Min(10,ciclos+1),p.Version),false,true);
    }
}
