using Microsoft.Extensions.DependencyInjection;
using Solqaryn.Application.Interfaces;

namespace Solqaryn.Infrastructure.Services;

public static class DocumentoServiceRegistration
{
    public static IServiceCollection AddDocumentosIdentidad(this IServiceCollection services)
    {
        services.AddScoped<ICatalogoDocumentoPaisService, CatalogoGeograficoService>();
        services.AddScoped<DocumentoClavesProvider>();
        services.AddScoped<DocumentoProtegidoStorage>();
        services.AddScoped<IDocumentoIdentidadService, DocumentoIdentidadService>();
        return services;
    }
}
