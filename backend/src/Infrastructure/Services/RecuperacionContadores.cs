// AUTH-03: candidato local, pendiente de validación causal en QA.
// Requiere marker exclusivo en filtros y escritura que limite exactamente
// al dueño y propósito. Caller adquiere lock de dueño antes de CargarAsync.
using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Security;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

internal sealed class RecuperacionContadores(AppDbContext db,RecuperacionBloqueos bloqueos)
{
    internal sealed class EstadoBloqueado
    {
        private readonly AppDbContext _db;
        private readonly PropietarioRecuperacion _persona;
        private readonly PropositoIntento _proposito;
        private UsuarioEstadoIntentos? _personal;
        private CuentaClienteEstadoIntentos? _cliente;
        private bool _aplicado;
        public PoliticaIntentosEfectiva Politica {get;}
        public EstadoIntentos Estado {get;}
        internal EstadoBloqueado(AppDbContext db,PropietarioRecuperacion propietario,PropositoIntento proposito,
            PoliticaIntentosEfectiva politica,UsuarioEstadoIntentos? personal,CuentaClienteEstadoIntentos? cliente)
        {
            _db=db;_persona=propietario;_proposito=proposito;Politica=politica;_personal=personal;_cliente=cliente;
            Estado=personal?.Obtener()??cliente?.Obtener()??new(0,null,null,0,politica.RevisionGlobal);
        }
        public bool Bloqueado(DateTime utc)=>Estado.BloqueadoHastaUtc is DateTime hasta&&hasta>utc;
        // Registrar exclusivamente una transición, dentro del mismo SaveChanges/
        // commit que la emisión o consumo del desafío. No mutar estado de Login.
        public void RegistrarEmision(DateTime utc)
        {
            if(_proposito!=PropositoIntento.SolicitudRecuperacion||Bloqueado(utc))throw new InvalidOperationException("Emisión no autorizada.");
            Aplicar(RecuperacionLimites.ContarEmision(Politica.Valores,Estado,utc));
        }
        public void RegistrarComprobante(DateTime utc,bool pruebaYAutoridadValidas)
        {
            if(_proposito!=PropositoIntento.ComprobanteRecuperacion||Bloqueado(utc))throw new InvalidOperationException("Prueba no autorizada.");
            Aplicar(RecuperacionLimites.ContarComprobante(Politica.Valores,Estado,utc,pruebaYAutoridadValidas));
        }
        private void Aplicar(DecisionIntento decision)
        {
            if(_aplicado||_db.Database.IsRelational()&&_db.Database.CurrentTransaction is null)
                throw new InvalidOperationException("Transición de recuperación no autorizada o repetida.");
            _aplicado=true;if(!decision.Mutado)return;
            if(_persona.UsuarioId.HasValue)
            {
                if(_personal is null)
                {
                    _personal=new(_persona.UsuarioId.Value,_proposito,Politica.RevisionGlobal);_db.Add(_personal);
                }
                _personal.Aplicar(decision,Politica.RevisionGlobal,_personal.Revision);
            }
            else
            {
                if(_cliente is null)
                {
                    _cliente=new(_persona.EmpresaId!.Value,_persona.CuentaClienteId!.Value,_proposito,Politica.RevisionGlobal,Politica.RevisionEmpresa);_db.Add(_cliente);
                }
                _cliente.Aplicar(decision,Politica.RevisionGlobal,Politica.RevisionEmpresa,_cliente.Revision);
            }
        }
    }

    public async Task<EstadoBloqueado> CargarAsync(PropietarioRecuperacion p,PropositoIntento proposito,CancellationToken ct)
    {
        if(proposito is not (PropositoIntento.SolicitudRecuperacion or PropositoIntento.ComprobanteRecuperacion))
            throw new InvalidOperationException("Propósito no autorizado.");
        await bloqueos.BloquearPoliticaCompartidaAsync(proposito,ct);
        var global=(await db.Set<PoliticaIntentosGlobal>().AsNoTracking().SingleAsync(x=>x.Proposito==proposito,ct)).Obtener();
        if(p.UsuarioId is int u)
        {
            var personal=await db.Set<UsuarioEstadoIntentos>().SingleOrDefaultAsync(x=>x.UsuarioId==u&&x.Proposito==proposito,ct);
            return new(db,p,proposito,PoliticaIntentosEfectiva.Resolver(global,null),personal,null);
        }
        int empresa=p.EmpresaId??throw new InvalidOperationException("Empresa no acreditada.");
        int cuenta=p.CuentaClienteId??throw new InvalidOperationException("Cuenta no acreditada.");
        var local=(await db.Set<PoliticaIntentosEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&x.Proposito==proposito,ct))?.Obtener();
        var cliente=await db.Set<CuentaClienteEstadoIntentos>().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&x.CuentaClienteId==cuenta&&x.Proposito==proposito,ct);
        return new(db,p,proposito,PoliticaIntentosEfectiva.Resolver(global,local),null,cliente);
    }
}
