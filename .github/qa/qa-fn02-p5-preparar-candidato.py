from pathlib import Path
def cambiar(p, h, n):
    f=Path(p)
    s=f.read_text()
    assert s.count(h)==1, p
    f.write_text(s.replace(h,n))
p='backend/src/Application/DTOs/FacturaDto.cs'
h='public class RegistrarFacturaPagoDto\n{'
cambiar(p,h,h+'\n    public int? CuentaBancariaDestinoId { get; set; }')
p='backend/src/Domain/Entities/MovimientoFinanciero.cs'
h='    public int? FacturaId { get; set; }'
cambiar(p,h,h+'\n    public int? CobroFacturaPagoId { get; set; }')
p='backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs'
h='        builder.HasIndex(m => m.FacturaId);'
cambiar(p,h,h+r'''
        builder.HasIndex(m => m.CobroFacturaPagoId).IsUnique().HasDatabaseName("UX_MovFin_CobroFacturaPagoId");
        builder.HasOne<FacturaPago>().WithMany().HasForeignKey(m => m.CobroFacturaPagoId)
            .OnDelete(DeleteBehavior.Restrict);''')
p='backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task AddAsync(MovimientoFinanciero movimiento);'
cambiar(p,h,h+r'''
    Task VincularCobroBancoAsync(FacturaPago pago, int cuenta, string moneda, int actor);
    Task RevertirCobroBancoAsync(int pago, string motivo, int actor);''')
p='backend/src/Application/Services/FacturaService.cs'
h='        var huella = Hash(JsonSerializer.Serialize(new'
cambiar(p,h,'        var datosHuella = JsonSerializer.Serialize(new')
h='            Fecha = dto.FechaPago?.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture)\n        }));'
cambiar(p,h,r'''            Fecha = dto.FechaPago?.ToUniversalTime().ToString("O", CultureInfo.InvariantCulture)
        });
        if (dto.CuentaBancariaDestinoId is <= 0)
            throw new BusinessRuleException("La cuenta de destino no es válida.");
        var huella = dto.CuentaBancariaDestinoId.HasValue
            ? Hash(JsonSerializer.Serialize(new { Version = 2, Cobro = datosHuella, CuentaDestino = dto.CuentaBancariaDestinoId }))
            : Hash(datosHuella);''')
h='            var banco = await ResolverBancoAsync(dto.BancoId, metodoPagoCatalogo.RequiereBanco);'
cambiar(p,h,h+r'''
            if (dto.CuentaBancariaDestinoId.HasValue &&
                (banco is null || !metodoPagoCatalogo.RequiereBanco || _movimientoFinancieroRepository is null || usuarioId is not > 0))
                throw new BusinessRuleException("El destino bancario exige banco, medio bancario y un operador autorizado.");''')
h='            factura.Pagos.Add(pago);\n\n            RecalcularPago(factura);\n            await SincronizarMovimientoVentaAsync(factura);\n            await _repository.SaveChangesAsync();'
cambiar(p,h,h+r'''
            if (dto.CuentaBancariaDestinoId is int cuenta)
                await _movimientoFinancieroRepository!.VincularCobroBancoAsync(pago,cuenta,factura.Moneda,usuarioId!.Value);''')
h='            pago.Anulado = true;'
cambiar(p,h,r'''            if (_movimientoFinancieroRepository is not null && usuarioId is int actor)
                await _movimientoFinancieroRepository.RevertirCobroBancoAsync(pago.Id,motivo,actor);
'''+h)
p='backend/src/Application/Services/FinanzasService.cs'
h='        var noAnulados = movimientos.Where(m => m.Estado != EstadoMovimientoFinanciero.Anulado).ToList();'
cambiar(p,h,r'''        // Los ingresos siguen proviniendo de la venta en esta vista; la cuenta no representa una segunda venta.
        var noAnulados = movimientos.Where(m => m.Estado != EstadoMovimientoFinanciero.Anulado
            && !m.CobroFacturaPagoId.HasValue && !m.TrasladoCajaMovimientoId.HasValue).ToList();''')
p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)'
cambiar(p,h,r'''    public async Task VincularCobroBancoAsync(FacturaPago pago, int cuenta, string moneda, int actor)
    {
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("El cobro y su destino bancario deben guardarse juntos, en la empresa autorizada.");
        var destino = await _context.CuentasBancarias
            .FromSqlInterpolated($@"SELECT c.* FROM CuentasBancarias c WHERE c.Id={cuenta} AND c.EmpresaId={empresa} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
        if (destino is null || destino.Estado != global::Solqaryn.Domain.Enums.Bancos.EstadoCuentaBancaria.Activa
            || pago.BancoId != destino.BancoId || !string.Equals(moneda,destino.Moneda,StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("La cuenta debe estar activa, pertenecer al banco elegido y usar la misma moneda que la factura.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,pago.FechaPago);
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
        if (mov.ModuloOrigen != "Bancos" || mov.Tipo != TipoMovimientoFinanciero.Ingreso ||
            mov.Estado != EstadoMovimientoFinanciero.Pagado || mov.ReferenciaId is not int cuenta)
            throw new BusinessRuleException("El movimiento asociado al cobro no concilia.");
        var matches = await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
            JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
            JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
            WHERE mc.MovimientoFinancieroId={mov.Id} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
            LIMIT 1 FOR UPDATE").ToListAsync();
        if (matches.Count != 0) throw new BusinessRuleException("El cobro sigue conciliado en su cuenta bancaria.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,mov.Fecha);
        mov.Estado=EstadoMovimientoFinanciero.Anulado; mov.FechaAnulacion=DateTime.UtcNow;
        mov.MotivoAnulacion=motivo; mov.AnuladoPorUsuarioId=actor;
    }

    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)
    {
        var dia=fecha.Date;
        var cerrados = await _context.Database.SqlQuery<int>($@"SELECT cb.Id AS `Value`
            FROM ConciliacionesBancarias cb WHERE cb.EmpresaId={empresa} AND cb.CuentaBancariaId={cuenta}
            AND cb.Estado={3} AND cb.FechaInicio<={dia} AND cb.FechaFin>={dia} LIMIT 1 FOR UPDATE").ToListAsync();
        if (cerrados.Count != 0) throw new BusinessRuleException("El periodo bancario está cerrado.");
    }

'''+h)
p='backend/src/Application/DTOs/CuentaPorPagarDto.cs'
h='public sealed class AplicarCuentaPorPagarDto\n{'
cambiar(p,h,h+'\n    public int? CuentaBancariaOrigenId { get; set; }')
p='backend/src/Domain/Entities/MovimientoFinanciero.cs'
h='    public int? CobroFacturaPagoId { get; set; }'
cambiar(p,h,h+'\n    public int? PagoProveedorAplicacionId { get; set; }')
p='backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs'
h='        builder.HasIndex(m => m.CobroFacturaPagoId).IsUnique().HasDatabaseName("UX_MovFin_CobroFacturaPagoId");'
cambiar(p,h,h+r'''
        builder.HasIndex(m => m.PagoProveedorAplicacionId).IsUnique().HasDatabaseName("UX_MovFin_PagoProveedorAplicacionId");
        builder.HasOne<AplicacionCuentaPorPagar>().WithMany().HasForeignKey(m => m.PagoProveedorAplicacionId)
            .OnDelete(DeleteBehavior.Restrict);''')
p='backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task RevertirCobroBancoAsync(int pago, string motivo, int actor);'
cambiar(p,h,h+r'''
    Task VincularPagoProveedorBancoAsync(AplicacionCuentaPorPagar pago, int cuenta, string moneda, int actor);
    Task<int?> ObtenerCuentaPagoProveedorAsync(int aplicacionId);
    Task RevertirPagoProveedorBancoAsync(int aplicacionId, string motivo, int actor);''')
p='backend/src/Application/Services/CuentaPorPagarService.cs'
h='    private readonly IDependenciasAnulacionCompra? _dependencias;'
cambiar(p,h,h+'\n    private readonly IMovimientoFinancieroRepository? _tesoreria;')
h='IAuditoriaService auditoria, IDependenciasAnulacionCompra? dependencias = null)'
cambiar(p,h,'IAuditoriaService auditoria, IDependenciasAnulacionCompra? dependencias = null, IMovimientoFinancieroRepository? tesoreria = null)')
h='        _dependencias = dependencias;'
cambiar(p,h,h+'\n        _tesoreria = tesoreria;')
h='        ValidarFechaUtc(dto.FechaAplicacionUtc, "La fecha de aplicación");'
cambiar(p,h,h+r'''
        if (dto.CuentaBancariaOrigenId.HasValue &&
            (dto.CuentaBancariaOrigenId is <= 0 || dto.Tipo != TipoAplicacionCuentaPorPagar.Pago || _tesoreria is null))
            throw new BusinessRuleException("Solo un pago efectivo de proveedor admite una cuenta bancaria de origen.");''')
h='                    || !string.Equals(replay.ReferenciaExterna, referencia, StringComparison.Ordinal))'
cambiar(p,h,r'''                    || !string.Equals(replay.ReferenciaExterna, referencia, StringComparison.Ordinal)
                    || (_tesoreria is not null
                        && await _tesoreria.ObtenerCuentaPagoProveedorAsync(replay.Id) != dto.CuentaBancariaOrigenId))''')
h='            await _repository.SaveChangesAsync();\n            await RegistrarAuditoriaAsync(\n                AccionPermiso.Editar,\n                $"Aplicación'
cambiar(p,h,r'''            await _repository.SaveChangesAsync();
            if (dto.CuentaBancariaOrigenId is int cuenta)
                await _tesoreria!.VincularPagoProveedorBancoAsync(aplicacion,cuenta,entity.Moneda,usuarioId);
            await RegistrarAuditoriaAsync(
                AccionPermiso.Editar,
                $"Aplicación''')
h='                entity.RevertirAplicacion(clave, dto.Motivo, dto.FechaReversionUtc);'
cambiar(p,h,r'''                if (_tesoreria is not null)
                    await _tesoreria.RevertirPagoProveedorBancoAsync(existente.Id,dto.Motivo.Trim(),ObtenerUsuarioId());
'''+h)
p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)'
cambiar(p,h,r'''    public async Task VincularPagoProveedorBancoAsync(AplicacionCuentaPorPagar pago, int cuenta, string moneda, int actor)
    {
        if (_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa)
            throw new InvalidOperationException("La aplicación y el egreso requieren una transacción en la empresa autorizada.");
        if (pago.Tipo != TipoAplicacionCuentaPorPagar.Pago || pago.Id <= 0 || decimal.Round(pago.Monto,2) != pago.Monto)
            throw new BusinessRuleException("Solo un pago persistido de hasta dos decimales puede mover fondos bancarios.");
        var origen=await _context.CuentasBancarias
            .FromSqlInterpolated($@"SELECT c.* FROM CuentasBancarias c WHERE c.Id={cuenta} AND c.EmpresaId={empresa} FOR UPDATE")
            .IgnoreQueryFilters().AsNoTracking().FirstOrDefaultAsync();
        if (origen is null || origen.Estado != global::Solqaryn.Domain.Enums.Bancos.EstadoCuentaBancaria.Activa
            || !string.Equals(origen.Moneda,moneda,StringComparison.OrdinalIgnoreCase))
            throw new BusinessRuleException("La cuenta de origen no es válida, activa o de la moneda de la obligación.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,pago.FechaAplicacionUtc);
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
        if (mov.ModuloOrigen!="Bancos" || mov.Estado!=EstadoMovimientoFinanciero.Pagado ||
            mov.Tipo!=TipoMovimientoFinanciero.Egreso || mov.ReferenciaId is not int cuenta)
            throw new BusinessRuleException("El egreso bancario de proveedor no concilia con el pago.");
        var matches=await _context.Database.SqlQuery<int>($@"SELECT mc.Id AS `Value` FROM MatchesConciliacion mc
            JOIN MovimientosEstadoCuenta me ON me.Id=mc.MovimientoEstadoCuentaId
            JOIN ConciliacionesBancarias cb ON cb.Id=me.ConciliacionBancariaId
            WHERE mc.MovimientoFinancieroId={mov.Id} AND cb.EmpresaId={empresa} AND cb.Estado<>{4}
            LIMIT 1 FOR UPDATE").ToListAsync();
        if(matches.Count!=0) throw new BusinessRuleException("El egreso de proveedor sigue conciliado en el banco.");
        await VerificarPeriodoPuenteBancoAsync(empresa,cuenta,mov.Fecha);
        mov.Estado=EstadoMovimientoFinanciero.Anulado;mov.FechaAnulacion=DateTime.UtcNow;
        mov.AnuladoPorUsuarioId=actor;mov.MotivoAnulacion=motivo;
    }

'''+h)
# Esquema experimental sólo en la base descartable; no hay credenciales compartidas.
def sustituir_archivo(p, hito, delta):
    f=Path(p)
    s=f.read_text()
    assert s.count(hito)==1, p
    f.write_text(s.replace(hito,delta))
hito='    public int CajaId { get; private set; }'
sustituir_archivo('backend/src/Domain/Entities/Cajas/CajaSesion.cs',hito,hito+'\n    public Caja Caja { get; private set; } = null!;')
hito='    public int CajaSesionId { get; private set; }'
sustituir_archivo('backend/src/Domain/Entities/Cajas/CajaMovimiento.cs',hito,hito+'\n    public CajaSesion Sesion { get; private set; } = null!;')
p='backend/src/Infrastructure/Persistence/Configurations/CajaSesionConfiguration.cs'
sustituir_archivo(p,'builder.HasOne<Caja>()','builder.HasOne(x => x.Caja)')
hito='builder.HasMany(x => x.Movimientos)\n            .WithOne()'
sustituir_archivo(p,hito,'builder.HasMany(x => x.Movimientos)\n            .WithOne(x => x.Sesion)')
p='backend/src/Infrastructure/Persistence/AppDbContext.cs'
hito='        modelBuilder.ApplyConfigurationsFromAssembly(typeof(AppDbContext).Assembly);'
caja=r'''
        var cajaTesoreria=modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.Caja>();
        cajaTesoreria.Property<int?>("EmpresaId");
        cajaTesoreria.HasIndex("EmpresaId").HasDatabaseName("IX_Cajas_Tesoreria_EmpresaId");
        cajaTesoreria.HasOne<Empresa>().WithMany().HasForeignKey("EmpresaId").OnDelete(DeleteBehavior.Restrict);
        cajaTesoreria.HasQueryFilter("CajaTesoreriaTenant", c => !CommercialRequestRequiresTenant ||
            AuthorizedEmpresaId.HasValue && EF.Property<int?>(c,"EmpresaId")==AuthorizedEmpresaId);
        modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.CajaSesion>()
            .HasQueryFilter("CajaSesionTesoreriaTenant", s => !CommercialRequestRequiresTenant ||
                AuthorizedEmpresaId.HasValue && EF.Property<int?>(s.Caja,"EmpresaId")==AuthorizedEmpresaId);
        modelBuilder.Entity<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>()
            .HasQueryFilter("CajaMovimientoTesoreriaTenant", m => !CommercialRequestRequiresTenant ||
                AuthorizedEmpresaId.HasValue && EF.Property<int?>(m.Sesion.Caja,"EmpresaId")==AuthorizedEmpresaId);
'''
sustituir_archivo(p,hito,hito+caja)
p='backend/src/Infrastructure/Repositories/CajaRepository.cs'
hito='    public Task AddCajaAsync(Caja caja) => Cajas.AddAsync(caja).AsTask();'
delta=r'''    public async Task AddCajaAsync(Caja caja)
    {
        if (_context.CommercialRequestRequiresTenant && _context.AuthorizedEmpresaId is not > 0)
            throw new global::Solqaryn.Application.Exceptions.ForbiddenAccessException("Abra una empresa autorizada antes de crear caja.");
        await Cajas.AddAsync(caja);
        if (_context.AuthorizedEmpresaId is int empresa)
            _context.Entry(caja).Property<int?>("EmpresaId").CurrentValue=empresa;
    }'''
sustituir_archivo(p,hito,delta)
p='backend/src/Domain/Entities/Cajas/CajaMovimiento.cs'
h='    public CajaSesion Sesion { get; private set; } = null!;'
cambiar(p,h,h+r'''
    public int? CobroFacturaPagoId { get; set; }
    public int? PagoProveedorAplicacionId { get; set; }
    public int? ReversionMovimientoId { get; set; }''')
p='backend/src/Infrastructure/Persistence/Configurations/CajaMovimientoConfiguration.cs'
h='        builder.HasOne<Usuario>()'
cambiar(p,h,r'''        builder.HasIndex(x=>x.CobroFacturaPagoId).IsUnique();
        builder.HasIndex(x=>x.PagoProveedorAplicacionId).IsUnique();
        builder.HasIndex(x=>x.ReversionMovimientoId).IsUnique();
        builder.HasOne<FacturaPago>().WithMany().HasForeignKey(x=>x.CobroFacturaPagoId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<AplicacionCuentaPorPagar>().WithMany().HasForeignKey(x=>x.PagoProveedorAplicacionId).OnDelete(DeleteBehavior.Restrict);
        builder.HasOne<CajaMovimiento>().WithMany().HasForeignKey(x=>x.ReversionMovimientoId).OnDelete(DeleteBehavior.Restrict);
'''+h)
p='backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task RevertirPagoProveedorBancoAsync(int aplicacionId, string motivo, int actor);'
cambiar(p,h,h+r'''
    Task VincularPagoCajaAsync(int sesion, int? cobro, int? pago, decimal monto, string moneda, DateTime fecha, int actor);
    Task<int?> ObtenerSesionPagoProveedorAsync(int aplicacion);
    Task RevertirPagoCajaAsync(int? cobro, int? pago, string motivo, int actor);''')
p='backend/src/Application/DTOs/FacturaDto.cs'
h='    public int? CuentaBancariaDestinoId { get; set; }'
cambiar(p,h,h+'\n    public int? CajaSesionDestinoId { get; set; }')
p='backend/src/Application/DTOs/CuentaPorPagarDto.cs'
h='    public int? CuentaBancariaOrigenId { get; set; }'
cambiar(p,h,h+'\n    public int? CajaSesionOrigenId { get; set; }')
p='backend/src/Application/Services/FacturaService.cs'
h='            : Hash(datosHuella);'
cambiar(p,h,r'''            : dto.CajaSesionDestinoId.HasValue
                ? Hash(JsonSerializer.Serialize(new { Version=3, Cobro=datosHuella, Sesion= dto.CajaSesionDestinoId }))
                : Hash(datosHuella);
        if (dto.CajaSesionDestinoId is <=0 || dto.CajaSesionDestinoId.HasValue && dto.CuentaBancariaDestinoId.HasValue)
            throw new BusinessRuleException("Seleccione un solo destino de tesorería válido.");''')
h='            RecalcularPago(factura);\n            if (factura.SaldoPendiente <= 0)'
cambiar(p,h,r'''            if(dto.CajaSesionDestinoId.HasValue && (_movimientoFinancieroRepository is null || usuarioId is not > 0
                || !string.Equals(metodoPagoCatalogo.Tipo,"Efectivo",StringComparison.OrdinalIgnoreCase)))
                throw new BusinessRuleException("La sesión de caja solo admite cobros en efectivo con un operador válido.");

'''+h)
h='                await _movimientoFinancieroRepository!.VincularCobroBancoAsync(pago,cuenta,factura.Moneda,usuarioId!.Value);'
cambiar(p,h,h+r'''
            if (dto.CajaSesionDestinoId is int sesion)
                await _movimientoFinancieroRepository!.VincularPagoCajaAsync(sesion,pago.Id,null,
                    pago.Monto,factura.Moneda,pago.FechaPago,usuarioId!.Value);''')
h='                await _movimientoFinancieroRepository.RevertirCobroBancoAsync(pago.Id,motivo,actor);'
cambiar(p,h,r'''            {
                await _movimientoFinancieroRepository.RevertirCobroBancoAsync(pago.Id,motivo,actor);
                await _movimientoFinancieroRepository.RevertirPagoCajaAsync(pago.Id,null,motivo,actor);
            }''')
p='backend/src/Application/Services/CuentaPorPagarService.cs'
h='        if (dto.CuentaBancariaOrigenId.HasValue &&'
cambiar(p,h,r'''        if (dto.CajaSesionOrigenId.HasValue && (dto.CuentaBancariaOrigenId.HasValue || dto.CajaSesionOrigenId is <=0
                || dto.Tipo!=TipoAplicacionCuentaPorPagar.Pago || _tesoreria is null))
            throw new BusinessRuleException("El pago de proveedor requiere una sola sesión de caja operativa.");
'''+h)
h='&& await _tesoreria.ObtenerCuentaPagoProveedorAsync(replay.Id) != dto.CuentaBancariaOrigenId))'
cambiar(p,h,r'''&& (await _tesoreria.ObtenerCuentaPagoProveedorAsync(replay.Id) != dto.CuentaBancariaOrigenId
                           || await _tesoreria.ObtenerSesionPagoProveedorAsync(replay.Id) != dto.CajaSesionOrigenId)))''')
h='                await _tesoreria!.VincularPagoProveedorBancoAsync(aplicacion,cuenta,entity.Moneda,usuarioId);'
cambiar(p,h,h+r'''
            if(dto.CajaSesionOrigenId is int sesion)
                await _tesoreria!.VincularPagoCajaAsync(sesion,null,aplicacion.Id,aplicacion.Monto,entity.Moneda,
                    aplicacion.FechaAplicacionUtc,usuarioId);''')
h='                    await _tesoreria.RevertirPagoProveedorBancoAsync(existente.Id,dto.Motivo.Trim(),ObtenerUsuarioId());'
cambiar(p,h,r'''                {
                    await _tesoreria.RevertirPagoProveedorBancoAsync(existente.Id,dto.Motivo.Trim(),ObtenerUsuarioId());
                    await _tesoreria.RevertirPagoCajaAsync(null,existente.Id,dto.Motivo.Trim(),ObtenerUsuarioId());
                }''')
p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)'
cambiar(p,h,r'''    public async Task VincularPagoCajaAsync(int sesion, int? cobro, int? pago, decimal monto,
        string moneda, DateTime fecha, int actor)
    {
        if (cobro.HasValue==pago.HasValue || monto<=0m || decimal.Round(monto,2)!=monto
            || fecha.Date != DateTime.UtcNow.Date)
            throw new BusinessRuleException("El pago en caja debe ser del día, con monto monetario y un solo documento.");
        var empresa=_context.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Empresa de caja no autorizada.");
        var configurada=await _context.Set<ConfigEmpresa>().AnyAsync(c=>c.EmpresaId==empresa && c.Moneda==moneda);
        if (!configurada) throw new BusinessRuleException("La moneda no corresponde a la caja de la empresa.");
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

'''+h)
p='backend/src/Domain/Entities/MovimientoFinanciero.cs'
h='    public int? PagoProveedorAplicacionId { get; set; }'
cambiar(p,h,h+r'''
    public int? TrasladoCajaMovimientoId { get; set; }
    public string? ClaveTrasladoCajaHash { get; set; }''')
p='backend/src/Infrastructure/Persistence/Configurations/MovimientoFinancieroConfiguration.cs'
h='        builder.HasIndex(m => m.PagoProveedorAplicacionId).IsUnique().HasDatabaseName("UX_MovFin_PagoProveedorAplicacionId");'
cambiar(p,h,h+r'''
        builder.Property(m=>m.ClaveTrasladoCajaHash).HasMaxLength(64);
        builder.HasIndex(m=>m.ClaveTrasladoCajaHash).IsUnique();
        builder.HasIndex(m=>m.TrasladoCajaMovimientoId).IsUnique();
        builder.HasOne<global::Solqaryn.Domain.Entities.Cajas.CajaMovimiento>().WithMany()
            .HasForeignKey(m=>m.TrasladoCajaMovimientoId).OnDelete(DeleteBehavior.Restrict);''')
p='backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task RevertirPagoCajaAsync(int? cobro, int? pago, string motivo, int actor);'
cambiar(p,h,h+r'''
    Task<int> TrasladarCajaBancoAsync(int sesion, int cuenta, bool haciaBanco, decimal monto, string referencia, string clave, int actor);
    Task RevertirTrasladoCajaBancoAsync(int movimientoBanco, string motivo, int actor);''')
p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)'
cambiar(p,h,r'''    public async Task<int> TrasladarCajaBancoAsync(int sesion,int cuenta,bool haciaBanco,decimal monto,
        string referencia,string clave,int actor)
    {
        var empresa=_context.AuthorizedEmpresaId ?? throw new ForbiddenAccessException("Empresa no autorizada.");
        if (_context.Database.CurrentTransaction is null || actor<=0 || monto<=0m || decimal.Round(monto,2)!=monto ||
            string.IsNullOrWhiteSpace(referencia) || referencia.Trim().Length>100 || !Guid.TryParseExact(clave,"D",out var llave)
            || llave==Guid.Empty)
            throw new BusinessRuleException("Referencia, importe, sesión y clave de traslado son obligatorios.");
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
            return anterior.Id;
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
        await AddAsync(mov);await SaveChangesAsync();return mov.Id;
    }

    public async Task RevertirTrasladoCajaBancoAsync(int movimientoBanco,string motivo,int actor)
    {
        if(_context.Database.CurrentTransaction is null || _context.AuthorizedEmpresaId is not int empresa
            || string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length>110)
            throw new BusinessRuleException("Reversión de traslado requiere transacción y motivo válido.");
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
            return;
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
    }

'''+h)
# Este candidato se compila únicamente en el runner aislado.
i=Path('backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs')
repo=Path('backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs')
srv=Path('backend/src/Application/Services/ConciliacionBancariaService.cs')
def modificar(p, viejo, nuevo):
    v=p.read_text()
    assert v.count(viejo)==1, p.name
    p.write_text(v.replace(viejo,nuevo))
orig='    Task<bool> EsIngresoVentaConciliableAsync(int ingresoId);'
modificar(i,orig,orig+'\n    Task<bool> EsMovimientoBancarioConciliableAsync(int movimientoId, int cuentaBancariaId, TipoMovimientoFinanciero tipo);')
dominio=Path('backend/src/Domain/Entities/Bancos/ConciliacionBancaria.cs')
hito='        if (movimiento == null) throw new ArgumentNullException(nameof(movimiento));'
guardafecha='''        if (movimiento.FechaMovimiento.Date < FechaInicio.Date || movimiento.FechaMovimiento.Date > FechaFin.Date)
            throw new InvalidOperationException("La fecha del movimiento está fuera del periodo de conciliación.");
'''
modificar(dominio,hito,hito+'\n'+guardafecha)
viejo=i.read_text()
modificar(i,'using Solqaryn.Domain.Entities;','using Solqaryn.Domain.Entities;\nusing Solqaryn.Domain.Enums;')
orig='    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)'
candidato=r'''    public async Task<bool> EsMovimientoBancarioConciliableAsync(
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

'''
modificar(repo,orig,candidato+orig)
orig='                if (movimientoFinanciero is { EsAutomatico: true, VentaId: > 0, Tipo: TipoMovimientoFinanciero.Ingreso,'
guard=r'''                if (movimientoFinanciero.ModuloOrigen == "Bancos"
                    && movimientoFinanciero.Tipo is (TipoMovimientoFinanciero.Ingreso or TipoMovimientoFinanciero.Egreso))
                {
                    var tipoEsperado = movimientoBancario.Tipo == TipoMovimientoEstadoCuenta.Credito
                        ? TipoMovimientoFinanciero.Ingreso : TipoMovimientoFinanciero.Egreso;
                    if (!await _movimientoFinancieroRepo.EsMovimientoBancarioConciliableAsync(
                            movimientoFinanciero.Id, request.CuentaBancariaId, tipoEsperado))
                    {
                        errores.Add($"El movimiento bancario {movimientoFinanciero.Id} no pertenece a la cuenta, no corresponde al tipo o ya fue conciliado.");
                        continue;
                    }
                }

'''
modificar(srv,orig,guard+orig)
punto='    Task<CajaDto> GetCajaByIdAsync(int id);'
sustituir_archivo('backend/src/Application/Interfaces/ICajaService.cs',punto,'    Task<IReadOnlyList<CajaDto>> ListarAsync();\n'+punto)
p='backend/src/Application/Interfaces/ICajaRepository.cs'
hito='    Task<Caja?> GetCajaByIdAsync(int id, bool tracking = false);'
sustituir_archivo(p,hito,'    Task<IReadOnlyList<Caja>> ListarAsync();\n'+hito)
hito='    public async Task<Caja?> GetCajaByIdAsync(int id, bool tracking = false)'
sustituir_archivo('backend/src/Infrastructure/Repositories/CajaRepository.cs',hito,r'''    public async Task<IReadOnlyList<Caja>> ListarAsync() =>
        await Cajas.AsNoTracking().OrderBy(x => x.Nombre).ThenBy(x => x.Id).ToListAsync();

'''+hito)
hito='    public async Task<CajaDto> GetCajaByIdAsync(int id)'
sustituir_archivo('backend/src/Application/Services/CajaService.cs',hito,r'''    public async Task<IReadOnlyList<CajaDto>> ListarAsync()
    {
        await AutorizarAsync(AccionPermiso.Ver);
        return (await _repository.ListarAsync()).Select(Map).ToList();
    }

'''+hito)
p=Path('backend/src/API/Controllers/CajasController.cs')
assert not p.exists()
p.write_text(r'''using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Solqaryn.API.Filters;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;

namespace Solqaryn.API.Controllers;

[ApiController]
[Authorize]
[Route("cajas")]
public sealed class CajasController(ICajaService cajas) : ControllerBase
{
    [HttpGet]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Listar() =>
        Ok(ApiResponse<IReadOnlyList<CajaDto>>.Ok(await cajas.ListarAsync()));

    [HttpGet("{id:int}")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> Obtener(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.GetCajaByIdAsync(id)));

    [HttpGet("{id:int}/sesiones/activa")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> SesionActiva(int id) =>
        Ok(ApiResponse<CajaSesionDto?>.Ok(await cajas.GetSesionActivaAsync(id)));

    [HttpGet("sesiones/{id:int}")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Ver)]
    public async Task<IActionResult> LeerSesion(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.GetSesionByIdAsync(id)));

    [HttpPost]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Crear(CrearCajaDto dto) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.CrearCajaAsync(dto)));

    [HttpPost("{id:int}/activar")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Activar(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.ActivarCajaAsync(id)));

    [HttpPost("{id:int}/desactivar")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Desactivar(int id) =>
        Ok(ApiResponse<CajaDto>.Ok(await cajas.DesactivarCajaAsync(id)));

    [HttpPost("{id:int}/sesiones")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Abrir(int id, AbrirCajaSesionDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.AbrirSesionAsync(id,dto)));

    [HttpPost("sesiones/{id:int}/operaciones")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Operaciones(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.IniciarOperacionesAsync(id)));

    [HttpPost("sesiones/{id:int}/movimientos")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Crear)]
    public async Task<IActionResult> Registrar(int id, RegistrarMovimientoCajaDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.RegistrarMovimientoAsync(id,dto)));

    [HttpPost("sesiones/{id:int}/arqueo")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Actualizar)]
    public async Task<IActionResult> Arqueo(int id) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.IniciarArqueoAsync(id)));

    [HttpPost("sesiones/{id:int}/cierre")]
    [RequierePermiso(ModuloSistema.Caja, AccionPermiso.Cerrar)]
    public async Task<IActionResult> Cerrar(int id, CerrarCajaSesionDto dto) =>
        Ok(ApiResponse<CajaSesionDto>.Ok(await cajas.CerrarSesionAsync(id,dto)));
}
''')
dominio=Path('backend/src/Domain/Entities/Cajas/CajaSesion.cs')
texto=dominio.read_text()
hito='        SaldoContado = saldoContado;'
guarda='''        if (saldoContado != SaldoEsperado.Value && string.IsNullOrWhiteSpace(observaciones))
            throw new InvalidOperationException("Indique la justificación de la diferencia de arqueo.");

'''
assert texto.count(hito)==1
dominio.write_text(texto.replace(hito,guarda+hito))
def agregar(p, viejo, nuevo):
    f=Path(p)
    texto=f.read_text()
    assert texto.count(viejo)==1, p
    f.write_text(texto.replace(viejo,nuevo))
i='backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs'
h='    Task<bool> EsIngresoVentaConciliableAsync(int ingresoId);'
agregar(i,h,h+'\n    Task<bool> AnularOperacionBancariaAsync(int movimientoId, string motivo, int actor);')
i='backend/src/Application/Interfaces/IOperacionBancariaService.cs'
h='    Task RegistrarDepositoAsync(DepositoBancarioDto dto, int usuarioId);'
agregar(i,h,h+'\n    Task AnularOperacionAsync(int id, string motivo, int usuarioId);')
h='    public async Task RegistrarDepositoAsync(DepositoBancarioDto dto, int usuarioId)'
agregar('backend/src/Application/Bancos/OperacionBancariaService.cs',h,r'''    public Task AnularOperacionAsync(int id, string motivo, int usuarioId)
    {
        if (id <= 0 || usuarioId <= 0 || string.IsNullOrWhiteSpace(motivo) || motivo.Trim().Length > 500)
            throw new BusinessRuleException("Indique un movimiento, usuario y motivo válidos.");
        return _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            if (await _movimientoRepo.AnularOperacionBancariaAsync(id, motivo.Trim(), usuarioId)
                && _auditoria is not null)
            {
                await _auditoria.RegistrarEstrictoAsync(ModuloSistema.Finanzas, AccionPermiso.Anular,
                    "Operación bancaria anulada íntegramente.", id, entidad: "MovimientoFinanciero", motivo: motivo.Trim());
            }
        });
    }

'''+h)
h='        if (movimiento.EsAutomatico)'
agregar('backend/src/Application/Services/FinanzasService.cs',h,r'''        if (movimiento.ModuloOrigen == "Bancos")
            throw new BusinessRuleException("Anule la operación completa desde Bancos.");
'''+h)
h='    [HttpPost("deposito")]'
agregar('backend/src/API/Controllers/OperacionBancariaController.cs',h,r'''    public sealed record AnularOperacionBancariaRequest(string Motivo);

    [HttpPost("{id:int}/anular")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Anular)]
    public async Task<IActionResult> AnularOperacion(int id, [FromBody] AnularOperacionBancariaRequest dto)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        await _service.AnularOperacionAsync(id, dto.Motivo, usuarioId);
        return Ok();
    }

'''+h)
h='    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)'
agregar('backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs',h,r'''    public async Task<bool> AnularOperacionBancariaAsync(int movimientoId, string motivo, int actor)
    {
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
        if (vigentes.All(x => x.Estado == EstadoMovimientoFinanciero.Anulado && x.MotivoAnulacion == motivo))
            return false;
        if (vigentes.Any(x => x.Estado != EstadoMovimientoFinanciero.Pagado))
            throw new BusinessRuleException("Solo se puede anular una operación bancaria vigente y completa.");

        var empresa = _context.AuthorizedEmpresaId!.Value;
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

'''+h)
# Ensayar el parche en el runner aislado; no es el backend desplegado.
i=Path('backend/src/Application/Interfaces/IMovimientoFinancieroRepository.cs')
repo=Path('backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs')
srv=Path('backend/src/Application/Services/FacturaService.cs')
def modificar(p, viejo, nuevo):
    texto=p.read_text()
    assert texto.count(viejo)==1, p.name
    p.write_text(texto.replace(viejo,nuevo))
orig='    Task VerificarIngresoVentaSinConciliacionAsync(int ingresoId);'
modificar(i, orig, orig+'\n    Task VerificarReversionCobroSinConciliacionAsync(int ventaId);')
orig='    public async Task<bool> EsIngresoVentaConciliableAsync(int ingresoId)'
candidate=r'''    public async Task VerificarReversionCobroSinConciliacionAsync(int ventaId)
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

'''
modificar(repo,orig,candidate+orig)
orig='            pago.Anulado = true;'
guard='''            if (_movimientoFinancieroRepository is not null && factura.VentaId > 0)
                await _movimientoFinancieroRepository.VerificarReversionCobroSinConciliacionAsync(factura.VentaId);
'''
modificar(srv,orig,guard+'\n'+orig)
p='backend/src/API/Controllers/CuentasPorPagarController.cs'
h='IAuditoriaService auditoria, IDependenciasAnulacionCompra? dependencias = null)'
cambiar(p,h,'IAuditoriaService auditoria, IDependenciasAnulacionCompra? dependencias = null, IMovimientoFinancieroRepository? tesoreria = null)')
h='            auditoria, dependencias);'
cambiar(p,h,'            auditoria, dependencias, tesoreria);')
p='backend/src/Infrastructure/Repositories/MovimientoFinancieroRepository.cs'
h='    private readonly IUsuarioScopeService _usuarioScope;'
cambiar(p,h,h+'\n    private readonly IPermisoService? _permisosTesoreria;')
h='MovimientoFinancieroRepository(AppDbContext context, IUsuarioScopeService usuarioScope)'
cambiar(p,h,'MovimientoFinancieroRepository(AppDbContext context, IUsuarioScopeService usuarioScope, IPermisoService? permisosTesoreria = null)')
h='        _usuarioScope = usuarioScope;'
cambiar(p,h,h+'\n        _permisosTesoreria = permisosTesoreria;')
h='    private async Task VerificarPeriodoPuenteBancoAsync(int empresa, int cuenta, DateTime fecha)'
cambiar(p,h,r'''    private Task ExigirPermisoTesoreriaAsync(ModuloSistema modulo,AccionPermiso accion)
    {
        if(_permisosTesoreria is null)
            throw new ForbiddenAccessException("No está disponible la autorización de Tesorería.");
        return _permisosTesoreria.VerificarPermisoAsync(modulo,accion);
    }

'''+h)
for firma, accion in [
    ('VincularCobroBancoAsync(FacturaPago pago, int cuenta, string moneda, int actor)','Crear'),
    ('VincularPagoProveedorBancoAsync(AplicacionCuentaPorPagar pago, int cuenta, string moneda, int actor)','Crear'),
    ('AnularOperacionBancariaAsync(int movimientoId, string motivo, int actor)','Anular')]:
    f=Path(p).read_text()
    line=next(line for line in f.splitlines() if firma in line)
    h=line+'\n    {'
    cambiar(p,h,h+'\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.'+accion+');')
h='        if (mov is null) return;'
f=Path(p);txt=f.read_text()
assert txt.count(h)==2
f.write_text(txt.replace(h,h+'\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);'))
h='        var caja=await BloquearSesionTesoreriaAsync(sesion,actor);'
cambiar(p,h,'        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Crear);\n'+h)
h='        if(original is null) return;\n        var sesion=await BloquearSesionTesoreriaAsync'
cambiar(p,h,'        if(original is null) return;\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Anular);\n        var sesion=await BloquearSesionTesoreriaAsync')
h='        var sesionCaja=await BloquearSesionTesoreriaAsync(sesion,actor);'
cambiar(p,h,'        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Crear);\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Crear);\n'+h)
h='        var sesion=await BloquearSesionTesoreriaAsync(caja.CajaSesionId,actor);'
cambiar(p,h,'        await ExigirPermisoTesoreriaAsync(ModuloSistema.Caja,AccionPermiso.Anular);\n        await ExigirPermisoTesoreriaAsync(ModuloSistema.Finanzas,AccionPermiso.Anular);\n'+h)
p='backend/src/Application/Interfaces/IOperacionBancariaService.cs'
h='    Task AnularOperacionAsync(int id, string motivo, int usuarioId);'
cambiar(p,h,h+'\n    Task<int> TrasladarCajaAsync(TrasladoCajaBancoDto dto,int usuarioId);\n    Task RevertirTrasladoCajaAsync(int id,string motivo,int usuarioId);')
p=Path('backend/src/Application/DTOs/Bancos/OperacionBancariaRequestDtos.cs')
with p.open('a') as out:
    out.write('\npublic sealed record TrasladoCajaBancoDto(int CajaSesionId,int CuentaId,bool HaciaBanco,decimal Monto,string Referencia,string Clave);\n')
p='backend/src/Application/Bancos/OperacionBancariaService.cs'
h='    public Task AnularOperacionAsync(int id, string motivo, int usuarioId)'
cambiar(p,h,r'''    public async Task<int> TrasladarCajaAsync(TrasladoCajaBancoDto dto,int usuarioId)
    {
        int id=0;
        await _unitOfWork.ExecuteInTransactionAsync(async () =>
        {
            id=await _movimientoRepo.TrasladarCajaBancoAsync(dto.CajaSesionId,dto.CuentaId,dto.HaciaBanco,
                dto.Monto,dto.Referencia,dto.Clave,usuarioId);
        });
        return id;
    }

    public Task RevertirTrasladoCajaAsync(int id,string motivo,int usuarioId) =>
        _unitOfWork.ExecuteInTransactionAsync(()=>_movimientoRepo.RevertirTrasladoCajaBancoAsync(id,motivo,usuarioId));

'''+h)
p='backend/src/API/Controllers/OperacionBancariaController.cs'
h='    [HttpPost("{id:int}/anular")]'
cambiar(p,h,r'''    [HttpPost("traslados-caja")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Crear)]
    public async Task<IActionResult> TrasladarCaja([FromBody] TrasladoCajaBancoDto dto)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        return Ok(new { movimientoBancarioId=await _service.TrasladarCajaAsync(dto,usuarioId) });
    }

    [HttpPost("traslados-caja/{id:int}/anular")]
    [RequierePermiso(ModuloSistema.Finanzas, AccionPermiso.Anular)]
    public async Task<IActionResult> AnularTrasladoCaja(int id,[FromBody] AnularOperacionBancariaRequest dto)
    {
        if (!TryGetUsuarioId(out var usuarioId)) return Unauthorized();
        await _service.RevertirTrasladoCajaAsync(id,dto.Motivo,usuarioId);
        return Ok();
    }

'''+h)
