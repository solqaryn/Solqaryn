namespace Solqaryn.Application.DTOs;

public sealed record TipoCambioRegistrarDto(int OrigenEspecificacionId,int DestinoEspecificacionId,
    int FuenteId,string DestinoPorOrigen,DateTime DesdeUtc,DateTime HastaUtc);

public sealed record TipoCambioReferenciaDto(int Id,int ParTipoCambioId,int OrigenEspecificacionId,
    string CodigoOrigen,int DestinoEspecificacionId,string CodigoDestino,int FuenteId,int Version,
    string DestinoPorOrigen,DateTime DesdeUtc,DateTime HastaUtc,DateTime FechaRegistroUtc,
    DateTime? PublicadaUtc,DateTime? RetiradaUtc,long Revision);

public sealed record TipoCambioCotizarDto(int DestinoEspecificacionId,string ImporteOrigen);
public sealed record TipoCambioCotizacionDto(int TasaId,int OrigenEspecificacionId,string CodigoOrigen,
    int DestinoEspecificacionId,string CodigoDestino,int FuenteId,string FuenteProveedor,string FuenteVersion,string Tasa,DateTime FechaOperacionUtc,
    DateTime VenceUtc,string ImporteOrigen,int DecimalesOrigen,string ImporteDestino,int DecimalesDestino);

public sealed record TipoCambioDestinoDto(int EspecificacionId,string Codigo,string Nombre,int Decimales);
