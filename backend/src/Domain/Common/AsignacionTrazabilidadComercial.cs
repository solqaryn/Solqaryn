using System.Collections.ObjectModel;

namespace Solqaryn.Domain.Common;

/// <summary>Identidad física seleccionada para una operación comercial.
/// La comprobación de propiedad, ubicación y saldo se realiza sobre las filas bloqueadas.</summary>
public readonly record struct PartidaTrazableComercial(int? LoteId, int? SerieId, int Cantidad);

public sealed class AsignacionTrazabilidadComercial
{
    private AsignacionTrazabilidadComercial(PartidaTrazableComercial[] partidas)
        => Partidas = Array.AsReadOnly(partidas);

    public ReadOnlyCollection<PartidaTrazableComercial> Partidas { get; }

    public static AsignacionTrazabilidadComercial Crear(bool controlaLote, bool controlaSerie,
        int cantidadFisica, IEnumerable<PartidaTrazableComercial> partidas)
    {
        ArgumentNullException.ThrowIfNull(partidas);
        if (cantidadFisica <= 0)
            throw new ArgumentOutOfRangeException(nameof(cantidadFisica));
        var entrada = partidas.ToArray();
        if (!controlaLote && !controlaSerie)
        {
            if (entrada.Length != 0)
                throw new InvalidOperationException("Una variante sin trazabilidad no admite lotes ni series.");
            return new AsignacionTrazabilidadComercial(entrada);
        }
        if (entrada.Length == 0)
            throw new InvalidOperationException("Seleccione los identificadores de trazabilidad.");
        var series = new HashSet<int>();
        var lotes = new HashSet<int>();
        long total = 0;
        foreach (var partida in entrada)
        {
            if (partida.Cantidad <= 0 || controlaLote != partida.LoteId.HasValue ||
                controlaSerie != partida.SerieId.HasValue || partida.LoteId is <= 0 || partida.SerieId is <= 0)
                throw new InvalidOperationException("La partida no coincide con la política de la variante.");
            if (partida.SerieId is int serie && (partida.Cantidad != 1 || !series.Add(serie)))
                throw new InvalidOperationException("Cada serie debe aparecer una sola vez con cantidad uno.");
            if (!controlaSerie && partida.LoteId is int lote && !lotes.Add(lote))
                throw new InvalidOperationException("El mismo lote no se puede repetir en una ubicación de la línea.");
            total += partida.Cantidad;
        }
        if (total != cantidadFisica)
            throw new InvalidOperationException("Los identificadores no cubren exactamente la cantidad física.");
        return new AsignacionTrazabilidadComercial(entrada.OrderBy(x => x.LoteId).ThenBy(x => x.SerieId).ToArray());
    }

    /// <summary>Orden diferente no altera el mismo movimiento; cambiar un identificador sí.</summary>
    public bool SonLasMismasPartidas(AsignacionTrazabilidadComercial otra)
    {
        ArgumentNullException.ThrowIfNull(otra);
        return Partidas.SequenceEqual(otra.Partidas);
    }
}
