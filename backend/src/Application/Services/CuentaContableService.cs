using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Interfaces.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class CuentaContableService : ICuentaContableService
{
    private readonly ICuentaContableRepository _repository;
    private readonly IAuditoriaService _auditoria;
    private readonly IContabilidadTransaccional? _transaccional;

    public CuentaContableService(ICuentaContableRepository repository, IAuditoriaService auditoria)
        : this(repository, auditoria, null) { }

    public CuentaContableService(ICuentaContableRepository repository, IAuditoriaService auditoria,
        IContabilidadTransaccional? transaccional)
    {
        _repository = repository ?? throw new ArgumentNullException(nameof(repository));
        _auditoria = auditoria ?? throw new ArgumentNullException(nameof(auditoria));
        _transaccional = transaccional;
    }

    public async Task<CuentaContableDto?> GetByIdAsync(int id)
    {
        if (id <= 0) return null;
        return BuildIndex(await _repository.GetAllAsync()).GetValueOrDefault(id);
    }

    public async Task<IReadOnlyList<CuentaContableDto>> GetAllAsync() =>
        BuildTree(await _repository.GetAllAsync());

    public async Task<IReadOnlyList<CuentaContableDto>> GetRaicesAsync() =>
        BuildTree(await _repository.GetAllAsync());

    public Task<CuentaContableDto> CreateAsync(CreateCuentaContableDto dto) =>
        _transaccional is null ? CrearCoreAsync(dto) :
            _transaccional.EjecutarAsync(ModuloSistema.Finanzas, AccionPermiso.Crear, () => CrearCoreAsync(dto));

    private async Task<CuentaContableDto> CrearCoreAsync(CreateCuentaContableDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var codigo = NormalizeRequired(dto.Codigo, 50, "El código de la cuenta es obligatorio.");
        var nombre = NormalizeRequired(dto.Nombre, 200, "El nombre de la cuenta es obligatorio.");
        var descripcion = NormalizeOptional(dto.Descripcion);
        ValidateType(dto.Tipo);
        var padre = await ResolveParentAsync(dto.CuentaPadreId, dto.Tipo);
        if (await _repository.GetByCodigoAsync(codigo) is not null)
            throw new ConflictException($"Ya existe una cuenta con el código {codigo}.");
        var cuenta = new CuentaContable
        {
            Codigo = codigo, Nombre = nombre, Descripcion = descripcion, Tipo = dto.Tipo,
            CuentaPadreId = padre?.Id, AceptaMovimientos = dto.AceptaMovimientos, Activa = dto.Activa
        };
        await _repository.AddAsync(cuenta);
        await _repository.SaveChangesAsync();
        var valores = new { cuenta.Codigo, cuenta.Nombre, cuenta.Tipo, cuenta.CuentaPadreId, cuenta.Activa, cuenta.AceptaMovimientos };
        if (_transaccional is null)
            await _auditoria.RegistrarAsync(ModuloSistema.Finanzas, AccionPermiso.Crear,
                $"Creó la cuenta contable '{cuenta.Nombre}'.", cuenta.Id, entidad: "CuentaContable", valoresNuevos: valores);
        else
            await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Crear,
                $"Creó la cuenta contable '{cuenta.Nombre}'.", cuenta.Id, entidad: "CuentaContable",
                valoresNuevos: valores, motivo: ContabilidadEvidencia.MotivoTitularidad);
        return MapNode(cuenta);
    }

    public Task<CuentaContableDto> UpdateAsync(int id, UpdateCuentaContableDto dto) =>
        _transaccional is null ? ActualizarCoreAsync(id, dto) :
            _transaccional.EjecutarAsync(ModuloSistema.Finanzas, AccionPermiso.Editar, () => ActualizarCoreAsync(id, dto));

    private async Task<CuentaContableDto> ActualizarCoreAsync(int id, UpdateCuentaContableDto dto)
    {
        ArgumentNullException.ThrowIfNull(dto);
        var cuenta = await _repository.GetByIdAsync(id)
            ?? throw new ResourceNotFoundException($"No se encontró la cuenta contable con Id {id}.");
        var codigo = NormalizeRequired(dto.Codigo, 50, "El código de la cuenta es obligatorio.");
        var nombre = NormalizeRequired(dto.Nombre, 200, "El nombre de la cuenta es obligatorio.");
        var descripcion = NormalizeOptional(dto.Descripcion);
        ValidateType(dto.Tipo);
        var duplicate = await _repository.GetByCodigoAsync(codigo);
        if (duplicate is not null && duplicate.Id != id)
            throw new ConflictException($"Ya existe una cuenta con el código {codigo}.");
        if (cuenta.Tipo != dto.Tipo && await _repository.TieneUsoContableAsync(id))
            throw new ConflictException("No se puede reclasificar una cuenta con asientos o configuración contable activa.");
        var parent = await ResolveParentAsync(dto.CuentaPadreId, dto.Tipo, id);
        // Validate a detached proposal before changing any tracked entity.
        // Changing a root's type must not invalidate the types of its children.
        var accounts = await _repository.GetAllAsync();
        if (accounts.Count(x => x.Id == id) != 1)
            throw new ConflictException("La cuenta cambió durante la consulta. Actualiza el plan de cuentas.");
        var proposed = new CuentaContable
        {
            Id = id, Codigo = codigo, Nombre = nombre, Descripcion = descripcion, Tipo = dto.Tipo,
            CuentaPadreId = parent?.Id, AceptaMovimientos = dto.AceptaMovimientos, Activa = dto.Activa
        };
        var result = BuildIndex(accounts.Where(x => x.Id != id).Append(proposed))[id];
        cuenta.Codigo = proposed.Codigo;
        cuenta.Nombre = proposed.Nombre;
        cuenta.Descripcion = proposed.Descripcion;
        cuenta.Tipo = proposed.Tipo;
        cuenta.CuentaPadreId = proposed.CuentaPadreId;
        cuenta.AceptaMovimientos = proposed.AceptaMovimientos;
        cuenta.Activa = proposed.Activa;
        _repository.Update(cuenta);
        await _repository.SaveChangesAsync();
        var valores = new { cuenta.Codigo, cuenta.Nombre, cuenta.Tipo, cuenta.CuentaPadreId, cuenta.Activa, cuenta.AceptaMovimientos };
        if (_transaccional is null)
            await _auditoria.RegistrarAsync(ModuloSistema.Finanzas, AccionPermiso.Editar,
                $"Editó la cuenta contable '{cuenta.Nombre}'.", cuenta.Id, entidad: "CuentaContable", valoresNuevos: valores);
        else
            await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Editar,
                $"Editó la cuenta contable '{cuenta.Nombre}'.", cuenta.Id, entidad: "CuentaContable", valoresNuevos: valores);
        return result;
    }

    private async Task<CuentaContable?> ResolveParentAsync(int? parentId, TipoCuentaContable type, int? selfId = null)
    {
        if (!parentId.HasValue) return null;
        if (parentId.Value <= 0) throw new BusinessRuleException("La cuenta padre no es válida.");
        if (selfId == parentId.Value) throw new BusinessRuleException("Una cuenta no puede ser su propia cuenta padre.");
        var parent = await _repository.GetByIdAsync(parentId.Value)
            ?? throw new ResourceNotFoundException("La cuenta padre no existe.");
        if (parent.Tipo != type)
            throw new BusinessRuleException("El tipo de la subcuenta debe coincidir con el tipo de la cuenta padre.");
        var accounts = BuildIndex(await _repository.GetAllAsync());
        var currentId = parent.Id;
        while (true)
        {
            if (!accounts.TryGetValue(currentId, out var current))
                throw new BusinessRuleException("La jerarquía contable contiene una cuenta padre inexistente.");
            if (selfId == currentId)
                throw new BusinessRuleException("No se puede mover una cuenta debajo de una de sus subcuentas.");
            if (current.CuentaPadreId is not int nextId) break;
            currentId = nextId;
        }
        return parent;
    }

    private static void ValidateType(TipoCuentaContable type)
    {
        if (!Enum.IsDefined(type)) throw new BusinessRuleException("El tipo de cuenta no es válido.");
    }

    private static string NormalizeRequired(string? value, int maxLength, string message)
    {
        if (string.IsNullOrWhiteSpace(value)) throw new BusinessRuleException(message);
        var normalized = value.Trim();
        if (normalized.Length > maxLength)
            throw new BusinessRuleException($"El valor excede el límite de {maxLength} caracteres.");
        return normalized;
    }

    private static string? NormalizeOptional(string? value)
    {
        var normalized = string.IsNullOrWhiteSpace(value) ? null : value.Trim();
        if (normalized?.Length > 1000) throw new BusinessRuleException("La descripción no puede exceder 1000 caracteres.");
        return normalized;
    }

    private static CuentaContableDto MapNode(CuentaContable entity) => new()
    {
        Id = entity.Id, Codigo = entity.Codigo, Nombre = entity.Nombre, Descripcion = entity.Descripcion,
        Tipo = entity.Tipo, CuentaPadreId = entity.CuentaPadreId, AceptaMovimientos = entity.AceptaMovimientos,
        Activa = entity.Activa, EsRaiz = entity.EsRaiz, Subcuentas = new List<CuentaContableDto>()
    };

    private static Dictionary<int, CuentaContableDto> BuildIndex(IEnumerable<CuentaContable> entities)
    {
        // The flat result is authoritative. EF relationship fix-up can populate
        // Subcuentas: traversing it here duplicates nodes and can recurse forever.
        var nodes = new Dictionary<int, CuentaContableDto>();
        foreach (var entity in entities)
        {
            ValidateType(entity.Tipo);
            if (entity.Id <= 0 || !nodes.TryAdd(entity.Id, MapNode(entity)))
                throw new BusinessRuleException("El plan de cuentas contiene identificadores inválidos o duplicados.");
        }
        foreach (var node in nodes.Values)
        {
            if (node.CuentaPadreId is not int parentId) continue;
            if (!nodes.TryGetValue(parentId, out var parent))
                throw new BusinessRuleException("La jerarquía contable contiene una cuenta padre inexistente.");
            if (node.Tipo != parent.Tipo)
                throw new BusinessRuleException("El tipo de la subcuenta debe coincidir con el tipo de la cuenta padre.");
        }
        // Iterative validation includes disconnected cycles. Do not hide corrupt
        // accounts or promote orphans to roots. Each account is visited once.
        var complete = new HashSet<int>();
        foreach (var start in nodes.Keys)
        {
            var path = new HashSet<int>();
            var currentId = start;
            while (!complete.Contains(currentId))
            {
                if (!path.Add(currentId)) throw new BusinessRuleException("La jerarquía contable existente contiene un ciclo.");
                if (nodes[currentId].CuentaPadreId is not int parentId) break;
                currentId = parentId;
            }
            complete.UnionWith(path);
        }
        foreach (var node in nodes.Values.OrderBy(x => x.Codigo, StringComparer.Ordinal).ThenBy(x => x.Id))
            if (node.CuentaPadreId is int parentId) nodes[parentId].Subcuentas.Add(node);
        return nodes;
    }

    private static List<CuentaContableDto> BuildTree(IEnumerable<CuentaContable> entities) =>
        BuildIndex(entities).Values.Where(node => node.CuentaPadreId is null)
            .OrderBy(node => node.Codigo, StringComparer.Ordinal).ThenBy(node => node.Id).ToList();
}
