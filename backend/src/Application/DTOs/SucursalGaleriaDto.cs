using Microsoft.AspNetCore.Http;

namespace Solqaryn.Application.DTOs;

public sealed record SucursalImagenDto(string Id, bool Portada);
public sealed record SucursalGaleriaDto(string Version, IReadOnlyList<SucursalImagenDto> Imagenes, int RetirosPendientes);

public sealed class ActualizarSucursalGaleriaDto
{
    public const int MaxImagenes = 5;
    public const long MaxBytesPorImagen = 15L * 1024 * 1024;
    public const long MaxTotalBytes = MaxBytesPorImagen;
    public const long MaxRequestBytes = MaxTotalBytes + 1024 * 1024;

    public string? Version { get; set; }
    // e:<id vigente> o n:<índice de archivo nuevo>. La primera posición es portada.
    public List<string> Orden { get; set; } = new();
    public List<IFormFile> Archivos { get; set; } = new();
}

public sealed record SucursalImagenContenido(Stream Contenido, string ContentType);
