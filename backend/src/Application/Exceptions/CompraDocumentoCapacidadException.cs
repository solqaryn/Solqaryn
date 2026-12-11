namespace Solqaryn.Application.Exceptions;

/// <summary>Rejected capacity under the purchase lock, before any INSERT of
/// the new receipt. Never use this exception for an ambiguous SQL outcome.</summary>
public sealed class CompraDocumentoCapacidadException : BusinessRuleException
{
    public CompraDocumentoCapacidadException()
        : base("Una compra alcanzó el máximo de comprobantes adjuntos.") { }
}
