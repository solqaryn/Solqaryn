using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.ValueObjects;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Resolución interna a partir de referencias globales vigentes. No otorga acceso al propietario.</summary>
public sealed class DireccionGeograficaResolver(AppDbContext db):IDireccionGeograficaService
{
    public async Task<DireccionGeograficaSnapshot> ResolverAsync(DireccionGeograficaEntrada entrada,CancellationToken ct=default)
    {
        try{DireccionGeograficaSnapshot.ValidarForma(entrada);}
        catch(InvalidOperationException ex){throw new BusinessRuleException(ex.Message);}
        var pais=await db.Paises.AsNoTracking().Where(p=>p.Id==entrada.PaisId&&p.Activo)
            .Select(p=>new{p.Id,p.IsoAlfa2,p.Nombre}).SingleOrDefaultAsync(ct)
            ??throw new BusinessRuleException("Selecciona un país vigente.");
        var camino=new List<int>();var vistos=new HashSet<int>();string? divisionNombre=null,localidadNombre=null;
        var siguiente=entrada.DivisionId;int? ordenEsperado=null;
        while(siguiente is int id)
        {
            if(camino.Count>=50||!vistos.Add(id))throw new ConflictException("La jerarquía territorial no es válida.");
            var d=await (from division in db.DivisionesAdministrativas.AsNoTracking()
                         join nivel in db.NivelesDivisionAdministrativa.AsNoTracking() on division.NivelId equals nivel.Id
                         where division.Id==id&&division.PaisId==pais.Id&&nivel.PaisId==pais.Id&&division.Activa&&nivel.Activo
                         select new{division.Id,division.Nombre,division.PadreId,nivel.Orden}).SingleOrDefaultAsync(ct)
                         ??throw new BusinessRuleException("La división seleccionada no está vigente en ese país.");
            if(ordenEsperado.HasValue&&ordenEsperado!=d.Orden||(!d.PadreId.HasValue&&d.Orden!=1)||
                (d.PadreId.HasValue&&d.Orden<=1))throw new ConflictException("La jerarquía territorial no es coherente.");
            divisionNombre??=d.Nombre;camino.Add(d.Id);siguiente=d.PadreId;ordenEsperado=d.Orden-1;
        }
        if(entrada.LocalidadId is int localidad)
        {
            var l=await db.LocalidadesGeograficas.AsNoTracking()
                .Where(x=>x.Id==localidad&&x.PaisId==pais.Id&&x.DivisionId==entrada.DivisionId&&x.Activa)
                .Select(x=>x.Nombre).SingleOrDefaultAsync(ct)
                ??throw new BusinessRuleException("La localidad no pertenece a la división y país seleccionados.");
            localidadNombre=l;
        }
        camino.Reverse();
        return new(pais.Id,pais.IsoAlfa2,pais.Nombre,entrada.DivisionId,divisionNombre,entrada.LocalidadId,localidadNombre,
            Limpiar(entrada.Zona),Limpiar(entrada.CodigoPostal),Limpiar(entrada.Complemento),Array.AsReadOnly(camino.ToArray()));
    }
    public async Task AplicarAsync(IDireccionGeograficaPropietario propietario,DireccionGeograficaEntrada entrada,CancellationToken ct=default)
        =>db.AutorizarDireccionGeografica(propietario,await ResolverAsync(entrada,ct));
    public async Task AplicarCoberturaAsync(CostoEnvio tarifa,DireccionGeograficaEntrada entrada,CancellationToken ct=default)
        =>db.AutorizarCoberturaGeografica(tarifa,await ResolverAsync(entrada,ct));
    private static string? Limpiar(string? s)=>string.IsNullOrWhiteSpace(s)?null:s.Trim();
}
