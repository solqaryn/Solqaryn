namespace Solqaryn.Application.DTOs.Bancos;

public abstract record OperacionBancariaBaseDto
{
    public int CuentaId { get; init; }
    public decimal Monto { get; init; }
    public string Referencia { get; init; } = string.Empty;
    public string IdempotencyKey { get; init; } = string.Empty;
}

public sealed record DepositoBancarioDto : OperacionBancariaBaseDto;
public sealed record RetiroBancarioDto : OperacionBancariaBaseDto;
public sealed record ComisionBancariaDto : OperacionBancariaBaseDto;
public sealed record InteresBancarioDto : OperacionBancariaBaseDto;
public sealed record ConciliacionBancariaDto : OperacionBancariaBaseDto;

public sealed record TransferenciaBancariaDto : OperacionBancariaBaseDto
{
    public int CuentaDestinoId { get; init; }
    // Monto es el importe de origen. La confirmación lleva la versión e
    // importe destino exacto de la cotización dirigida, nunca una tasa cliente.
    public ConfirmacionFxTesoreriaDto? Conversion { get; init; }
}

public sealed record TrasladoCajaBancoDto(int CajaSesionId,int CuentaId,bool HaciaBanco,decimal Monto,string Referencia,string Clave);

public sealed record ConfirmacionFxTesoreriaDto(int TasaId,long Revision,string ImporteDestinoEsperado);
public sealed record CotizarDocumentoFxDto(int CuentaId,string ImporteBase);
public sealed record CotizarTransferenciaFxDto(int CuentaOrigenId,int CuentaDestinoId,string ImporteOrigen);
public sealed record VistaTransferenciaFxDto(int TasaId,long Revision,int OrigenEspecificacionId,string CodigoOrigen,
    int DestinoEspecificacionId,string CodigoDestino,string ImporteOrigen,string ImporteDestino,string ImporteBase,
    string Tasa,int FuenteId,DateTime VenceUtc);

public sealed record LiquidacionDocumentoVistaDto(int PagoId,int TasaId,long Revision,int FuenteId,string CodigoOrigen,
    string CodigoDestino,string ImporteBase,string ImporteNativo,string Tasa,DateTime FechaOperacionUtc);
