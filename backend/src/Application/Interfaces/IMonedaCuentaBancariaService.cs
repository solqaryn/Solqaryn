using Solqaryn.Domain.Entities.Bancos;

namespace Solqaryn.Application.Interfaces;

public sealed record UnidadCuentaOperativaDto(int EspecificacionId,int MonedaId,string Codigo,string Nombre,
    int Decimales,long Revision,bool EsBase);

public interface IMonedaCuentaBancariaService
{
    Task<IReadOnlyList<UnidadCuentaOperativaDto>> ListarAsync(CancellationToken ct=default);
    Task VincularSecundariaAsync(CuentaBancaria cuenta,int especificacionId,long revision,CancellationToken ct=default);
}
