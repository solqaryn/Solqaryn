using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

// El adaptador HTTP sólo reserva trabajo cifrado, jamás llama Graph.
// El procesador privado es una autoridad independiente y se implementa por separado.
internal interface IColaVerificacionContacto : IEntregaVerificacionContacto
{
    bool HabilitadaTitular(CanalContactoRecuperacion canal,int empresa,int titular);
    void Preparar(IDesafioContactoRecuperacion desafio,string destino,string comprobante,DateTime ahoraUtc);
    Task CancelarAsync(IDesafioContactoRecuperacion desafio,DateTime ahoraUtc,CancellationToken ct);
}

internal sealed class ColaCorreoVerificacionContacto(AppDbContext db,ContactoRecuperacionClaves claves,
    IConfiguration cfg,TimeProvider reloj):IColaVerificacionContacto
{
    private CanalCorreoEnsayoQa? Ensayo=>CanalCorreoEnsayoQa.Configurado(cfg)?new(cfg,reloj):null;
    public bool Habilitada(CanalContactoRecuperacion canal,int? empresaId)=>
        canal==CanalContactoRecuperacion.Correo&&cfg["RecuperacionCorreo:Proveedor"]=="MicrosoftGraph"&&cfg.GetValue<bool>("RecuperacionCorreo:VerificacionContactoHabilitada")&&
        cfg.GetValue<bool>("RecuperacionCorreo:CanalHabilitado")&&cfg.GetValue<bool>("RecuperacionCorreo:TrabajadorHabilitado")&&
        (!empresaId.HasValue||empresaId>0);

    public bool HabilitadaTitular(CanalContactoRecuperacion canal,int empresa,int titular)
    {
        if(titular<=0||empresa<0||!Habilitada(canal,empresa==0?null:empresa))return false;
        var ensayo=Ensayo;
        return ensayo is null|| (empresa==0?ensayo.PermiteUsuarioGlobalVerificacion(titular):
            ensayo.PermiteTitular(canal,empresa,null,empresa,titular));
    }

    private static (int Empresa,int Titular) Propietario(IDesafioContactoRecuperacion d)=>d switch
    {
        UsuarioDesafioContacto u=>(0,u.UsuarioId),
        CuentaClienteDesafioContacto c=>(c.EmpresaId,c.CuentaClienteId),
        _=>throw new ForbiddenAccessException("Propietario de verificación no autorizado.")
    };

    internal bool DestinoPermitido(string destino)=>Ensayo is null||string.Equals(destino,cfg["EnsayoCorreoQa:BuzonVerificacion"],StringComparison.OrdinalIgnoreCase);

    public void Preparar(IDesafioContactoRecuperacion desafio,string destino,string comprobante,DateTime ahoraUtc)
    {
        var (empresa,titular)=Propietario(desafio);
        if(db.Database.CurrentTransaction is null||!HabilitadaTitular(desafio.Canal,empresa,titular)||
            !DestinoPermitido(destino)||
            desafio.ClaveVersion is not >0)
            throw new BusinessRuleException("El canal de verificación aún no está disponible.");
        var version=desafio.ClaveVersion.Value;
        using var llaves=claves.Obtener(version);
        var ctx=ContactoRecuperacionCiclo.Contexto(empresa,titular,desafio.Canal,desafio.Id);
        var dato=ContactoRecuperacionCrypto.CifrarComprobanteEntrega(comprobante,ctx,version,llaves.Cifrado);
        db.Set<VerificacionContactoCorreoOutbox>().Add(VerificacionContactoCorreoOutbox.Crear(
            desafio,version,dato.Nonce,dato.TextoCifrado,dato.Tag,ahoraUtc));
    }

    public async Task CancelarAsync(IDesafioContactoRecuperacion desafio,DateTime ahoraUtc,CancellationToken ct)
    {
        if(desafio.Estado==EstadoDesafioContacto.Pendiente||desafio.Canal!=CanalContactoRecuperacion.Correo)return;
        if(db.Database.CurrentTransaction is null)throw new ForbiddenAccessException("Cancelación de verificación no autorizada.");
        var (empresa,titular)=Propietario(desafio);
        var fila=await db.Set<VerificacionContactoCorreoOutbox>().SingleOrDefaultAsync(x=>x.DesafioId==desafio.Id&&
            (empresa==0?x.UsuarioId==titular&&x.EmpresaId==null&&x.CuentaClienteId==null:
                x.UsuarioId==null&&x.EmpresaId==empresa&&x.CuentaClienteId==titular),ct);
        if(fila is not null&&fila.Estado is EstadoEntregaRecuperacion.Pendiente or EstadoEntregaRecuperacion.Adjudicada)
            EstadoRecuperacionPersistencia.CerrarEntrega(fila,EstadoEntregaRecuperacion.Cancelada,ahoraUtc);
    }

    public Task EntregarAsync(CanalContactoRecuperacion canal,int? empresaId,string destinoCanonico,Guid desafioId,string comprobante,CancellationToken ct)
        =>throw new InvalidOperationException("El backend HTTP no transmite el código de verificación.");
}
