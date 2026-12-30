using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Application.Bancos;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Application.Services;

public sealed class CuentaBancariaService : ICuentaBancariaService
{
    private readonly ICuentaBancariaRepository _repository;
    private readonly IAuditoriaService _auditoria;
    private readonly IMonedaOperacionService? _monedaOperacion;
    private readonly IMonedaCuentaBancariaService? _monedaCuenta;
    private readonly IUnitOfWork? _unitOfWork;

    public CuentaBancariaService(ICuentaBancariaRepository repository, IAuditoriaService auditoria,IMonedaOperacionService? monedaOperacion=null, IMonedaCuentaBancariaService? monedaCuenta=null, IUnitOfWork? unitOfWork=null)
    {
        _repository = repository;
        _auditoria = auditoria;_monedaOperacion=monedaOperacion;_monedaCuenta=monedaCuenta;_unitOfWork=unitOfWork;
    }

    public async Task<CuentaBancariaDto?> GetByIdAsync(int id)
    {
        var cuenta = await _repository.GetByIdAsync(id);
        if (cuenta == null) return null;

        return MapToDto(cuenta);
    }

    public async Task<CuentaBancariaPage<CuentaBancariaDto>> GetAllAsync(CuentaBancariaQueryFilter filter)
    {
        var page = await _repository.GetAllAsync(filter);
        var dtoItems = page.Items.Select(MapToDto).ToList();
        return new CuentaBancariaPage<CuentaBancariaDto>(dtoItems, page.Page, page.PageSize, page.TotalCount);
    }

    public async Task<List<CuentaBancariaDto>> GetActivasAsync()
    {
        var cuentas = await _repository.GetActivasAsync();
        return cuentas.Select(MapToDto).ToList();
    }

    public async Task<CuentaBancariaDto> AddAsync(CreateCuentaBancariaDto dto)
    {
        var baseMonetaria=_monedaOperacion is null?null:await _monedaOperacion.ResolverOperacionAsync();
        var secundaria=baseMonetaria is not null&&!string.Equals(dto.Moneda,baseMonetaria.Codigo,StringComparison.Ordinal);
        if(secundaria && (baseMonetaria!.Legado || _monedaCuenta is null || _unitOfWork is null ||
            dto.MonedaEspecificacionId is not >0 || dto.MonedaRevision is not >0))
            throw new Solqaryn.Application.Exceptions.BusinessRuleException("Seleccione de forma explícita una moneda operativa vigente para la cuenta.");
        if(!secundaria && (dto.MonedaEspecificacionId.HasValue || dto.MonedaRevision.HasValue))
            throw new Solqaryn.Application.Exceptions.BusinessRuleException("La cuenta de moneda base usa su referencia vigente, sin selección secundaria.");
        if(!secundaria && baseMonetaria is not null)PrecisionMonetaria.ExigirImporte(dto.SaldoInicial,baseMonetaria.Decimales);
        CuentaBancaria? resultado=null;
        async Task PersistirAsync()
        {
            // Cada intento transaccional construye la entidad nuevamente.
            var cuenta=new CuentaBancaria(dto.BancoId,dto.Nombre,dto.NumeroCuenta,dto.Moneda,dto.SaldoInicial);
            if(secundaria)
                await _monedaCuenta!.VincularSecundariaAsync(cuenta,dto.MonedaEspecificacionId!.Value,dto.MonedaRevision!.Value);
            else if(baseMonetaria is {Legado:false})
                cuenta.VincularMoneda(baseMonetaria.MonedaId!.Value,baseMonetaria.EspecificacionId!.Value);
            await _repository.AddAsync(cuenta);
            var guardado=await _repository.SaveChangesAsync();
            var valores=new { cuenta.BancoId, cuenta.Nombre, cuenta.Moneda, cuenta.MonedaCatalogoId,
                cuenta.MonedaEspecificacionId, cuenta.MonedaBaseAltaEspecificacionId, cuenta.SaldoInicial, cuenta.Estado };
            if(secundaria)
            {
                if(guardado<=0||cuenta.Id<=0)throw new Solqaryn.Application.Exceptions.ConflictException("La cuenta secundaria no quedó registrada.");
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                    "Cuenta bancaria secundaria registrada con moneda acreditada.",cuenta.Id,entidad:"CuentaBancaria",valoresNuevos:valores);
            }
            else
                await _auditoria.RegistrarAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                    $"Creó la cuenta bancaria '{cuenta.Nombre}'.",cuenta.Id,entidad:"CuentaBancaria",valoresNuevos:valores);
            resultado=cuenta;
        }
        if(secundaria)await _unitOfWork!.ExecuteSerializableAsync(PersistirAsync);
        else await PersistirAsync();

        return MapToDto(resultado??throw new Solqaryn.Application.Exceptions.ConflictException("No se confirmó la cuenta."));
    }

    public async Task ActivarAsync(int id)
    {
        var cuenta = await _repository.GetByIdAsync(id)
            ?? throw new InvalidOperationException($"No se encontró la cuenta con Id {id}.");

        cuenta.Activar();
        _repository.Update(cuenta);
        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarAsync(
            ModuloSistema.Finanzas,
            AccionPermiso.Activar,
            $"Activó la cuenta bancaria '{cuenta.Nombre}'.",
            cuenta.Id,
            entidad: "CuentaBancaria");
    }

    public async Task DesactivarAsync(int id)
    {
        var cuenta = await _repository.GetByIdAsync(id)
            ?? throw new InvalidOperationException($"No se encontró la cuenta con Id {id}.");

        cuenta.Desactivar();
        _repository.Update(cuenta);
        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarAsync(
            ModuloSistema.Finanzas,
            AccionPermiso.Desactivar,
            $"Desactivó la cuenta bancaria '{cuenta.Nombre}'.",
            cuenta.Id,
            entidad: "CuentaBancaria");
    }

    public async Task UpdateAsync(int id, UpdateCuentaBancariaDto dto)
    {
        var cuenta = await _repository.GetByIdAsync(id)
            ?? throw new InvalidOperationException($"No se encontró la cuenta con Id {id}.");

        var nombreAnterior = cuenta.Nombre;
        cuenta.UpdateNombre(dto.Nombre);
        _repository.Update(cuenta);
        await _repository.SaveChangesAsync();

        await _auditoria.RegistrarAsync(
            ModuloSistema.Finanzas,
            AccionPermiso.Editar,
            $"Editó la cuenta bancaria '{cuenta.Nombre}'.",
            cuenta.Id,
            entidad: "CuentaBancaria",
            valoresAnteriores: new { Nombre = nombreAnterior },
            valoresNuevos: new { cuenta.Nombre });
    }

    private static CuentaBancariaDto MapToDto(CuentaBancaria cuenta) => new()
    {
        Id = cuenta.Id,
        BancoId = cuenta.BancoId,
        Nombre = cuenta.Nombre,
        NumeroCuenta = cuenta.NumeroCuenta,
        Moneda = cuenta.Moneda,
        SaldoInicial = cuenta.SaldoInicial,
        MonedaEspecificacionId = cuenta.MonedaEspecificacionId,
        Estado = cuenta.Estado
    };
}
