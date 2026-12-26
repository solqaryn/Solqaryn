namespace Solqaryn.Domain.Entities;

public enum CanalContactoRecuperacion : int { Correo = 1, Sms = 2, WhatsApp = 3 }
public enum PropositoContactoRecuperacion : int { RecuperarContrasena = 1 }

public interface IDestinoRecuperacionProtegido
{
    CanalContactoRecuperacion Canal { get; set; }
    PropositoContactoRecuperacion Proposito { get; set; }
    long Version { get; set; }
    int? ClaveVersion { get; set; }
    byte[]? DestinoNonce { get; set; }
    byte[]? DestinoCifrado { get; set; }
    byte[]? DestinoTag { get; set; }
    DateTime ConsentimientoUtc { get; set; }
    string ConsentimientoVersion { get; set; }
}
public interface IContactoRecuperacion : IDestinoRecuperacionProtegido
{
    DateTime VerificadoUtc { get; set; }
    DateTime? RevocadoUtc { get; set; }
}
public interface IDesafioContactoRecuperacion : IDestinoRecuperacionProtegido
{
    Guid Id { get; set; }
    EstadoDesafioContacto Estado { get; set; }
    int Intentos { get; set; }
    byte[]? ComprobanteHmac { get; set; }
    DateTime ExpiraUtc { get; set; }
    DateTime? CerradoUtc { get; set; }
}
public sealed class UsuarioContactoRecuperacion : IContactoRecuperacion
{
    public int Id { get; set; }
    public int UsuarioId { get; set; }
    public Usuario Usuario { get; set; } = null!;
    public CanalContactoRecuperacion Canal { get; set; }
    public PropositoContactoRecuperacion Proposito { get; set; }
    public long Version { get; set; } = 1;
    public int? ClaveVersion { get; set; }
    public byte[]? DestinoNonce { get; set; }
    public byte[]? DestinoCifrado { get; set; }
    public byte[]? DestinoTag { get; set; }
    public DateTime ConsentimientoUtc { get; set; }
    public string ConsentimientoVersion { get; set; } = "";
    public DateTime VerificadoUtc { get; set; }
    public DateTime? RevocadoUtc { get; set; }
}

public sealed class CuentaClienteContactoRecuperacion : IContactoRecuperacion
{
    public int Id { get; set; }
    public int EmpresaId { get; set; }
    public int CuentaClienteId { get; set; }
    public TiendaCuentaCliente CuentaCliente { get; set; } = null!;
    public CanalContactoRecuperacion Canal { get; set; }
    public PropositoContactoRecuperacion Proposito { get; set; }
    public long Version { get; set; } = 1;
    public int? ClaveVersion { get; set; }
    public byte[]? DestinoNonce { get; set; }
    public byte[]? DestinoCifrado { get; set; }
    public byte[]? DestinoTag { get; set; }
    public DateTime ConsentimientoUtc { get; set; }
    public string ConsentimientoVersion { get; set; } = "";
    public DateTime VerificadoUtc { get; set; }
    public DateTime? RevocadoUtc { get; set; }
}

public enum EstadoDesafioContacto : int { Pendiente = 1, Verificado = 2, Revocado = 3, Expirado = 4, Agotado = 5 }

public sealed class UsuarioDesafioContacto : IDesafioContactoRecuperacion
{
    public Guid Id { get; set; }
    public int UsuarioId { get; set; }
    public Usuario Usuario { get; set; } = null!;
    public int VersionSesion { get; set; }
    public CanalContactoRecuperacion Canal { get; set; }
    public PropositoContactoRecuperacion Proposito { get; set; }
    public EstadoDesafioContacto Estado { get; set; } = EstadoDesafioContacto.Pendiente;
    public int Intentos { get; set; }
    public long Version { get; set; } = 1;
    public int? ClaveVersion { get; set; }
    public byte[]? DestinoNonce { get; set; }
    public byte[]? DestinoCifrado { get; set; }
    public byte[]? DestinoTag { get; set; }
    public byte[]? ComprobanteHmac { get; set; }
    public DateTime ConsentimientoUtc { get; set; }
    public string ConsentimientoVersion { get; set; } = "";
    public DateTime ExpiraUtc { get; set; }
    public DateTime? CerradoUtc { get; set; }
}

public sealed class CuentaClienteDesafioContacto : IDesafioContactoRecuperacion
{
    public Guid Id { get; set; }
    public int EmpresaId { get; set; }
    public int CuentaClienteId { get; set; }
    public TiendaCuentaCliente CuentaCliente { get; set; } = null!;
    public int SesionClienteId { get; set; }
    public CanalContactoRecuperacion Canal { get; set; }
    public PropositoContactoRecuperacion Proposito { get; set; }
    public EstadoDesafioContacto Estado { get; set; } = EstadoDesafioContacto.Pendiente;
    public int Intentos { get; set; }
    public long Version { get; set; } = 1;
    public int? ClaveVersion { get; set; }
    public byte[]? DestinoNonce { get; set; }
    public byte[]? DestinoCifrado { get; set; }
    public byte[]? DestinoTag { get; set; }
    public byte[]? ComprobanteHmac { get; set; }
    public DateTime ConsentimientoUtc { get; set; }
    public string ConsentimientoVersion { get; set; } = "";
    public DateTime ExpiraUtc { get; set; }
    public DateTime? CerradoUtc { get; set; }
}
