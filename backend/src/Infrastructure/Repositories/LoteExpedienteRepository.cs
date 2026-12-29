using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class LoteExpedienteRepository(AppDbContext db,IAuditoriaService auditoria):ILoteExpedienteRepository
{
    private int Scope(StorageTenantContext tenant)
    {
        if(db.AuthorizedEmpresaId is not int empresa || empresa!=tenant.EmpresaId||empresa<=0)
            throw new ForbiddenAccessException("El expediente requiere una empresa autorizada.");
        return empresa;
    }
    public async Task<bool> ExisteLoteAsync(StorageTenantContext tenant,int variante,int lote,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<int>($"""
            SELECT l.Id AS Value FROM LotesInventario l
            JOIN ProductoVariantes v ON v.Id=l.ProductoVarianteId
            WHERE v.EmpresaId={empresa} AND l.ProductoVarianteId={variante} AND l.Id={lote}
            """).AnyAsync(ct);
    }
    public async Task<IReadOnlyList<EventoExpedienteLote>> EventosAsync(StorageTenantContext tenant,int variante,int lote,int desdeEvento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EventoExpedienteLote>($"""
            SELECT p.EmpresaId,p.ProductoVarianteId AS VarianteId,p.LoteInventarioId AS LoteId,p.Id AS PartidaId,
            e.Id AS EventoId,e.Etapa,e.DetalleOrigenId,r.Id AS RecepcionId,d.Id AS RecepcionDetalleId,r.NumeroRecepcion,
            e.FechaCreacion AS FechaEventoUtc
            FROM PartidasTrazabilidadComercial p
            JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
            JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
            JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
            JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
            JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
            WHERE p.EmpresaId={empresa} AND p.ProductoVarianteId={variante} AND p.LoteInventarioId={lote} AND e.Id>{desdeEvento}
            ORDER BY e.Id LIMIT 100
            """).ToListAsync(ct);
    }
    public async Task<EventoExpedienteLote?> EventoAsync(StorageTenantContext tenant,int variante,int lote,int evento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EventoExpedienteLote>($"""
            SELECT p.EmpresaId,p.ProductoVarianteId AS VarianteId,p.LoteInventarioId AS LoteId,p.Id AS PartidaId,
            e.Id AS EventoId,e.Etapa,e.DetalleOrigenId,r.Id AS RecepcionId,d.Id AS RecepcionDetalleId,r.NumeroRecepcion,
            e.FechaCreacion AS FechaEventoUtc
            FROM PartidasTrazabilidadComercial p
            JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
            JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
            JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
            JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
            JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
            WHERE p.EmpresaId={empresa} AND p.ProductoVarianteId={variante} AND p.LoteInventarioId={lote} AND e.Id={evento}
            """).SingleOrDefaultAsync(ct);
    }
    public async Task<IReadOnlyList<EvidenciaLote>> EvidenciasAsync(StorageTenantContext tenant,int variante,int lote,int evento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EvidenciaLote>($"""
            SELECT * FROM LotesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={variante}
            AND LoteId={lote} AND EventoId={evento} ORDER BY FechaRegistroUtc,Id LIMIT 100
            """).ToListAsync(ct);
    }
    public async Task<EvidenciaLote?> ObtenerAsync(StorageTenantContext tenant,int variante,int lote,int evento,string id,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EvidenciaLote>($"""
            SELECT * FROM LotesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={variante}
            AND LoteId={lote} AND EventoId={evento} AND Id={id}
            """).SingleOrDefaultAsync(ct);
    }
    public async Task<EvidenciaLote> ReservarAsync(StorageTenantContext tenant,EventoExpedienteLote evento,EvidenciaLoteUpload upload,
        EvidenciaLotePreparada archivo,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        // Serializa únicamente la reserva de metadata por evento, sin tocar existencias, Kardex ni partidas.
        var lockIds=await db.Database.SqlQuery<int>($"""
            SELECT Id AS Value FROM TransicionesTrazabilidadComercial WHERE EmpresaId={empresa} AND Id={evento.EventoId}
            FOR UPDATE
            """).ToListAsync(ct);
        if(lockIds.Count!=1||await EventoAsync(tenant,evento.VarianteId,evento.LoteId,evento.EventoId,ct)!=evento)
            throw new BusinessRuleException("El evento no corresponde al lote.");
        var previo=await ObtenerAsync(tenant,evento.VarianteId,evento.LoteId,evento.EventoId,upload.Id,ct);
        if(previo is not null)
        {
            if(previo.ResponsableUsuarioId!=tenant.UsuarioId||previo.Tipo!=(int)upload.Tipo||previo.RetencionDias!=upload.RetencionDias||
               previo.Mime!=archivo.Mime||previo.Bytes!=archivo.Contenido.Length||previo.Sha256!=archivo.Sha256||previo.Estado is not (0 or 1))
                throw new ConflictException("La solicitud anterior no coincide o ya fue retirada.");
            await tx.CommitAsync(ct);return previo;
        }
        var colision=await db.Database.SqlQuery<int>($"""
            SELECT 1 AS Value FROM LotesExpedienteEvidencias WHERE EmpresaId={empresa} AND Id={upload.Id}
            """).AnyAsync(ct);
        if(colision)throw new ConflictException("La solicitud ya fue utilizada.");
        var count=await db.Database.SqlQuery<long>($"""
            SELECT COUNT(*) AS Value FROM LotesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={evento.VarianteId}
            AND LoteId={evento.LoteId} AND EventoId={evento.EventoId}
            """).SingleAsync(ct);
        if(count>=100)throw new BusinessRuleException("Límite de 100 registros de evidencia por evento.");
        var now=DateTime.UtcNow;var hasta=now.AddDays(upload.RetencionDias);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO LotesExpedienteEvidencias
            (EmpresaId,Id,VarianteId,LoteId,PartidaId,EventoId,Tipo,Etapa,DetalleOrigenId,RecepcionId,RecepcionDetalleId,NumeroRecepcion,
             FechaEventoUtc,FechaRegistroUtc,ResponsableUsuarioId,RetencionDias,RetenerHastaUtc,Mime,Bytes,Sha256,Estado)
            VALUES ({empresa},{upload.Id},{evento.VarianteId},{evento.LoteId},{evento.PartidaId},{evento.EventoId},{(int)upload.Tipo},
            {evento.Etapa},{evento.DetalleOrigenId},{evento.RecepcionId},{evento.RecepcionDetalleId},{evento.NumeroRecepcion},
            {evento.FechaEventoUtc},{now},{tenant.UsuarioId},{upload.RetencionDias},{hasta},{archivo.Mime},{archivo.Contenido.Length},{archivo.Sha256},0)
            """,ct);
        var nuevo=await ObtenerAsync(tenant,evento.VarianteId,evento.LoteId,evento.EventoId,upload.Id,ct)??throw new InvalidOperationException("Reserva no persistida.");
        await Auditar(AccionPermiso.Crear,"Reserva de evidencia privada de lote",nuevo);
        await tx.CommitAsync(ct);return nuevo;
    }
    public async Task<EvidenciaLote> ConfirmarAsync(StorageTenantContext tenant,EvidenciaLote e,Func<EvidenciaLote,CancellationToken,Task> subir,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();tenant.ExigirEmpresa(e.EmpresaId);
        // Lock only the reserved evidence row across the bounded provider call. No
        // withdrawal or concurrent retry can race a PUT into an already-retired key.
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var locked=await db.Database.SqlQuery<EvidenciaLote>($"""
            SELECT * FROM LotesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={e.VarianteId}
            AND LoteId={e.LoteId} AND EventoId={e.EventoId} AND Id={e.Id} FOR UPDATE
            """).ToListAsync(ct);
        var actual=locked.SingleOrDefault()??throw new BusinessRuleException("Evidencia no encontrada.");
        if(actual.ResponsableUsuarioId!=tenant.UsuarioId||actual.Sha256!=e.Sha256||actual.Bytes!=e.Bytes||actual.Mime!=e.Mime||actual.Estado is not (0 or 1))
            throw new ConflictException("La solicitud anterior no coincide o ya fue retirada.");
        if(actual.Estado==0)
        {
            await subir(actual,ct);
            if(await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE LotesExpedienteEvidencias SET Estado=1 WHERE EmpresaId={empresa} AND Id={e.Id} AND Estado=0
                """,ct)!=1)throw new ConflictException("La evidencia no pudo confirmarse.");
            actual=await ObtenerAsync(tenant,e.VarianteId,e.LoteId,e.EventoId,e.Id,ct)??throw new InvalidOperationException("Confirmación no persistida.");
            await Auditar(AccionPermiso.Crear,"Confirmación de evidencia privada de lote",actual);
        }
        await tx.CommitAsync(ct);return actual;
    }
    public async Task<EvidenciaLote> IniciarRetiroAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct)
    {
        if(evidencia.Estado is 2 or 3)return evidencia;
        if(evidencia.Estado==0&&evidencia.ResponsableUsuarioId!=tenant.UsuarioId)
            throw new ForbiddenAccessException("Sólo el responsable puede cancelar una carga pendiente.");
        if(evidencia.Estado==1&&DateTime.UtcNow<evidencia.RetenerHastaUtc)
            throw new BusinessRuleException("La retención de la evidencia todavía está vigente.");
        return await CambiarAsync(tenant,evidencia,evidencia.Estado,2,AccionPermiso.Anular,"Inicio de retiro de evidencia privada de lote",ct);
    }
    public Task<EvidenciaLote> TerminarRetiroAsync(StorageTenantContext tenant,EvidenciaLote evidencia,CancellationToken ct)
        =>CambiarAsync(tenant,evidencia,2,3,AccionPermiso.Anular,"Retiro verificado de evidencia privada de lote",ct);

    private async Task<EvidenciaLote> CambiarAsync(StorageTenantContext tenant,EvidenciaLote e,int desde,int hacia,AccionPermiso accion,string motivo,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();
        tenant.ExigirEmpresa(e.EmpresaId);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        var changed=await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE LotesExpedienteEvidencias SET Estado={hacia},
                RetiradoUtc=CASE WHEN {hacia}=3 THEN UTC_TIMESTAMP(6) ELSE NULL END
            WHERE EmpresaId={empresa} AND VarianteId={e.VarianteId} AND LoteId={e.LoteId} AND EventoId={e.EventoId}
              AND Id={e.Id} AND Estado={desde}
              AND ({desde}<>1 OR UTC_TIMESTAMP(6)>=RetenerHastaUtc)
            """,ct);
        var actual=await ObtenerAsync(tenant,e.VarianteId,e.LoteId,e.EventoId,e.Id,ct)??throw new BusinessRuleException("Evidencia no encontrada.");
        if(actual.Estado!=hacia)throw new ConflictException("El estado del expediente ha cambiado.");
        if(changed==1)await Auditar(accion,motivo,actual);
        await tx.CommitAsync(ct);return actual;
    }
    private Task Auditar(AccionPermiso accion,string motivo,EvidenciaLote e)=>auditoria.RegistrarEstrictoAsync(
        ModuloSistema.MovimientosInventario,accion,motivo,e.EventoId,"LoteExpedienteEvidencia",
        valoresNuevos:new { e.Id,e.VarianteId,e.LoteId,e.PartidaId,e.EventoId,e.Tipo,e.Estado },motivo:"Expediente documental; no cambia saldo ni Kardex");
}
