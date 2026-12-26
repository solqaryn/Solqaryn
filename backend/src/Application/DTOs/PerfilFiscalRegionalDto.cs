namespace Solqaryn.Application.DTOs;

public sealed record FuenteNormativaFiscalDto(string Autoridad,string Documento,string Version,string UrlOficial,string HuellaSha256);
public sealed record ReglaImpuestoFiscalEntrada(string Codigo,string Nombre,decimal Tasa,bool IncluidoEnPrecio,bool PermiteExencion,int Decimales,string MetodoRedondeo,string CategoriaFiscal);
public sealed record ReglaDocumentoFiscalEntrada(string TipoDocumento,bool RequiereIdentificacionFiscal,bool RequiereSucursal,bool RequiereSerie,bool RequiereAutorizacionExterna,string ModalidadReferenciaExterna,int? DocumentoTipoPaisId,string PrefijoInterno,int LongitudCorrelativo);
public sealed record PerfilFiscalRegistrarDto(int PaisId,string CodigoRegimen,string Version,string Nombre,DateTimeOffset VigenteDesde,DateTimeOffset? VigenteHasta,FuenteNormativaFiscalDto Fuente,IReadOnlyList<ReglaImpuestoFiscalEntrada> Impuestos,IReadOnlyList<ReglaDocumentoFiscalEntrada> Documentos);
public sealed record ReglaImpuestoFiscalDto(int Id,ReglaImpuestoFiscalEntrada Regla);
public sealed record ReglaDocumentoFiscalDto(int Id,ReglaDocumentoFiscalEntrada Regla);
public sealed record PerfilFiscalRegionalDto(int Id,int PaisId,string Pais,string CodigoRegimen,string Version,string Nombre,DateTime VigenteDesdeUtc,DateTime? VigenteHastaUtc,bool Publicado,bool Retirado,long Revision,FuenteNormativaFiscalDto Fuente,IReadOnlyList<ReglaImpuestoFiscalDto> Impuestos,IReadOnlyList<ReglaDocumentoFiscalDto> Documentos);
public sealed record MapeoImpuestoFiscalDto(int ImpuestoId,int ReglaId);
public sealed record PerfilFiscalSeleccionDto(int PerfilId,long VersionConfiguracion,IReadOnlyList<MapeoImpuestoFiscalDto> Mapeos,int? SucursalFiscalId=null);
public sealed record ImpuestoFiscalDisponibleDto(int Id,string Codigo,string Nombre,decimal Tasa,bool IncluidoEnPrecio,bool Activo,int? ReglaId);
public sealed record SucursalFiscalDisponibleDto(int Id,string Codigo,string Nombre);
public sealed record PerfilFiscalEmpresaDto(int? PerfilId,long VersionConfiguracion,PerfilFiscalRegionalDto? Perfil,IReadOnlyList<MapeoImpuestoFiscalDto> Mapeos,bool EmisionExternaHabilitada,IReadOnlyList<ImpuestoFiscalDisponibleDto> ImpuestosDisponibles,int? SucursalFiscalId,IReadOnlyList<SucursalFiscalDisponibleDto> Sucursales);
public sealed record ReservaFiscalInternaDto(int PerfilId,int ReglaDocumentoId,long Correlativo,string Numero,int? SucursalFiscalId);
