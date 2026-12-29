using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Common;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Identidad serial por partida original y evento explícito, no por coincidencia de variante.</summary>
public sealed class TransferenciaSerieCustodia(AppDbContext db, ITrazabilidadInventarioRepository catalogo) : ITransferenciaSerieCustodia
{
    private int Empresa()
    {
        if(db.AuthorizedEmpresaId is not int id || id<=0 || db.Database.CurrentTransaction is null)
            throw new ForbiddenAccessException("La custodia exige empresa y transacción autorizadas.");
        return id;
    }

    public async Task<IReadOnlyList<OpcionSerieTransferencia>> OpcionesAsync(int transferenciaId,int detalleId,int despuesDe,CancellationToken ct)
    {
        if(db.AuthorizedEmpresaId is not int empresa||empresa<=0)
            throw new ForbiddenAccessException("La consulta exige empresa autorizada.");
        if(transferenciaId<=0||detalleId<=0||despuesDe<0)
            throw new BusinessRuleException("La consulta de series no es válida.");
        return await db.Database.SqlQuery<OpcionSerieTransferencia>($"""
            SELECT p.Id AS PartidaId,s.Id AS SerieId,
              CASE WHEN s.Estado IN (4,5,6,7) THEN CONCAT('••••',RIGHT(s.NumeroSerie,LEAST(4,GREATEST(0,CHAR_LENGTH(s.NumeroSerie)-4)))) ELSE s.NumeroSerie END AS SerieVisible
            FROM TransferenciasInventario t
            JOIN TransferenciaInventarioDetalles d ON d.TransferenciaInventarioId=t.Id AND d.EmpresaId=t.EmpresaId
            JOIN ProductoVariantes v ON v.Id=d.ProductoVarianteId AND v.EmpresaId=t.EmpresaId AND v.ControlaNumeroSerie=1
            JOIN PartidasTrazabilidadComercial p ON p.EmpresaId=t.EmpresaId AND p.ProductoVarianteId=d.ProductoVarianteId
            JOIN SeriesInventario s ON s.Id=p.SerieInventarioId AND s.ProductoVarianteId=p.ProductoVarianteId
            LEFT JOIN TransicionesTrazabilidadComercial u ON u.Id=(
              SELECT MAX(z.Id) FROM TransicionesTrazabilidadComercial z WHERE z.EmpresaId=p.EmpresaId
                AND z.PartidaTrazabilidadComercialId=p.Id AND z.Etapa IN (13,14,15))
            LEFT JOIN MovimientosInventario m ON m.Id=u.MovimientoInventarioId AND m.EmpresaId=p.EmpresaId
            WHERE t.EmpresaId={empresa} AND t.Id={transferenciaId} AND d.Id={detalleId} AND p.Id>{despuesDe}
              AND ((t.Estado={EstadoTransferenciaInventario.Aprobada.ToString()} AND s.Estado=1 AND p.CantidadInicial=1
                AND NOT EXISTS(SELECT 1 FROM TransicionesTrazabilidadComercial e WHERE e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id AND e.Etapa=6)
                AND ((u.Id IS NULL AND p.AlmacenId=t.AlmacenOrigenId AND p.UbicacionAlmacenId <=> d.UbicacionOrigenId)
                  OR (u.Etapa IN (14,15) AND m.AlmacenId=t.AlmacenOrigenId AND m.UbicacionAlmacenId <=> d.UbicacionOrigenId)))
               OR (t.Estado IN ({EstadoTransferenciaInventario.EnTransito.ToString()},{EstadoTransferenciaInventario.Recibida.ToString()},{EstadoTransferenciaInventario.Cancelada.ToString()}) AND EXISTS(SELECT 1 FROM TransicionesTrazabilidadComercial e
                  JOIN MovimientosInventario k ON k.Id=e.MovimientoInventarioId AND k.EmpresaId=e.EmpresaId
                  WHERE e.EmpresaId=p.EmpresaId AND e.PartidaTrazabilidadComercialId=p.Id AND e.Etapa=13
                    AND e.DetalleOrigenId=d.Id AND k.TransferenciaInventarioId=t.Id)))
            ORDER BY p.Id LIMIT 100
            """).ToListAsync(ct);
    }

    private static bool Serial(TransferenciaInventarioDetalle d)=>d.ProductoVariante?.ControlaNumeroSerie==true;
    private static void Identificar(TransferenciaInventario t, IReadOnlyDictionary<int,IReadOnlyList<int>> selecciones)
    {
        if(selecciones.Count!=t.Detalles.Count||t.Detalles.Any(d=>!selecciones.ContainsKey(d.Id)))
            throw new BusinessRuleException("Informe exactamente los detalles serializados.");
        var todos=selecciones.Values.SelectMany(x=>x).ToArray();
        if(todos.Any(x=>x<=0)||todos.Distinct().Count()!=todos.Length)
            throw new BusinessRuleException("Las partidas de serie deben ser válidas y no se repiten.");
        foreach(var d in t.Detalles)
            if(selecciones[d.Id].Count!=(Serial(d)?d.CantidadDespachada:0))
                throw new BusinessRuleException("La selección debe identificar cada unidad despachada exactamente una vez.");
    }

    public async Task DespacharAsync(TransferenciaInventario t, DespacharTransferenciaInventarioDto dto)
    {
        if(!t.Detalles.Any(Serial)&&!dto.Detalles.Any(d=>d.PartidasSerieIds?.Count>0))return;
        var empresa=Empresa();
        var seleccion=dto.Detalles.ToDictionary(x=>x.DetalleId,x=>(IReadOnlyList<int>)(x.PartidasSerieIds??[]));
        Identificar(t,seleccion);
        // Dos detalles con la misma posición física no tienen Kardex individual distinguible.
        if(t.Detalles.Where(Serial).GroupBy(d=>(d.ProductoVarianteId,d.UbicacionOrigenId)).Any(g=>g.Count()>1)||
           t.Detalles.Where(Serial).GroupBy(d=>(d.ProductoVarianteId,d.UbicacionDestinoId)).Any(g=>g.Count()>1))
            throw new BusinessRuleException("Consolide los detalles serializados de una misma posición física.");
        if(t.Detalles.Any(Serial)) await db.SaveChangesAsync(); // persistir Kardex dentro de la transacción vigente
        foreach(var x in t.Detalles.SelectMany(d=>seleccion[d.Id].Select(p=>(d,p))).OrderBy(x=>x.p))
        {
            var (partida,custodia)=await BloquearAsync(empresa,x.p);
            if(partida.ProductoVarianteId!=x.d.ProductoVarianteId||partida.SerieInventarioId is not int serieId||
                !await UbicacionCustodiaSerie.CoincideAsync(db,partida,t.AlmacenOrigenId,x.d.UbicacionOrigenId))
                throw new BusinessRuleException("La partida no corresponde a la variante y ubicación de origen.");
            var serie=await SerieAsync(serieId,x.d.ProductoVarianteId);
            if(serie.Estado!=EstadoSerieInventario.Disponible)throw new BusinessRuleException("La serie no está disponible.");
            var movimiento=await MovimientoAsync(empresa,t,x.d,CausaMovimientoInventario.TransferenciaDespacho,true);
            Aplicar(empresa,partida,custodia,EtapaCustodiaComercial.DespachoTransferencia,x.d.Id,movimiento.Id);
            serie.MarcarEnTransito();
        }
    }

    public async Task RecibirAsync(TransferenciaInventario t, RecibirTransferenciaInventarioDto dto)
    {
        if(!t.Detalles.Any(Serial)&&!dto.Detalles.Any(d=>d.PartidasSerieIds?.Count>0))return;
        Empresa();
        var seleccion=dto.Detalles.ToDictionary(x=>x.DetalleId,x=>(IReadOnlyList<int>)(x.PartidasSerieIds??[]));
        Identificar(t,seleccion);
        // El contrato actual sólo mueve físicamente las recibidas. No inventamos
        // custodia de una unidad perdida/dañada/sobrante ni la hacemos disponible.
        if(t.Detalles.Where(Serial).Any(d=>d.CantidadRecibida!=d.CantidadDespachada||
            d.CantidadFaltante!=0||d.CantidadDanada!=0||d.CantidadSobrante!=0))
            throw new BusinessRuleException("La discrepancia serializada exige regularización individual; no puede cerrar como disponible.");
        await CompletarAsync(t,seleccion,EtapaCustodiaComercial.RecepcionTransferencia,CausaMovimientoInventario.TransferenciaRecepcion,false);
    }

    public async Task CancelarAsync(TransferenciaInventario t)
    {
        if(!t.Detalles.Any(Serial))return;
        var empresa=Empresa();
        var seleccion=new Dictionary<int,IReadOnlyList<int>>();
        foreach(var d in t.Detalles) seleccion[d.Id]=await DespachadasAsync(empresa,t,d);
        Identificar(t,seleccion);
        await CompletarAsync(t,seleccion,EtapaCustodiaComercial.CancelacionTransferencia,CausaMovimientoInventario.TransferenciaCancelacion,true);
    }

    public async Task VerificarReintentoAsync(TransferenciaInventario t, DespacharTransferenciaInventarioDto? despacho, RecibirTransferenciaInventarioDto? recepcion)
    {
        var empresa=Empresa();
        if(!t.Detalles.Any(Serial)&&!(despacho?.Detalles.Any(d=>d.PartidasSerieIds?.Count>0)??false)&&!(recepcion?.Detalles.Any(d=>d.PartidasSerieIds?.Count>0)??false)) return;
        var seleccion=despacho is not null?despacho.Detalles.ToDictionary(x=>x.DetalleId,x=>(IReadOnlyList<int>)(x.PartidasSerieIds??[])):
            recepcion!.Detalles.ToDictionary(x=>x.DetalleId,x=>(IReadOnlyList<int>)(x.PartidasSerieIds??[]));
        Identificar(t,seleccion);
        foreach(var d in t.Detalles)
            if(!seleccion[d.Id].Order().SequenceEqual((await DespachadasAsync(empresa,t,d)).Order()))
                throw new BusinessRuleException("La transferencia ya fue procesada con otras unidades.");
        if(despacho is not null&&despacho.Detalles.Any(x=>t.Detalles.Single(d=>d.Id==x.DetalleId).CantidadDespachada!=x.CantidadDespachada)||
           recepcion is not null&&recepcion.Detalles.Any(x=>{var d=t.Detalles.Single(d=>d.Id==x.DetalleId); return d.CantidadRecibida!=x.CantidadRecibida||d.CantidadFaltante!=x.CantidadFaltante||d.CantidadDanada!=x.CantidadDanada||d.CantidadSobrante!=x.CantidadSobrante;}))
            throw new BusinessRuleException("El reintento no coincide con las cantidades originales.");
    }

    private async Task CompletarAsync(TransferenciaInventario t, IReadOnlyDictionary<int,IReadOnlyList<int>> seleccion,
        EtapaCustodiaComercial etapa,CausaMovimientoInventario causa,bool origen)
    {
        var empresa=Empresa();
        foreach(var d in t.Detalles)
            if(!seleccion[d.Id].Order().SequenceEqual((await DespachadasAsync(empresa,t,d)).Order()))
                throw new BusinessRuleException("La recepción/cancelación no coincide con las unidades despachadas.");
        if(t.Detalles.Any(Serial)) await db.SaveChangesAsync(); // persistir Kardex dentro de la transacción vigente
        foreach(var x in t.Detalles.SelectMany(d=>seleccion[d.Id].Select(p=>(d,p))).OrderBy(x=>x.p))
        {
            var (partida,custodia)=await BloquearAsync(empresa,x.p);
            if(partida.SerieInventarioId is not int serieId||partida.ProductoVarianteId!=x.d.ProductoVarianteId)
                throw new BusinessRuleException("La serie no corresponde al detalle de transferencia.");
            var serie=await SerieAsync(serieId,x.d.ProductoVarianteId);
            var movimiento=await MovimientoAsync(empresa,t,x.d,causa,origen);
            Aplicar(empresa,partida,custodia,etapa,x.d.Id,movimiento.Id);
            serie.RecibirDeTransito();
        }
    }

    private Task<List<int>> DespachadasAsync(int empresa,TransferenciaInventario t,TransferenciaInventarioDetalle d)=>
        db.Database.SqlQuery<int>($"""
            SELECT e.PartidaTrazabilidadComercialId AS Value FROM TransicionesTrazabilidadComercial e
            JOIN MovimientosInventario m ON m.Id=e.MovimientoInventarioId AND m.EmpresaId=e.EmpresaId
            JOIN PartidasTrazabilidadComercial p ON p.Id=e.PartidaTrazabilidadComercialId AND p.EmpresaId=e.EmpresaId
            WHERE e.EmpresaId={empresa} AND e.Etapa=13 AND e.DetalleOrigenId={d.Id}
            AND m.TransferenciaInventarioId={t.Id} AND p.ProductoVarianteId={d.ProductoVarianteId}
            """).ToListAsync();

    private async Task<MovimientoInventario> MovimientoAsync(int empresa,TransferenciaInventario t,TransferenciaInventarioDetalle d,CausaMovimientoInventario causa,bool origen)
    {
        // El writer canónico debe haber persistido el movimiento real en la misma transacción.
        var almacen=origen?t.AlmacenOrigenId:t.AlmacenDestinoId;
        var ubicacion=origen?d.UbicacionOrigenId:d.UbicacionDestinoId;
        var m=await db.MovimientosInventario.AsNoTracking().SingleOrDefaultAsync(m=>EF.Property<int?>(m,"EmpresaId")==empresa&&
            m.TransferenciaInventarioId==t.Id&&m.Causa==causa&&m.ProductoVarianteId==d.ProductoVarianteId&&m.AlmacenId==almacen&&m.UbicacionAlmacenId==ubicacion);
        if(m is null||m.Cantidad!=d.CantidadDespachada)
            throw new BusinessRuleException("El movimiento físico no acredita las unidades de la transferencia.");
        return m;
    }
    private async Task<(PartidaTrazabilidadComercial,CustodiaTrazableComercial)> BloquearAsync(int empresa,int id)
    {
        var p=await db.PartidasTrazabilidadComercial.FromSqlInterpolated(
            $"SELECT p.* FROM PartidasTrazabilidadComercial p WHERE p.Id={id} AND p.EmpresaId={empresa} FOR UPDATE").SingleOrDefaultAsync()
            ??throw new BusinessRuleException("Partida no disponible en la empresa autorizada.");
        var c=new CustodiaTrazableComercial(p.Identidad,p.RecepcionCompraDetalleId,p.CantidadInicial);
        var eventos=await db.TransicionesTrazabilidadComercial.AsNoTracking().Where(e=>e.EmpresaId==empresa&&e.PartidaTrazabilidadComercialId==id).OrderBy(e=>e.Id).ToListAsync();
        if(eventos.Count==0||eventos[0].Evento!=c.Historial[0])throw new BusinessRuleException("Entrada individual no acreditada.");
        foreach(var e in eventos.Skip(1))c.Aplicar(p.Identidad,e.Evento);
        return(p,c);
    }
    private async Task<SerieInventario> SerieAsync(int id,int variante)
    {
        var s=await catalogo.GetSerieByIdAsync(id,true);
        if(s is null||s.ProductoVarianteId!=variante)throw new BusinessRuleException("Serie no disponible.");
        return s;
    }
    private void Aplicar(int empresa,PartidaTrazabilidadComercial p,CustodiaTrazableComercial c,EtapaCustodiaComercial etapa,int detalle,int movimiento)
    {
        var e=new EventoCustodiaComercial(etapa,detalle,1);
        try {if(!c.Aplicar(p.Identidad,e))throw new BusinessRuleException("La transición individual ya existe.");}
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        db.TransicionesTrazabilidadComercial.Add(new(empresa,p.Id,e,movimiento));
    }
}

/// <summary>La ubicación original es inmutable; la vigente proviene del último Kardex de transferencia individual.</summary>
internal static class UbicacionCustodiaSerie
{
    internal static async Task<bool> CoincideAsync(AppDbContext db,PartidaTrazabilidadComercial p,int? almacen,int? ubicacion,int? antesEvento=null)
    {
        if(!p.SerieInventarioId.HasValue) return p.AlmacenId==almacen&&p.UbicacionAlmacenId==ubicacion;
        var ultimo=await db.Database.SqlQuery<Posicion>($"""
            SELECT e.Etapa,m.AlmacenId,m.UbicacionAlmacenId FROM TransicionesTrazabilidadComercial e
            JOIN MovimientosInventario m ON m.Id=e.MovimientoInventarioId AND m.EmpresaId=e.EmpresaId
            WHERE e.EmpresaId={p.EmpresaId} AND e.PartidaTrazabilidadComercialId={p.Id} AND e.Etapa IN (13,14,15) AND ({antesEvento} IS NULL OR e.Id<{antesEvento})
            ORDER BY e.Id DESC LIMIT 1
            """).ToListAsync();
        if(ultimo.Count==0)return p.AlmacenId==almacen&&p.UbicacionAlmacenId==ubicacion;
        var u=ultimo.Single();return u.Etapa!=13&&u.AlmacenId==almacen&&u.UbicacionAlmacenId==ubicacion;
    }
    public sealed class Posicion{public int Etapa{get;set;}public int? AlmacenId{get;set;}public int? UbicacionAlmacenId{get;set;}}
}
