using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Repositories;

public sealed class SerieExpedienteRepository(AppDbContext db,IAuditoriaService auditoria,IPermisoService permisos):ISerieExpedienteRepository
{
    private int Scope(StorageTenantContext tenant)
    {
        if(db.AuthorizedEmpresaId is not int empresa || empresa!=tenant.EmpresaId||empresa<=0)
            throw new ForbiddenAccessException("El expediente requiere una empresa autorizada.");
        return empresa;
    }
    public async Task<IdentidadExpedienteSerie?> IdentidadAsync(StorageTenantContext tenant,int variante,int serie,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<IdentidadExpedienteSerie>($"""
            SELECT v.EmpresaId,s.ProductoVarianteId AS VarianteId,s.Id AS SerieId,s.LoteInventarioId AS LoteId,s.Estado,s.NumeroSerie
            FROM SeriesInventario s JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId AND v.EmpresaId={empresa}
            WHERE s.ProductoVarianteId={variante} AND s.Id={serie}
            """).SingleOrDefaultAsync(ct);
    }
    public async Task<IReadOnlyList<EventoExpedienteSerie>> EventosAsync(StorageTenantContext tenant,int variante,int serie,int desdeEvento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EventoExpedienteSerie>($"""
            SELECT p.EmpresaId,p.ProductoVarianteId AS VarianteId,p.SerieInventarioId AS SerieId,p.LoteInventarioId AS LoteId,p.Id AS PartidaId,
            e.Id AS EventoId,e.Etapa,e.DetalleOrigenId,r.Id AS RecepcionId,d.Id AS RecepcionDetalleId,r.NumeroRecepcion,e.FechaCreacion AS FechaEventoUtc,
            CASE WHEN e.Etapa IN (13,14,15) THEN m.TransferenciaInventarioId ELSE NULL END AS TransferenciaId,e.MovimientoInventarioId AS MovimientoId
            FROM PartidasTrazabilidadComercial p
            JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
            LEFT JOIN MovimientosInventario m ON m.Id=e.MovimientoInventarioId AND m.EmpresaId=p.EmpresaId
            JOIN SeriesInventario s ON s.Id=p.SerieInventarioId AND s.ProductoVarianteId=p.ProductoVarianteId
            JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
            JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
            JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
            LEFT JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
            WHERE p.EmpresaId={empresa} AND p.ProductoVarianteId={variante} AND p.SerieInventarioId={serie}
              AND p.CantidadInicial=1 AND (p.LoteInventarioId IS NULL OR l.Id IS NOT NULL) AND e.Id>{desdeEvento}
            ORDER BY e.Id LIMIT 100
            """).ToListAsync(ct);
    }
    public async Task<EventoExpedienteSerie?> EventoAsync(StorageTenantContext tenant,int variante,int serie,int evento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EventoExpedienteSerie>($"""
            SELECT p.EmpresaId,p.ProductoVarianteId AS VarianteId,p.SerieInventarioId AS SerieId,p.LoteInventarioId AS LoteId,p.Id AS PartidaId,
            e.Id AS EventoId,e.Etapa,e.DetalleOrigenId,r.Id AS RecepcionId,d.Id AS RecepcionDetalleId,r.NumeroRecepcion,e.FechaCreacion AS FechaEventoUtc,
            CASE WHEN e.Etapa IN (13,14,15) THEN m.TransferenciaInventarioId ELSE NULL END AS TransferenciaId,e.MovimientoInventarioId AS MovimientoId
            FROM PartidasTrazabilidadComercial p
            JOIN TransicionesTrazabilidadComercial e ON e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id
            LEFT JOIN MovimientosInventario m ON m.Id=e.MovimientoInventarioId AND m.EmpresaId=p.EmpresaId
            JOIN SeriesInventario s ON s.Id=p.SerieInventarioId AND s.ProductoVarianteId=p.ProductoVarianteId
            JOIN ProductoVariantes v ON v.Id=p.ProductoVarianteId AND v.EmpresaId=p.EmpresaId
            JOIN RecepcionCompraDetalles d ON d.Id=p.RecepcionCompraDetalleId AND d.EmpresaId=p.EmpresaId AND d.ProductoVarianteId=p.ProductoVarianteId
            JOIN RecepcionesCompra r ON r.Id=d.RecepcionCompraId AND r.EmpresaId=p.EmpresaId
            LEFT JOIN LotesInventario l ON l.Id=p.LoteInventarioId AND l.ProductoVarianteId=p.ProductoVarianteId
            WHERE p.EmpresaId={empresa} AND p.ProductoVarianteId={variante} AND p.SerieInventarioId={serie}
              AND p.CantidadInicial=1 AND (p.LoteInventarioId IS NULL OR l.Id IS NOT NULL) AND e.Id={evento}
            """).SingleOrDefaultAsync(ct);
    }
    public async Task<IReadOnlyList<EvidenciaSerie>> EvidenciasAsync(StorageTenantContext tenant,int variante,int serie,int evento,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EvidenciaSerie>($"""
            SELECT * FROM SeriesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={variante}
            AND SerieId={serie} AND EventoId={evento} ORDER BY FechaRegistroUtc,Id LIMIT 100
            """).ToListAsync(ct);
    }
    public async Task<EvidenciaSerie?> ObtenerAsync(StorageTenantContext tenant,int variante,int serie,int evento,string id,CancellationToken ct)
    {
        var empresa=Scope(tenant);
        return await db.Database.SqlQuery<EvidenciaSerie>($"""
            SELECT * FROM SeriesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={variante}
            AND SerieId={serie} AND EventoId={evento} AND Id={id}
            """).SingleOrDefaultAsync(ct);
    }
    public async Task<EvidenciaSerie> ReservarAsync(StorageTenantContext tenant,EventoExpedienteSerie evento,EvidenciaSerieUpload upload,
        EvidenciaLotePreparada archivo,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        // Lock the current unit plus its event before accepting metadata; no stock
        // or movement is mutated. Recheck post-sale permission in the transaction.
        await ExigirUnidadAsync(tenant,evento.VarianteId,evento.SerieId,true,ct);
        // Serializa únicamente la reserva de metadata por evento.
        var lockIds=await db.Database.SqlQuery<int>($"""
            SELECT Id AS Value FROM TransicionesTrazabilidadComercial WHERE EmpresaId={empresa} AND Id={evento.EventoId}
            FOR UPDATE
            """).ToListAsync(ct);
        if(lockIds.Count!=1||await EventoAsync(tenant,evento.VarianteId,evento.SerieId,evento.EventoId,ct)!=evento)
            throw new BusinessRuleException("El evento no corresponde a la unidad serializada.");
        var previo=await ObtenerAsync(tenant,evento.VarianteId,evento.SerieId,evento.EventoId,upload.Id,ct);
        if(previo is not null)
        {
            if(previo.ResponsableUsuarioId!=tenant.UsuarioId||previo.Tipo!=(int)upload.Tipo||previo.RetencionDias!=upload.RetencionDias||
               previo.Mime!=archivo.Mime||previo.Bytes!=archivo.Contenido.Length||previo.Sha256!=archivo.Sha256||previo.Estado is not (0 or 1))
                throw new ConflictException("La solicitud anterior no coincide o ya fue retirada.");
            await tx.CommitAsync(ct);return previo;
        }
        var colision=await db.Database.SqlQuery<int>($"""
            SELECT 1 AS Value FROM SeriesExpedienteEvidencias WHERE EmpresaId={empresa} AND Id={upload.Id}
            """).AnyAsync(ct);
        if(colision)throw new ConflictException("La solicitud ya fue utilizada.");
        var count=await db.Database.SqlQuery<long>($"""
            SELECT COUNT(*) AS Value FROM SeriesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={evento.VarianteId}
            AND SerieId={evento.SerieId} AND EventoId={evento.EventoId}
            """).SingleAsync(ct);
        if(count>=100)throw new BusinessRuleException("Límite de 100 registros de evidencia por evento.");
        var now=DateTime.UtcNow;var hasta=now.AddDays(upload.RetencionDias);
        await db.Database.ExecuteSqlInterpolatedAsync($"""
            INSERT INTO SeriesExpedienteEvidencias
            (EmpresaId,Id,VarianteId,SerieId,LoteId,PartidaId,EventoId,Tipo,Etapa,DetalleOrigenId,RecepcionId,RecepcionDetalleId,NumeroRecepcion,
             FechaEventoUtc,FechaRegistroUtc,ResponsableUsuarioId,RetencionDias,RetenerHastaUtc,Mime,Bytes,Sha256,Estado)
            VALUES ({empresa},{upload.Id},{evento.VarianteId},{evento.SerieId},{evento.LoteId},{evento.PartidaId},{evento.EventoId},{(int)upload.Tipo},
            {evento.Etapa},{evento.DetalleOrigenId},{evento.RecepcionId},{evento.RecepcionDetalleId},{evento.NumeroRecepcion},
            {evento.FechaEventoUtc},{now},{tenant.UsuarioId},{upload.RetencionDias},{hasta},{archivo.Mime},{archivo.Contenido.Length},{archivo.Sha256},0)
            """,ct);
        var nuevo=await ObtenerAsync(tenant,evento.VarianteId,evento.SerieId,evento.EventoId,upload.Id,ct)??throw new InvalidOperationException("Reserva no persistida.");
        await Auditar(AccionPermiso.Crear,"Reserva de evidencia privada de serie",nuevo);
        await tx.CommitAsync(ct);return nuevo;
    }
    public async Task<EvidenciaSerie> ConfirmarAsync(StorageTenantContext tenant,EvidenciaSerie e,Func<EvidenciaSerie,CancellationToken,Task> subir,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();tenant.ExigirEmpresa(e.EmpresaId);
        // Lock only the reserved evidence row across the bounded provider call. No
        // withdrawal or concurrent retry can race a PUT into an already-retired key.
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        await ExigirUnidadAsync(tenant,e.VarianteId,e.SerieId,true,ct);
        var locked=await db.Database.SqlQuery<EvidenciaSerie>($"""
            SELECT * FROM SeriesExpedienteEvidencias WHERE EmpresaId={empresa} AND VarianteId={e.VarianteId}
            AND SerieId={e.SerieId} AND EventoId={e.EventoId} AND Id={e.Id} FOR UPDATE
            """).ToListAsync(ct);
        var actual=locked.SingleOrDefault()??throw new BusinessRuleException("Evidencia no encontrada.");
        if(actual.ResponsableUsuarioId!=tenant.UsuarioId||actual.Sha256!=e.Sha256||actual.Bytes!=e.Bytes||actual.Mime!=e.Mime||actual.Estado is not (0 or 1))
            throw new ConflictException("La solicitud anterior no coincide o ya fue retirada.");
        if(actual.Estado==0)
        {
            await subir(actual,ct);
            if(await db.Database.ExecuteSqlInterpolatedAsync($"""
                UPDATE SeriesExpedienteEvidencias SET Estado=1 WHERE EmpresaId={empresa} AND Id={e.Id} AND Estado=0
                """,ct)!=1)throw new ConflictException("La evidencia no pudo confirmarse.");
            actual=await ObtenerAsync(tenant,e.VarianteId,e.SerieId,e.EventoId,e.Id,ct)??throw new InvalidOperationException("Confirmación no persistida.");
            await Auditar(AccionPermiso.Crear,"Confirmación de evidencia privada de serie",actual);
        }
        await tx.CommitAsync(ct);return actual;
    }
    public async Task<EvidenciaSerie> IniciarRetiroAsync(StorageTenantContext tenant,EvidenciaSerie evidencia,CancellationToken ct)
    {
        if(evidencia.Estado is 2 or 3)return evidencia;
        if(evidencia.Estado==0&&evidencia.ResponsableUsuarioId!=tenant.UsuarioId)
            throw new ForbiddenAccessException("Sólo el responsable puede cancelar una carga pendiente.");
        if(evidencia.Estado==1&&DateTime.UtcNow<evidencia.RetenerHastaUtc)
            throw new BusinessRuleException("La retención de la evidencia todavía está vigente.");
        return await CambiarAsync(tenant,evidencia,evidencia.Estado,2,AccionPermiso.Anular,"Inicio de retiro de evidencia privada de serie",ct);
    }
    public Task<EvidenciaSerie> TerminarRetiroAsync(StorageTenantContext tenant,EvidenciaSerie evidencia,CancellationToken ct)
        =>CambiarAsync(tenant,evidencia,2,3,AccionPermiso.Anular,"Retiro verificado de evidencia privada de serie",ct);

    private async Task<EvidenciaSerie> CambiarAsync(StorageTenantContext tenant,EvidenciaSerie e,int desde,int hacia,AccionPermiso accion,string motivo,CancellationToken ct)
    {
        var empresa=Scope(tenant);tenant.ExigirEscritura();
        tenant.ExigirEmpresa(e.EmpresaId);
        await using var tx=await db.Database.BeginTransactionAsync(ct);
        await ExigirUnidadAsync(tenant,e.VarianteId,e.SerieId,false,ct);
        var changed=await db.Database.ExecuteSqlInterpolatedAsync($"""
            UPDATE SeriesExpedienteEvidencias SET Estado={hacia},
                RetiradoUtc=CASE WHEN {hacia}=3 THEN UTC_TIMESTAMP(6) ELSE NULL END
            WHERE EmpresaId={empresa} AND VarianteId={e.VarianteId} AND SerieId={e.SerieId} AND EventoId={e.EventoId}
              AND Id={e.Id} AND Estado={desde}
              AND ({desde}<>1 OR UTC_TIMESTAMP(6)>=RetenerHastaUtc)
            """,ct);
        var actual=await ObtenerAsync(tenant,e.VarianteId,e.SerieId,e.EventoId,e.Id,ct)??throw new BusinessRuleException("Evidencia no encontrada.");
        if(actual.Estado!=hacia)throw new ConflictException("El estado del expediente ha cambiado.");
        if(changed==1)await Auditar(accion,motivo,actual);
        await tx.CommitAsync(ct);return actual;
    }
    private async Task ExigirUnidadAsync(StorageTenantContext t,int variante,int serie,bool anexar,CancellationToken ct)
    {
        var empresa=Scope(t);
        var estados=await db.Database.SqlQuery<int>($"""
            SELECT s.Estado AS Value FROM SeriesInventario s
            JOIN ProductoVariantes v ON v.Id=s.ProductoVarianteId AND v.EmpresaId={empresa}
            WHERE s.Id={serie} AND s.ProductoVarianteId={variante}
            FOR UPDATE
            """).ToListAsync(ct);
        if(estados.Count!=1)throw new ForbiddenAccessException("Unidad no disponible en la empresa autorizada.");
        if(anexar && ((EstadoSerieInventario)estados[0] is EstadoSerieInventario.Baja or EstadoSerieInventario.DevueltaProveedor))
            throw new ForbiddenAccessException("La unidad sólo admite consulta y retiro sujeto a retención.");
        if((EstadoSerieInventario)estados[0] is EstadoSerieInventario.Vendida or EstadoSerieInventario.EnCuarentena or EstadoSerieInventario.Baja)
            await permisos.VerificarPermisoAsync(empresa,ModuloSistema.Ventas,AccionPermiso.Ver);
    }
    private Task Auditar(AccionPermiso accion,string motivo,EvidenciaSerie e)=>auditoria.RegistrarEstrictoAsync(
        ModuloSistema.MovimientosInventario,accion,motivo,e.EventoId,"SerieExpedienteEvidencia",
        valoresNuevos:new { e.Id,e.VarianteId,e.SerieId,e.LoteId,e.PartidaId,e.EventoId,e.Tipo,e.Estado },motivo:"Expediente documental; no cambia saldo ni Kardex");
}
