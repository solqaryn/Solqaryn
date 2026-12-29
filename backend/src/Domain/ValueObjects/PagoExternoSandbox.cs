using Solqaryn.Domain.Entities;

namespace Solqaryn.Domain.ValueObjects;

public enum EstadoPagoExterno { Pendiente, EnVerificacion, CompletadoProveedor, Fallido, Cancelado, Expirado, RevocadoPorConciliar }
public enum EstadoRespuestaPasarela { Registrado, Verificando, Completado, Fallido, Cancelado, Expirado, Revocado }
public enum AccionPagoExterno { Rechazar, EsperarConsulta, Ignorar, Aplicar, Conciliar }
public sealed record DecisionPagoExterno(AccionPagoExterno Accion, EstadoPagoExterno Estado);

/// <summary>Coordenadas privadas verificadas por el repositorio; nunca desde un DTO público.</summary>
public sealed record AlcancePagoExterno(int EmpresaId, Guid CuentaProveedorId);
public sealed record EvidenciaPagoExterno(AlcancePagoExterno Alcance, string Ern, string Token,
    string EventoId, string HuellaCuerpo, decimal Importe, string Moneda,
    EstadoRespuestaPasarela Estado, string? Referencia, string? NotificacionId=null);
public sealed record ConsultaPagoExterno(AlcancePagoExterno Alcance, string Token,
    EstadoRespuestaPasarela Estado, string? Referencia);

/// <summary>
/// Contrato puro de intención sandbox. La futura persistencia debe bloquear el pedido,
/// comprobar propietario y cuenta activa del mismo ámbito y crear la intención en transacción.
/// No representa un cobro contable ni una liquidación.
/// </summary>
public sealed class PagoExternoSandbox
{
    public AlcancePagoExterno Alcance { get; }
    public int PedidoId { get; }
    public int ClienteId { get; }
    public string Ern { get; }
    public decimal ImportePedido { get; }
    public string MonedaPedido { get; }
    public decimal ImporteCobro { get; }
    public string MonedaCobro { get; }

    private PagoExternoSandbox(AlcancePagoExterno alcance, PedidoVenta pedido, string ern)
    {
        Alcance=alcance; PedidoId=pedido.Id; ClienteId=pedido.ClienteId; Ern=ern;
        ImportePedido=pedido.Total; MonedaPedido=pedido.MonedaCheckout!;
        ImporteCobro=ImportePedido; MonedaCobro=MonedaPedido;
    }

    public static PagoExternoSandbox DesdePedido(AlcancePagoExterno alcance, int propietarioPersistido,
        int clienteAutorizado, PedidoVenta pedido, string ern)
    {
        ArgumentNullException.ThrowIfNull(alcance);
        ArgumentNullException.ThrowIfNull(pedido);
        if (alcance.EmpresaId<=0 || alcance.EmpresaId!=propietarioPersistido ||
            alcance.CuentaProveedorId==Guid.Empty || clienteAutorizado<=0 ||
            pedido.ClienteId!=clienteAutorizado || pedido.Id<=0 || pedido.EstaAnulado ||
            pedido.FiscalCheckout is not {Version:2} fiscal || fiscal.CodigoMoneda!=pedido.MonedaCheckout ||
            pedido.MonedaCheckout!="USD" || pedido.Total<=0 || pedido.Total>=10000000000000000m ||
            decimal.Round(pedido.Total,2)!=pedido.Total || !Identificador(ern,64))
            throw new InvalidOperationException("Pedido o alcance no habilitado para la pasarela sandbox.");
        // No se convierte HNL/GTQ a USD; la capacidad y el FX requieren acreditación adicional.
        return new(alcance,pedido,ern);
    }

    public DecisionPagoExterno Evaluar(string tokenPersistido, EstadoPagoExterno actual,
        EvidenciaPagoExterno evento, ConsultaPagoExterno consulta, string? referenciaPersistida=null)
    => EvaluarSnapshot(Alcance,Ern,ImporteCobro,MonedaCobro,tokenPersistido,actual,evento,consulta,referenciaPersistida);

    // Sólo criterios puros; el repositorio obtiene estas coordenadas bajo lock de la intención persistida.
    public static DecisionPagoExterno EvaluarSnapshot(AlcancePagoExterno alcance,string ern,decimal importe,string moneda,
        string tokenPersistido,EstadoPagoExterno actual,EvidenciaPagoExterno evento,ConsultaPagoExterno consulta,
        string? referenciaPersistida=null)
    {
        if (alcance is null || alcance.EmpresaId<=0 || alcance.CuentaProveedorId==Guid.Empty ||
            importe<=0 || moneda!="USD" || !Identificador(ern,64) ||
            evento is null || consulta is null || !Enum.IsDefined(actual) ||
            evento.Alcance!=alcance || consulta.Alcance!=alcance ||
            !Identificador(tokenPersistido,128) || evento.Token!=tokenPersistido ||
            consulta.Token!=tokenPersistido || evento.Ern!=ern ||
            evento.Importe!=importe || evento.Moneda!=moneda ||
            !Identificador(evento.EventoId,128) || !Huella(evento.HuellaCuerpo) ||
            !Enum.IsDefined(evento.Estado) || !Enum.IsDefined(consulta.Estado))
            return new(AccionPagoExterno.Rechazar,actual);
        if (evento.Estado!=consulta.Estado)
            return new(AccionPagoExterno.EsperarConsulta,actual);
        if (evento.Estado is EstadoRespuestaPasarela.Completado or EstadoRespuestaPasarela.Revocado)
        {
            if (!Identificador(evento.Referencia,128) || evento.Referencia!=consulta.Referencia ||
                (referenciaPersistida is not null && referenciaPersistida!=evento.Referencia))
                return new(AccionPagoExterno.Rechazar,actual);
        }
        var siguiente=evento.Estado switch
        {
            EstadoRespuestaPasarela.Registrado=>EstadoPagoExterno.Pendiente,
            EstadoRespuestaPasarela.Verificando=>EstadoPagoExterno.EnVerificacion,
            EstadoRespuestaPasarela.Completado=>EstadoPagoExterno.CompletadoProveedor,
            EstadoRespuestaPasarela.Fallido=>EstadoPagoExterno.Fallido,
            EstadoRespuestaPasarela.Cancelado=>EstadoPagoExterno.Cancelado,
            EstadoRespuestaPasarela.Expirado=>EstadoPagoExterno.Expirado,
            EstadoRespuestaPasarela.Revocado=>EstadoPagoExterno.RevocadoPorConciliar,
            _=>throw new InvalidOperationException()
        };
        if (actual==siguiente) return new(AccionPagoExterno.Ignorar,actual);
        if (actual==EstadoPagoExterno.RevocadoPorConciliar)
            return new(AccionPagoExterno.Ignorar,actual);
        if (actual==EstadoPagoExterno.CompletadoProveedor)
            return siguiente==EstadoPagoExterno.RevocadoPorConciliar
                ? new(AccionPagoExterno.Conciliar,siguiente)
                : new(AccionPagoExterno.Ignorar,actual);
        if (actual is EstadoPagoExterno.Fallido or EstadoPagoExterno.Cancelado or EstadoPagoExterno.Expirado)
            return siguiente is EstadoPagoExterno.CompletadoProveedor or EstadoPagoExterno.RevocadoPorConciliar
                ? new(AccionPagoExterno.Conciliar,actual) // reacción humana, nunca aprobación automática de pago tardío
                : new(AccionPagoExterno.Ignorar,actual);
        if (siguiente==EstadoPagoExterno.RevocadoPorConciliar)
            return new(AccionPagoExterno.Conciliar,siguiente); // no implica un reembolso
        if (actual==EstadoPagoExterno.EnVerificacion && siguiente==EstadoPagoExterno.Pendiente)
            return new(AccionPagoExterno.Ignorar,actual);
        return new(AccionPagoExterno.Aplicar,siguiente);
    }

    public static bool Identificador(string? valor,int max) => valor is {Length:>0} &&
        valor.Length<=max && valor.All(c=>char.IsAsciiLetterOrDigit(c)||c is '-' or '_' or '.');
    public static bool Huella(string? valor)=>valor is {Length:64}&&valor.All(char.IsAsciiHexDigit);
}
