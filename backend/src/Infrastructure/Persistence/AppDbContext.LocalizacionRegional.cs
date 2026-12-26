using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence;
public partial class AppDbContext
{
    private readonly Dictionary<object,LocalizacionRegionalEntrada> _localizacionesAutorizadas=new(ReferenceEqualityComparer.Instance);
    internal void AutorizarLocalizacion(ILocalizacionRegionalPropietario p,LocalizacionRegionalEntrada e)
    {
        _localizacionesAutorizadas[p]=e;
        p.PaisLocalizacionId=e.PaisId;p.IdiomaLocalizacionId=e.IdiomaId;p.ZonaHorariaLocalizacionId=e.ZonaHorariaId;
    }
    private void ValidarLocalizacionesRegionales()
    {
        if(!CommercialRequestRequiresTenant)return;
        foreach(var e in ChangeTracker.Entries().Where(e=>e.Entity is ILocalizacionRegionalPropietario&&e.State is EntityState.Added or EntityState.Modified))
        {
            var campos=new[]{"PaisLocalizacionId","IdiomaLocalizacionId","ZonaHorariaLocalizacionId"};
            if(!campos.Any(n=>e.State==EntityState.Added?e.Property(n).CurrentValue is not null:!Equals(e.Property(n).OriginalValue,e.Property(n).CurrentValue)))continue;
            if(!_localizacionesAutorizadas.TryGetValue(e.Entity,out var a)||!Equals(e.Property(campos[0]).CurrentValue,a.PaisId)||
                !Equals(e.Property(campos[1]).CurrentValue,a.IdiomaId)||!Equals(e.Property(campos[2]).CurrentValue,a.ZonaHorariaId))
                throw new ForbiddenAccessException("La localización exige referencias verificadas.");
        }
    }
}
