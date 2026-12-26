namespace Solqaryn.Domain.Entities;

public sealed class TipoCambioReferencia
{
    private TipoCambioReferencia() { }
    private static DateTime Microsegundos(DateTime utc)=>new(utc.Ticks/10*10,DateTimeKind.Utc);
    public int Id { get; private set; }
    public int ParTipoCambioId { get; private set; }
    public int FuenteId { get; private set; }
    public int Version { get; private set; }
    public decimal DestinoPorOrigen { get; private set; }
    public DateTime DesdeUtc { get; private set; }
    public DateTime HastaUtc { get; private set; }
    public DateTime FechaRegistroUtc { get; private set; }
    public DateTime? PublicadaUtc { get; private set; }
    public DateTime? RetiradaUtc { get; private set; }
    public int? ClavePublicada { get; private set; }
    public long Revision { get; private set; } = 1;
    public bool DisponibleParaNuevaOperacion(DateTime utc) =>
        utc.Kind==DateTimeKind.Utc && PublicadaUtc.HasValue && PublicadaUtc<=utc &&
        !RetiradaUtc.HasValue && DesdeUtc<=utc && utc<HastaUtc;
    public TipoCambioReferencia(int parId,int fuenteId,int version,decimal tasa,
        DateTime desdeUtc,DateTime hastaUtc,DateTime registroUtc)
    {
        if(parId<=0||fuenteId<=0||version<=0||tasa<=0||tasa>=10000000000m||
           decimal.Round(tasa,10)!=tasa||desdeUtc.Kind!=DateTimeKind.Utc||
           hastaUtc.Kind!=DateTimeKind.Utc||registroUtc.Kind!=DateTimeKind.Utc||
           desdeUtc>=hastaUtc||desdeUtc.Ticks%10!=0||hastaUtc.Ticks%10!=0)
            throw new InvalidOperationException("La cotización no tiene un contrato válido.");
        ParTipoCambioId=parId;FuenteId=fuenteId;Version=version;
        DestinoPorOrigen=tasa;DesdeUtc=desdeUtc;HastaUtc=hastaUtc;FechaRegistroUtc=Microsegundos(registroUtc);
    }
    public void Publicar(DateTime utc)
    {
        if(PublicadaUtc.HasValue||RetiradaUtc.HasValue||utc.Kind!=DateTimeKind.Utc||
           utc<FechaRegistroUtc||utc>=HastaUtc)throw new InvalidOperationException("No se puede publicar esta cotización.");
        PublicadaUtc=Microsegundos(utc);ClavePublicada=1;Revision=checked(Revision+1);
    }
    // Retirar no altera la tasa, vigencia, fuente ni los snapshots ya emitidos.
    public void Retirar(DateTime utc)
    {
        if(!PublicadaUtc.HasValue||RetiradaUtc.HasValue||utc.Kind!=DateTimeKind.Utc||
           utc<PublicadaUtc)throw new InvalidOperationException("No se puede retirar esta cotización.");
        RetiradaUtc=Microsegundos(utc);ClavePublicada=null;Revision=checked(Revision+1);
    }
    public bool Solapa(DateTime desde,DateTime hasta) => DesdeUtc<hasta && desde<HastaUtc;
}
