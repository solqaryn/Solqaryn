using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using System.Data;
using MySql.Data.MySqlClient;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Enums;

namespace Solqaryn.Infrastructure.Repositories;

public class CompraDocumentoRepository : ICompraDocumentoRepository, ICompraDocumentoReservaRepository
{
    private readonly AppDbContext _context;
    private readonly IAuditoriaService? _auditoria;

    public CompraDocumentoRepository(AppDbContext context, IAuditoriaService? auditoria = null)
    {
        _context = context;
        _auditoria = auditoria;
    }

    public async Task<List<CompraDocumento>> GetByCompraIdAsync(int compraId) =>
        await _context.CompraDocumentos
            .IgnoreQueryFilters(new[]{QaCommercialOwnershipV1.SoftDeleteFilter})
            .Where(d => d.CompraId == compraId && (!d.Eliminado || d.EstadoCarga==2))
            .OrderByDescending(d => d.FechaCreacion)
            .ToListAsync();

    public async Task<CompraDocumento?> GetByIdAsync(int compraId, int documentoId) =>
        await _context.CompraDocumentos
            .FirstOrDefaultAsync(d => d.Id == documentoId && d.CompraId == compraId);

    public async Task<CompraDocumento?> GetRetiradoParaLimpiezaAsync(int compraId, int documentoId)
    {
        var owner = _context.AuthorizedEmpresaId;
        if (owner is not > 0) return null;
        return await _context.CompraDocumentos
            .IgnoreQueryFilters(new[] { QaCommercialOwnershipV1.SoftDeleteFilter })
            .AsNoTracking()
            .SingleOrDefaultAsync(d => d.Id == documentoId && d.CompraId == compraId &&
                d.Eliminado && EF.Property<int?>(d, "EmpresaId") == owner);
    }

    public async Task<int> CountByCompraIdAsync(int compraId) =>
        await _context.CompraDocumentos.CountAsync(d => d.CompraId == compraId);

    public async Task AddAsync(CompraDocumento documento) =>
        await _context.CompraDocumentos.AddAsync(documento);

    public void Update(CompraDocumento documento) =>
        _context.CompraDocumentos.Update(documento);

    public async Task<bool> SaveChangesAsync() =>
        await _context.SaveChangesAsync() > 0;

    private void Scope(StorageTenantContext t,int compraId)
    {
        t.ExigirEscritura();
        if(t.EmpresaId<=0||t.UsuarioId<=0||compraId<=0||_context.AuthorizedEmpresaId!=t.EmpresaId)
            throw new ForbiddenAccessException("Compra no autorizada para reserva documental.");
        if(_auditoria is null)throw new InvalidOperationException("La auditoría estricta es obligatoria.");
    }

    // Same database lock discipline as the existing patrimonial reserve/confirm flow.
    // Never reuse an ambient transaction: the reservation commit must precede the PUT.
    private async Task<T> Tx<T>(StorageTenantContext t,int compraId,Func<CancellationToken,Task> autorizar,
        Func<Task<T>> operation,CancellationToken ct)
    {
        Scope(t,compraId);
        if(_context.Database.CurrentTransaction is not null)
            throw new InvalidOperationException("Reserva documental requiere transacción independiente.");
        await using var tx=await _context.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted,ct);
        try
        {
            await using(var cmd=_context.Database.GetDbConnection().CreateCommand())
            {
                cmd.Transaction=tx.GetDbTransaction();
                cmd.CommandText="SELECT Id FROM Compras WHERE EmpresaId=@e AND Id=@c AND Eliminado=0 FOR UPDATE";
                var e=cmd.CreateParameter();e.ParameterName="@e";e.Value=t.EmpresaId;cmd.Parameters.Add(e);
                var c=cmd.CreateParameter();c.ParameterName="@c";c.Value=compraId;cmd.Parameters.Add(c);
                if(Convert.ToInt32(await cmd.ExecuteScalarAsync(ct))!=compraId)
                    throw new ForbiddenAccessException("Compra no disponible para reserva documental.");
            }
            await autorizar(ct);Scope(t,compraId);
            var result=await operation();
            await tx.CommitAsync(ct);
            return result;
        }
        catch(DbUpdateException ex) when(ex.InnerException is MySqlException mysql && mysql.Number==1062 &&
            mysql.Message.Contains("UX_CompraDocumentos_Empresa_OperacionCarga",StringComparison.Ordinal))
        {
            _context.ChangeTracker.Clear();
            throw new ConflictException("La operación documental ya está registrada; recarga antes de reintentar.");
        }
        catch(MySqlException ex) when(ex.Number is 1205 or 1213)
        {
            _context.ChangeTracker.Clear();
            throw new ConflictException("El comprobante está siendo actualizado; recarga antes de reintentar.");
        }
        catch
        {
            // A lost commit acknowledgment is never a reason to delete R2. The
            // independently committed reservation allows the same request to resume.
            _context.ChangeTracker.Clear();
            throw;
        }
    }

    private IQueryable<CompraDocumento> Propios(StorageTenantContext t)=>
        _context.CompraDocumentos.IgnoreQueryFilters(new[]{QaCommercialOwnershipV1.SoftDeleteFilter})
            .AsNoTracking().Where(d=>EF.Property<int?>(d,"EmpresaId")==t.EmpresaId);

    private static bool Misma(CompraDocumento a,CompraDocumento b)=>
        a.CompraId==b.CompraId&&a.CreadoPorUsuarioId==b.CreadoPorUsuarioId&&
        a.NombreOriginal==b.NombreOriginal&&a.ContentType==b.ContentType&&a.SizeBytes==b.SizeBytes&&
        a.OperacionCarga==b.OperacionCarga&&a.Sha256==b.Sha256&&a.PublicId==b.PublicId&&a.Url==b.Url&&
        a.ResourceType==b.ResourceType;

    private static void ValidarCandidato(StorageTenantContext t,CompraDocumento row)
    {
        if(row.CreadoPorUsuarioId!=t.UsuarioId||row.OperacionCarga is null||
            !Guid.TryParseExact(row.OperacionCarga,"N",out var id)||id==Guid.Empty||id.ToString("N")!=row.OperacionCarga||
            row.Sha256 is null||!System.Text.RegularExpressions.Regex.IsMatch(row.Sha256,@"\A[A-F0-9]{64}\z")||
            row.ResourceType!="r2-private"||row.Url!="r2-private:v1:"+row.PublicId||
            row.EstadoCarga!=0||row.Eliminado||row.SizeBytes is <=0 or >10*1024*1024)
            throw new ConflictException("Reserva documental no válida.");
    }

    private async Task Audit(StorageTenantContext tenant,CompraDocumento row,string mensaje,object? anterior=null)
    {
        var registros=_context.RegistrosAuditoria.AsNoTracking().Where(a=>
            a.EmpresaId==tenant.EmpresaId&&a.UsuarioId==tenant.UsuarioId&&
            a.AmbitoAutoridad==AmbitoAutorizacion.Empresa&&a.OrigenAutorizacion==OrigenAutorizacion.MembresiaEmpresa&&a.Modulo==ModuloSistema.Compras&&
            a.Accion==AccionPermiso.Editar&&a.Entidad=="CompraDocumento"&&a.ReferenciaId==row.Id&&
            a.Descripcion==mensaje&&a.Resultado=="Exito");
        var antes=await registros.CountAsync();
        await _auditoria!.RegistrarEstrictoAsync(ModuloSistema.Compras,AccionPermiso.Editar,mensaje,row.Id,
            entidad:"CompraDocumento",valoresAnteriores:anterior,
            valoresNuevos:new { row.CompraId,row.NombreOriginal,row.ContentType,row.SizeBytes,row.EstadoCarga,row.Eliminado });
        if(await registros.CountAsync()!=antes+1)
            throw new ConflictException("No se confirmó la entrada de auditoría documental.");
    }

    private Task<string> NumeroCompra(StorageTenantContext t,int compraId,CancellationToken ct)=>
        _context.Compras.AsNoTracking().Where(c=>c.Id==compraId&&EF.Property<int?>(c,"EmpresaId")==t.EmpresaId)
            .Select(c=>c.NumeroCompra).SingleAsync(ct);

    public Task<CompraDocumento> ReservarAsync(StorageTenantContext t,CompraDocumento candidato,
        Func<CancellationToken,Task> autorizar,CancellationToken ct)
    {
        ValidarCandidato(t,candidato);
        return Tx(t,candidato.CompraId,autorizar,async()=>
        {
            var anterior=await Propios(t).SingleOrDefaultAsync(d=>d.OperacionCarga==candidato.OperacionCarga,ct);
            if(anterior is not null)
            {
                if(!Misma(anterior,candidato)||anterior.Eliminado||anterior.EstadoCarga is not(0 or 1))
                    throw new ConflictException("Operación documental incompatible o retirada.");
                return anterior;
            }
            if(await Propios(t).CountAsync(d=>d.CompraId==candidato.CompraId&&!d.Eliminado,ct)>=10)
                throw new BusinessRuleException("Una compra puede tener como máximo 10 comprobantes adjuntos.");
            await _context.CompraDocumentos.AddAsync(candidato,ct);
            _context.Entry(candidato).Property("EmpresaId").CurrentValue=t.EmpresaId;
            if(await _context.SaveChangesAsync(ct)<=0||candidato.Id<=0)
                throw new ConflictException("No se confirmó la reserva de comprobante.");
            await Audit(t,candidato,"Reserva de comprobante privado de compra.");
            return candidato;
        },ct);
    }

    public Task<CompraDocumento> ConfirmarAsync(StorageTenantContext t,CompraDocumento reserva,
        Func<CompraDocumento,CancellationToken,Task> subir,Func<CancellationToken,Task> autorizar,CancellationToken ct)=>
        Tx(t,reserva.CompraId,autorizar,async()=>
        {
            var anterior=await Propios(t).SingleOrDefaultAsync(d=>d.CompraId==reserva.CompraId&&d.Id==reserva.Id,ct);
            if(anterior is null||!Misma(anterior,reserva)||anterior.OperacionCarga is null||
                anterior.CreadoPorUsuarioId!=t.UsuarioId||anterior.Eliminado||anterior.EstadoCarga is not(0 or 1))
                throw new ConflictException("Reserva documental incompatible.");
            if(anterior.EstadoCarga==1)return anterior;
            await subir(anterior,ct);await autorizar(ct);Scope(t,reserva.CompraId);
            if(await _context.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE CompraDocumentos SET EstadoCarga=1 WHERE EmpresaId={t.EmpresaId} AND CompraId={reserva.CompraId} AND Id={reserva.Id} AND EstadoCarga=0 AND Eliminado=0",ct)!=1)
                throw new ConflictException("La carga de comprobante no pudo confirmarse.");
            var confirmado=await Propios(t).SingleAsync(d=>d.CompraId==reserva.CompraId&&d.Id==reserva.Id,ct);
            await Audit(t,confirmado,"Comprobante adjuntado a la compra "+(await NumeroCompra(t,reserva.CompraId,ct))+": "+confirmado.NombreOriginal+".",
                new{anterior.EstadoCarga,anterior.Eliminado});
            return confirmado;
        },ct);

    public Task<CompraDocumento?> IniciarRetiroAsync(StorageTenantContext t,int compraId,int documentoId,
        Func<CancellationToken,Task> autorizar,CancellationToken ct)=>
        Tx<CompraDocumento?>(t,compraId,autorizar,async()=>
        {
            var anterior=await Propios(t).SingleOrDefaultAsync(d=>d.CompraId==compraId&&d.Id==documentoId,ct);
            if(anterior is null)return null;
            if(anterior.OperacionCarga is null||anterior.EstadoCarga is <0 or >3)
                throw new ConflictException("Reserva documental incompatible con retiro.");
            if(anterior.Eliminado)
            {
                if(anterior.EstadoCarga is not(2 or 3))throw new ConflictException("Estado de retiro inconsistente.");
                return anterior;
            }
            if(anterior.EstadoCarga is not(0 or 1))throw new ConflictException("Estado de carga inconsistente.");
            if(await _context.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE CompraDocumentos SET EstadoCarga=2, Eliminado=1, FechaEliminacion=UTC_TIMESTAMP(6), EliminadoPorUsuarioId={t.UsuarioId} WHERE EmpresaId={t.EmpresaId} AND CompraId={compraId} AND Id={documentoId} AND EstadoCarga IN (0,1) AND Eliminado=0",ct)!=1)
                throw new ConflictException("Retiro de comprobante no confirmado.");
            var retirado=await Propios(t).SingleAsync(d=>d.CompraId==compraId&&d.Id==documentoId,ct);
            await Audit(t,retirado,"Comprobante retirado de la compra "+(await NumeroCompra(t,compraId,ct))+": "+retirado.NombreOriginal+".",
                new{anterior.EstadoCarga,anterior.Eliminado});
            return retirado;
        },ct);
    public async Task TerminarRetiroAsync(StorageTenantContext t,CompraDocumento retiro,
        Func<CancellationToken,Task> autorizar,CancellationToken ct)
    {
        await Tx(t,retiro.CompraId,autorizar,async()=>
        {
            var anterior=await Propios(t).SingleOrDefaultAsync(d=>d.CompraId==retiro.CompraId&&d.Id==retiro.Id,ct);
            if(anterior is null||!Misma(anterior,retiro)||!anterior.Eliminado||anterior.EstadoCarga is not(2 or 3))
                throw new ConflictException("Retiro documental incompatible.");
            if(anterior.EstadoCarga==3)return true;
            if(await _context.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE CompraDocumentos SET EstadoCarga=3 WHERE EmpresaId={t.EmpresaId} AND CompraId={retiro.CompraId} AND Id={retiro.Id} AND EstadoCarga=2 AND Eliminado=1",ct)!=1)
                throw new ConflictException("El retiro físico no pudo registrarse.");
            var final=await Propios(t).SingleAsync(d=>d.CompraId==retiro.CompraId&&d.Id==retiro.Id,ct);
            await Audit(t,final,"Retiro físico de comprobante privado confirmado.",
                new{anterior.EstadoCarga,anterior.Eliminado});
            return true;
        },ct);
    }
}
