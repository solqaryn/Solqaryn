using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

/// <summary>
/// Administra la única política de costeo vigente del ámbito empresarial activo.
/// Cambiar el método cierra la versión actual y abre una nueva; nunca reescribe
/// políticas históricas ni recalcula costos ya materializados.
/// </summary>
public sealed class PoliticaCosteoInventarioService : IPoliticaCosteoInventarioService
{
    private readonly IPoliticaCosteoInventarioRepository _repository;
    private readonly IUsuarioScopeService _scope;
    private readonly ICurrentUserService _currentUser;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAuditoriaService _auditoria;

    public PoliticaCosteoInventarioService(
        IPoliticaCosteoInventarioRepository repository,
        IUsuarioScopeService scope,
        ICurrentUserService currentUser,
        IUnitOfWork unitOfWork,
        IAuditoriaService auditoria)
    {
        _repository = repository ?? throw new ArgumentNullException(nameof(repository));
        _scope = scope ?? throw new ArgumentNullException(nameof(scope));
        _currentUser = currentUser ?? throw new ArgumentNullException(nameof(currentUser));
        _unitOfWork = unitOfWork ?? throw new ArgumentNullException(nameof(unitOfWork));
        _auditoria = auditoria ?? throw new ArgumentNullException(nameof(auditoria));
    }

    public async Task<PoliticaCosteoInventarioDto?> GetVigenteAsync(int empresaId)
    {
        await ExigirEmpresaAsync(empresaId);
        var politica = await _repository.GetVigenteAsync(empresaId);
        return politica is null ? null : Map(politica, empresaId);
    }

    public async Task<PagedResult<PoliticaCosteoInventarioDto>> GetHistorialAsync(int empresaId, PoliticaCosteoInventarioQueryDto query)
    {
        ArgumentNullException.ThrowIfNull(query);
        ValidarUtcOpcional(query.DesdeUtc, nameof(query.DesdeUtc));
        ValidarUtcOpcional(query.HastaUtc, nameof(query.HastaUtc));
        if (query.DesdeUtc.HasValue && query.HastaUtc.HasValue && query.DesdeUtc > query.HastaUtc)
            throw new BusinessRuleException("El rango de vigencia es inválido: DesdeUtc no puede ser posterior a HastaUtc.");
        if (query.Metodo.HasValue && !Enum.IsDefined(typeof(MetodoCosteoInventario), query.Metodo.Value))
            throw new BusinessRuleException("El método de costeo indicado no es válido.");

        await ExigirEmpresaAsync(empresaId);
        var (items, total) = await _repository.GetHistorialAsync(empresaId, query);
        return new PagedResult<PoliticaCosteoInventarioDto>
        {
            Items = items.Select(p => Map(p, empresaId)).ToList(),
            Page = Math.Max(1, query.Page),
            PageSize = Math.Clamp(query.PageSize, 1, 100),
            TotalCount = total
        };
    }

    public Task<IReadOnlyList<MetodoCosteoInventarioDto>> GetMetodosAsync()
    {
        IReadOnlyList<MetodoCosteoInventarioDto> metodos = Enum
            .GetValues<MetodoCosteoInventario>()
            .Select(x => new MetodoCosteoInventarioDto { Id = x, Nombre = NombreMetodo(x) })
            .ToList();
        return Task.FromResult(metodos);
    }

    public async Task<PoliticaCosteoInventarioDto> CambiarAsync(int empresaId, CambiarPoliticaCosteoInventarioDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        if (!Enum.IsDefined(typeof(MetodoCosteoInventario), dto.Metodo))
            throw new BusinessRuleException("El método de costeo indicado no es válido.");

        var motivo = dto.Motivo?.Trim() ?? string.Empty;
        if (motivo.Length < 3 || motivo.Length > 500)
            throw new BusinessRuleException("El motivo debe contener entre 3 y 500 caracteres.");

        PoliticaCosteoInventario? resultado = null;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await ExigirEmpresaAsync(empresaId);
            var vigente = await _repository.GetVigenteAsync(empresaId, tracking: true);
            if (vigente is not null && (vigente.EmpresaId != empresaId || vigente.EmpresaConfiguracionId is not null))
                throw new ForbiddenAccessException("La política no pertenece a la empresa autorizada.");

            // Idempotencia semántica: solicitar de nuevo el método ya vigente no crea
            // una versión histórica artificial ni genera auditoría duplicada.
            if (vigente is not null && vigente.Metodo == dto.Metodo)
            {
                resultado = vigente;
                return;
            }

            var anterior = vigente is null
                ? null
                : new
                {
                    vigente.Id,
                    vigente.Metodo,
                    vigente.VigenteDesdeUtc,
                    vigente.VigenteHastaUtc,
                    vigente.EstaVigente
                };

            var ahora = DateTime.UtcNow;
            if (vigente is not null)
            {
                if (ahora <= vigente.VigenteDesdeUtc)
                    ahora = vigente.VigenteDesdeUtc.AddMilliseconds(1);
                vigente.Cerrar(ahora);
                vigente.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
                vigente.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
                // Liberar el índice UNIQUE antes de insertar la nueva versión, dentro de la misma transacción.
                await _repository.SaveChangesAsync();
            }

            var nueva = PoliticaCosteoInventario.Crear(empresaId, dto.Metodo, ahora, motivo);
            nueva.CreadoPorUsuarioId = _currentUser.UsuarioId;
            nueva.CreadoPorNombreUsuario = _currentUser.NombreUsuario;
            nueva.ActualizadoPorUsuarioId = _currentUser.UsuarioId;
            nueva.ActualizadoPorNombreUsuario = _currentUser.NombreUsuario;
            await _repository.AddAsync(nueva);
            await _repository.SaveChangesAsync();
            resultado = nueva;

            await _auditoria.RegistrarEstrictoAsync(
                ModuloSistema.MovimientosInventario,
                AccionPermiso.Editar,
                "Política de costeo de inventario actualizada.",
                referenciaId: nueva.Id,
                entidad: "PoliticaCosteoInventario",
                valoresAnteriores: anterior,
                valoresNuevos: new
                {
                    nueva.Id,
                    nueva.EmpresaId,
                    nueva.Metodo,
                    nueva.VigenteDesdeUtc,
                    nueva.EstaVigente
                },
                motivo: motivo);
        });

        return Map(resultado ?? throw new BusinessRuleException("No fue posible materializar la política de costeo."), empresaId);
    }

    private async Task ExigirEmpresaAsync(int empresaId)
    {
        var scope = empresaId > 0 ? await _scope.ObtenerActualAsync(empresaId) : null;
        if (scope is null || scope.EmpresaId != empresaId || scope.UsuarioId != _currentUser.UsuarioId)
            throw new ForbiddenAccessException("No existe autoridad empresarial para consultar o modificar la política de costeo.");
    }

    private static void ValidarUtcOpcional(DateTime? valor, string campo)
    {
        if (valor.HasValue && valor.Value.Kind != DateTimeKind.Utc)
            throw new BusinessRuleException($"{campo} debe expresarse en UTC.");
    }

    private static PoliticaCosteoInventarioDto Map(PoliticaCosteoInventario politica, int empresaId)
    {
        if (politica.EmpresaId != empresaId || politica.EmpresaConfiguracionId is not null)
            throw new ForbiddenAccessException("La política no pertenece a la empresa autorizada.");
        return new()
        {
        Id = politica.Id,
        EmpresaId = empresaId,
        Metodo = politica.Metodo,
        MetodoNombre = NombreMetodo(politica.Metodo),
        VigenteDesdeUtc = politica.VigenteDesdeUtc,
        VigenteHastaUtc = politica.VigenteHastaUtc,
        EstaVigente = politica.EstaVigente,
        Motivo = politica.Motivo,
        FechaCreacion = politica.FechaCreacion,
        FechaActualizacion = politica.FechaActualizacion
        };
    }

    private static string NombreMetodo(MetodoCosteoInventario metodo) => metodo switch
    {
        MetodoCosteoInventario.PromedioPonderado => "Promedio ponderado",
        MetodoCosteoInventario.FIFO => "FIFO",
        MetodoCosteoInventario.Estandar => "Estándar",
        _ => metodo.ToString()
    };
}
