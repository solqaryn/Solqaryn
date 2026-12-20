using Solqaryn.Application.DTOs.Bancos;

namespace Solqaryn.Application.Interfaces;

public interface IOperacionBancariaService
{
    Task RegistrarDepositoAsync(DepositoBancarioDto dto, int usuarioId);
    Task AnularOperacionAsync(int id, string motivo, int usuarioId);
    Task<int> TrasladarCajaAsync(TrasladoCajaBancoDto dto,int usuarioId);
    Task RevertirTrasladoCajaAsync(int id,string motivo,int usuarioId);
    Task RegistrarRetiroAsync(RetiroBancarioDto dto, int usuarioId);
    Task RegistrarTransferenciaAsync(TransferenciaBancariaDto dto, int usuarioId);
    Task RegistrarComisionAsync(ComisionBancariaDto dto, int usuarioId);
    Task RegistrarInteresAsync(InteresBancarioDto dto, int usuarioId);
    Task RegistrarConciliacionAsync(ConciliacionBancariaDto dto, int usuarioId);
}
