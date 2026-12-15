using Solqaryn.API.Controllers;
using Solqaryn.API.Filters;
using Solqaryn.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using System.Reflection;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaCompraCalculoPermisoTests
{
    [Fact]
    public void Vista_previa_autorizada_por_crear_o_editar_sin_ampliar_escrituras()
    {
        var controller = typeof(ComprasController);
        Assert.NotNull(controller.GetCustomAttribute<AuthorizeAttribute>());
        var calcular = controller.GetMethod(nameof(ComprasController.Calcular))!;
        var permiso = Assert.Single(calcular.CustomAttributes.Where(a => a.AttributeType == typeof(RequiereAlgunoPermisoAttribute)));
        Assert.Equal((int)ModuloSistema.Compras, Convert.ToInt32(permiso.ConstructorArguments[0].Value));
        var acciones = ((IEnumerable<CustomAttributeTypedArgument>)permiso.ConstructorArguments[1].Value!).Select(a => Convert.ToInt32(a.Value)).ToArray();
        Assert.Equal(new[] { (int)AccionPermiso.Crear, (int)AccionPermiso.Editar }, acciones);
        Assert.Null(calcular.GetCustomAttribute<AllowAnonymousAttribute>());
        foreach (var (method, action) in new[] { (nameof(ComprasController.Create), AccionPermiso.Crear), (nameof(ComprasController.Update), AccionPermiso.Editar) })
        {
            var mutation = Assert.Single(controller.GetMethod(method)!.CustomAttributes.Where(a => a.AttributeType == typeof(RequierePermisoAttribute)));
            Assert.Equal((int)ModuloSistema.Compras, Convert.ToInt32(mutation.ConstructorArguments[0].Value));
            Assert.Equal((int)action, Convert.ToInt32(mutation.ConstructorArguments[1].Value));
        }
    }
}
