using Microsoft.EntityFrameworkCore;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class TemaCalendarioRepository : ITemaCalendarioRepository
{
    private readonly AppDbContext _db;
    public TemaCalendarioRepository(AppDbContext db)=>_db=db;
    public Task<TemaCalendario?> ObtenerAsync(int? empresaId,CancellationToken ct=default)=>
        _db.Set<TemaCalendario>().AsNoTracking().SingleOrDefaultAsync(x=>x.Id==(empresaId??0)&&x.EmpresaId==empresaId,ct);

    public async Task GuardarAsync(TemaCalendario fila,long versionEsperada,Func<Task> auditoria,CancellationToken ct=default)
    {
        if(fila.Id!=(fila.EmpresaId??0)||fila.EmpresaId is <=0||fila.Version!=versionEsperada+1||versionEsperada<0)
            throw new InvalidOperationException("Autoridad de calendario inválida.");
        await using var tx=await _db.Database.BeginTransactionAsync(ct);
        try
        {
            if(versionEsperada==0)_db.Add(fila);
            else
            {
                _db.Attach(fila);
                var e=_db.Entry(fila);
                e.Property(x=>x.Version).OriginalValue=versionEsperada;
                e.Property(x=>x.Version).IsModified=true;
                e.Property(x=>x.ProgramacionesJson).IsModified=true;
                e.Property(x=>x.HistorialJson).IsModified=true;
                e.Property(x=>x.ActualizadaUtc).IsModified=true;
            }
            await _db.SaveChangesAsync(ct);
            await auditoria();
            await tx.CommitAsync(ct);
        }
        catch(DbUpdateConcurrencyException)
        { throw new ConflictException("El calendario cambió. Recarga la versión vigente."); }
        catch(DbUpdateException e) when(e.InnerException is MySqlException {Number:1062})
        { throw new ConflictException("El calendario cambió. Recarga la versión vigente."); }
    }
}
