using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Services;

/// <summary>Compatibility maintenance entrypoint. Fiscal catalogs are explicitly configured by each company.
/// Existing decisions, including deleted and inactive taxes, are never overwritten or inferred.</summary>
public sealed class SeedFiscalService(AppDbContext context)
{
    public Task SeedDefaultsAsync()
    {
        if(context.CommercialRequestRequiresTenant)
            throw new InvalidOperationException("La inicialización fiscal requiere un contexto interno sin solicitud HTTP.");
        return Task.CompletedTask;
    }
}
