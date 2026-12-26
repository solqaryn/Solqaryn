using Microsoft.EntityFrameworkCore;
using Solqaryn.Application.Exceptions;
using Solqaryn.Domain.Entities;
namespace Solqaryn.Infrastructure.Persistence;
public partial class AppDbContext
{
 private readonly Dictionary<ConfigEmpresa,(int Perfil,int? Sucursal)> _perfilesFiscalesAutorizados=new(ReferenceEqualityComparer.Instance);
 internal void AutorizarPerfilFiscal(ConfigEmpresa cfg,int perfil,int? sucursal)
 {
  if(AuthorizedEmpresaId!=cfg.EmpresaId||perfil<=0)throw new ForbiddenAccessException("Perfil fiscal sin empresa autorizada.");
  _perfilesFiscalesAutorizados[cfg]=(perfil,sucursal);
  cfg.PerfilFiscalRegionalId=perfil;cfg.SucursalFiscalId=sucursal;
 }
 private void ValidarPerfilesFiscales()
 {
  if(!CommercialRequestRequiresTenant)return;
  foreach(var e in ChangeTracker.Entries<ConfigEmpresa>().Where(e=>e.State is EntityState.Added or EntityState.Modified))
  {
   var p=e.Property(x=>x.PerfilFiscalRegionalId);
   var suc=e.Property(x=>x.SucursalFiscalId);
   if(e.State==EntityState.Added?p.CurrentValue is null&&suc.CurrentValue is null:Equals(p.OriginalValue,p.CurrentValue)&&Equals(suc.OriginalValue,suc.CurrentValue))continue;
   if(AuthorizedEmpresaId!=e.Entity.EmpresaId||!_perfilesFiscalesAutorizados.TryGetValue(e.Entity,out var perfil)||p.CurrentValue!=perfil.Perfil||suc.CurrentValue!=perfil.Sucursal)
    throw new ForbiddenAccessException("La selección fiscal exige una operación empresarial verificada.");
  }
 }
}
