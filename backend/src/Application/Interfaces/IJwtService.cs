using Solqaryn.Domain.Entities;

namespace Solqaryn.Application.Interfaces;

public interface IJwtService
{
    (string Token, DateTime ExpiraEn) GenerarToken(Usuario usuario);
    (string Token, DateTime ExpiraEn) GenerarTokenPlataforma(Usuario usuario, UsuarioScopeActual contexto) => throw new NotSupportedException();
    (string Token, DateTime ExpiraEn) GenerarTokenRevision(Usuario usuario, UsuarioTenantScopeActual contexto, SesionRevisionPlataforma sesion) => throw new NotSupportedException();
    (string Token, DateTime ExpiraEn) GenerarTokenEmpresa(Usuario usuario, UsuarioTenantScopeActual contexto);
}
