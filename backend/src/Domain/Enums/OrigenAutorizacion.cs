namespace Solqaryn.Domain.Enums;

/// <summary>
/// Fuente verificable que concede autoridad a una sesión u operación.
/// </summary>
public enum OrigenAutorizacion
{
    MembresiaEmpresa = 1,
    RolPlataforma = 2,
    AutogestionPersonal = 3,
    CuentaCliente = 4,
    MotorRecuperacion = 5
}
