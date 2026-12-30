using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.ValueObjects;
using System.Text.Json;

namespace Solqaryn.Infrastructure.Repositories;

public partial class MovimientoFinancieroRepository
{
    public async Task<IReadOnlyList<LiquidacionDocumentoVistaDto>> ConsultarLiquidacionesDocumentoAsync(IReadOnlyCollection<int> pagos,bool cobro)
    {
        if(pagos.Count==0||_context.AuthorizedEmpresaId is not int empresa||_permisosTesoreria is null)return Array.Empty<LiquidacionDocumentoVistaDto>();
        var contexto=await _usuarioScope.ObtenerActualAsync(empresa);
        if(contexto is null||contexto.EmpresaId!=empresa||contexto.EsRevisionPlataforma||
            !await _permisosTesoreria.TienePermisoAsync(empresa,ModuloSistema.Finanzas,AccionPermiso.Ver))
            return Array.Empty<LiquidacionDocumentoVistaDto>();
        var ids=pagos.Where(x=>x>0).Distinct().ToArray();
        var filas=await (from r in _context.LiquidacionesMonetarias.AsNoTracking()
            join o in _context.MonedaEspecificaciones.AsNoTracking() on r.OrigenEspecificacionId equals o.Id
            join d in _context.MonedaEspecificaciones.AsNoTracking() on r.DestinoEspecificacionId equals d.Id
            join mo in _context.Monedas.AsNoTracking() on o.MonedaId equals mo.Id
            join md in _context.Monedas.AsNoTracking() on d.MonedaId equals md.Id
            where r.EmpresaId==empresa&&(cobro?r.FacturaPagoId.HasValue&&ids.Contains(r.FacturaPagoId!.Value):r.PagoProveedorAplicacionId.HasValue&&ids.Contains(r.PagoProveedorAplicacionId!.Value))
            select new {PagoId=cobro?r.FacturaPagoId!.Value:r.PagoProveedorAplicacionId!.Value,r.TasaId,r.TasaRevision,r.FuenteId,
                Origen=mo.Codigo,Destino=md.Codigo,r.ImporteBase,r.ImporteDestino,r.Tasa,r.FechaOperacionUtc}).ToListAsync();
        return filas.Select(x=>new LiquidacionDocumentoVistaDto(x.PagoId,x.TasaId,x.TasaRevision,x.FuenteId,x.Origen,x.Destino,
            DecimalIntercambioFx.Formatear(x.ImporteBase),DecimalIntercambioFx.Formatear(x.ImporteDestino),DecimalIntercambioFx.Formatear(x.Tasa),
            DateTime.SpecifyKind(x.FechaOperacionUtc,DateTimeKind.Utc))).ToList();
    }

    public async Task<DateTime> FechaOperacionDocumentoFxAsync(int actor)
    {
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Crear);
        if(_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("El documento y su liquidación requieren la misma transacción.");
        await ConfigFxAsync(empresa,true);
        return DateTime.SpecifyKind(await _context.Database.SqlQueryRaw<DateTime>("SELECT UTC_TIMESTAMP(6) AS Value").SingleAsync(),DateTimeKind.Utc);
    }

    private async Task<(ConfigEmpresa Config,CuentaBancaria Cuenta,UnidadFx Base,UnidadFx Nativa)> UnidadesDocumentoFxAsync(int empresa,int cuenta,bool bloquear)
    {
        var cfg=await ConfigFxAsync(empresa,bloquear);
        var c=await CuentaFxAsync(empresa,cuenta,bloquear);
        var (baseUnidad,nativa)=await UnidadesFxAsync(cfg.MonedaEspecificacionId!.Value,c.MonedaEspecificacionId!.Value,bloquear);
        if(c.MonedaBaseAltaEspecificacionId!=baseUnidad.Id||cfg.MonedaCatalogoId!=baseUnidad.MonedaId||cfg.Moneda!=baseUnidad.Codigo)
            throw new BusinessRuleException("El documento requiere una cuenta secundaria acreditada de la unidad contable actual.");
        ValidarCuentaUnidad(c,nativa);
        return (cfg,c,baseUnidad,nativa);
    }

    public async Task<VistaTransferenciaFxDto> CotizarDocumentoFxAsync(CotizarDocumentoFxDto dto,int actor)
    {
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Ver);
        var (_,_,u,v)=await UnidadesDocumentoFxAsync(empresa,dto.CuentaId,false);
        if(!DecimalIntercambioFx.TryParse(dto.ImporteBase,16,u.Decimales,out var monto))
            throw new BusinessRuleException("El importe del documento no es válido.");
        var (t,ahora)=await TasaFxAsync(u.Id,v.Id,null,false);
        try
        {
            var c=ConversionMonetariaSnapshot.Crear(VersionFx(t,u,v),u.Id,v.Id,monto,u.Decimales,v.Decimales,ahora);
            var importe=DecimalIntercambioFx.Formatear(c.ImporteOrigen);
            return new(t.Id,t.Revision,u.Id,u.Codigo,v.Id,v.Codigo,importe,DecimalIntercambioFx.Formatear(c.ImporteDestino),importe,
                DecimalIntercambioFx.Formatear(c.Tasa),c.FuenteId,DateTime.SpecifyKind(t.HastaUtc,DateTimeKind.Utc));
        }
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        catch(OverflowException){throw new BusinessRuleException("El importe supera la precisión admitida.");}
    }

    public async Task VincularCobroBancoFxAsync(FacturaPago pago,int cuenta,string moneda,int actor,ConfirmacionFxTesoreriaDto confirmacion)
    {
        ArgumentNullException.ThrowIfNull(pago);
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Crear);
        if(_context.Database.CurrentTransaction is null||pago.Id<=0||pago.CreadoPorUsuarioId!=actor||pago.Anulado||
            pago.Monto<=0m||pago.MontoRecibido!=pago.Monto||pago.Cambio!=0)
            throw new BusinessRuleException("El cobro debe ser persistido, sin cambio y de la empresa autorizada.");
        var ids=await _context.Database.SqlQuery<int>($"""
            SELECT fp.Id AS Value FROM FacturaPagos fp JOIN Facturas f ON f.Id=fp.FacturaId
             WHERE fp.Id={pago.Id} AND fp.EmpresaId={empresa} AND f.EmpresaId={empresa}
               AND fp.FacturaId={pago.FacturaId} AND fp.CreadoPorUsuarioId={actor} AND fp.Anulado=0
               AND fp.Monto={pago.Monto} AND fp.MontoRecibido=fp.Monto AND fp.Cambio=0
               AND BINARY f.Moneda=BINARY {moneda} LIMIT 1 FOR UPDATE
            """).ToListAsync();
        if(ids.Count!=1)throw new ForbiddenAccessException("Cobro no acreditado en la empresa.");
        var (raiz,c)=await PrepararDocumentoFxAsync(empresa,cuenta,moneda,actor,pago.Monto,pago.FechaPago,confirmacion,
            FinalidadLiquidacionFx.CobroFactura,pago.Id);
        if(pago.BancoId!=c.BancoId)throw new BusinessRuleException("El banco del cobro no coincide con la cuenta.");
        var movimiento=new MovimientoFinanciero {
            Fecha=raiz.FechaOperacionUtc,Tipo=TipoMovimientoFinanciero.Ingreso,Categoria=CategoriaMovimientoFinanciero.Venta,
            Concepto="Aplicación bancaria multimoneda de cobro",Descripcion=pago.Referencia,Monto=pago.Monto,
            Estado=EstadoMovimientoFinanciero.Pagado,EsAutomatico=true,ModuloOrigen="Bancos",ReferenciaId=cuenta,
            CobroFacturaPagoId=pago.Id,FacturaId=pago.FacturaId,MetodoPagoId=pago.MetodoPagoId,CreadoPorUsuarioId=actor};
        await PersistirDocumentoFxAsync(raiz,movimiento,cuenta);
    }

    public async Task VincularPagoProveedorBancoFxAsync(AplicacionCuentaPorPagar pago,int cuenta,string moneda,int actor,ConfirmacionFxTesoreriaDto confirmacion)
    {
        ArgumentNullException.ThrowIfNull(pago);
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Crear);
        if(_context.Database.CurrentTransaction is null||pago.Id<=0||pago.CreadoPorUsuarioId!=actor||
            pago.Tipo!=TipoAplicacionCuentaPorPagar.Pago||pago.Revertida||pago.Monto<=0m)
            throw new BusinessRuleException("La aplicación debe ser un pago vigente y persistido.");
        var ids=await _context.Database.SqlQuery<int>($"""
            SELECT ap.Id AS Value FROM AplicacionesCuentaPorPagar ap
            JOIN CuentasPorPagar cp ON cp.Id=ap.CuentaPorPagarId JOIN FacturasProveedor f ON f.Id=cp.FacturaProveedorId AND f.ProveedorId=cp.ProveedorId
            JOIN OrdenesCompra o ON o.Id=f.OrdenCompraId AND o.ProveedorId=f.ProveedorId
            WHERE ap.Id={pago.Id} AND o.EmpresaId={empresa} AND ap.CreadoPorUsuarioId={actor}
              AND ap.Monto={pago.Monto} AND ap.Tipo=1 AND ap.Revertida=0 AND BINARY cp.Moneda=BINARY {moneda} LIMIT 1 FOR UPDATE
            """).ToListAsync();
        if(ids.Count!=1)throw new ForbiddenAccessException("Pago no acreditado en la empresa.");
        var (raiz,_)=await PrepararDocumentoFxAsync(empresa,cuenta,moneda,actor,pago.Monto,pago.FechaAplicacionUtc,confirmacion,
            FinalidadLiquidacionFx.PagoObligacion,pago.Id);
        var movimiento=new MovimientoFinanciero {
            Fecha=raiz.FechaOperacionUtc,Tipo=TipoMovimientoFinanciero.Egreso,Categoria=CategoriaMovimientoFinanciero.Compra,
            Concepto="Pago bancario multimoneda de proveedor",Descripcion=pago.ReferenciaExterna,Monto=pago.Monto,
            Estado=EstadoMovimientoFinanciero.Pagado,EsAutomatico=true,ModuloOrigen="Bancos",ReferenciaId=cuenta,
            PagoProveedorAplicacionId=pago.Id,CreadoPorUsuarioId=actor};
        await PersistirDocumentoFxAsync(raiz,movimiento,cuenta);
    }

    private async Task<(LiquidacionMonetariaRegistro Raiz,CuentaBancaria Cuenta)> PrepararDocumentoFxAsync(int empresa,int cuenta,string moneda,
        int actor,decimal monto,DateTime fecha,ConfirmacionFxTesoreriaDto confirmacion,FinalidadLiquidacionFx finalidad,int pagoId)
    {
        var (_,c,u,v)=await UnidadesDocumentoFxAsync(empresa,cuenta,true);
        if(!string.Equals(moneda,u.Codigo,StringComparison.Ordinal))
            throw new BusinessRuleException("La moneda histórica del documento no coincide con la moneda base acreditada.");
        var (t,ahora)=await TasaFxAsync(u.Id,v.Id,confirmacion,true);
        fecha=DateTime.SpecifyKind(fecha,DateTimeKind.Utc);
        if(fecha>ahora||fecha<t.PublicadaUtc||fecha.Ticks%10!=0||
            !DecimalIntercambioFx.TryParse(confirmacion.ImporteDestinoEsperado,16,v.Decimales,out var esperado))
            throw new BusinessRuleException("La fecha o el importe confirmado no corresponde a la liquidación.");
        LiquidacionMonetariaOperacion op;
        try
        {
            op=LiquidacionMonetariaOperacion.Confirmar(finalidad,u.Id,VersionFx(t,u,v),u.Id,v.Id,monto,u.Decimales,v.Decimales,
                confirmacion.TasaId,esperado,fecha);
        }
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        catch(OverflowException){throw new BusinessRuleException("El importe supera la precisión admitida.");}
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,fecha);
        await VerificarPeriodoContableFxAsync(empresa,fecha);
        var cobro=finalidad==FinalidadLiquidacionFx.CobroFactura;
        if(!cobro&&await SaldoNativoFxAsync(empresa,c,false)<esperado)
            throw new BusinessRuleException("Saldo nativo insuficiente para el pago.");
        var clave=HashLiquidacion($"DOCUMENTO-FX-{(int)finalidad}-{pagoId}");
        var huella=HashLiquidacion(JsonSerializer.Serialize(new{Finalidad=(int)finalidad,pagoId,cuenta,t.Id,t.Revision,
            Monto=DecimalIntercambioFx.Formatear(monto),Destino=DecimalIntercambioFx.Formatear(esperado)}));
        return (LiquidacionMonetariaRegistro.Crear(empresa,actor,op,t.Revision,cobro?null:cuenta,cobro?cuenta:null,
            cobro?pagoId:null,cobro?null:pagoId,clave,huella),c);
    }

    private async Task PersistirDocumentoFxAsync(LiquidacionMonetariaRegistro raiz,MovimientoFinanciero movimiento,int cuenta)
    {
        _context.AutorizarLiquidacionMonetaria(raiz);
        try
        {
            _context.LiquidacionesMonetarias.Add(raiz);
            await _context.SaveChangesAsync();
            movimiento.VincularLiquidacionMonetaria(raiz,cuenta);
            await AddAsync(movimiento);
            await SaveChangesAsync();
        }
        finally{_context.FinalizarAutoridadLiquidacion(raiz);}
    }

    public async Task VerificarReplayDocumentoFxAsync(int documentoPago,bool cobro,int actor,ConfirmacionFxTesoreriaDto? confirmacion)
    {
        var empresa=_context.AuthorizedEmpresaId??throw new ForbiddenAccessException("Empresa no autorizada.");
        var raiz=await _context.LiquidacionesMonetarias.AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa&&
            (cobro?x.FacturaPagoId==documentoPago:x.PagoProveedorAplicacionId==documentoPago));
        if(raiz is null&&confirmacion is null)return;
        await AutoridadFxAsync(actor,AccionPermiso.Crear);
        if(raiz is null||confirmacion is null||raiz.ActorId!=actor||raiz.TasaId!=confirmacion.TasaId||raiz.TasaRevision!=confirmacion.Revision||
            !DecimalIntercambioFx.TryParse(confirmacion.ImporteDestinoEsperado,16,raiz.DecimalesDestino,out var esperado)||esperado!=raiz.ImporteDestino)
            throw new ConflictException("La clave pertenece a una liquidación documental diferente.");
        var movimientos=await _context.MovimientosFinancieros.AsNoTracking().Where(m=>m.LiquidacionMonetariaId==raiz.Id).ToListAsync();
        if(movimientos.Count!=1||movimientos[0].Monto!=raiz.ImporteBase||movimientos[0].MontoCuenta!=raiz.ImporteDestino||
            movimientos[0].ReferenciaId!=(cobro?raiz.CuentaDestinoId:raiz.CuentaOrigenId))
            throw new BusinessRuleException("La liquidación documental recuperada no concilia.");
    }

    private async Task VerificarReversionDocumentoFxAsync(MovimientoFinanciero movimiento,int cuenta,int empresa,int actor,bool cobro)
    {
        if(movimiento.LiquidacionMonetariaId is not int id)return;
        if(await AutoridadFxAsync(actor,AccionPermiso.Anular)!=empresa)throw new ForbiddenAccessException("La reversión no pertenece a la empresa.");
        var raiz=(await _context.LiquidacionesMonetarias.FromSqlInterpolated($"SELECT * FROM LiquidacionesMonetarias WHERE Id={id} AND EmpresaId={empresa} FOR SHARE")
            .IgnoreQueryFilters().AsNoTracking().ToListAsync()).SingleOrDefault()??throw new BusinessRuleException("La liquidación original no está disponible.");
        if(raiz.Finalidad!=(cobro?FinalidadLiquidacionFx.CobroFactura:FinalidadLiquidacionFx.PagoObligacion)||movimiento.MontoCuenta!=raiz.ImporteCuenta(cuenta))
            throw new BusinessRuleException("La liquidación original no corresponde al documento.");
        raiz.ValidarMovimiento(movimiento,cuenta);
        var c=await CuentaFxAsync(empresa,cuenta,true);
        await VerificarPeriodoContableFxAsync(empresa,raiz.FechaOperacionUtc);
        if(cobro&&await SaldoNativoFxAsync(empresa,c,false)<raiz.ImporteDestino)
            throw new BusinessRuleException("El saldo nativo no admite la anulación del cobro.");
    }
}
