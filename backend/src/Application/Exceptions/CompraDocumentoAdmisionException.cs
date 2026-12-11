namespace Solqaryn.Application.Exceptions;

/// <summary>Parent purchase rejected under the SQL admission lock before any
/// INSERT of the newly uploaded receipt. Never signals an ambiguous outcome.</summary>
public sealed class CompraDocumentoAdmisionException : ForbiddenAccessException
{
    public CompraDocumentoAdmisionException()
        : base("No se confirmó la compra autorizada para la carga.") { }
}
