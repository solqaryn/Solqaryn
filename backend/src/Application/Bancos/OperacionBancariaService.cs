using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Enums.Bancos;

namespace Solqaryn.Application.Bancos;

public class OperacionBancariaService : IOperacionBancariaService
{
    private readonly ICuentaBancariaRepository _cuentaRepo;
    private readonly IMovimientoFinancieroRepository _movimientoRepo;
    private readonly IUnitOfWork _unitOfWork;
    private readonly IAuditoriaService? _auditoria;

    private sealed record ExpectedMovimiento(
        TipoMovimientoFinanciero Tipo,
        CategoriaMovimientoFinanciero Categoria,
        int CuentaId,
        decimal Monto,
        string Concepto,
        string DescripcionSuffix = "");

    public OperacionBancariaService(
        ICuentaBancariaRepository cuentaRepo,
        IMovimientoFinancieroRepository movimientoRepo,
        IUnitOfWork unitOfWork,
        IAuditoriaService? auditoria = null)
    {
        _cuentaRepo = cuentaRepo;
        _movimientoRepo = movimientoRepo;
        _unitOfWork = unitOfWork;
        _auditoria = auditoria;
    }

    public async Task<int> TrasladarCajaAsync(TrasladoCajaBancoDto dto,int usuarioId)
    {
        int id=0;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            var resultado=await _movimientoRepo.TrasladarCajaBancoAsync(dto.CajaSesionId,dto.CuentaId,dto.HaciaBanco,
                dto.Monto,dto.Referencia,dto.Clave,usuarioId);
            id=resultado.Id;
            if(resultado.Creado && _auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                    "Traslado de caja y banco completo.",id,entidad:"MovimientoFinanciero");
        });
        return id;
    }

    public Task RevertirTrasladoCajaAsync(int id,string motivo,int usuarioId) =>
        _unitOfWork.ExecuteInTransactionAsync(async ()=>{
            if(await _movimientoRepo.RevertirTrasladoCajaBancoAsync(id,motivo,usuarioId) && _auditoria is not null)
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Anular,
                    "Traslado de caja y banco revertido íntegramente.",id,entidad:"MovimientoFinanciero",motivo:motivo);
        });

    public Task AnularOperacionAsync(int id, string motivo, int usuarioId)
    {
        if (id <= 0 || usuarioId <= 0 || string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length > 500)
            throw new BusinessRuleException("Indique un movimiento, usuario y motivo válidos.");
        return _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            if (await _movimientoRepo.AnularOperacionBancariaAsync(id, motivo.Trim(), usuarioId)
                && _auditoria is not null)
            {
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Anular,
                    "Operación bancaria anulada íntegramente.", id, entidad: "MovimientoFinanciero", motivo: motivo.Trim());
            }
        });
    }

    public async Task RegistrarDepositoAsync(DepositoBancarioDto dto, int usuarioId)
    {
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Ingreso,
                    CategoriaMovimientoFinanciero.Otro,
                    dto.CuentaId,
                    dto.Monto,
                    $"Depósito Bancario - {dto.Referencia}")))
                return;

            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta no encontrada.", nameof(dto.CuentaId));

            BancosOperationPolicy.ValidarOperacionBancaria(origen, null, TipoOperacionBancaria.Deposito, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,null,dto.Monto,false);

            var mov = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Ingreso,
                Categoria = CategoriaMovimientoFinanciero.Otro,
                Concepto = $"Depósito Bancario - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}"
            };

            await _movimientoRepo.AddAsync(mov);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Depósito bancario registrado.", dto.CuentaId, new { Tipo = "Deposito", dto.CuentaId, dto.Monto });
        });
    }

    public async Task RegistrarRetiroAsync(RetiroBancarioDto dto, int usuarioId)
    {
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Egreso,
                    CategoriaMovimientoFinanciero.Otro,
                    dto.CuentaId,
                    dto.Monto,
                    $"Retiro Bancario - {dto.Referencia}")))
                return;

            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta no encontrada.", nameof(dto.CuentaId));

            BancosOperationPolicy.ValidarOperacionBancaria(origen, null, TipoOperacionBancaria.Retiro, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,null,dto.Monto,true);

            var mov = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Egreso,
                Categoria = CategoriaMovimientoFinanciero.Otro,
                Concepto = $"Retiro Bancario - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}"
            };

            await _movimientoRepo.AddAsync(mov);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Retiro bancario registrado.", dto.CuentaId, new { Tipo = "Retiro", dto.CuentaId, dto.Monto });
        });
    }

    public async Task RegistrarTransferenciaAsync(TransferenciaBancariaDto dto, int usuarioId)
    {
        if(dto.Conversion is not null)
        {
            if(_auditoria is null)throw new InvalidOperationException("La liquidación requiere auditoría estricta.");
            await _unitOfWork.ExecuteSerializableAsync(async ()=>
            {
                var resultado=await _movimientoRepo.RegistrarTransferenciaFxAsync(dto,usuarioId);
                if(resultado.Creado)await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas,AccionPermiso.Crear,
                    "Transferencia interna multimoneda confirmada.",resultado.Id,entidad:"LiquidacionMonetariaRegistro");
            });
            return;
        }
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta origen no encontrada.", nameof(dto.CuentaId));

            var destino = await _cuentaRepo.GetByIdAsync(dto.CuentaDestinoId);
            if (destino is null) throw new ArgumentException("Cuenta destino no encontrada.", nameof(dto.CuentaDestinoId));

            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Egreso,
                    CategoriaMovimientoFinanciero.Otro,
                    dto.CuentaId,
                    dto.Monto,
                    $"Transferencia a cuenta {destino.NumeroCuenta} - {dto.Referencia}",
                    "-Egreso"),
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Ingreso,
                    CategoriaMovimientoFinanciero.Otro,
                    dto.CuentaDestinoId,
                    dto.Monto,
                    $"Transferencia de cuenta {origen.NumeroCuenta} - {dto.Referencia}",
                    "-Ingreso")))
                return;

            BancosOperationPolicy.ValidarOperacionBancaria(origen, destino, TipoOperacionBancaria.Transferencia, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,dto.CuentaDestinoId,dto.Monto,true);

            var movEgreso = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Egreso,
                Categoria = CategoriaMovimientoFinanciero.Otro,
                Concepto = $"Transferencia a cuenta {destino.NumeroCuenta} - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}-Egreso"
            };

            var movIngreso = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Ingreso,
                Categoria = CategoriaMovimientoFinanciero.Otro,
                Concepto = $"Transferencia de cuenta {origen.NumeroCuenta} - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = destino.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}-Ingreso"
            };

            await _movimientoRepo.AddAsync(movEgreso);
            await _movimientoRepo.AddAsync(movIngreso);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Transferencia bancaria registrada.", dto.CuentaId,
                new { Tipo = "Transferencia", dto.CuentaId, dto.CuentaDestinoId, dto.Monto });
        });
    }

    public Task<VistaTransferenciaFxDto> CotizarDocumentoFxAsync(CotizarDocumentoFxDto dto,int usuarioId)
        => _movimientoRepo.CotizarDocumentoFxAsync(dto,usuarioId);

    public Task<VistaTransferenciaFxDto> CotizarTransferenciaFxAsync(CotizarTransferenciaFxDto dto,int usuarioId)
        => _movimientoRepo.CotizarTransferenciaFxAsync(dto,usuarioId);

    public async Task RegistrarComisionAsync(ComisionBancariaDto dto, int usuarioId)
    {
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Egreso,
                    CategoriaMovimientoFinanciero.GastoOperativo,
                    dto.CuentaId,
                    dto.Monto,
                    $"Comisión Bancaria - {dto.Referencia}")))
                return;

            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta no encontrada.", nameof(dto.CuentaId));

            BancosOperationPolicy.ValidarOperacionBancaria(origen, null, TipoOperacionBancaria.Comision, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,null,dto.Monto,true);

            var mov = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Egreso,
                Categoria = CategoriaMovimientoFinanciero.GastoOperativo,
                Concepto = $"Comisión Bancaria - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}"
            };

            await _movimientoRepo.AddAsync(mov);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Comisión bancaria registrada.", dto.CuentaId, new { Tipo = "Comision", dto.CuentaId, dto.Monto });
        });
    }

    public async Task RegistrarInteresAsync(InteresBancarioDto dto, int usuarioId)
    {
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Ingreso,
                    CategoriaMovimientoFinanciero.Otro,
                    dto.CuentaId,
                    dto.Monto,
                    $"Interés Bancario - {dto.Referencia}")))
                return;

            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta no encontrada.", nameof(dto.CuentaId));

            BancosOperationPolicy.ValidarOperacionBancaria(origen, null, TipoOperacionBancaria.Interes, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,null,dto.Monto,false);

            var mov = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Ingreso,
                Categoria = CategoriaMovimientoFinanciero.Otro,
                Concepto = $"Interés Bancario - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}"
            };

            await _movimientoRepo.AddAsync(mov);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Interés bancario registrado.", dto.CuentaId, new { Tipo = "Interes", dto.CuentaId, dto.Monto });
        });
    }

    public async Task RegistrarConciliacionAsync(ConciliacionBancariaDto dto, int usuarioId)
    {
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            await _movimientoRepo.BloquearIdentidadBancariaAsync(usuarioId,AccionPermiso.Crear);
            var key = BancosIdempotencyKey.Create(dto.IdempotencyKey);
            if (await IsReplayOrThrowConflictAsync(key.Value, usuarioId,
                new ExpectedMovimiento(
                    TipoMovimientoFinanciero.Ajuste,
                    CategoriaMovimientoFinanciero.Ajuste,
                    dto.CuentaId,
                    dto.Monto,
                    $"Ajuste por Conciliación Bancaria - {dto.Referencia}")))
                return;

            var origen = await _cuentaRepo.GetByIdAsync(dto.CuentaId);
            if (origen is null) throw new ArgumentException("Cuenta no encontrada.", nameof(dto.CuentaId));

            BancosOperationPolicy.ValidarOperacionBancaria(origen, null, TipoOperacionBancaria.ConciliacionAjuste, dto.Monto);
            var fecha=await _movimientoRepo.ValidarOperacionBaseAsync(usuarioId,dto.CuentaId,null,dto.Monto,false);

            var mov = new MovimientoFinanciero
            {
                Fecha=fecha,
                Tipo = TipoMovimientoFinanciero.Ajuste,
                Categoria = CategoriaMovimientoFinanciero.Ajuste,
                Concepto = $"Ajuste por Conciliación Bancaria - {dto.Referencia}",
                Monto = dto.Monto,
                Estado = EstadoMovimientoFinanciero.Pagado,
                EsAutomatico = false,
                ModuloOrigen = "Bancos",
                ReferenciaId = origen.Id,
                CreadoPorUsuarioId = usuarioId,
                Descripcion = $"IdempotencyKey: {key.Value}"
            };

            await _movimientoRepo.AddAsync(mov);
            await _movimientoRepo.SaveChangesAsync();
            await RegistrarAuditoriaAsync("Conciliación bancaria registrada.", dto.CuentaId,
                new { Tipo = "Conciliacion", dto.CuentaId, dto.Monto });
        });
    }

    private Task RegistrarAuditoriaAsync(string descripcion, int cuentaId, object valoresNuevos)
    {
        if (_auditoria is null)
            return Task.CompletedTask;

        return _auditoria.RegistrarAsync(
            ModuloSistema.Finanzas,
            AccionPermiso.Crear,
            descripcion,
            cuentaId,
            entidad: "OperacionBancaria",
            valoresNuevos: valoresNuevos);
    }

    private async Task<bool> IsReplayOrThrowConflictAsync(
        string key,
        int usuarioId,
        params ExpectedMovimiento[] expected)
    {
        var existing = await _movimientoRepo.GetByBancosIdempotencyKeyAsync(key, usuarioId);
        if (existing.Count == 0)
            return false;

        var equivalent = existing.Count == expected.Length && expected.All(e =>
            existing.Any(m =>
                m.LiquidacionMonetariaId is null && m.MontoCuenta is null &&
                m.Tipo == e.Tipo &&
                m.Categoria == e.Categoria &&
                m.ReferenciaId == e.CuentaId &&
                m.Monto == e.Monto &&
                m.Concepto == e.Concepto &&
                m.Descripcion == $"IdempotencyKey: {key}{e.DescripcionSuffix}"));

        if (equivalent)
            return true;

        throw new ConflictException(
            "La IdempotencyKey ya fue utilizada por una operación bancaria con un payload diferente.");
    }
}
