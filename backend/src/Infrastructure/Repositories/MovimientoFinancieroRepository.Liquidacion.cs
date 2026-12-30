using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Bancos;
using Solqaryn.Application.DTOs.Bancos;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Entities.Bancos;
using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Enums.Bancos;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Repositories;

public partial class MovimientoFinancieroRepository
{
    private static string HashLiquidacion(string texto)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(texto))).ToLowerInvariant();
    private async Task<int> AutoridadFxAsync(int actor,AccionPermiso accion)
    {
        if(_context.AuthorizedEmpresaId is not int empresa||actor<=0||_permisosTesoreria is null)
            throw new ForbiddenAccessException("La liquidación requiere un operador empresarial autorizado.");
        var alcance=await _usuarioScope.ObtenerActualAsync(empresa);
        if(alcance is null||alcance.EmpresaId!=empresa||alcance.UsuarioId!=actor||alcance.EsRevisionPlataforma)
            throw new ForbiddenAccessException("Operador sin membresía privada para liquidar.");
        await _permisosTesoreria.VerificarPermisoAsync(empresa,ModuloSistema.Finanzas,accion);
        return empresa;
    }

    private async Task<ConfigEmpresa> ConfigFxAsync(int empresa,bool bloquear)
    {
        var fila=bloquear
            ? (await _context.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={empresa} FOR UPDATE").AsNoTracking().ToListAsync()).SingleOrDefault()
            : await _context.Set<ConfigEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa);
        if(fila is null||fila.MonedaEspecificacionId is not >0||fila.MonedaCatalogoId is not >0)
            throw new BusinessRuleException("La liquidación requiere una moneda base normalizada.");
        return fila;
    }

    private async Task<CuentaBancaria> CuentaFxAsync(int empresa,int cuenta,bool bloquear)
    {
        if(cuenta<=0)throw new BusinessRuleException("Cuenta de tesorería inválida.");
        var fila=bloquear
            ? (await _context.CuentasBancarias.FromSqlInterpolated($"SELECT * FROM CuentasBancarias WHERE EmpresaId={empresa} AND Id={cuenta} FOR UPDATE").IgnoreQueryFilters().AsNoTracking().ToListAsync()).SingleOrDefault()
            : await _context.CuentasBancarias.AsNoTracking().SingleOrDefaultAsync(c=>c.Id==cuenta&&EF.Property<int?>(c,"EmpresaId")==empresa);
        if(fila is null||fila.Estado!=EstadoCuentaBancaria.Activa||fila.MonedaEspecificacionId is not >0||fila.MonedaCatalogoId is not >0)
            throw new BusinessRuleException("La cuenta activa y normalizada no está disponible en la empresa autorizada.");
        return fila;
    }

    // Lectura actual compartida: los catálogos sólo requieren SELECT y la raíz es inmutable.
    // El candado exclusivo de ConfigEmpresa/cuenta preserva atomicidad e idempotencia.
    private sealed record UnidadFx(int Id,int MonedaId,int Decimales,string Codigo);
    private async Task<UnidadFx> UnidadFxAsync(int especificacion,bool bloquear)
    {
        var e=bloquear
            ? (await _context.MonedaEspecificaciones.FromSqlInterpolated($"SELECT * FROM MonedaEspecificaciones WHERE Id={especificacion} FOR SHARE").AsNoTracking().ToListAsync()).SingleOrDefault()
            : await _context.MonedaEspecificaciones.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==especificacion);
        if(e is null||!e.Activa||e.Decimales is <0 or >2)throw new ConflictException("La especificación dejó de estar vigente.");
        var m=bloquear
            ? (await _context.Monedas.FromSqlInterpolated($"SELECT * FROM Monedas WHERE Id={e.MonedaId} FOR SHARE").AsNoTracking().ToListAsync()).SingleOrDefault()
            : await _context.Monedas.AsNoTracking().SingleOrDefaultAsync(x=>x.Id==e.MonedaId);
        if(m is null||!m.Activa)throw new ConflictException("La unidad monetaria dejó de estar vigente.");
        return new(e.Id,e.MonedaId,e.Decimales,m.Codigo);
    }

    private async Task<(UnidadFx Origen,UnidadFx Destino)> UnidadesFxAsync(int origen,int destino,bool bloquear)
    {
        if(origen==destino)throw new BusinessRuleException("La cotización requiere unidades diferentes.");
        // Bloqueo determinista, compartido con publicación y catálogo.
        var primero=await UnidadFxAsync(Math.Min(origen,destino),bloquear);
        var segundo=await UnidadFxAsync(Math.Max(origen,destino),bloquear);
        var a=primero.Id==origen?primero:segundo;
        var b=primero.Id==origen?segundo:primero;
        if(a.MonedaId==b.MonedaId)throw new BusinessRuleException("No se convierte entre versiones de la misma moneda.");
        return (a,b);
    }

    private static void ValidarCuentaUnidad(CuentaBancaria cuenta,UnidadFx unidad)
    {
        if(cuenta.MonedaEspecificacionId!=unidad.Id||cuenta.MonedaCatalogoId!=unidad.MonedaId||cuenta.Moneda!=unidad.Codigo)
            throw new ConflictException("La moneda acreditada no coincide con la cuenta bancaria.");
    }

    private async Task<(TipoCambioReferencia Tasa,DateTime Ahora)> TasaFxAsync(int origen,int destino,
        ConfirmacionFxTesoreriaDto? confirmacion,bool bloquear)
    {
        var par=bloquear
            ? (await _context.ParesTipoCambio.FromSqlInterpolated($"SELECT * FROM ParesTipoCambio WHERE OrigenEspecificacionId={origen} AND DestinoEspecificacionId={destino} FOR SHARE").AsNoTracking().ToListAsync()).SingleOrDefault()
            : await _context.ParesTipoCambio.AsNoTracking().SingleOrDefaultAsync(x=>x.OrigenEspecificacionId==origen&&x.DestinoEspecificacionId==destino);
        if(par is null)throw new ConflictException("No existe una tasa dirigida autorizada.");
        var ahora=DateTime.SpecifyKind(await _context.Database.SqlQueryRaw<DateTime>("SELECT UTC_TIMESTAMP(6) AS Value").SingleAsync(),DateTimeKind.Utc);
        TipoCambioReferencia? tasa;
        if(bloquear)
        {
            if(confirmacion is null||confirmacion.TasaId<=0||confirmacion.Revision<=0)throw new BusinessRuleException("Confirme una cotización exacta.");
            tasa=(await _context.TiposCambioReferencia.FromSqlInterpolated($"SELECT * FROM TiposCambioReferencia WHERE Id={confirmacion.TasaId} AND ParTipoCambioId={par.Id} FOR SHARE").AsNoTracking().ToListAsync()).SingleOrDefault();
            if(tasa?.Revision!=confirmacion.Revision)throw new ConflictException("La versión de tasa cambió. Cotice nuevamente.");
            ahora=DateTime.SpecifyKind(await _context.Database.SqlQueryRaw<DateTime>("SELECT UTC_TIMESTAMP(6) AS Value").SingleAsync(),DateTimeKind.Utc);
        }
        else
        {
            var filas=await _context.TiposCambioReferencia.AsNoTracking().Where(t=>t.ParTipoCambioId==par.Id&&
                t.PublicadaUtc.HasValue&&t.PublicadaUtc<=ahora&&!t.RetiradaUtc.HasValue&&t.DesdeUtc<=ahora&&ahora<t.HastaUtc).Take(2).ToListAsync();
            tasa=filas.Count==1?filas[0]:null;
        }
        if(tasa is null||!tasa.DisponibleParaNuevaOperacion(ahora))throw new ConflictException("No existe una tasa dirigida única y vigente.");
        return (tasa,ahora);
    }

    private static CotizacionFxVersion VersionFx(TipoCambioReferencia t,UnidadFx origen,UnidadFx destino)=>
        new(t.Id,origen.Id,destino.Id,t.FuenteId,t.DestinoPorOrigen,
            DateTime.SpecifyKind(t.DesdeUtc,DateTimeKind.Utc),DateTime.SpecifyKind(t.HastaUtc,DateTimeKind.Utc));

    public async Task<VistaTransferenciaFxDto> CotizarTransferenciaFxAsync(CotizarTransferenciaFxDto dto,int actor)
    {
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Ver);
        if(dto.CuentaOrigenId==dto.CuentaDestinoId)throw new BusinessRuleException("Seleccione cuentas distintas.");
        var cfg=await ConfigFxAsync(empresa,false);
        var a=await CuentaFxAsync(empresa,dto.CuentaOrigenId,false);
        var b=await CuentaFxAsync(empresa,dto.CuentaDestinoId,false);
        var (u,v)=await UnidadesFxAsync(a.MonedaEspecificacionId!.Value,b.MonedaEspecificacionId!.Value,false);
        ValidarCuentaUnidad(a,u);ValidarCuentaUnidad(b,v);
        var baseId=cfg.MonedaEspecificacionId!.Value;
        if(baseId!=u.Id&&baseId!=v.Id)throw new BusinessRuleException("La transferencia debe incluir la unidad contable base.");
        if(!DecimalIntercambioFx.TryParse(dto.ImporteOrigen,16,u.Decimales,out var monto))
            throw new BusinessRuleException("El importe nativo de origen no es válido.");
        var (t,ahora)=await TasaFxAsync(u.Id,v.Id,null,false);
        try
        {
            var c=ConversionMonetariaSnapshot.Crear(VersionFx(t,u,v),u.Id,v.Id,monto,u.Decimales,v.Decimales,ahora);
            return new(t.Id,t.Revision,u.Id,u.Codigo,v.Id,v.Codigo,DecimalIntercambioFx.Formatear(c.ImporteOrigen),
                DecimalIntercambioFx.Formatear(c.ImporteDestino),DecimalIntercambioFx.Formatear(u.Id==baseId?c.ImporteOrigen:c.ImporteDestino),
                DecimalIntercambioFx.Formatear(c.Tasa),c.FuenteId,DateTime.SpecifyKind(t.HastaUtc,DateTimeKind.Utc));
        }
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        catch(OverflowException){throw new BusinessRuleException("El importe supera la precisión admitida.");}
    }

    private async Task VerificarPeriodoContableFxAsync(int empresa,DateTime fecha)
    {
        var cerrados=await _context.Database.SqlQuery<int>($"""
            SELECT Id AS Value FROM PeriodosContables WHERE EmpresaId={empresa} AND Estado=2 AND FechaInicio<={fecha} AND FechaFin>={fecha} LIMIT 1 FOR UPDATE
            """).ToListAsync();
        if(cerrados.Count>0)throw new BusinessRuleException("El periodo contable está cerrado.");
    }

    private sealed class FilaSaldoBancario
    {
        public string Tipo {get;set;}="";
        public decimal Monto {get;set;}
        public decimal? MontoCuenta {get;set;}
        public int? LiquidacionMonetariaId {get;set;}
    }

    private async Task<decimal> SaldoNativoFxAsync(int empresa,CuentaBancaria cuenta,bool esBase)
    {
        if(_context.Database.CurrentTransaction is null||_context.AuthorizedEmpresaId!=empresa)
            throw new ForbiddenAccessException("El saldo exige una transacción de su empresa.");
        // La cuenta ya se bloqueó. Lectura actual exclusivamente de columnas
        // monetarias, no la instantánea de una consulta previa a ese candado.
        var filas=await _context.Database.SqlQuery<FilaSaldoBancario>($"""
            SELECT Tipo,Monto,MontoCuenta,LiquidacionMonetariaId FROM MovimientosFinancieros
            WHERE EmpresaId={empresa} AND ModuloOrigen='Bancos' AND ReferenciaId={cuenta.Id} AND Estado='Pagado'
            FOR UPDATE
            """).ToListAsync();
        if(!esBase&&filas.Any(m=>!m.MontoCuenta.HasValue||!m.LiquidacionMonetariaId.HasValue))
            throw new BusinessRuleException("La cuenta secundaria contiene movimientos sin unidad acreditada.");
        var ingresos=filas.Where(m=>m.Tipo==nameof(TipoMovimientoFinanciero.Ingreso)).Sum(m=>m.MontoCuenta??m.Monto);
        var egresos=filas.Where(m=>m.Tipo==nameof(TipoMovimientoFinanciero.Egreso)).Sum(m=>m.MontoCuenta??m.Monto);
        return cuenta.SaldoInicial+ingresos-egresos;
    }

    public async Task<(int Id,bool Creado)> RegistrarTransferenciaFxAsync(TransferenciaBancariaDto dto,int actor)
    {
        var empresa=await AutoridadFxAsync(actor,AccionPermiso.Crear);
        if(_context.Database.CurrentTransaction is null)throw new InvalidOperationException("La transferencia requiere transacción.");
        var confirmacion=dto.Conversion??throw new BusinessRuleException("Confirme una cotización vigente.");
        var referencia=dto.Referencia?.Trim()??"";
        if(referencia.Length>120||dto.CuentaId<=0||dto.CuentaDestinoId<=0||dto.CuentaId==dto.CuentaDestinoId||
           dto.Monto<=0m||dto.Monto>ConversionMonetariaSnapshot.ImporteMaximo||confirmacion.TasaId<=0||confirmacion.Revision<=0||
           !DecimalIntercambioFx.TryParse(confirmacion.ImporteDestinoEsperado,16,2,out var esperado))
            throw new BusinessRuleException("Solicitud de transferencia multimoneda inválida.");
        var clave=BancosIdempotencyKey.Create(dto.IdempotencyKey).Value;
        var hash=HashLiquidacion(clave);
        var huella=HashLiquidacion(JsonSerializer.Serialize(new{Version=1,Tipo="Transferencia",dto.CuentaId,dto.CuentaDestinoId,
            Monto=DecimalIntercambioFx.Formatear(dto.Monto),referencia,confirmacion.TasaId,confirmacion.Revision,
            Destino=DecimalIntercambioFx.Formatear(esperado)}));
        // Serializa la identidad tenant/actor, y la captura de unidad.
        var cfg=await ConfigFxAsync(empresa,true);
        var previas=await _context.LiquidacionesMonetarias.FromSqlInterpolated($"SELECT * FROM LiquidacionesMonetarias WHERE EmpresaId={empresa} AND ActorId={actor} AND ClaveIdempotenciaHash={hash} FOR SHARE").IgnoreQueryFilters().AsNoTracking().ToListAsync();
        if(previas.Count>1)throw new ConflictException("Identidad de liquidación inconsistente.");
        if(previas.SingleOrDefault() is { } previa)
        {
            if(previa.HuellaSolicitud!=huella||previa.Finalidad!=FinalidadLiquidacionFx.TransferenciaBancaria)
                throw new ConflictException("La clave corresponde a otra operación monetaria.");
            var patas=await _context.MovimientosFinancieros.Where(m=>m.LiquidacionMonetariaId==previa.Id).AsNoTracking().ToListAsync();
            ValidarPatasTransferenciaFx(previa,patas);
            return (previa.Id,false);
        }
        if((await GetByBancosIdempotencyKeyAsync(clave,actor)).Count>0)
            throw new ConflictException("La clave ya fue utilizada por otra operación bancaria.");
        var primero=await CuentaFxAsync(empresa,Math.Min(dto.CuentaId,dto.CuentaDestinoId),true);
        var segundo=await CuentaFxAsync(empresa,Math.Max(dto.CuentaId,dto.CuentaDestinoId),true);
        var origen=primero.Id==dto.CuentaId?primero:segundo;
        var destino=primero.Id==dto.CuentaId?segundo:primero;
        var baseId=cfg.MonedaEspecificacionId!.Value;
        var (u,v)=await UnidadesFxAsync(origen.MonedaEspecificacionId!.Value,destino.MonedaEspecificacionId!.Value,true);
        ValidarCuentaUnidad(origen,u);ValidarCuentaUnidad(destino,v);
        if(baseId!=u.Id&&baseId!=v.Id)throw new BusinessRuleException("La transferencia debe incluir la unidad contable base.");
        var (t,ahora)=await TasaFxAsync(u.Id,v.Id,confirmacion,true);
        LiquidacionMonetariaOperacion op;
        try
        {
            op=LiquidacionMonetariaOperacion.Confirmar(FinalidadLiquidacionFx.TransferenciaBancaria,baseId,VersionFx(t,u,v),
                u.Id,v.Id,dto.Monto,u.Decimales,v.Decimales,confirmacion.TasaId,esperado,ahora);
        }
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        catch(OverflowException){throw new BusinessRuleException("El importe supera la precisión admitida.");}
        await VerificarPeriodoPuenteBancoAsync(empresa,primero.Id,ahora);
        await VerificarPeriodoPuenteBancoAsync(empresa,segundo.Id,ahora);
        await VerificarPeriodoContableFxAsync(empresa,ahora);
        if(await SaldoNativoFxAsync(empresa,origen,u.Id==baseId)<op.Conversion.ImporteOrigen)
            throw new BusinessRuleException("Saldo nativo insuficiente en la cuenta de origen.");
        var raiz=LiquidacionMonetariaRegistro.Crear(empresa,actor,op,t.Revision,origen.Id,destino.Id,null,null,hash,huella);
        _context.AutorizarLiquidacionMonetaria(raiz);
        try
        {
            _context.LiquidacionesMonetarias.Add(raiz);await _context.SaveChangesAsync();
            MovimientoFinanciero Pata(CuentaBancaria cuenta,bool entrada)=>new(){
                Fecha=ahora,Tipo=entrada?TipoMovimientoFinanciero.Ingreso:TipoMovimientoFinanciero.Egreso,
                Categoria=CategoriaMovimientoFinanciero.Otro,Concepto=entrada?$"Transferencia de cuenta {origen.NumeroCuenta} - {referencia}":$"Transferencia a cuenta {destino.NumeroCuenta} - {referencia}",
                Monto=raiz.ImporteBase,Estado=EstadoMovimientoFinanciero.Pagado,ModuloOrigen="Bancos",ReferenciaId=cuenta.Id,
                CreadoPorUsuarioId=actor,Descripcion=$"IdempotencyKey: FX-{hash}-{(entrada?"Ingreso":"Egreso")}"};
            var a=Pata(origen,false);a.VincularLiquidacionMonetaria(raiz,origen.Id);
            var b=Pata(destino,true);b.VincularLiquidacionMonetaria(raiz,destino.Id);
            await AddAsync(a);await AddAsync(b);await SaveChangesAsync();
            return (raiz.Id,true);
        }
        finally{_context.FinalizarAutoridadLiquidacion(raiz);}
    }

    private static void ValidarPatasTransferenciaFx(LiquidacionMonetariaRegistro raiz,IReadOnlyList<MovimientoFinanciero> patas)
    {
        if(raiz.Finalidad!=FinalidadLiquidacionFx.TransferenciaBancaria||patas.Count!=2||
           patas.Any(m=>m.LiquidacionMonetariaId!=raiz.Id||m.ReferenciaId is not >0||m.Monto!=raiz.ImporteBase||
                m.CreadoPorUsuarioId!=raiz.ActorId||m.Fecha!=raiz.FechaOperacionUtc||m.ModuloOrigen!="Bancos")||
           patas.Count(m=>m.Tipo==TipoMovimientoFinanciero.Egreso&&m.ReferenciaId==raiz.CuentaOrigenId&&m.MontoCuenta==raiz.ImporteOrigen)!=1||
           patas.Count(m=>m.Tipo==TipoMovimientoFinanciero.Ingreso&&m.ReferenciaId==raiz.CuentaDestinoId&&m.MontoCuenta==raiz.ImporteDestino)!=1||
           !(patas.All(m=>m.Estado==EstadoMovimientoFinanciero.Pagado)||patas.All(m=>m.Estado==EstadoMovimientoFinanciero.Anulado)))
            throw new BusinessRuleException("Las patas monetarias originales no concilian.");
    }

    private async Task ValidarIntegridadReversionFxAsync(IReadOnlyList<MovimientoFinanciero> patas,bool traspaso,int actor)
    {
        if(!traspaso||_context.AuthorizedEmpresaId is not int empresa||patas.First().LiquidacionMonetariaId is not int id)
            throw new BusinessRuleException("La liquidación se revierte sólo desde su operación original.");
        var raiz=(await _context.LiquidacionesMonetarias.FromSqlInterpolated($"SELECT * FROM LiquidacionesMonetarias WHERE Id={id} AND EmpresaId={empresa} AND ActorId={actor} FOR SHARE").IgnoreQueryFilters().AsNoTracking().ToListAsync()).SingleOrDefault()
            ??throw new BusinessRuleException("La liquidación original no está disponible.");
        ValidarPatasTransferenciaFx(raiz,patas);
        if(patas.All(m=>m.Estado==EstadoMovimientoFinanciero.Anulado))return;
        foreach(var cuenta in new[]{raiz.CuentaOrigenId!.Value,raiz.CuentaDestinoId!.Value}.OrderBy(x=>x))
            await CuentaFxAsync(empresa,cuenta,true);
        await VerificarPeriodoContableFxAsync(empresa,raiz.FechaOperacionUtc);
        // No recotizar. Antes de retirar un abono comprobar que la cuenta conserva esa unidad.
        var destino=await CuentaFxAsync(empresa,raiz.CuentaDestinoId.Value,true);
        if(await SaldoNativoFxAsync(empresa,destino,raiz.DestinoEspecificacionId==raiz.BaseEspecificacionId)<raiz.ImporteDestino)
            throw new BusinessRuleException("No es posible revertir el abono: saldo nativo insuficiente.");
    }
}
