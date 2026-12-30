using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Persistence;

public partial class AppDbContext
{
    // Sólo el servicio de tesorería puede acreditar el snapshot construido a
    // partir de las cuentas/documentos y tasa bloqueados en la misma transacción.
    // No se acepta una autorización global ni una identidad suministrada por DTO.
    private readonly HashSet<LiquidacionMonetariaRegistro> _liquidacionesAcreditadas = new(ReferenceEqualityComparer.Instance);

    internal void AutorizarLiquidacionMonetaria(LiquidacionMonetariaRegistro registro)
    {
        if(AuthorizedEmpresaId!=registro.EmpresaId||registro.Id!=0||
           !Database.IsRelational()||Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La liquidación requiere empresa y transacción privadas.");
        _liquidacionesAcreditadas.Add(registro);
    }

    internal void FinalizarAutoridadLiquidacion(LiquidacionMonetariaRegistro registro)
        => _liquidacionesAcreditadas.Remove(registro);

    private void ValidarEscriturasLiquidacion()
    {
        foreach(var e in ChangeTracker.Entries<LiquidacionMonetariaRegistro>())
        {
            if(e.State is EntityState.Modified or EntityState.Deleted)
                throw new BusinessRuleException("No se modifica ni elimina la liquidación histórica.");
            if(e.State==EntityState.Added&&(!_liquidacionesAcreditadas.Contains(e.Entity)||
               AuthorizedEmpresaId!=e.Entity.EmpresaId||Database.CurrentTransaction is null))
                throw new ForbiddenAccessException("Liquidación no acreditada en su empresa y transacción.");
        }
        foreach(var e in ChangeTracker.Entries<MovimientoFinanciero>().Where(x=>x.State is EntityState.Added or EntityState.Modified or EntityState.Deleted))
        {
            var m=e.Entity;
            if(e.State!=EntityState.Added)
            {
                var tenia=e.Property(x=>x.LiquidacionMonetariaId).OriginalValue.HasValue||
                    e.Property(x=>x.MontoCuenta).OriginalValue.HasValue;
                if(!tenia&&!m.LiquidacionMonetariaId.HasValue&&!m.MontoCuenta.HasValue)continue;
                if(e.State==EntityState.Deleted||!tenia||
                   new[]{"LiquidacionMonetariaId","MontoCuenta","Monto","Tipo","Categoria","ModuloOrigen","ReferenciaId","Fecha",
                     "CreadoPorUsuarioId","EsAutomatico","CobroFacturaPagoId","PagoProveedorAplicacionId","FacturaId","CompraId","VentaId",
                     "MetodoPago","MetodoPagoId","Descripcion","Concepto"}.Any(n=>!Equals(e.Property(n).OriginalValue,e.Property(n).CurrentValue))||
                   (e.Property(x=>x.Estado).OriginalValue!=m.Estado&&
                    (e.Property(x=>x.Estado).OriginalValue!=EstadoMovimientoFinanciero.Pagado||m.Estado!=EstadoMovimientoFinanciero.Anulado)))
                    throw new BusinessRuleException("Las patas de una liquidación histórica son inmutables, salvo su reversión autorizada.");
                continue;
            }
            if(!m.LiquidacionMonetariaId.HasValue&&!m.MontoCuenta.HasValue)continue;
            var raiz=_liquidacionesAcreditadas.SingleOrDefault(r=>r.Id>0&&r.Id==m.LiquidacionMonetariaId);
            if(raiz is null||raiz.EmpresaId!=AuthorizedEmpresaId||m.ReferenciaId is not int cuenta||
               Database.CurrentTransaction is null||Entry(raiz).State!=EntityState.Unchanged||
               m.MontoCuenta!=raiz.ImporteCuenta(cuenta))
                throw new ForbiddenAccessException("La pata bancaria no corresponde a la liquidación acreditada.");
            raiz.ValidarMovimiento(m,cuenta);
        }
    }
}
