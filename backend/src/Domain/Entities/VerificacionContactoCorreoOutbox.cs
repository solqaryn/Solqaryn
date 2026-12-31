namespace Solqaryn.Domain.Entities;

// Entrega de verificación autenticada, no recuperación de contraseña.
// Reutiliza el contrato de lease y cierre de outbox sin compartir sus desafíos.
// La tabla candidata es privada, su autoridad se acredita en la guarda de contacto.
// No habilita transporte ni credenciales por sí sola.
public sealed class VerificacionContactoCorreoOutbox : IRecuperacionOutbox
{
    public Guid DesafioId { get; set; }
    public int? UsuarioId { get; set; }
    public int? EmpresaId { get; set; }
    public int? CuentaClienteId { get; set; }
    public EstadoEntregaRecuperacion Estado { get; set; } = EstadoEntregaRecuperacion.Pendiente;
    public int Intentos { get; set; }
    public long Revision { get; set; } = 1;
    public Guid? LeaseId { get; set; }
    public DateTime? LeaseHastaUtc { get; set; }
    public DateTime NoAntesUtc { get; set; }
    public DateTime ExpiraUtc { get; set; }
    public DateTime? CerradoUtc { get; set; }
    public int? ClaveVersion { get; set; }
    public byte[]? Nonce { get; set; }
    public byte[]? Cifrado { get; set; }
    public byte[]? Tag { get; set; }

    // El servicio de contacto debe haber resuelto titular/autoridad y generado
    // el desafío con consentimiento, reautenticación y lock en la misma transacción.
    // No admite propietario, canal, vencimiento o prueba provenientes del body.
    public static VerificacionContactoCorreoOutbox Crear(IDesafioContactoRecuperacion desafio,
        int version, byte[] nonce, byte[] cifrado, byte[] tag, DateTime ahoraUtc)
    {
        if(!DesafioAcreditable(desafio,ahoraUtc)||version<=0||desafio.ClaveVersion!=version||
            nonce is not {Length:12}||cifrado is not {Length:6}||tag is not {Length:16})
            throw new InvalidOperationException("Entrega de verificación no acreditada.");
        var (usuario,empresa,cuenta)=Propietario(desafio);
        return new()
        {
            DesafioId=desafio.Id,UsuarioId=usuario,EmpresaId=empresa,CuentaClienteId=cuenta,
            NoAntesUtc=ahoraUtc,ExpiraUtc=DateTime.SpecifyKind(desafio.ExpiraUtc,DateTimeKind.Utc),
            ClaveVersion=version,Nonce=(byte[])nonce.Clone(),Cifrado=(byte[])cifrado.Clone(),Tag=(byte[])tag.Clone()
        };
    }

    // Sólo es correspondencia de datos; el proceso aún debe comprobar sesión,
    // titular activo, consentimiento y lease bajo el lock real del propietario.
    public bool CoincideActivo(IDesafioContactoRecuperacion desafio,DateTime ahoraUtc)
    {
        if(!DesafioAcreditable(desafio,ahoraUtc)||DesafioId!=desafio.Id||ExpiraUtc!=desafio.ExpiraUtc||
            ClaveVersion!=desafio.ClaveVersion||Estado is not (EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada)||
            CerradoUtc.HasValue||Nonce is not {Length:12}||Cifrado is not {Length:6}||Tag is not {Length:16})
            return false;
        var (usuario,empresa,cuenta)=Propietario(desafio);
        return UsuarioId==usuario&&EmpresaId==empresa&&CuentaClienteId==cuenta;
    }

    private static bool DesafioAcreditable(IDesafioContactoRecuperacion d,DateTime ahoraUtc)=>
        ahoraUtc.Kind==DateTimeKind.Utc&&d.Id!=Guid.Empty&&d.Canal==CanalContactoRecuperacion.Correo&&
        d.Proposito==PropositoContactoRecuperacion.RecuperarContrasena&&d.Estado==EstadoDesafioContacto.Pendiente&&
        d.Intentos>=0&&d.Intentos<5&&d.Version>0&&!d.CerradoUtc.HasValue&&d.ExpiraUtc>ahoraUtc&&
        d.ConsentimientoUtc<=ahoraUtc&&!string.IsNullOrWhiteSpace(d.ConsentimientoVersion)&&d.ClaveVersion is >0&&
        d.DestinoNonce is {Length:12}&&d.DestinoTag is {Length:16}&&d.DestinoCifrado is {Length:>0 and <=320}&&
        d.ComprobanteHmac is {Length:32}&&(d is UsuarioDesafioContacto {UsuarioId:>0,VersionSesion:>0}||
            d is CuentaClienteDesafioContacto {EmpresaId:>0,CuentaClienteId:>0,SesionClienteId:>0});

    private static (int? Usuario,int? Empresa,int? Cuenta) Propietario(IDesafioContactoRecuperacion d)=>d switch
    {
        UsuarioDesafioContacto u=>(u.UsuarioId,null,null),
        CuentaClienteDesafioContacto c=>(null,c.EmpresaId,c.CuentaClienteId),
        _=>throw new InvalidOperationException("Propietario de verificación no acreditado.")
    };
}
