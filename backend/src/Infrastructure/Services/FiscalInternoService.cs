using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
namespace Solqaryn.Infrastructure.Services;

/// <summary>Utiliza el motor comercial existente. Sólo valida la referencia y reserva una serie interna.</summary>
public sealed class FiscalInternoService(AppDbContext db,IMonedaOperacionService monedas,IAuditoriaService auditoria,IDocumentoIdentidadService documentos):IFiscalInternoService
{
    internal static void ExigirCompatible(Impuesto i,ReglaImpuestoPerfilFiscal r,int precision)
    {
        if(i.Tipo!=TipoImpuesto.Porcentaje||i.Tasa!=r.Tasa||i.IncluidoEnPrecio!=r.IncluidoEnPrecio||
            r.Decimales!=precision||r.MetodoRedondeo!="AWAY_FROM_ZERO"||
            (!r.PermiteExencion&&(i.ClientesExentos.Count>0||i.ProveedoresExentos.Count>0)))
            throw new BusinessRuleException("La configuración del impuesto no coincide con la regla fiscal seleccionada.");
    }
    private async Task<(PerfilFiscalRegional? Perfil,int? Sucursal)> Perfil(int empresa,CancellationToken ct)
    {
        var bloquear=db.Database.IsRelational()&&db.Database.CurrentTransaction is not null;
        var cfg=bloquear?(await db.Set<ConfigEmpresa>().FromSqlInterpolated($"SELECT * FROM ConfigEmpresas WHERE EmpresaId={empresa} FOR UPDATE").AsNoTracking().ToListAsync(ct)).SingleOrDefault()
            :await db.Set<ConfigEmpresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==empresa,ct);
        if(cfg?.PerfilFiscalRegionalId is not int config)return (null,null);
        var perfilBase=bloquear?(await db.Set<PerfilFiscalRegional>().FromSqlInterpolated($"SELECT * FROM PerfilesFiscalesRegionales WHERE Id={config} FOR SHARE").AsNoTracking().ToListAsync(ct)).SingleOrDefault()
            :await db.Set<PerfilFiscalRegional>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==config,ct);
        var p=perfilBase
            ??throw new BusinessRuleException("Perfil fiscal no disponible.");
        var ahora=DateTime.UtcNow;
        if(!p.Publicado||p.Retirado||p.VigenteDesdeUtc>ahora||(p.VigenteHastaUtc.HasValue&&p.VigenteHastaUtc.Value<=ahora)||!await db.Paises.AnyAsync(x=>x.Id==p.PaisId&&x.Activo,ct))
            throw new BusinessRuleException("El perfil fiscal ya no está vigente. Selecciona una versión válida antes de operar.");
        p.Impuestos=await db.Set<ReglaImpuestoPerfilFiscal>().AsNoTracking().Where(x=>x.PerfilFiscalId==config).ToListAsync(ct);
        p.Documentos=await db.Set<ReglaDocumentoPerfilFiscal>().AsNoTracking().Where(x=>x.PerfilFiscalId==config).ToListAsync(ct);
        return (p,cfg!.SucursalFiscalId);
    }
    public async Task<int?> PerfilOperacionAsync(CancellationToken ct=default)
    {
        if(db.CommercialReadEmpresaId is not int id){if(db.CommercialRequestRequiresTenant)throw new ForbiddenAccessException("Operación sin empresa verificada.");return null;}
        return (await Perfil(id,ct)).Perfil?.Id;
    }
    public Task ValidarImpuestoAsync(Impuesto impuesto,CancellationToken ct=default)=>ValidarImpuestosAsync([impuesto],ct);
    public async Task ValidarImpuestosAsync(IReadOnlyCollection<Impuesto> impuestos,CancellationToken ct=default)
    {
        if(db.CommercialReadEmpresaId is not int id){if(db.CommercialRequestRequiresTenant)throw new ForbiddenAccessException("Impuesto sin empresa verificada.");return;}
        var p=(await Perfil(id,ct)).Perfil;
        if(p is null){if(impuestos.Any(x=>x.ReglaImpuestoPerfilFiscalId.HasValue))throw new BusinessRuleException("Regla fiscal sin perfil vigente.");return;}
        var m=await monedas.ResolverOperacionAsync(ct);
        if(m.Legado)throw new BusinessRuleException("Moneda base no normalizada.");
        foreach(var impuesto in impuestos){
            var r=p.Impuestos.SingleOrDefault(x=>x.Id==impuesto.ReglaImpuestoPerfilFiscalId)??throw new BusinessRuleException("La empresa debe vincular este impuesto a su perfil fiscal.");
            ExigirCompatible(impuesto,r,m.Decimales);
        }
    }
    public async Task<ReservaFiscalInternaDto?> ReservarAsync(Venta venta,CancellationToken ct=default)
    {
        var id=db.CommercialWriteEmpresaId;
        if(!id.HasValue){if(db.CommercialRequestRequiresTenant)throw new ForbiddenAccessException("Emisión sin empresa autorizada.");return null;}
        var (p,sucursal)=await Perfil(id.Value,ct);
        if(p?.Id!=venta.PerfilFiscalRegionalId)throw new ConflictException("El perfil fiscal cambió antes de emitir; revisa el documento.");
        if(p is null)return null;
        if(venta.Id<=0||!await db.Ventas.AsNoTracking().AnyAsync(x=>x.Id==venta.Id&&EF.Property<int?>(x,"EmpresaId")==id&&x.PerfilFiscalRegionalId==p.Id,ct))throw new ForbiddenAccessException("La venta no pertenece a la empresa fiscal.");
        if(await db.Facturas.AsNoTracking().AnyAsync(x=>x.VentaId==venta.Id&&EF.Property<int?>(x,"EmpresaId")==id,ct))throw new ConflictException("La venta ya tiene factura; consulta antes de reservar.");
        // Esta numeración no es CAI, UUID, DTE ni autorización tributaria.
        if(db.Database.IsRelational()&&db.Database.CurrentTransaction is null)
            throw new InvalidOperationException("La secuencia debe participar en la transacción de emisión.");
        var r=p.Documentos.Single(x=>x.TipoDocumento=="FACTURA");
        if(r.RequiereSucursal&&sucursal is null)throw new BusinessRuleException("Configura una sucursal fiscal explícita.");
        if(sucursal.HasValue&&!await db.Set<Sucursal>().AnyAsync(x=>x.Id==sucursal&&x.EmpresaId==id&&x.Activa&&!x.Eliminado,ct))throw new BusinessRuleException("Sucursal fiscal no disponible.");
        if(r.RequiereIdentificacionFiscal)
        {
            var emisor=await db.Set<Empresa>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==id&&x.Activa&&!x.Eliminado,ct)??throw new ForbiddenAccessException("Empresa no disponible.");
            if(emisor.DocumentoTipoId!=r.DocumentoTipoPaisId||!emisor.DocumentoReglaId.HasValue||
                !await db.Set<ReglaDocumentoPais>().AnyAsync(x=>x.Id==emisor.DocumentoReglaId&&x.TipoDocumentoId==r.DocumentoTipoPaisId&&x.Activa,ct)||
                string.IsNullOrWhiteSpace(await documentos.FiscalEmpresaParaEmisionAsync(emisor,ct)))
                throw new BusinessRuleException("Identidad fiscal del emisor no válida para el perfil.");
        }
        // Serie interna monotónica por empresa, sucursal explícita registrada como snapshot e independiente de emisión externa.
        var sec=await db.SecuenciasDocumento.AsNoTracking().SingleOrDefaultAsync(x=>x.EmpresaId==id.Value&&x.SucursalId==null&&x.TipoDocumento=="FISCAL_INTERNO_FACTURA",ct)
            ??throw new BusinessRuleException("Configura la secuencia interna de la empresa.");
        if(!sec.Activa||sec.Prefijo!=r.PrefijoInterno||sec.LongitudNumero!=r.LongitudCorrelativo||sec.UltimoValor==long.MaxValue)
            throw new ConflictException("La serie interna no está disponible o no coincide con el perfil.");
        var siguiente=checked(sec.UltimoValor+1);
        if(siguiente.ToString(System.Globalization.CultureInfo.InvariantCulture).Length>r.LongitudCorrelativo)
            throw new BusinessRuleException("La serie interna agotó su longitud configurada.");
        var filas=await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE SecuenciasDocumento SET UltimoValor={siguiente},FechaActualizacion={DateTime.UtcNow}
             WHERE Id={sec.Id} AND EmpresaId={id.Value} AND UltimoValor={sec.UltimoValor} AND Activa=1
            """,ct);
        if(filas!=1)throw new ConflictException("La numeración cambió durante la emisión; consulta antes de reintentar.");
        var numero=sec.Formatear(siguiente);
        await auditoria.RegistrarEstrictoAsync(ModuloSistema.Facturacion,AccionPermiso.Crear,"Serie interna reservada dentro de la transacción de factura.",sec.Id,entidad:nameof(SecuenciaDocumento));
        return new(p.Id,r.Id,siguiente,numero,sucursal);
    }
}
