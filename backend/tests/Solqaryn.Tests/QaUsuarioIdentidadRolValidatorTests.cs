using Solqaryn.Application.DTOs;
using Solqaryn.Application.Validators;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaUsuarioIdentidadRolValidatorTests
{
    [Theory]
    [InlineData(9,"")]
    [InlineData(15,"Rol de QA personalizado")]
    [InlineData(null,"")]
    public void Formatos_Global_Y_Administrador_Empresarial_Aceptan_Rol_Dinamico(int? rolId,string rol)
    {
        var dto = new CreateUsuarioDto { NombreUsuario = "qa.fixture", NombreCompleto = "QA sintético",
            Password = "QaSynthetic!123", RolId = rolId, Rol = rol };
        Assert.True(new CreateUsuarioValidator().Validate(dto).IsValid);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Rechaza_Identificador_Imposible(int rolId)
    {
        var dto = new CreateUsuarioDto { NombreUsuario = "qa.fixture", NombreCompleto = "QA sintético",
            Password = "QaSynthetic!123", RolId = rolId, Rol = "" };
        Assert.Contains(new CreateUsuarioValidator().Validate(dto).Errors, e => e.PropertyName == nameof(CreateUsuarioDto.RolId));
    }
}
