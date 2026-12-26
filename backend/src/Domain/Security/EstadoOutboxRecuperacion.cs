// AUTH-03: candidato local, pendiente de validación causal en QA.
using Solqaryn.Domain.Entities;
namespace Solqaryn.Domain.Security;

public sealed record EstadoOutboxRecuperacion(EstadoEntregaRecuperacion Estado,int Intentos,long Revision,
    Guid? LeaseId,DateTime? LeaseHastaUtc,DateTime NoAntesUtc,DateTime ExpiraUtc,DateTime? CerradoUtc);
public sealed record TransicionOutboxRecuperacion(EstadoOutboxRecuperacion Estado,bool Mutado,bool PuedeEntregar);

public static class EvaluadorOutboxRecuperacion
{
    // El dueño y desafío se han bloqueado, la entrega fue revalidada con contacto,
    // credencial, proveedor y propósito. El lease nunca es autorización por sí solo.
    public static TransicionOutboxRecuperacion Adjudicar(EstadoOutboxRecuperacion s,
        DateTime ahoraUtc,Guid lease,bool autoridadActual,bool proveedorIdempotente,int maxIntentos,TimeSpan vigencia)
    {
        Validar(s,ahoraUtc,maxIntentos);
        if(lease==Guid.Empty||vigencia<=TimeSpan.Zero||vigencia>TimeSpan.FromMinutes(2))throw new ArgumentException("Lease inválido.");
        if(!autoridadActual)return SinCambio(s);
        if(Terminado(s))return SinCambio(s);
        if(s.Estado==EstadoEntregaRecuperacion.Adjudicada&&s.LeaseHastaUtc>ahoraUtc)return SinCambio(s);
        if(ahoraUtc>=s.ExpiraUtc||s.Intentos>=maxIntentos)return Cerrar(s,EstadoEntregaRecuperacion.FalloTerminal,ahoraUtc);
        if(s.Estado==EstadoEntregaRecuperacion.Adjudicada)
        {
            // Un resultado de envío previo incierto no se reenvía a ciegas.
            if(!proveedorIdempotente)return Cerrar(s,EstadoEntregaRecuperacion.FalloTerminal,ahoraUtc);
        }
        if(s.NoAntesUtc>ahoraUtc)return SinCambio(s);
        var hasta=ahoraUtc+vigencia;
        if(hasta>s.ExpiraUtc)hasta=s.ExpiraUtc;
        return new(s with { Estado=EstadoEntregaRecuperacion.Adjudicada,Intentos=checked(s.Intentos+1),
            Revision=checked(s.Revision+1),LeaseId=lease,LeaseHastaUtc=hasta },true,true);
    }

    public static TransicionOutboxRecuperacion Resultado(EstadoOutboxRecuperacion s,
        DateTime ahoraUtc,Guid lease,bool autoridadActual,bool entregado,bool falloCierto,
        bool proveedorIdempotente,int maxIntentos,TimeSpan siguienteIntento)
    {
        Validar(s,ahoraUtc,maxIntentos);
        if(!autoridadActual||s.Estado!=EstadoEntregaRecuperacion.Adjudicada||
            s.LeaseId!=lease||lease==Guid.Empty||s.LeaseHastaUtc<=ahoraUtc)return SinCambio(s);
        if(entregado)return Cerrar(s,EstadoEntregaRecuperacion.Entregada,ahoraUtc);
        if(siguienteIntento<=TimeSpan.Zero||siguienteIntento>TimeSpan.FromMinutes(2))throw new ArgumentException("Reintento inválido.");
        if(!falloCierto&&!proveedorIdempotente||s.Intentos>=maxIntentos||ahoraUtc+siguienteIntento>=s.ExpiraUtc)
            return Cerrar(s,EstadoEntregaRecuperacion.FalloTerminal,ahoraUtc);
        return new(s with {Estado=EstadoEntregaRecuperacion.Pendiente,LeaseId=null,LeaseHastaUtc=null,
            NoAntesUtc=ahoraUtc+siguienteIntento,Revision=checked(s.Revision+1)},true,false);
    }

    private static bool Terminado(EstadoOutboxRecuperacion s)=>s.Estado is EstadoEntregaRecuperacion.Entregada
        or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal;
    private static TransicionOutboxRecuperacion SinCambio(EstadoOutboxRecuperacion s)=>new(s,false,false);
    private static TransicionOutboxRecuperacion Cerrar(EstadoOutboxRecuperacion s,EstadoEntregaRecuperacion estado,DateTime ahoraUtc)
        =>new(s with { Estado=estado,Revision=checked(s.Revision+1),CerradoUtc=ahoraUtc,LeaseId=null,LeaseHastaUtc=null },true,false);
    private static void Validar(EstadoOutboxRecuperacion s,DateTime ahoraUtc,int maxIntentos)
    {
        if(!Enum.IsDefined(s.Estado)||ahoraUtc.Kind!=DateTimeKind.Utc||s.NoAntesUtc.Kind!=DateTimeKind.Utc||
            s.ExpiraUtc.Kind!=DateTimeKind.Utc||s.NoAntesUtc>s.ExpiraUtc||s.Revision<1||s.Intentos<0||s.Intentos>10||
            maxIntentos is <1 or >10||
            (s.Estado==EstadoEntregaRecuperacion.Adjudicada)!=(s.LeaseId.HasValue&&s.LeaseHastaUtc.HasValue)||
            s.LeaseId.HasValue!=s.LeaseHastaUtc.HasValue||s.LeaseId==Guid.Empty||Terminado(s)!=s.CerradoUtc.HasValue)
            throw new ArgumentException("Estado de entrega inválido.");
    }
}
