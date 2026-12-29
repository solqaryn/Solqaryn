using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>Consulta únicamente fuentes autorizadas; los permisos del maestro no otorgan permiso sobre sus documentos.</summary>
public sealed class HistorialComercialService(IHistorialComercialRepository repository, IPermisoService permisos)
{
    public async Task<HistorialComercialCatalogoDto?> CatalogoAsync(int empresaId, string tipo, int id, CancellationToken ct)
    {
        await AutorizarRegistroAsync(empresaId, tipo);
        if (!await repository.ExisteAsync(empresaId, tipo, id, ct)) return null;
        var resultado = new List<FuenteHistorialComercial>();
        var autorizados = new Dictionary<ModuloSistema, bool>();
        foreach (var fuente in HistorialComercialCatalogo.Fuentes(tipo))
        {
            ct.ThrowIfCancellationRequested();
            if (!autorizados.TryGetValue(fuente.Modulo, out var permitido))
            {
                permitido = await permisos.TienePermisoAsync(empresaId, fuente.Modulo, AccionPermiso.Ver);
                autorizados.Add(fuente.Modulo, permitido);
            }
            if (permitido) resultado.Add(fuente);
        }
        return new HistorialComercialCatalogoDto(resultado);
    }

    public async Task<HistorialComercialPagina?> ConsultarAsync(int empresaId, string tipo, int id, string fuente,
        int pagina, int tamanoPagina, DateOnly? desde, DateOnly? hasta, CancellationToken ct, string modoCategoria = "actual")
    {
        await AutorizarRegistroAsync(empresaId, tipo);
        var definicion = HistorialComercialCatalogo.Fuentes(tipo).SingleOrDefault(f => f.Codigo == fuente)
            ?? throw new BusinessRuleException("La fuente no pertenece al historial de este registro.");
        // Autorizar antes de consultar la existencia, los datos o el conteo.
        await permisos.VerificarPermisoAsync(empresaId, definicion.Modulo, AccionPermiso.Ver);
        if (!HistorialComercialCatalogo.ModoCategoriaValido(tipo, fuente, modoCategoria))
            throw new BusinessRuleException("Modo de categoría no permitido para esta fuente.");
        if (pagina is < 1 or > 10000 || tamanoPagina is < 1 or > 100 || hasta == DateOnly.MaxValue ||
            (desde.HasValue && hasta.HasValue && desde.Value > hasta.Value))
            throw new BusinessRuleException("La paginación o el intervalo de fechas no son válidos.");
        if (!await repository.ExisteAsync(empresaId, tipo, id, ct)) return null;
        return await repository.ConsultarAsync(empresaId, tipo, id, fuente, pagina, tamanoPagina, desde, hasta, ct, modoCategoria);
    }

    public Task AutorizarRegistroAsync(int empresaId, string tipo)
    {
        var modulo = HistorialComercialCatalogo.ModuloRegistro(tipo)
            ?? throw new BusinessRuleException("Tipo de registro no permitido.");
        if (empresaId <= 0) throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        return permisos.VerificarPermisoAsync(empresaId, modulo, AccionPermiso.Ver);
    }
}
