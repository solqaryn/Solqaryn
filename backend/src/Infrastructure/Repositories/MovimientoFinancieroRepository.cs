using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using CatalogoMetodoPago = Solqaryn.Domain.Entities.Catalogos.MetodoPago;

namespace Solqaryn.Infrastructure.Repositories;

public partial class MovimientoFinancieroRepository : IMovimientoFinancieroRepository
{
    private readonly AppDbContext _context;
    private readonly IUsuarioScopeService _usuarioScope;
    private readonly IPermisoService? _permisosTesoreria;

    public MovimientoFinancieroRepository(AppDbContext context, IUsuarioScopeService usuarioScope, IPermisoService? permisosTesoreria = null)
    {
        _context = context;
        _usuarioScope = usuarioScope;
        _permisosTesoreria = permisosTesoreria;
    }

    private IQueryable<MovimientoFinanciero> ConMetodoPago() =>
        _context.MovimientosFinancieros.Include(m => m.MetodoPagoCatalogo);

    private static IQueryable<MovimientoFinanciero> AplicarAlcance(
        IQueryable<MovimientoFinanciero> query,
        UsuarioScopeActual? alcance)
    {
        if (alcance is null)
            return query.Where(_ => false);

        return alcance.EsAdministrador
            ? query
            : query.Where(m => m.CreadoPorUsuarioId == alcance.UsuarioId);
    }

    public async Task AddAsync(MovimientoFinanciero movimiento)
    {
        if (EsReversionAutomaticaDeCompra(movimiento))
        {
            var original = await ConMetodoPago()
                .Where(m =>
                    m.CompraId == movimiento.CompraId &&
                    m.EsAutomatico &&
                    m.Tipo == TipoMovimientoFinanciero.Egreso &&
                    m.Categoria == CategoriaMovimientoFinanciero.Compra)
                .OrderBy(m => m.Id)
                .FirstOrDefaultAsync()
                ?? throw new BusinessRuleException(
                    "No se encontró el movimiento financiero original de la compra; la anulación no puede conciliarse.");

            if (original.Estado == EstadoMovimientoFinanciero.Pendiente)
            {
                original.Estado = EstadoMovimientoFinanciero.Anulado;
                original.AnuladoPorUsuarioId = movimiento.CreadoPorUsuarioId;
                original.AnuladoPorNombreUsuario = movimiento.CreadoPorNombreUsuario;
                original.FechaAnulacion = DateTime.UtcNow;
                original.MotivoAnulacion = movimiento.Descripcion ?? movimiento.Concepto;
                _context.MovimientosFinancieros.Update(original);
                return;
            }

            if (original.Estado == EstadoMovimientoFinanciero.Pagado)
            {
                if (!original.MetodoPagoId.HasValue)
                    throw new BusinessRuleException(
                        "El movimiento financiero original de la compra no tiene un método de pago relacional y no puede revertirse de forma segura.");

                movimiento.Estado = EstadoMovimientoFinanciero.Pendiente;
                movimiento.MetodoPagoId = original.MetodoPagoId;
                movimiento.MetodoPagoCatalogo = original.MetodoPagoCatalogo;
                movimiento.MetodoPago = null;
                movimiento.ReferenciaId = original.Id;
                await _context.MovimientosFinancieros.AddAsync(movimiento);
                return;
            }

            throw new BusinessRuleException(
                "El movimiento financiero original de la compra ya está anulado y no admite otra reversión.");
        }

        await NormalizarMetodoPagoRelacionalAsync(movimiento);
        await _context.MovimientosFinancieros.AddAsync(movimiento);
    }

    public async Task<MovimientoFinanciero?> GetByIdAsync(int id)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .FirstOrDefaultAsync(m => m.Id == id);
    }

    public void Update(MovimientoFinanciero movimiento) =>
        _context.MovimientosFinancieros.Update(movimiento);

    public async Task<MovimientoFinanciero?> GetByCompraIdAsync(int compraId)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .Where(m =>
                m.CompraId == compraId &&
                m.EsAutomatico &&
                m.Tipo == TipoMovimientoFinanciero.Egreso &&
                m.Categoria == CategoriaMovimientoFinanciero.Compra)
            .OrderBy(m => m.Id)
            .FirstOrDefaultAsync();
    }

    public async Task<MovimientoFinanciero?> GetByVentaIdAsync(int ventaId)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        return await AplicarAlcance(ConMetodoPago(), alcance)
            .FirstOrDefaultAsync(m => m.VentaId == ventaId && m.EsAutomatico);
    }

    private async Task<MovimientoFinanciero?> BloquearMovimientoDeEmpresaAsync(int id)
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La conciliación y la anulación deben compartir una transacción.");
        var empresa = _context.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada.");
        var alcance = await _usuarioScope.ObtenerActualAsync();
        if (alcance is null) return null;

        return await _context.MovimientosFinancieros
            .FromSqlInterpolated($@"SELECT m.* FROM MovimientosFinancieros m
                WHERE m.Id = {id} AND m.EmpresaId = {empresa}
                AND ({alcance.EsAdministrador} = 1 OR m.CreadoPorUsuarioId = {alcance.UsuarioId}) FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
    }

    public async Task VerificarIngresoVentaSinConciliacionAsync(int ingresoId)
    {
        var movimiento = await BloquearMovimientoDeEmpresaAsync(ingresoId);
        if (movimiento is not { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,
            Categoria: CategoriaMovimientoFinanciero.Venta, Estado: EstadoMovimientoFinanciero.Pendiente })
            throw new BusinessRuleException("El ingreso original no está pendiente o no se puede conciliar con la venta.");
        var vinculos = await _context.Database.SqlQuery<int>(
            $@"SELECT m.Id AS `Value` FROM MatchesConciliacion m
                WHERE m.MovimientoFinancieroId = {ingresoId} LIMIT 1 FOR UPDATE").ToListAsync();
        if (vinculos.Count != 0)
            throw new BusinessRuleException("El ingreso de la venta está vinculado a conciliación bancaria; revierta esa dependencia antes de anular.");
    }

    public async Task VincularCobroBancoAsync(FacturaPago pago, int cuenta, string moneda, int actor)
    {
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Crear);
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("El cobro y su destino bancario deben guardarse juntos, en la empresa autorizada.");
        await ValidarOperacionBaseAsync(actor,cuenta,null,pago.Monto,false);
        var destino = await _context.CuentasBancarias
            .FromSqlInterpolated($@"SELECT c.* FROM CuentasBancarias c WHERE c.Id={cuenta} AND c.EmpresaId={empresa} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
        if (destino is null || destino.Estado != global::Solqaryn.Domain.Enums.Bancos.EstadoCuentaBancaria.Activa
            || pago.BancoId != destino.BancoId || !string.Equals(moneda,destino.Moneda,StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("La cuenta debe estar activa, pertenecer al banco elegido y usar la misma moneda que la factura.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,pago.FechaPago);
        await VerificarPeriodoContableFxAsync(empresa,pago.FechaPago);
        await AddAsync(new MovimientoFinanciero {
            Fecha=pago.FechaPago,Tipo=TipoMovimientoFinanciero.Ingreso,Categoria=CategoriaMovimientoFinanciero.Venta,
            Concepto="Aplicación bancaria de cobro",Descripcion=pago.Referencia,Monto=pago.Monto,
            Estado=EstadoMovimientoFinanciero.Pagado,EsAutomatico=true,ModuloOrigen="Bancos",ReferenciaId=cuenta,
            CobroFacturaPagoId=pago.Id,FacturaId=pago.FacturaId,MetodoPagoId=pago.MetodoPagoId,CreadoPorUsuarioId=actor
        });
        await SaveChangesAsync();
    }

    public async Task RevertirCobroBancoAsync(int pago, string motivo, int actor)
    {
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("La reversión del cobro y su cuenta requieren una sola transacción autorizada.");
        var mov = await _context.MovimientosFinancieros
            .FromSqlInterpolated($@"SELECT m.* FROM MovimientosFinancieros m
                WHERE m.EmpresaId={empresa} AND m.CobroFacturaPagoId={pago} FOR UPDATE")
            .IgnoreQueryFilters().FirstOrDefaultAsync();
        if (mov is null) return;
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);
        if (mov.ModuloOrigen != "Bancos" || mov.Tipo != TipoMovimientoFinanciero.Ingreso ||
            mov.Estado != EstadoMovimientoFinanciero.Pagado || mov.ReferenciaId is not int cuenta)
            throw new BusinessRuleException("El movimiento asociado al cobro no concilia.");
        var matches = await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
            JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
            JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
            WHERE mc.MovimientoFinancieroId={mov.Id} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
            LIMIT 1 FOR UPDATE").ToListAsync();
        if (matches.Count != 0) throw new BusinessRuleException("El cobro sigue conciliado en su cuenta bancaria.");
        await VerificarReversionDocumentoFxAsync(mov,cuenta,empresa,actor,true);
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,mov.Fecha);
        mov.Estado=EstadoMovimientoFinanciero.Anulado; mov.FechaAnulacion=DateTime.UtcNow;
        mov.MotivoAnulacion=motivo; mov.AnuladoPorUsuarioId=actor;
    }

    public async Task VincularPagoProveedorBancoAsync(AplicacionCuentaPorPagar pago, int cuenta, string moneda, int actor)
    {
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Crear);
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("La aplicación y el egreso requieren una transacción en la empresa autorizada.");
        if (pago.Tipo != TipoAplicacionCuentaPorPagar.Pago || pago.Id <= 0 || decimal.Round(pago.Monto,2) != pago.Monto)
            throw new BusinessRuleException("Solo un pago persistido de hasta dos decimales puede mover fondos bancarios.");
        await ValidarOperacionBaseAsync(actor,cuenta,null,pago.Monto,true);
        var origen=await _context.CuentasBancarias
            .FromSqlInterpolated($@"SELECT c.* FROM CuentasBancarias c WHERE c.Id={cuenta} AND c.EmpresaId={empresa} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
        if (origen is null || origen.Estado != global::Solqaryn.Domain.Enums.Bancos.EstadoCuentaBancaria.Activa
            || !string.Equals(origen.Moneda,moneda,StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("La cuenta de origen no es válida, activa o de la moneda de la obligación.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,pago.FechaAplicacionUtc);
        await VerificarPeriodoContableFxAsync(empresa,pago.FechaAplicacionUtc);
        await AddAsync(new MovimientoFinanciero {
            Fecha=pago.FechaAplicacionUtc,Tipo=TipoMovimientoFinanciero.Egreso,Categoria=CategoriaMovimientoFinanciero.Compra,
            Concepto="Pago bancario de proveedor",Descripcion=pago.ReferenciaExterna,Monto=pago.Monto,
            Estado=EstadoMovimientoFinanciero.Pagado,EsAutomatico=true,ModuloOrigen="Bancos",ReferenciaId=cuenta,
            PagoProveedorAplicacionId=pago.Id,CreadoPorUsuarioId=actor
        });
        await SaveChangesAsync();
    }

    public Task<int?> ObtenerCuentaPagoProveedorAsync(int aplicacionId) =>
        _context.MovimientosFinancieros.Where(m=>m.PagoProveedorAplicacionId==aplicacionId)
            .Select(m=>m.ReferenciaId).SingleOrDefaultAsync();

    public async Task RevertirPagoProveedorBancoAsync(int aplicacionId, string motivo, int actor)
    {
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("La reapertura de CxP y reversión bancaria requieren una transacción autorizada.");
        var mov = await _context.MovimientosFinancieros
            .FromSqlInterpolated($@"SELECT m.* FROM MovimientosFinancieros m
                WHERE m.EmpresaId={empresa} AND m.PagoProveedorAplicacionId={aplicacionId} FOR UPDATE")
            .IgnoreQueryFilters().FirstOrDefaultAsync();
        if (mov is null) return;
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);
        if (mov.ModuloOrigen!="Bancos" || mov.Estado!=EstadoMovimientoFinanciero.Pagado ||
            mov.Tipo!=TipoMovimientoFinanciero.Egreso || mov.ReferenciaId is not int cuenta)
            throw new BusinessRuleException("El egreso bancario de proveedor no concilia con el pago.");
        var matches=await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
            JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
            JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
            WHERE mc.MovimientoFinancieroId={mov.Id} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
            LIMIT 1 FOR UPDATE").ToListAsync();
        if(matches.Count!=0) throw new BusinessRuleException("El egreso de proveedor sigue conciliado en el banco.");
        await VerificarReversionDocumentoFxAsync(mov,cuenta,empresa,actor,false);
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,mov.Fecha);
        mov.Estado=EstadoMovimientoFinanciero.Anulado;mov.FechaAnulacion=DateTime.UtcNow;
        mov.AnuladoPorUsuarioId=actor;mov.MotivoAnulacion=motivo;
    }

    public async Task VincularPagoCajaAsync(int sesion, int? cobro, int? pago, decimal monto,
        string moneda, DateTime fecha, int actor)
    {
        if (cobro.HasValue==pago.HasValue || monto<=0m || decimal.Round(monto,2)!=monto
             )
            throw new BusinessRuleException("El pago en caja debe ser del día, con monto monetario y un solo documento.");
        var empresa=_context.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Empresa de caja no autorizada.");
        var zona=await CalendarioEmpresa.ZonaAsync(_context,empresa,escritura:true);
        if(CalendarioEmpresa.FechaCivil(CalendarioEmpresa.InstanteUtc(fecha),zona)!=CalendarioEmpresa.FechaCivil(DateTimeOffset.UtcNow,zona))
            throw new BusinessRuleException("El pago en caja debe corresponder al día comercial de la empresa.");
        var configurada=await _context.Set<ConfigEmpresa>().AnyAsync(c=>c.EmpresaId==empresa && c.Moneda==moneda);
        if (!configurada) throw new BusinessRuleException("La moneda no corresponde a la caja de la empresa.");
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Crear);
        var caja=await BloquearSesionTesoreriaAsync(sesion,actor);
        var credito=cobro.HasValue;
        var m=RegistrarEnCaja(caja,credito,monto,credito ? "Cobro de factura" : "Pago a proveedor");
        m.CobroFacturaPagoId=cobro;m.PagoProveedorAplicacionId=pago;
        await SaveChangesAsync();
    }

    public Task<int?> ObtenerSesionPagoProveedorAsync(int aplicacion) =>
        _context.Set<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>().Where(m=>m.PagoProveedorAplicacionId==aplicacion)
            .Select(m=>(int?)m.CajaSesionId).SingleOrDefaultAsync();

    public async Task RevertirPagoCajaAsync(int? cobro, int? pago, string motivo,int actor)
    {
        if (cobro.HasValue==pago.HasValue) throw new ArgumentException("Identidad de origen no válida.");
        var movimientos=_context.Set<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>();
        var original=await movimientos.AsNoTracking().SingleOrDefaultAsync(m=>cobro.HasValue ?
            m.CobroFacturaPagoId==cobro : m.PagoProveedorAplicacionId==pago);
        if(original is null) return;
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Anular);
        var sesion=await BloquearSesionTesoreriaAsync(original.CajaSesionId,actor);
        if(await movimientos.AnyAsync(m=>m.ReversionMovimientoId==original.Id))
            throw new BusinessRuleException("El movimiento de caja ya fue revertido.");
        var m=RegistrarEnCaja(sesion,pago.HasValue,original.Monto,"Reversión: "+motivo);
        m.ReversionMovimientoId=original.Id;
        await SaveChangesAsync();
    }

    private async Task<global::Solqaryn.Domain.Entities.Cajas.CajaSesion> BloquearSesionTesoreriaAsync(int id,int actor)
    {
        if(_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not > 0)
            throw new InvalidOperationException("El documento y la sesión requieren transacción y empresa autorizadas.");
        var s=await new CajaRepository(_context).GetSesionByIdForUpdateAsync(id);
        if(s is null || s.UsuarioId!=actor || s.Estado!=global::Solqaryn.Domain.Enums.Cajas.EstadoCajaSesion.Operaciones)
            throw new BusinessRuleException("Seleccione una sesión propia de caja en operaciones.");
        return s;
    }

    private static global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento RegistrarEnCaja(
        global::Solqaryn.Domain.Entities.Cajas.CajaSesion sesion,bool ingreso,decimal monto,string refDoc)
    {
        var disponible=sesion.FondoInicial+sesion.TotalIngresos-sesion.TotalRetiros-sesion.TotalDepositos;
        if(!ingreso && disponible<monto) throw new BusinessRuleException("No hay efectivo suficiente en la sesión.");
        return sesion.RegistrarMovimiento(ingreso ? global::Solqaryn.Domain.Enums.Cajas.TipoMovimientoCaja.Ingreso
            : global::Solqaryn.Domain.Enums.Cajas.TipoMovimientoCaja.Retiro,monto,refDoc);
    }

    public async Task<(int Id,bool Creado)> TrasladarCajaBancoAsync(int sesion,int cuenta,bool haciaBanco,decimal monto,
        string referencia,string clave,int actor)
    {
        var empresa=_context.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Empresa no autorizada.");
        if (_context.Database.CurrentTransaction is null || actor<=0 || monto<=0m || decimal.Round(monto,2)!=monto ||
            string.IsNullOrWhiteSpace(referencia) || referencia.Trim().Length>100 || !Guid.TryParseExact(clave,"D",out var llave)
            || llave==Guid.Empty)
            throw new BusinessRuleException("Referencia, importe, sesión y clave de traslado son obligatorios.");
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Crear);
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Crear);
        var sesionCaja=await BloquearSesionTesoreriaAsync(sesion,actor);
        var hash=Convert.ToHexStringLower(System.Security.Cryptography.SHA256.HashData(
            System.Text.Encoding.UTF8.GetBytes($"{empresa}:{actor}:{llave:D}")));
        var tipo=haciaBanco ? TipoMovimientoFinanciero.Ingreso : TipoMovimientoFinanciero.Egreso;
        var anterior=await _context.MovimientosFinancieros.SingleOrDefaultAsync(m=>m.ClaveTrasladoCajaHash==hash);
        if(anterior is not null)
        {
            var contraparte=await _context.Set<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>()
                .SingleAsync(m=>m.Id==anterior.TrasladoCajaMovimientoId);
            if(anterior.ReferenciaId!=cuenta || anterior.Tipo!=tipo || anterior.Monto!=monto
                || anterior.Descripcion!=referencia.Trim() || contraparte.CajaSesionId!=sesion)
                throw new ConflictException("La clave ya corresponde a otro traslado.");
            return (anterior.Id,false);
        }
        var destino=await _context.CuentasBancarias
            .FromSqlInterpolated($@"SELECT c.* FROM CuentasBancarias c WHERE c.Id={cuenta} AND c.EmpresaId={empresa} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
        if(destino is null || destino.Estado!=global::Solqaryn.Domain.Enums.Bancos.EstadoCuentaBancaria.Activa ||
            !await _context.Set<ConfigEmpresa>().AnyAsync(c=>c.EmpresaId==empresa && c.Moneda==destino.Moneda))
            throw new BusinessRuleException("La cuenta debe estar activa y usar la moneda de caja.");
        var fecha=DateTime.UtcNow;
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,fecha);
        global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento movimientoCaja;
        if(haciaBanco)
        {
            if(sesionCaja.FondoInicial+sesionCaja.TotalIngresos-sesionCaja.TotalRetiros-sesionCaja.TotalDepositos<monto)
                throw new BusinessRuleException("Caja no tiene ese importe disponible.");
            movimientoCaja=sesionCaja.RegistrarMovimiento(global::Solqaryn.Domain.Enums.Cajas.TipoMovimientoCaja.DepositoBanco,monto,referencia.Trim());
        }
        else
        {
            movimientoCaja=RegistrarEnCaja(sesionCaja,true,monto,referencia.Trim());
        }
        await SaveChangesAsync();
        var mov=new MovimientoFinanciero {
            Tipo=tipo,Categoria=CategoriaMovimientoFinanciero.Otro,Estado=EstadoMovimientoFinanciero.Pagado,
            Fecha=fecha,Concepto=haciaBanco ? "Traslado de caja a banco" : "Traslado de banco a caja",
            Monto=monto,Descripcion=referencia.Trim(),EsAutomatico=true,ModuloOrigen="Bancos",ReferenciaId=cuenta,
            TrasladoCajaMovimientoId=movimientoCaja.Id,ClaveTrasladoCajaHash=hash,CreadoPorUsuarioId=actor
        };
        await AddAsync(mov);await SaveChangesAsync();return (mov.Id,true);
    }

    public async Task<bool> RevertirTrasladoCajaBancoAsync(int movimientoBanco,string motivo,int actor)
    {
        if(_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa
            || string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length>110)
            throw new BusinessRuleException("Reversión de traslado requiere transacción y motivo válido.");
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Anular);
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);
        var inicial=await GetByIdAsync(movimientoBanco);
        if(inicial?.TrasladoCajaMovimientoId is not int ci)
            throw new BusinessRuleException("El movimiento no corresponde a un traslado de caja.");
        var cajas=_context.Set<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>();
        var caja=await cajas.AsNoTracking().SingleOrDefaultAsync(m=>m.Id==ci);
        if(caja is null) throw new BusinessRuleException("No se encontró la pata de caja autorizada.");
        var sesion=await BloquearSesionTesoreriaAsync(caja.CajaSesionId,actor);
        var banco=await BloquearMovimientoDeEmpresaAsync(movimientoBanco);
        if(banco?.TrasladoCajaMovimientoId!=ci || banco.ReferenciaId is not int cuenta || banco.Monto!=caja.Monto)
            throw new BusinessRuleException("Las dos patas del traslado no concilian.");
        if(banco.Estado==EstadoMovimientoFinanciero.Anulado && banco.MotivoAnulacion==motivo.Trim())
            return false;
        if(banco.Estado!=EstadoMovimientoFinanciero.Pagado || await cajas.AnyAsync(m=>m.ReversionMovimientoId==ci))
            throw new BusinessRuleException("El traslado no está vigente para reversión.");
        var matches=await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
            JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
            JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
            WHERE mc.MovimientoFinancieroId={movimientoBanco} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
            LIMIT 1 FOR UPDATE").ToListAsync();
        if(matches.Count>0) throw new BusinessRuleException("El traslado está conciliado.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,banco.Fecha);
        var opuesto=RegistrarEnCaja(sesion,banco.Tipo==TipoMovimientoFinanciero.Ingreso,banco.Monto,"Reversión: "+motivo.Trim());
        opuesto.ReversionMovimientoId=ci;
        _context.Entry(inicial).Property(m=>m.Estado).OriginalValue=banco.Estado;
        inicial.Estado=EstadoMovimientoFinanciero.Anulado;inicial.FechaAnulacion=DateTime.UtcNow;
        inicial.MotivoAnulacion=motivo.Trim();inicial.AnuladoPorUsuarioId=actor;
        await SaveChangesAsync();
        return true;
    }

    private Task ExigirPermisoTesoreriaAsync(ModuloSistema modulo,AccionPermiso accion)
    {
        if(_permisosTesoreria is null)
            throw new ForbiddenAccessException("No está disponible la autorización de Tesorería.");
        return _permisosTesoreria.VerificarPermisoAsync(modulo,accion);
    }

    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)
    {
        var dia=fecha.Date;
        var cerrados = await _context.Database.SqlQuery<int>($@"SELECT cb.Id AS `Value`
            FROM ConciliacionesBancarias cb WHERE cb.EmpresaId={empresa} AND cb.CuentaBancariaId={cuenta}
            AND cb.Estado={3} AND cb.FechaInicio<={dia} AND cb.FechaFin>={dia} LIMIT 1 FOR UPDATE").ToListAsync();
        if (cerrados.Count != 0) throw new BusinessRuleException("El periodo bancario está cerrado.");
    }

    public async Task<bool> EsMovimientoBancarioConciliableAsync(
        int movimientoId, int cuentaBancariaId, TipoMovimientoFinanciero tipo)
    {
        var m = await BloquearMovimientoDeEmpresaAsync(movimientoId);
        if (m is null || m.ModuloOrigen != "Bancos" || m.ReferenciaId != cuentaBancariaId
            || m.Estado != EstadoMovimientoFinanciero.Pagado || m.Tipo != tipo)
            return false;

        var previos = await _context.Database.SqlQuery<int>(
            $@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
                JOIN MovimientosEstadoCuenta me ON me.Id = mc.MovimientoEstadoCuentaId
                JOIN ConciliacionesBancarias cb ON cb.Id = me.ConciliacionBancariaId
                WHERE mc.MovimientoFinancieroId = {movimientoId} AND cb.Estado <> {4}
                LIMIT 1 FOR UPDATE").ToListAsync();
        return previos.Count == 0;
    }

    public async Task<bool> AnularOperacionBancariaAsync(int movimientoId, string motivo, int actor)
    {
        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);
        await BloquearIdentidadBancariaAsync(actor,AccionPermiso.Anular);
        var origen = await GetByIdAsync(movimientoId);
        const string prefijo = "IdempotencyKey: ";
        if (origen is null || origen.ModuloOrigen != "Bancos" || origen.CreadoPorUsuarioId is not int creador
            || origen.Descripcion is not string etiqueta || !etiqueta.StartsWith(prefijo, StringComparison.Ordinal))
            throw new BusinessRuleException("La operación bancaria no tiene una identidad que permita anularla íntegramente.");

        var clave = etiqueta[prefijo.Length..];
        var traspaso = origen.Concepto.StartsWith("Transferencia a cuenta ", StringComparison.Ordinal)
            || origen.Concepto.StartsWith("Transferencia de cuenta ", StringComparison.Ordinal);
        if (traspaso)
        {
            if (!(clave.EndsWith("-Ingreso", StringComparison.Ordinal) || clave.EndsWith("-Egreso", StringComparison.Ordinal)))
                throw new BusinessRuleException("La orden de transferencia no tiene una identidad válida.");
            clave = clave[..clave.LastIndexOf('-')];
        }
        if (string.IsNullOrWhiteSpace(clave))
            throw new BusinessRuleException("La clave de la operación bancaria no es válida.");
        var asociados = await GetByBancosIdempotencyKeyAsync(clave, creador);
        if (asociados.Count != (traspaso ? 2 : 1) || !asociados.Any(x => x.Id == movimientoId))
            throw new BusinessRuleException("Las partes de la operación bancaria no concilian.");

        var vigentes = new List<MovimientoFinanciero>();
        foreach (var candidato in asociados.OrderBy(x => x.Id))
            vigentes.Add(await BloquearMovimientoDeEmpresaAsync(candidato.Id)
                ?? throw new BusinessRuleException("No se encontró una parte autorizada de la operación bancaria."));
        if (vigentes.Any(x => x.ModuloOrigen != "Bancos" || x.ReferenciaId is not > 0 || x.CreadoPorUsuarioId != creador
            || x.Monto <= 0m))
            throw new BusinessRuleException("Las partes bancarias no tienen destinos válidos.");
        if (traspaso && (vigentes.Count(x => x.Tipo == TipoMovimientoFinanciero.Egreso && x.Descripcion == prefijo + clave + "-Egreso") != 1
            || vigentes.Count(x => x.Tipo == TipoMovimientoFinanciero.Ingreso && x.Descripcion == prefijo + clave + "-Ingreso") != 1
            || vigentes.Select(x => x.ReferenciaId).Distinct().Count() != 2 || vigentes[0].Monto != vigentes[1].Monto))
            throw new BusinessRuleException("El traspaso no tiene un ingreso y un egreso equivalentes.");
        if(vigentes.Any(x=>x.LiquidacionMonetariaId.HasValue))
            await ValidarIntegridadReversionFxAsync(vigentes,traspaso,creador);
        if (vigentes.All(x => x.Estado == EstadoMovimientoFinanciero.Anulado && x.MotivoAnulacion == motivo))
            return false;
        if (vigentes.Any(x => x.Estado != EstadoMovimientoFinanciero.Pagado))
            throw new BusinessRuleException("Solo se puede anular una operación bancaria vigente y completa.");

        var empresa = _context.AuthorizedEmpresaId!.Value;
        if(vigentes.All(m=>m.LiquidacionMonetariaId is null))
            await VerificarReversionBaseAsync(empresa,vigentes);
        foreach (var m in vigentes)
        {
            var fecha = m.Fecha.Date;
            var conciliados = await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value`
                FROM MatchesConciliacion mc JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
                JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
                WHERE mc.MovimientoFinancieroId={m.Id} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
                LIMIT 1 FOR UPDATE").ToListAsync();
            var cerrados = await _context.Database.SqlQuery<int>($@"SELECT cb.Id AS `Value`
                FROM ConciliacionesBancarias cb WHERE cb.EmpresaId={empresa}
                AND cb.CuentaBancariaId={m.ReferenciaId} AND cb.Estado={3}
                AND cb.FechaInicio<={fecha} AND cb.FechaFin>={fecha} LIMIT 1 FOR UPDATE").ToListAsync();
            if (conciliados.Count > 0 || cerrados.Count > 0)
                throw new BusinessRuleException("La operación está conciliada o corresponde a un período bancario cerrado.");
        }
        var fechaAnulacion=DateTime.UtcNow;
        foreach (var actual in vigentes)
        {
            var entity=asociados.Single(x=>x.Id==actual.Id);
            _context.Entry(entity).Property(x=>x.Estado).OriginalValue=actual.Estado;
            entity.Estado=EstadoMovimientoFinanciero.Anulado;
            entity.AnuladoPorUsuarioId=actor;
            entity.FechaAnulacion=fechaAnulacion;
            entity.MotivoAnulacion=motivo;
        }
        await SaveChangesAsync();
        return true;
    }

    public async Task VerificarReversionCobroSinConciliacionAsync(int ventaId)
    {
        if (_context.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La reversión de cobro exige una transacción.");
        var empresa = _context.AuthorizedEmpresaId
            ?? throw new ForbiddenAccessException("Se requiere una empresa autorizada.");

        // Se invoca sólo después de autorizar y bloquear la factura. El dueño del
        // ingreso puede ser otro operador; el filtro obligatorio aquí es empresa/venta.
        var ingresos = (await _context.MovimientosFinancieros
            .FromSqlInterpolated($@"SELECT m.* FROM MovimientosFinancieros m
                WHERE m.EmpresaId = {empresa} AND m.VentaId = {ventaId} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().ToListAsync())
            .Where(m => m.EsAutomatico && m.Tipo == TipoMovimientoFinanciero.Ingreso
                && m.Categoria == CategoriaMovimientoFinanciero.Venta).ToList();
        if (ingresos.Count == 0) return;
        if (ingresos.Count != 1)
            throw new BusinessRuleException("La venta tiene varios ingresos originales; revise Tesorería.");

        // Mismo orden de bloqueos que la conciliación: movimiento, luego vínculo.
        var vinculos = await _context.Database.SqlQuery<int>(
            $@"SELECT m.Id AS `Value` FROM MatchesConciliacion m
                WHERE m.MovimientoFinancieroId = {ingresos[0].Id} LIMIT 1 FOR UPDATE").ToListAsync();
        if (vinculos.Count != 0)
            throw new BusinessRuleException("El ingreso está vinculado a conciliación bancaria; revierta el vínculo antes de anular el cobro.");
    }

    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)
    {
        var movimiento = await BloquearMovimientoDeEmpresaAsync(ingresoId);
        return movimiento is { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,
            Categoria: CategoriaMovimientoFinanciero.Venta, Estado: EstadoMovimientoFinanciero.Pagado };
    }

    public async Task<List<MovimientoFinanciero>> GetByBancosIdempotencyKeyAsync(string key, int usuarioId)
    {
        var descripcionBase = $"IdempotencyKey: {key}";
        var descripcionFx = $"IdempotencyKey: FX-{HashLiquidacion(key)}";
        // MySQL REPEATABLE READ puede conservar la instantánea de la consulta
        // de permisos anterior al candado. La identidad bancaria se consulta
        // con lectura actual después del bloqueo, no con snapshot obsoleto.
        if(_context.Database.CurrentTransaction is not null)
        {
            var empresa=_context.AuthorizedEmpresaId??throw new ForbiddenAccessException("Empresa bancaria no autorizada.");
            return await _context.MovimientosFinancieros.FromSqlInterpolated($"""
                SELECT m.* FROM MovimientosFinancieros m WHERE m.EmpresaId={empresa} AND m.ModuloOrigen='Bancos'
                AND m.CreadoPorUsuarioId={usuarioId} AND m.Descripcion IN ({descripcionBase},{descripcionBase+"-Egreso"},{descripcionBase+"-Ingreso"},{descripcionFx+"-Egreso"},{descripcionFx+"-Ingreso"})
                ORDER BY m.Id FOR UPDATE
                """).IgnoreQueryFilters().ToListAsync();
        }
        return await ConMetodoPago()
            .Where(m =>
                m.ModuloOrigen == "Bancos" &&
                m.CreadoPorUsuarioId == usuarioId &&
                (m.Descripcion == descripcionBase ||
                 m.Descripcion == descripcionBase + "-Egreso" ||
                 m.Descripcion == descripcionBase + "-Ingreso" ||
                 m.Descripcion == descripcionFx + "-Egreso" || m.Descripcion == descripcionFx + "-Ingreso"))
            .OrderBy(m => m.Id)
            .ToListAsync();
    }

    public async Task<List<MovimientoFinanciero>> GetFilteredAsync(DateTime? desde, DateTime? hasta)
    {
        var alcance = await _usuarioScope.ObtenerActualAsync();
        var query = AplicarAlcance(ConMetodoPago(), alcance);
        if (desde.HasValue) query = query.Where(m => m.Fecha >= desde.Value);
        if (hasta.HasValue) query = query.Where(m => m.Fecha <= hasta.Value);
        return await query.OrderByDescending(m => m.Fecha).ThenByDescending(m => m.Id).ToListAsync();
    }

    public async Task<CatalogoMetodoPago?> GetMetodoPagoPorCodigoONombreAsync(string valor)
    {
        var normalizado = valor.Trim().ToUpperInvariant();
        var activos = _context.Set<CatalogoMetodoPago>().Where(m => m.Activo && !m.Eliminado);
        // Codigo is the stable authority emitted by the payment selector.
        // A display name must never shadow another payment method's code.
        var codigos = await activos.Where(m => m.Codigo.Trim().ToUpper() == normalizado).Take(2).ToListAsync();
        if (codigos.Count > 1)
            throw new BusinessRuleException("El código del método de pago no identifica un registro único.");
        if (codigos.Count == 1)
            return codigos[0];

        // Preserve existing API callers that send a display name, but reject
        // ambiguity instead of silently selecting an arbitrary row.
        var nombres = await activos.Where(m => m.Nombre.Trim().ToUpper() == normalizado).Take(2).ToListAsync();
        if (nombres.Count > 1)
            throw new BusinessRuleException("El nombre del método de pago es ambiguo; utiliza su código.");
        return nombres.SingleOrDefault();
    }

    public async Task<bool> SaveChangesAsync()
    {
        try
        {
            return await _context.SaveChangesAsync() > 0;
        }
        catch (DbUpdateConcurrencyException ex) when (ex.Entries.Any(e => e.Entity is MovimientoFinanciero))
        {
            throw new ConflictException("El movimiento financiero cambió durante la operación. Consulta su estado antes de reintentar.");
        }
    }

    private async Task NormalizarMetodoPagoRelacionalAsync(MovimientoFinanciero movimiento)
    {
        if (movimiento.MetodoPagoCatalogo is not null)
        {
            if (!movimiento.MetodoPagoCatalogo.Activo || movimiento.MetodoPagoCatalogo.Eliminado)
                throw new BusinessRuleException("El método de pago seleccionado está inactivo o eliminado.");

            movimiento.MetodoPagoId = movimiento.MetodoPagoCatalogo.Id;
            movimiento.MetodoPago = null;
            return;
        }

        if (movimiento.MetodoPagoId.HasValue)
        {
            var catalogoPorId = await _context.Set<CatalogoMetodoPago>()
                .FirstOrDefaultAsync(m => m.Id == movimiento.MetodoPagoId.Value && m.Activo && !m.Eliminado)
                ?? throw new BusinessRuleException("El método de pago seleccionado está inactivo, eliminado o no existe.");

            movimiento.MetodoPagoCatalogo = catalogoPorId;
            movimiento.MetodoPago = null;
            return;
        }

        if (!movimiento.MetodoPago.HasValue)
            return;

        var catalogo = await GetMetodoPagoPorCodigoONombreAsync(movimiento.MetodoPago.Value.ToString())
            ?? throw new BusinessRuleException(
                $"El método de pago legacy '{movimiento.MetodoPago.Value}' no existe o no está activo en el catálogo relacional.");

        movimiento.MetodoPagoId = catalogo.Id;
        movimiento.MetodoPagoCatalogo = catalogo;
        movimiento.MetodoPago = null;
    }

    private static bool EsReversionAutomaticaDeCompra(MovimientoFinanciero movimiento) =>
        movimiento.EsAutomatico &&
        movimiento.CompraId.HasValue &&
        movimiento.Tipo == TipoMovimientoFinanciero.Ingreso &&
        movimiento.Categoria == CategoriaMovimientoFinanciero.Reversion;
}
