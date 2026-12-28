using System.Data;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class CampanaVitrinaRepository(AppDbContext db):ICampanaVitrinaRepository, ICampanaPublicaRepository
{
    private IQueryable<CampanaVitrina> Consulta(int empresa) =>
        db.Set<CampanaVitrina>().AsNoTracking().Where(x=>x.EmpresaId==empresa)
            .Include(x=>x.Productos).Include(x=>x.Categorias).AsSplitQuery();
    public async Task<IReadOnlyList<CampanaVitrina>> ListarAsync(int empresaId,CancellationToken ct=default) =>
        await Consulta(empresaId).OrderBy(x=>x.Prioridad).ThenBy(x=>x.Id).Take(CampanaVitrinaPolicy.MaxCampanas).ToListAsync(ct);
    public Task<CampanaVitrina?> ObtenerAsync(int empresaId,int id,CancellationToken ct=default) =>
        Consulta(empresaId).SingleOrDefaultAsync(x=>x.Id==id,ct);

    public async Task<IReadOnlyList<CriterioCampanaPublica>> ListarPublicasAsync(int empresaId, DateTime utc,
        CancellationToken cancellationToken = default)
    {
        if (empresaId <= 0 || db.PublicStoreRegistryEmpresaId != empresaId)
            return Array.Empty<CriterioCampanaPublica>();

        // Sólo se desactiva el filtro de campañas privadas para esta proyección
        // explícitamente vinculada al tenant público verificado. Nunca se devuelve la entidad.
        var filas = await db.Set<CampanaVitrina>().IgnoreQueryFilters(["VitrinaTenant"])
            .AsNoTracking()
            .Where(x => x.EmpresaId == empresaId && x.Estado == EstadoCampanaVitrina.Publicada &&
                (x.Tipo == TipoSeccionVitrina.Oferta || x.Tipo == TipoSeccionVitrina.Descuento ||
                 x.Tipo == TipoSeccionVitrina.Promocion || x.Tipo == TipoSeccionVitrina.Temporada ||
                 x.Tipo == TipoSeccionVitrina.Liquidacion ||
                 (x.Tipo == TipoSeccionVitrina.MasVendido && x.Modo == ModoCampanaVitrina.Automatico &&
                  x.RankingDias >= 1 && x.RankingDias <= 365 && x.RankingCanal != null && x.RankingCriterio != null)) &&
                (x.InicioUtc == null || x.InicioUtc <= utc) && (x.FinUtc == null || utc < x.FinUtc))
            .OrderBy(x => x.Prioridad).ThenBy(x => x.Id).Take(CampanaVitrinaPolicy.MaxCampanas)
            .Select(x => new { x.Id, x.Tipo, x.Modo, x.Titulo, x.Limite, x.RankingDias, x.RankingCanal, x.RankingCriterio,
                SeleccionConfigurada = x.Productos.Any(p => p.EmpresaId == empresaId) ||
                    x.Categorias.Any(c => c.EmpresaId == empresaId),
                Productos = x.Productos.Where(p => p.EmpresaId == empresaId).Select(p => p.ProductoId).ToList(),
                Categorias = x.Categorias.Where(c => c.EmpresaId == empresaId &&
                    db.Set<Categoria>().Any(cat => cat.Id == c.CategoriaId && cat.Activa && !cat.Eliminada &&
                        EF.Property<int?>(cat, "EmpresaId") == empresaId)).Select(c => c.CategoriaId).ToList() })
            .AsSplitQuery().ToListAsync(cancellationToken);
        return filas.Select(x => new CriterioCampanaPublica(x.Id, x.Tipo, x.Modo, x.Titulo, x.Limite,
            x.Productos, x.Categorias, x.SeleccionConfigurada, x.RankingDias, x.RankingCanal, x.RankingCriterio)).ToList();
    }

    /// <summary>Devuelve sólo IDs de catálogo ordenados; no materializa clientes,
    /// ventas, facturas ni cifras privadas. Sin contadores persistidos ni caché separada.</summary>
    public async Task<IReadOnlyList<int>> ListarRankingAsync(int empresaId,CriterioCampanaPublica criterio,
        DateTime utc,string? moneda,CancellationToken cancellationToken=default)
    {
        if (empresaId<=0 || db.PublicStoreRegistryEmpresaId!=empresaId ||
            criterio.Tipo!=TipoSeccionVitrina.MasVendido || criterio.Modo!=ModoCampanaVitrina.Automatico ||
            !CampanaVitrinaPolicy.RankingValido(criterio.RankingDias,criterio.RankingCanal,criterio.RankingCriterio))
            return Array.Empty<int>();
        var importe=criterio.RankingCriterio==CriterioRankingVitrina.Importe;
        moneda=moneda?.Trim().ToUpperInvariant();
        if(importe && (moneda is null || moneda.Length!=3 || moneda.Any(c=>c<'A'||c>'Z')))
            return Array.Empty<int>();
        var desde=utc.AddDays(-criterio.RankingDias!.Value);
        // La venta confirmada es el único hecho comercial, no pedido/factura/cobro duplicados.
        var ventas=db.Set<Venta>().AsNoTracking().Where(v=>EF.Property<int?>(v,"EmpresaId")==empresaId &&
            !v.Eliminado && v.Estado==EstadoDocumento.Confirmada && v.FechaConfirmacion>=desde && v.FechaConfirmacion<utc);
        var facturas=db.Set<Factura>().AsNoTracking().Where(x=>EF.Property<int?>(x,"EmpresaId")==empresaId &&
            (x.Estado==EstadoFactura.Emitida || x.Estado==EstadoFactura.Pagada ||
             x.Estado==EstadoFactura.ParcialmentePagada || x.Estado==EstadoFactura.Vencida));
        if(importe)facturas=facturas.Where(x=>x.Moneda==moneda);
        ventas=ventas.Where(v=>facturas.Any(x=>x.VentaId==v.Id));

        // La clasificación web es la relación física reserva->pedido de checkout de la misma empresa.
        // No inferir el canal del nombre del cliente, referencia de texto ni estado de pago.
        var vinculos=from r in db.Set<ReservaInventario>().AsNoTracking()
                     join p in db.Set<PedidoVenta>().AsNoTracking() on r.PedidoVentaId equals (int?)p.Id
                     where EF.Property<int?>(r,"EmpresaId")==empresaId && EF.Property<int?>(p,"EmpresaId")==empresaId &&
                           r.VentaId.HasValue && p.Estado==EstadoPedidoVenta.Confirmado && p.MonedaCheckout!=null
                     select r.VentaId;
        if(criterio.RankingCanal==CanalRankingVitrina.Web)
            ventas=ventas.Where(v=>vinculos.Contains(v.Id));
        else if(criterio.RankingCanal==CanalRankingVitrina.ERP)
            ventas=ventas.Where(v=>!vinculos.Contains(v.Id));

        var productos=db.Set<Producto>().AsNoTracking().Where(x=>EF.Property<int?>(x,"EmpresaId")==empresaId &&
            x.Activo && !x.Eliminado);
        if(criterio.SeleccionConfigurada || criterio.Productos.Count>0 || criterio.Categorias.Count>0)
        {
            var ids=criterio.Productos.ToArray();var categorias=criterio.Categorias.ToArray();
            if(ids.Length==0 && categorias.Length==0)return Array.Empty<int>();
            productos=productos.Where(p=>ids.Contains(p.Id) || (p.CategoriaId.HasValue && categorias.Contains(p.CategoriaId.Value)));
        }

        // Referencias de devolución exactas a la venta y línea original. Se aplican las confirmadas
        // vigentes hasta la lectura, aunque la devolución sea posterior al corte de la venta.
        // No se suman notas de crédito monetarias, ni devoluciones borrador/anuladas.
        var devueltas=from r in db.Set<DevolucionCliente>().AsNoTracking()
                     join d in db.Set<DevolucionClienteDetalle>().AsNoTracking() on r.Id equals d.DevolucionClienteId
                     join v in ventas on r.VentaId equals v.Id
                     where r.Estado==EstadoDevolucionCliente.Confirmada && r.FechaConfirmacion.HasValue &&
                           r.FechaConfirmacion>=v.FechaConfirmacion && r.FechaConfirmacion<=utc
                     group d by new{r.VentaId,d.VentaDetalleId,d.ProductoId,Variante=d.ProductoVarianteId??0} into g
                     select new{g.Key.VentaId,g.Key.VentaDetalleId,g.Key.ProductoId,g.Key.Variante,Cantidad=g.Sum(d=>(long?)d.Cantidad)};

        var netas=from v in ventas
                  join d in db.Set<VentaDetalle>().AsNoTracking() on v.Id equals d.VentaId
                  join p in productos on d.ProductoId equals p.Id
                  join x in devueltas on new{VentaId=v.Id,VentaDetalleId=d.Id,d.ProductoId,Variante=d.ProductoVarianteId??0}
                      equals new{x.VentaId,x.VentaDetalleId,x.ProductoId,x.Variante} into dev
                  from r in dev.DefaultIfEmpty()
                  where EF.Property<int?>(d,"EmpresaId")==empresaId && d.Cantidad>0 && d.PrecioUnitario>=0
                  let saldo=(long)d.Cantidad-(r!.Cantidad??0L)
                  where saldo>0 && saldo<=d.Cantidad
                  // Importe de mercancía histórico neto de unidades devueltas, sin envío,
                  // impuestos ni descuentos globales no asignados por línea; no es cobranza.
                  // Forma distributiva: el proveedor MySQL elimina los paréntesis de (cantidad-retorno)*precio.
                  select new{d.ProductoId,Unidades=saldo,
                      Importe=(long)d.Cantidad*d.PrecioUnitario-(r!.Cantidad??0L)*d.PrecioUnitario};

        var ranking=netas.GroupBy(x=>x.ProductoId).Select(g=>new{ProductoId=g.Key,
            Unidades=g.Sum(x=>x.Unidades),Importe=g.Sum(x=>x.Importe)});
        return importe
            ? await ranking.Where(x=>x.Importe>0).OrderByDescending(x=>x.Importe).ThenBy(x=>x.ProductoId)
                .Select(x=>x.ProductoId).ToListAsync(cancellationToken)
            : await ranking.Where(x=>x.Unidades>0).OrderByDescending(x=>x.Unidades).ThenBy(x=>x.ProductoId)
                .Select(x=>x.ProductoId).ToListAsync(cancellationToken);
    }

    private IQueryable<Producto> Productos(int empresa) => db.Set<Producto>().AsNoTracking()
        .Where(x=>EF.Property<int?>(x,"EmpresaId")==empresa && !x.Eliminado);
    private IQueryable<Categoria> Categorias(int empresa) => db.Set<Categoria>().AsNoTracking()
        .Where(x=>EF.Property<int?>(x,"EmpresaId")==empresa && !x.Eliminada);

    private static async Task<List<ReferenciaCampanaVitrina>> ProyectarProductos(IQueryable<Producto> q,int empresa,CancellationToken ct)
    {
        var filas=await q.Select(x=>new {x.Id,x.Nombre,x.Activo,
            Variantes=x.Variantes.Where(v=>v.Activo&&!v.Eliminado&&EF.Property<int?>(v,"EmpresaId")==empresa).Select(v=>v.Id).ToList()})
            .ToListAsync(ct);
        return filas.Select(x=>new ReferenciaCampanaVitrina(x.Id,x.Nombre,x.Activo,x.Variantes)).ToList();
    }
    private static async Task<List<ReferenciaCampanaVitrina>> ProyectarCategorias(IQueryable<Categoria> q,CancellationToken ct)
    {
        var filas=await q.Select(x=>new {x.Id,x.Nombre,x.Activa}).ToListAsync(ct);
        return filas.Select(x=>new ReferenciaCampanaVitrina(x.Id,x.Nombre,x.Activa,Array.Empty<int>())).ToList();
    }
    public async Task<PagedResult<ReferenciaCampanaVitrina>> BuscarReferenciasAsync(int empresaId,bool productos,string termino,int pagina,int tamano,CancellationToken ct=default)
    {
        int total;
        List<ReferenciaCampanaVitrina> filas;
        if(productos)
        {
            var q=Productos(empresaId).Where(x=>x.Activo && (termino==""||x.Nombre.Contains(termino)));
            total=await q.CountAsync(ct);
            filas=await ProyectarProductos(q.OrderBy(x=>x.Nombre).ThenBy(x=>x.Id).Skip((pagina-1)*tamano).Take(tamano),empresaId,ct);
        }
        else
        {
            var q=Categorias(empresaId).Where(x=>x.Activa && (termino==""||x.Nombre.Contains(termino)));
            total=await q.CountAsync(ct);
            filas=await ProyectarCategorias(q.OrderBy(x=>x.Nombre).ThenBy(x=>x.Id).Skip((pagina-1)*tamano).Take(tamano),ct);
        }
        return new(){Items=filas,Page=pagina,PageSize=tamano,TotalCount=total};
    }
    public async Task<IReadOnlyList<ReferenciaCampanaVitrina>> LeerReferenciasAsync(int empresaId,bool productos,IReadOnlyList<int> ids,CancellationToken ct=default)
    {
        if(ids.Count==0)return Array.Empty<ReferenciaCampanaVitrina>();
        return productos
            ? await ProyectarProductos(Productos(empresaId).Where(x=>ids.Contains(x.Id)).OrderBy(x=>x.Id),empresaId,ct)
            : await ProyectarCategorias(Categorias(empresaId).Where(x=>ids.Contains(x.Id)).OrderBy(x=>x.Id),ct);
    }

    public async Task GuardarAsync(CampanaVitrina fila,long versionEsperada,Func<Task> auditoria,CancellationToken ct=default)
    {
        if(fila.EmpresaId<=0||fila.Id<0||versionEsperada<0||fila.Version!=versionEsperada+1||
            (fila.Id==0)!=(versionEsperada==0)||fila.Productos.Any(x=>x.EmpresaId!=fila.EmpresaId)||
            fila.Categorias.Any(x=>x.EmpresaId!=fila.EmpresaId))
            throw new InvalidOperationException("Autoridad de campaña inválida.");
        await using var tx=await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,ct);
        try
        {
            var productos=fila.Productos.Select(x=>x.ProductoId).ToArray();
            var categorias=fila.Categorias.Select(x=>x.CategoriaId).ToArray();
            if(productos.Distinct().Count()!=productos.Length || categorias.Distinct().Count()!=categorias.Length)
                throw new BusinessRuleException("Selección inválida.");
            if(await db.Set<Producto>().AsNoTracking().CountAsync(x=>productos.Contains(x.Id) &&
                EF.Property<int?>(x,"EmpresaId")==fila.EmpresaId && x.Activo && !x.Eliminado,ct)!=productos.Length ||
               await db.Set<Categoria>().AsNoTracking().CountAsync(x=>categorias.Contains(x.Id) &&
                EF.Property<int?>(x,"EmpresaId")==fila.EmpresaId && x.Activa && !x.Eliminada,ct)!=categorias.Length)
                throw new BusinessRuleException("La selección contiene referencias no disponibles en esta empresa.");
            if(fila.Id==0)
            {
                if(await db.Set<CampanaVitrina>().CountAsync(x=>x.EmpresaId==fila.EmpresaId,ct)>=CampanaVitrinaPolicy.MaxCampanas)
                    throw new BusinessRuleException("Se alcanzó el máximo de campañas.");
                db.Add(fila);
            }
            else
            {
                var actual=await db.Set<CampanaVitrina>().Include(x=>x.Productos).Include(x=>x.Categorias)
                    .SingleOrDefaultAsync(x=>x.EmpresaId==fila.EmpresaId&&x.Id==fila.Id,ct);
                if(actual is null || actual.Version!=versionEsperada)
                    throw new ConflictException("La campaña cambió; recarga antes de guardar.");
                db.Entry(actual).CurrentValues.SetValues(fila);
                foreach(var p in actual.Productos.Where(x=>!productos.Contains(x.ProductoId)).ToList()) db.Remove(p);
                foreach(var c in actual.Categorias.Where(x=>!categorias.Contains(x.CategoriaId)).ToList()) db.Remove(c);
                foreach(var p in productos.Except(actual.Productos.Select(x=>x.ProductoId)))
                    db.Add(new CampanaVitrinaProducto{EmpresaId=fila.EmpresaId,CampanaId=fila.Id,ProductoId=p});
                foreach(var c in categorias.Except(actual.Categorias.Select(x=>x.CategoriaId)))
                    db.Add(new CampanaVitrinaCategoria{EmpresaId=fila.EmpresaId,CampanaId=fila.Id,CategoriaId=c});
            }
            await db.SaveChangesAsync(ct);
            await auditoria();
            await tx.CommitAsync(ct);
        }
        catch(DbUpdateConcurrencyException)
        {throw new ConflictException("La campaña cambió; recarga antes de guardar.");}
        catch(DbUpdateException e) when(e.InnerException is MySqlException {Number:1062 or 1213 or 1205})
        {throw new ConflictException("La campaña cambió; recarga antes de guardar.");}
        catch(MySqlException e) when(e.Number is 1213 or 1205)
        {throw new ConflictException("La campaña cambió; recarga antes de guardar.");}
    }
}
