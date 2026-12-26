namespace Solqaryn.Domain.Security;
// Esta enumeración vive en Domain, no en Infrastructure.
public enum TipoPruebaRecuperacion : byte { Enlace=1, Otp=2, SesionRestringida=3 }
