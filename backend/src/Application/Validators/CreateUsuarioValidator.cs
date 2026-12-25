using FluentValidation;
using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Validators;

public class CreateUsuarioValidator : AbstractValidator<CreateUsuarioDto>
{
    public CreateUsuarioValidator()
    {
        RuleFor(x => x.NombreUsuario).NotEmpty().WithMessage("El nombre de usuario es obligatorio.").MaximumLength(100);
        RuleFor(x => x.NombreCompleto).NotEmpty().WithMessage("El nombre completo es obligatorio.").MaximumLength(150);
        RuleFor(x => x.Password).MinimumLength(8).WithMessage("La contraseña debe tener al menos 8 caracteres.");
        // El texto legado Rol no concede autoridad. Los servicios resuelven y verifican
        // el RolId explícito según el ámbito; el alta del administrador empresarial
        // resuelve internamente el rol institucional y no exige indicar un identificador.
        RuleFor(x => x.RolId).Must(id => !id.HasValue || id.Value > 0)
            .WithMessage("El identificador del rol, cuando se indique, debe ser positivo.");
    }
}
