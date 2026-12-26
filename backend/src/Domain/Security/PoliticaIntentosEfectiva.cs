namespace Solqaryn.Domain.Security;

public sealed record PoliticaIntentosEfectiva(PoliticaIntentos Valores,long RevisionGlobal,long? RevisionEmpresa,bool Heredada,bool AjustadaPorLimites)
{
    public static PoliticaIntentosEfectiva Resolver(PoliticaIntentos global,PoliticaIntentos? empresa)
    {
        global.Validar();
        if(empresa is null)return new(global,global.Version,null,true,false);
        empresa.Validar();
        // Overrides legados no pueden eludir límites globales endurecidos.
        var umbral=Math.Min(global.Umbral,empresa.Umbral);
        var ventana=global.Ventana>empresa.Ventana?global.Ventana:empresa.Ventana;
        var inicio=global.BloqueoBase>empresa.BloqueoBase?global.BloqueoBase:empresa.BloqueoBase;
        if(inicio>global.BloqueoMaximo)inicio=global.BloqueoMaximo;
        var final=global.BloqueoMaximo;
        var p=new PoliticaIntentos(umbral,ventana,inicio,final,global.Version);
        p.Validar();
        var ajustado=umbral!=empresa.Umbral||ventana!=empresa.Ventana||inicio!=empresa.BloqueoBase||final!=empresa.BloqueoMaximo;
        return new(p,global.Version,empresa.Version,false,ajustado);
    }
}
