using Solqaryn.Domain.ValueObjects;
namespace Solqaryn.Application.DTOs;

public sealed class TiendaCuentaRegistroDto
{
    public string Nombre { get; set; } = string.Empty;
    public string Correo { get; set; } = string.Empty;
    public string Clave { get; set; } = string.Empty;
}

public sealed class TiendaCuentaLoginDto
{
    public string Correo { get; set; } = string.Empty;
    public string Clave { get; set; } = string.Empty;
}

public sealed class TiendaCuentaSesionDto
{
    public string Token { get; set; } = string.Empty;
    public DateTime ExpiraUtc { get; set; }
    public TiendaCuentaPerfilDto Perfil { get; set; } = new();
}

public sealed class TiendaCuentaPerfilDto
{
    public int Id { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string Correo { get; set; } = string.Empty;
}

public sealed class TiendaDireccionDto
{
    public DireccionGeograficaEntrada? DireccionGeografica {get;set;}
    public int Id { get; set; }
    public string Alias { get; set; } = string.Empty;
    public string Recibe { get; set; } = string.Empty;
    public string Telefono { get; set; } = string.Empty;
    public string? TelefonoE164 { get; set; }
    public int? TelefonoReglaId { get; set; }
    public string Direccion { get; set; } = string.Empty;
    public bool Predeterminada { get; set; }
}

public sealed class TiendaDireccionGuardarDto
{
    public DireccionGeograficaEntrada? DireccionEntrada {get;set;}
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public string Alias { get; set; } = string.Empty;
    public string Recibe { get; set; } = string.Empty;
    public string Telefono { get; set; } = string.Empty;
    public string Direccion { get; set; } = string.Empty;
    public bool Predeterminada { get; set; }
}

public sealed class TiendaPedidoCuentaDto
{
    public Solqaryn.Domain.ValueObjects.FiscalCheckoutSnapshot? Fiscal { get; set; }
    public int Id { get; set; }
    public string Estado { get; set; } = string.Empty;
    public decimal Total { get; set; }
    public decimal Subtotal { get; set; }
    public decimal? CostoEnvio { get; set; }
    public string? Moneda { get; set; }
    public string? TarifaEnvio { get; set; }
    public DateTime FechaUtc { get; set; }
    public List<TiendaPedidoCuentaLineaDto> Lineas { get; set; } = new();
}

public sealed class TiendaPedidoCuentaLineaDto
{
    public int ProductoId { get; set; }
    public int? ProductoVarianteId { get; set; }
    public string Nombre { get; set; } = string.Empty;
    public string? Modelo { get; set; }
    public decimal Cantidad { get; set; }
    public decimal PrecioUnitario { get; set; }
    public decimal Total { get; set; }
}

public sealed class TiendaNotificacionPedidoDto
{
    public int PedidoId { get; set; }
    public string Estado { get; set; } = string.Empty;
    public string Mensaje { get; set; } = string.Empty;
    public DateTime FechaUtc { get; set; }
}
public sealed class CrearPedidoCheckoutDto
{
    [System.Text.Json.Serialization.JsonIgnore(Condition=System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public TelefonoEntradaDto? TelefonoEntrada { get; set; }
    public ValidarCheckoutTiendaDto Checkout { get; set; } = new();
    public string Nombre { get; set; } = string.Empty;
    public string Telefono { get; set; } = string.Empty;
    public string? Correo { get; set; }
    public string? Notas { get; set; }
    // Assertions of what the buyer saw; never sources of monetary authority.
    public decimal? SubtotalEsperado { get; set; }
    public decimal? EnvioEsperado { get; set; }
    // Nulls are omitted to preserve the fingerprint of historical V6 retries.
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public string? HuellaFiscalEsperada { get; set; }
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public decimal? TotalEsperado { get; set; }
    public string MonedaEsperada { get; set; } = string.Empty;
    public List<LineaEsperadaPedidoCheckoutDto> LineasEsperadas { get; set; } = new();
}
public sealed class LineaEsperadaPedidoCheckoutDto
{
    public int ProductoId { get; set; }
    public int? ProductoVarianteId { get; set; }
    public int Unidades { get; set; }
    public decimal PrecioUnitario { get; set; }
}
