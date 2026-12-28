using System.Data;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Common;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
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
                 x.Tipo == TipoSeccionVitrina.Liquidacion) &&
                (x.InicioUtc == null || x.InicioUtc <= utc) && (x.FinUtc == null || utc < x.FinUtc))
            .OrderBy(x => x.Prioridad).ThenBy(x => x.Id).Take(CampanaVitrinaPolicy.MaxCampanas)
            .Select(x => new { x.Id, x.Tipo, x.Modo, x.Titulo, x.Limite,
                SeleccionConfigurada = x.Productos.Any(p => p.EmpresaId == empresaId) ||
                    x.Categorias.Any(c => c.EmpresaId == empresaId),
                Productos = x.Productos.Where(p => p.EmpresaId == empresaId).Select(p => p.ProductoId).ToList(),
                Categorias = x.Categorias.Where(c => c.EmpresaId == empresaId &&
                    db.Set<Categoria>().Any(cat => cat.Id == c.CategoriaId && cat.Activa && !cat.Eliminada &&
                        EF.Property<int?>(cat, "EmpresaId") == empresaId)).Select(c => c.CategoriaId).ToList() })
            .AsSplitQuery().ToListAsync(cancellationToken);
        return filas.Select(x => new CriterioCampanaPublica(x.Id, x.Tipo, x.Modo, x.Titulo, x.Limite,
            x.Productos, x.Categorias, x.SeleccionConfigurada)).ToList();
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
