using Solqaryn.Application.DTOs;

namespace Solqaryn.Application.Interfaces;

public interface IConsultaTrazabilidadComercial
{
    Task<IReadOnlyList<PartidaComercialDto>?> ListarAsync(int varianteId, int almacenId,
        int? ubicacionId, int despuesDe, CancellationToken cancellationToken);
}
