// AUTH-03: candidato local, pendiente de validación causal en QA.
// El repositorio persistirá clases distintas por propietario (global y cuenta tenant).
namespace Solqaryn.Domain.Security;

public enum EstadoRecuperacion { Pendiente=1, Consumido=2, Invalidado=3, Expirado=4, Agotado=5 }
public enum DecisionRecuperacion { RechazoNeutro=0, EmitirSesionRestringida=1 }

public sealed record DesafioRecuperacionEstado(EstadoRecuperacion Estado,DateTime EmitidoUtc,DateTime ExpiraUtc,
    DateTime? CerradoUtc,int Fallos,long Revision,long RevisionContacto,long RevisionCredencial);
public sealed record TransicionRecuperacion(DesafioRecuperacionEstado Estado,DecisionRecuperacion Decision,bool Mutado);

/// <summary>Evalúa bajo bloqueo del propietario y del desafío. El caller valida
/// identidad, empresa, origen, canal, propósito, revisiones vigentes y HMAC antes.
/// No crea sesión normal ni entrega una prueba. La decisión positiva se confirma
/// con el consumo persistido y una única sesión restringida en la MISMA transacción.</summary>
public static class EvaluadorDesafioRecuperacion
{
    public static TransicionRecuperacion Confirmar(DesafioRecuperacionEstado s,DateTime ahoraUtc,
        bool contextoYContactoVigentes,bool pruebaValida,int maxFallos)
    {
        Validar(s,ahoraUtc,maxFallos);
        if(s.Estado!=EstadoRecuperacion.Pendiente)return Rechazo(s,false);
        // Una referencia ajena no concede autoridad ni siquiera para cerrar
        // un registro expirado. La expiración se evalúa sólo dentro de su ámbito.
        if(!contextoYContactoVigentes)return Rechazo(s,false);
        if(ahoraUtc>=s.ExpiraUtc)return Rechazo(Cerrar(s,EstadoRecuperacion.Expirado,ahoraUtc),true);
        if(!pruebaValida)
        {
            int fallos=checked(s.Fallos+1);
            var siguiente=s with {Fallos=fallos,Revision=checked(s.Revision+1)};
            if(fallos>=maxFallos)
                siguiente=siguiente with{Estado=EstadoRecuperacion.Agotado,CerradoUtc=ahoraUtc};
            return Rechazo(siguiente,true);
        }
        if(s.Fallos>=maxFallos)return Rechazo(Cerrar(s,EstadoRecuperacion.Agotado,ahoraUtc),true);
        return new(Cerrar(s,EstadoRecuperacion.Consumido,ahoraUtc),DecisionRecuperacion.EmitirSesionRestringida,true);
    }
    public static DesafioRecuperacionEstado Invalidar(DesafioRecuperacionEstado s,DateTime ahoraUtc)
    {
        Validar(s,ahoraUtc,10);
        return s.Estado==EstadoRecuperacion.Pendiente?Cerrar(s,EstadoRecuperacion.Invalidado,ahoraUtc):s;
    }
    private static DesafioRecuperacionEstado Cerrar(DesafioRecuperacionEstado s,EstadoRecuperacion estado,DateTime ahoraUtc)
        =>s with{Estado=estado,CerradoUtc=ahoraUtc,Revision=checked(s.Revision+1)};
    private static TransicionRecuperacion Rechazo(DesafioRecuperacionEstado s,bool mutado)=>new(s,DecisionRecuperacion.RechazoNeutro,mutado);
    private static void Validar(DesafioRecuperacionEstado s,DateTime ahoraUtc,int maxFallos)
    {
        if(!Enum.IsDefined(s.Estado)||ahoraUtc.Kind!=DateTimeKind.Utc||s.EmitidoUtc.Kind!=DateTimeKind.Utc||
            s.ExpiraUtc.Kind!=DateTimeKind.Utc||s.ExpiraUtc<=s.EmitidoUtc||s.Revision<=0||s.RevisionContacto<=0||
            s.RevisionCredencial<=0||s.Fallos<0||s.Fallos>10||maxFallos is not (3 or 5 or 10)||
            (s.Estado==EstadoRecuperacion.Pendiente)!=(s.CerradoUtc is null))
            throw new ArgumentException("Estado de recuperación inválido.");
    }
}
