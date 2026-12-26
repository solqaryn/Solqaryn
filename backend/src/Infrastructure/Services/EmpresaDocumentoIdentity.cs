using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

public sealed class EmpresaDocumentoIdentity(AppDbContext db,IDocumentoIdentidadService? documentos=null,IMonedaOperacionService? moneda=null) : IEmpresaDocumentoIdentity
{
    public async Task<EmpresaConfiguracion> ObtenerAsync(bool escritura, CancellationToken cancellationToken = default)
    {
        var id = escritura ? db.AuthorizedEmpresaId : db.CommercialReadEmpresaId;
        if (id is not > 0)
            throw new ForbiddenAccessException("El documento requiere una empresa autorizada.");

        var empresa = await db.Set<Empresa>()
            .SingleOrDefaultAsync(e => e.Id == id && e.Activa, cancellationToken)
            ?? throw new ForbiddenAccessException("La empresa del documento no está disponible.");
        var config = await db.Set<ConfigEmpresa>().AsNoTracking()
            .SingleOrDefaultAsync(c => c.EmpresaId == id,cancellationToken);

        // Use the same currency as commercial calculations, including the explicitly
        // documented legacy compatibility contract. Never emit an empty currency.
        var unidad = escritura && moneda is not null ? await moneda.ResolverOperacionAsync(cancellationToken) : null;
        var codigo = unidad?.Codigo ?? config?.Moneda ?? "";
        if (escritura && (codigo.Length != 3 || codigo.Any(c => c is < 'A' or > 'Z')))
            throw new BusinessRuleException("No se pudo confirmar la moneda de facturación de la empresa.");

        // No importar identidad, contactos ni textos de otra empresa. El correo
        // operativo de envío tampoco constituye una dirección comercial pública.
        return new EmpresaConfiguracion
        {
            NombreComercial = empresa.Nombre,
            RTN = empresa.DocumentoTipoId.HasValue ? (escritura ? await (documentos??throw new InvalidOperationException("Protección de documento no disponible.")).FiscalEmpresaParaEmisionAsync(empresa,cancellationToken) : null) : empresa.Rtn,
            Direccion = empresa.Direccion,
            LogoUrl = empresa.LogoUrl,
            Moneda = codigo,
            ZonaHoraria=config?.ZonaHoraria ?? "",
            PaisLocalizacionId=config?.PaisLocalizacionId,IdiomaLocalizacionId=config?.IdiomaLocalizacionId,ZonaHorariaLocalizacionId=config?.ZonaHorariaLocalizacionId,
            MostrarCopyright = false,
            Copyright = string.Empty
        };
    }
}
