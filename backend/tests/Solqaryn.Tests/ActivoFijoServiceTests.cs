using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Enums;
using Xunit;

namespace Solqaryn.Tests;
public sealed class ActivoFijoServiceTests
{
    [Fact]
    public async Task SinEmpresaVerificada_NoConsultaNiMuta()
    {
        var repo=new Mock<IActivoFijoRepository>(MockBehavior.Strict);
        var scope=new Mock<IUsuarioScopeService>();var permisos=new Mock<IPermisoService>(MockBehavior.Strict);
        var audit=new Mock<IAuditoriaService>(MockBehavior.Strict);
        var servicio=new ActivoFijoService(repo.Object,scope.Object,permisos.Object,audit.Object);
        await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.PaginaAsync(1,1,20,null,CancellationToken.None));
        repo.VerifyNoOtherCalls();permisos.VerifyNoOtherCalls();audit.VerifyNoOtherCalls();
    }
}
