using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Enums.Bancos;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Repositories;

public partial class MovimientoFinancieroRepository
{
    public async Task BloquearIdentidadBancariaAsync(int actor,AccionPermiso accion)
    {
        var empresa=await AutoridadFxAsync(actor,accion);
        if(_context.Database.CurrentTransaction is null)throw new InvalidOperationException("La identidad bancaria requiere una transacción.");
        // Misma exclusión de empresa que la liquidación FX, antes de resolver
        // claves legacy. Cuando no hay configuración histórica, bloquea empresa.
        var cfg=await _context.Database.SqlQuery<int>($"SELECT Id AS Value FROM ConfigEmpresas WHERE EmpresaId={empresa} FOR UPDATE").ToListAsync();
        if(cfg.Count>1)throw new ConflictException("Configuración monetaria ambigua.");
        if(cfg.Count==0)
        {
            var e=await _context.Database.SqlQuery<int>($"SELECT Id AS Value FROM Empresas WHERE Id={empresa} FOR UPDATE").ToListAsync();
            if(e.Count!=1)throw new ForbiddenAccessException("Empresa no acreditada.");
        }
    }

    private async Task<CuentaBancaria> CuentaBaseBloqueadaAsync(int empresa,int id,ConfigEmpresa? cfg,bool exigirActiva)
    {
        var c=(await _context.CuentasBancarias.FromSqlInterpolated($"SELECT * FROM CuentasBancarias WHERE EmpresaId={empresa} AND Id={id} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().ToListAsync()).SingleOrDefault();
        if(c is null||exigirActiva&&c.Estado!=EstadoCuentaBancaria.Activa||c.MonedaBaseAltaEspecificacionId.HasValue||
            !string.Equals(c.Moneda,cfg?.Moneda??"HNL",StringComparison.Ordinal)||
            c.MonedaEspecificacionId.HasValue&&c.MonedaEspecificacionId!=cfg?.MonedaEspecificacionId)
            throw new BusinessRuleException("La operación ordinaria requiere una cuenta de moneda base; la secundaria exige liquidación autorizada.");
        return c;
    }

    public async Task<DateTime> ValidarOperacionBaseAsync(int actor,int cuenta,int? destino,decimal monto,bool egreso)
    {
        await BloquearIdentidadBancariaAsync(actor,AccionPermiso.Crear);
        var empresa=_context.AuthorizedEmpresaId!.Value;
        if(cuenta<=0||destino.HasValue&&(destino<=0||destino==cuenta)||monto<=0m||monto>ConversionMonetariaSnapshot.ImporteMaximo)
            throw new BusinessRuleException("Solicitud bancaria inválida.");
        var cfg=(await _context.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={empresa} FOR UPDATE").AsNoTracking().ToListAsync()).SingleOrDefault();
        var precision=cfg?.MonedaEspecificacionId is int regla?await _context.MonedaEspecificaciones.AsNoTracking().Where(x=>x.Id==regla).Select(x=>x.Decimales).SingleAsync():2;
        if(precision is <0 or >2||decimal.Round(monto,precision)!=monto)throw new BusinessRuleException("Importe fuera de precisión monetaria.");
        var ids=(destino.HasValue?new[]{cuenta,destino.Value}:new[]{cuenta}).OrderBy(x=>x).ToArray();
        var cuentas=new List<CuentaBancaria>();
        foreach(var id in ids)cuentas.Add(await CuentaBaseBloqueadaAsync(empresa,id,cfg,true));
        var ahora=DateTime.SpecifyKind(await _context.Database.SqlQueryRaw<DateTime>("SELECT UTC_TIMESTAMP(6) AS Value").SingleAsync(),DateTimeKind.Utc);
        foreach(var id in ids)await VerificarPeriodoPuenteBancoAsync(empresa,id,ahora);
        await VerificarPeriodoContableFxAsync(empresa,ahora);
        if(egreso&&await SaldoNativoFxAsync(empresa,cuentas.Single(c=>c.Id==cuenta),true)<monto)
            throw new BusinessRuleException("Saldo disponible insuficiente en cuenta bancaria.");
        return ahora;
    }

    private async Task VerificarReversionBaseAsync(int empresa,IReadOnlyCollection<MovimientoFinanciero> movimientos)
    {
        var cfg=(await _context.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={empresa} FOR UPDATE").AsNoTracking().ToListAsync()).SingleOrDefault();
        var cuentas=new Dictionary<int,CuentaBancaria>();
        foreach(var id in movimientos.Select(m=>m.ReferenciaId!.Value).Distinct().OrderBy(x=>x))
            cuentas[id]=await CuentaBaseBloqueadaAsync(empresa,id,cfg,false);
        foreach(var m in movimientos)
        {
            await VerificarPeriodoContableFxAsync(empresa,m.Fecha);
            if(m.Tipo==TipoMovimientoFinanciero.Ingreso&&await SaldoNativoFxAsync(empresa,cuentas[m.ReferenciaId!.Value],true)<m.Monto)
                throw new BusinessRuleException("El saldo no admite anular el ingreso bancario.");
        }
    }
}
