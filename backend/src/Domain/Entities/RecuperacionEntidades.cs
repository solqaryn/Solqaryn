// AUTH-03: candidato local, pendiente de validación causal en QA.
// La relación propietario/contacto/desafío/sesión se debe bloquear y validar server-side.
using Solqaryn.Domain.Security;
namespace Solqaryn.Domain.Entities;

public interface IRecuperacionDesafio
{
    Guid Id {get;set;}
    int ContactoId {get;set;}
    CanalContactoRecuperacion Canal {get;set;}
    TipoPruebaRecuperacion TipoPrueba {get;set;}
    int EmpresaEntradaId {get;set;}
    byte[] OrigenCanonicoHash {get;set;}
    long RevisionContacto {get;set;}
    long RevisionCredencial {get;set;}
    int? ClaveVersion {get;set;}
    byte[]? ComprobanteHmac {get;set;}
    EstadoRecuperacion Estado {get;set;}
    int? SlotActivo {get;set;}
    int Fallos {get;set;}
    long Revision {get;set;}
    DateTime EmitidoUtc {get;set;}
    DateTime ExpiraUtc {get;set;}
    DateTime? CerradoUtc {get;set;}
}
public enum EstadoEntregaRecuperacion { Pendiente=1, Adjudicada=2, Entregada=3, Cancelada=4, FalloTerminal=5 }
public interface IRecuperacionOutbox
{
    Guid DesafioId {get;set;}
    EstadoEntregaRecuperacion Estado {get;set;}
    int Intentos {get;set;}
    long Revision {get;set;}
    Guid? LeaseId {get;set;}
    DateTime? LeaseHastaUtc {get;set;}
    DateTime NoAntesUtc {get;set;}
    DateTime ExpiraUtc {get;set;}
    DateTime? CerradoUtc {get;set;}
    int? ClaveVersion {get;set;}
    byte[]? Nonce {get;set;}
    byte[]? Cifrado {get;set;}
    byte[]? Tag {get;set;}
}
public enum EstadoSesionRecuperacion { Pendiente=1, Consumida=2, Revocada=3, Expirada=4 }
public interface IRecuperacionSesion
{
    Guid DesafioId {get;set;}
    Guid Id {get;set;}
    EstadoSesionRecuperacion Estado {get;set;}
    long Revision {get;set;}
    long RevisionCredencial {get;set;}
    long RevisionContacto {get;set;}
    int? ClaveVersion {get;set;}
    byte[]? TokenHmac {get;set;}
    DateTime EmitidaUtc {get;set;}
    DateTime ExpiraUtc {get;set;}
    DateTime? CerradaUtc {get;set;}
}

// Sin jerarquía EF compartida. Cada combinación cuenta/empresa tiene su propia FK.
// No serializar estas entidades directamente; DTO anónimo nunca expone estas filas.
public sealed class UsuarioRecuperacionDesafio : IRecuperacionDesafio
{
    public int UsuarioId {get;set;}
    public Guid Id {get;set;}
    public int ContactoId {get;set;}
    public CanalContactoRecuperacion Canal {get;set;}
    public TipoPruebaRecuperacion TipoPrueba {get;set;}
    public int EmpresaEntradaId {get;set;}
    public byte[] OrigenCanonicoHash {get;set;}=[];
    public long RevisionContacto {get;set;}
    public long RevisionCredencial {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? ComprobanteHmac {get;set;}
    public EstadoRecuperacion Estado {get;set;}=EstadoRecuperacion.Pendiente;
    public int? SlotActivo {get;set;}=1;
    public int Fallos {get;set;}
    public long Revision {get;set;}=1;
    public DateTime EmitidoUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradoUtc {get;set;}
}

public sealed class UsuarioRecuperacionOutbox : IRecuperacionOutbox
{
    public int UsuarioId {get;set;}
    public Guid DesafioId {get;set;}
    public EstadoEntregaRecuperacion Estado {get;set;}=EstadoEntregaRecuperacion.Pendiente;
    public int Intentos {get;set;}
    public long Revision {get;set;}=1;
    public Guid? LeaseId {get;set;}
    public DateTime? LeaseHastaUtc {get;set;}
    public DateTime NoAntesUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradoUtc {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? Nonce {get;set;}
    public byte[]? Cifrado {get;set;}
    public byte[]? Tag {get;set;}
}

public sealed class UsuarioRecuperacionSesion : IRecuperacionSesion
{
    public int UsuarioId {get;set;}
    public Guid Id {get;set;}
    public Guid DesafioId {get;set;}
    public EstadoSesionRecuperacion Estado {get;set;}=EstadoSesionRecuperacion.Pendiente;
    public long Revision {get;set;}=1;
    public long RevisionCredencial {get;set;}
    public long RevisionContacto {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? TokenHmac {get;set;}
    public DateTime EmitidaUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradaUtc {get;set;}
}

public sealed class CuentaClienteRecuperacionDesafio : IRecuperacionDesafio
{
    public int EmpresaId {get;set;}
    public int CuentaClienteId {get;set;}
    public Guid Id {get;set;}
    public int ContactoId {get;set;}
    public CanalContactoRecuperacion Canal {get;set;}
    public TipoPruebaRecuperacion TipoPrueba {get;set;}
    public int EmpresaEntradaId {get;set;}
    public byte[] OrigenCanonicoHash {get;set;}=[];
    public long RevisionContacto {get;set;}
    public long RevisionCredencial {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? ComprobanteHmac {get;set;}
    public EstadoRecuperacion Estado {get;set;}=EstadoRecuperacion.Pendiente;
    public int? SlotActivo {get;set;}=1;
    public int Fallos {get;set;}
    public long Revision {get;set;}=1;
    public DateTime EmitidoUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradoUtc {get;set;}
}

public sealed class CuentaClienteRecuperacionOutbox : IRecuperacionOutbox
{
    public int EmpresaId {get;set;}
    public int CuentaClienteId {get;set;}
    public Guid DesafioId {get;set;}
    public EstadoEntregaRecuperacion Estado {get;set;}=EstadoEntregaRecuperacion.Pendiente;
    public int Intentos {get;set;}
    public long Revision {get;set;}=1;
    public Guid? LeaseId {get;set;}
    public DateTime? LeaseHastaUtc {get;set;}
    public DateTime NoAntesUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradoUtc {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? Nonce {get;set;}
    public byte[]? Cifrado {get;set;}
    public byte[]? Tag {get;set;}
}

public sealed class CuentaClienteRecuperacionSesion : IRecuperacionSesion
{
    public int EmpresaId {get;set;}
    public int CuentaClienteId {get;set;}
    public Guid Id {get;set;}
    public Guid DesafioId {get;set;}
    public EstadoSesionRecuperacion Estado {get;set;}=EstadoSesionRecuperacion.Pendiente;
    public long Revision {get;set;}=1;
    public long RevisionCredencial {get;set;}
    public long RevisionContacto {get;set;}
    public int? ClaveVersion {get;set;}
    public byte[]? TokenHmac {get;set;}
    public DateTime EmitidaUtc {get;set;}
    public DateTime ExpiraUtc {get;set;}
    public DateTime? CerradaUtc {get;set;}
}

public static class EstadoRecuperacionPersistencia
{
    // Llamar sólo tras adquirir el lock de dueño, verificar autoridad y vincular
    // transacción. Las guardas de escritura DbContext y claves compuestas no se sustituyen.
    public static DesafioRecuperacionEstado Leer(IRecuperacionDesafio d)=>new(d.Estado,
        DateTime.SpecifyKind(d.EmitidoUtc,DateTimeKind.Utc),DateTime.SpecifyKind(d.ExpiraUtc,DateTimeKind.Utc),
        d.CerradoUtc.HasValue?DateTime.SpecifyKind(d.CerradoUtc.Value,DateTimeKind.Utc):null,
        d.Fallos,d.Revision,d.RevisionContacto,d.RevisionCredencial);
    public static void Aplicar(IRecuperacionDesafio d,TransicionRecuperacion r)
    {
        if(!r.Mutado)return;
        if(r.Estado.Revision!=checked(d.Revision+1)||r.Estado.RevisionContacto!=d.RevisionContacto||
            r.Estado.RevisionCredencial!=d.RevisionCredencial||d.Estado!=EstadoRecuperacion.Pendiente)
            throw new InvalidOperationException("Transición de desafío no acreditada.");
        d.Estado=r.Estado.Estado;d.Fallos=r.Estado.Fallos;d.Revision=r.Estado.Revision;d.CerradoUtc=r.Estado.CerradoUtc;
        if(d.Estado!=EstadoRecuperacion.Pendiente)
        {
            d.SlotActivo=null;d.ClaveVersion=null;d.ComprobanteHmac=null;
        }
    }
    // Cerrar/invalidar no conserva material cifrado para reenvío posterior.
    public static void CerrarEntrega(IRecuperacionOutbox o,EstadoEntregaRecuperacion estado,DateTime utc)
    {
        if(estado is not (EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal)||
            utc.Kind!=DateTimeKind.Utc||o.Estado is EstadoEntregaRecuperacion.Entregada or EstadoEntregaRecuperacion.Cancelada or EstadoEntregaRecuperacion.FalloTerminal)
            throw new InvalidOperationException("Cierre de entrega inválido.");
        o.Estado=estado;o.CerradoUtc=utc;o.Revision=checked(o.Revision+1);o.LeaseId=null;o.LeaseHastaUtc=null;
        o.ClaveVersion=null;o.Nonce=null;o.Cifrado=null;o.Tag=null;
    }
    public static void CerrarSesion(IRecuperacionSesion s,EstadoSesionRecuperacion estado,DateTime utc)
    {
        if(estado is not (EstadoSesionRecuperacion.Consumida or EstadoSesionRecuperacion.Revocada or EstadoSesionRecuperacion.Expirada)||
            utc.Kind!=DateTimeKind.Utc||s.Estado!=EstadoSesionRecuperacion.Pendiente)
            throw new InvalidOperationException("Cierre de sesión restringida inválido.");
        s.Estado=estado;s.CerradaUtc=utc;s.Revision=checked(s.Revision+1);s.ClaveVersion=null;s.TokenHmac=null;
    }
}
