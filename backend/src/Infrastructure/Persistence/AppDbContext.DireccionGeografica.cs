using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.ValueObjects;
namespace Solqaryn.Infrastructure.Persistence;
public partial class AppDbContext
{
    private sealed record DireccionAutorizada(int PaisId,int? DivisionId,int? LocalidadId,string? Zona,string? Postal);
    private readonly Dictionary<object,DireccionAutorizada> _direccionesAutorizadas=new(ReferenceEqualityComparer.Instance);

    // Sólo un servicio que ya obtuvo propietario y permiso efectivo puede registrar
    // la selección comprobada. No se autoriza el dueño mediante estos datos.
    internal void AutorizarDireccionGeografica(IDireccionGeograficaPropietario propietario,DireccionGeograficaSnapshot snapshot)
    {
        _direccionesAutorizadas[propietario]=new(snapshot.PaisId,snapshot.DivisionId,snapshot.LocalidadId,snapshot.Zona,snapshot.CodigoPostal);
        propietario.PaisDireccionId=snapshot.PaisId;propietario.DivisionDireccionId=snapshot.DivisionId;
        propietario.LocalidadDireccionId=snapshot.LocalidadId;propietario.ZonaDireccion=snapshot.Zona;
        propietario.CodigoPostalDireccion=snapshot.CodigoPostal;
    }

    private readonly Dictionary<object,(int Pais,int? Division,int? Localidad,string? Zona)> _coberturasAutorizadas=new(ReferenceEqualityComparer.Instance);
    internal void AutorizarCoberturaGeografica(CostoEnvio tarifa,DireccionGeograficaSnapshot snapshot)
    {
        _coberturasAutorizadas[tarifa]=(snapshot.PaisId,snapshot.DivisionId,snapshot.LocalidadId,snapshot.Zona);
        tarifa.PaisCoberturaId=snapshot.PaisId;tarifa.DivisionCoberturaId=snapshot.DivisionId;
        tarifa.LocalidadCoberturaId=snapshot.LocalidadId;tarifa.Zona=snapshot.Zona;
    }
    private void ValidarDireccionesGeograficas()
    {
        if(!CommercialRequestRequiresTenant)return;
        foreach(var e in ChangeTracker.Entries<CostoEnvio>().Where(e=>e.State is EntityState.Added or EntityState.Modified))
        {
            var t=e.Entity;
            var nombresCobertura=new[]{"PaisCoberturaId","DivisionCoberturaId","LocalidadCoberturaId","Zona"};
            if(!t.PaisCoberturaId.HasValue&&!e.Property(x=>x.PaisCoberturaId).OriginalValue.HasValue)continue;
            if(!nombresCobertura.Any(n=>e.State==EntityState.Added?e.Property(n).CurrentValue is not null:!Equals(e.Property(n).CurrentValue,e.Property(n).OriginalValue)))continue;
            if(!_coberturasAutorizadas.TryGetValue(t,out var a)||(t.PaisCoberturaId,t.DivisionCoberturaId,t.LocalidadCoberturaId,t.Zona)!=(a.Pais,a.Division,a.Localidad,a.Zona))
                throw new ForbiddenAccessException("La cobertura requiere selección geográfica verificada.");
        }
        var nombres=new[]{"PaisDireccionId","DivisionDireccionId","LocalidadDireccionId","ZonaDireccion","CodigoPostalDireccion"};
        foreach(var e in ChangeTracker.Entries().Where(e=>e.Entity is IDireccionGeograficaPropietario&&
            e.State is EntityState.Added or EntityState.Modified))
        {
            bool cambio=nombres.Any(n=>e.State==EntityState.Added?e.Property(n).CurrentValue is not null:
                !Equals(e.Property(n).CurrentValue,e.Property(n).OriginalValue));
            if(!cambio)continue;
            if(!_direccionesAutorizadas.TryGetValue(e.Entity,out var a)||
                !Equals(e.Property("PaisDireccionId").CurrentValue,a.PaisId)||
                !Equals(e.Property("DivisionDireccionId").CurrentValue,a.DivisionId)||
                !Equals(e.Property("LocalidadDireccionId").CurrentValue,a.LocalidadId)||
                !Equals(e.Property("ZonaDireccion").CurrentValue,a.Zona)||
                !Equals(e.Property("CodigoPostalDireccion").CurrentValue,a.Postal))
                throw new ForbiddenAccessException("La dirección geográfica requiere selección verificada.");
        }
    }
}
