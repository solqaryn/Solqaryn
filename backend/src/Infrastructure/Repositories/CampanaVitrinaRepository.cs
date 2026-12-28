using System.Data;
using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class CampanaVitrinaRepository(AppDbContext db):ICampanaVitrinaRepository
{
    private IQueryable<CampanaVitrina> Consulta(int empresa) =>
        db.Set<CampanaVitrina>().AsNoTracking().Where(x=>x.EmpresaId==empresa)
            .Include(x=>x.Productos).Include(x=>x.Categorias).AsSplitQuery();
    public async Task<IReadOnlyList<CampanaVitrina>> ListarAsync(int empresaId,CancellationToken ct=default) =>
        await Consulta(empresaId).OrderBy(x=>x.Prioridad).ThenBy(x=>x.Id).Take(CampanaVitrinaPolicy.MaxCampanas).ToListAsync(ct);
    public Task<CampanaVitrina?> ObtenerAsync(int empresaId,int id,CancellationToken ct=default) =>
        Consulta(empresaId).SingleOrDefaultAsync(x=>x.Id==id,ct);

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
