using System.Buffers.Binary;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Infrastructure.Services;
using Microsoft.AspNetCore.Http;
using SkiaSharp;
using Xunit;

namespace Solqaryn.Tests;

public class ImagenUploadSecurityTests
{
    [Theory]
    [InlineData("png", "image/png")]
    [InlineData("jpg", "image/jpeg")]
    [InlineData("webp", "image/webp")]
    public async Task ProcesarAsync_FormatoValido_RecodificaYConservaFormatoSeguro(string extension, string contentType)
    {
        var archivo = CrearImagen(32, 24, $"foto.{extension}", contentType, extension);

        using var resultado = await ImagenUploadSecurity.ProcesarAsync(archivo);

        Assert.Equal(contentType, resultado.ContentType);
        Assert.EndsWith($".{extension}", resultado.NombreArchivo, StringComparison.OrdinalIgnoreCase);
        Assert.True(resultado.Contenido.Length > 0);

        resultado.Contenido.Position = 0;
        using var codec = SKCodec.Create(resultado.Contenido);
        Assert.NotNull(codec);
        Assert.Equal(32, codec.Info.Width);
        Assert.Equal(24, codec.Info.Height);
    }

    [Fact]
    public async Task ProcesarAsync_EjecutableRenombradoAPng_RechazaFirmaBinaria()
    {
        var bytes = new byte[] { 0x4D, 0x5A, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00 };
        var archivo = CrearArchivo(bytes, "malicioso.png", "image/png");

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ImagenUploadSecurity.ProcesarAsync(archivo));

        Assert.Contains("firma", error.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ProcesarAsync_ContenidoPngConMimeJpeg_RechazaInconsistencia()
    {
        var archivo = CrearImagen(16, 16, "foto.png", "image/jpeg", "png");

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ImagenUploadSecurity.ProcesarAsync(archivo));

        Assert.Contains("no coinciden", error.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ProcesarAsync_PngTruncado_RechazaContenidoInvalido()
    {
        var archivoValido = CrearImagen(16, 16, "foto.png", "image/png", "png");
        using var original = new MemoryStream();
        await archivoValido.CopyToAsync(original);
        var bytes = original.ToArray()[..Math.Min(24, (int)original.Length)];
        var archivo = CrearArchivo(bytes, "truncado.png", "image/png");

        await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ImagenUploadSecurity.ProcesarAsync(archivo));
    }

    [Fact]
    public void ValidarDimensiones_MayorA4096_Rechaza()
    {
        Assert.Throws<BusinessRuleException>(() =>
            ImagenUploadSecurity.ValidarDimensiones(4097, 100));
    }

    [Fact]
    public void ValidarDimensiones_MasDe16Megapixeles_Rechaza()
    {
        Assert.Throws<BusinessRuleException>(() =>
            ImagenUploadSecurity.ValidarDimensiones(4001, 4001));
    }

    [Fact]
    public void ValidarDimensiones_16MegapixelesExactos_EsValido()
    {
        var error = Record.Exception(() => ImagenUploadSecurity.ValidarDimensiones(4000, 4000));
        Assert.Null(error);
    }

    [Fact]
    public async Task ProcesarAsync_MayorA10Mb_RechazaAntesDeDecodificar()
    {
        var stream = new MemoryStream(new byte[ImagenUploadSecurity.MaximoBytes + 1]);
        var archivo = new FormFile(stream, 0, stream.Length, "archivo", "foto.png")
        {
            Headers = new HeaderDictionary(),
            ContentType = "image/png"
        };

        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ImagenUploadSecurity.ProcesarAsync(archivo));

        Assert.Contains("10 MB", error.Message, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ProcesarPerfilAsync_CincoMiBExactos_AceptaYUnByteMasRechaza()
    {
        var valido = CrearPngConComentarios(ActualizarFotoPerfilDto.MaxBytes);
        Assert.Equal(ActualizarFotoPerfilDto.MaxBytes, valido.Length);
        using var resultado = await ImagenUploadSecurity.ProcesarPerfilAsync(valido);
        Assert.True(resultado.Contenido.Length > 0);
        var excedido = CrearArchivo(new byte[ActualizarFotoPerfilDto.MaxBytes + 1], "foto.png", "image/png");
        await Assert.ThrowsAsync<BusinessRuleException>(() => ImagenUploadSecurity.ProcesarPerfilAsync(excedido));
    }

    [Fact]
    public async Task ProcesarGaleriaCategoriaAsync_PngValidoDe15MiB_AceptaYEliminaMetadata()
    {
        var archivo = CrearPngConComentarios((int)ActualizarCategoriaGaleriaDto.MaxBytesPorImagen);
        Assert.Equal(ActualizarCategoriaGaleriaDto.MaxBytesPorImagen, archivo.Length);
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() => ImagenUploadSecurity.ProcesarAsync(archivo));
        Assert.Contains("10 MB", error.Message);

        using var resultado = await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(archivo);
        Assert.True(resultado.Contenido.Length < 64 * 1024);
        using (var salida = new MemoryStream())
        {
            await resultado.Contenido.CopyToAsync(salida);
            var bytes = salida.ToArray();
            // Un PNG recodificado no debe conservar los chunks textuales de entrada.
            for (int inicio = 8; inicio + 12 <= bytes.Length;)
            {
                var largo = BinaryPrimitives.ReadInt32BigEndian(bytes.AsSpan(inicio, 4));
                Assert.InRange(largo, 0, bytes.Length - inicio - 12);
                var tipo = System.Text.Encoding.ASCII.GetString(bytes, inicio + 4, 4);
                Assert.DoesNotContain(tipo, new[] { "tEXt", "zTXt", "iTXt", "eXIf" });
                inicio += 12 + largo;
            }
            resultado.Contenido.Position = 0;
        }
        using var codec = SKCodec.Create(resultado.Contenido);
        Assert.NotNull(codec);
        Assert.Equal(32, codec.Info.Width);
        Assert.Equal(24, codec.Info.Height);
    }

    [Fact]
    public async Task ProcesarGaleriaCategoriaAsync_QuinceMiBMasUnByte_Rechaza()
    {
        var bytes = new byte[ActualizarCategoriaGaleriaDto.MaxBytesPorImagen + 1];
        var archivo = CrearArchivo(bytes, "foto.png", "image/png");
        var error = await Assert.ThrowsAsync<BusinessRuleException>(() =>
            ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(archivo));
        Assert.Contains("15 MB", error.Message);
    }

    [Fact]
    public async Task ProcesarGaleriaCategoriaAsync_ReduceParaStorageSinCambiarProductos()
    {
        var archivo = CrearImagen(1200, 600, "foto.png", "image/png", "png");
        using var galeria = await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(archivo);
        using var codecGaleria = SKCodec.Create(galeria.Contenido);
        Assert.NotNull(codecGaleria);
        Assert.Equal(800, codecGaleria.Info.Width);
        Assert.Equal(400, codecGaleria.Info.Height);

        using var producto = await ImagenUploadSecurity.ProcesarAsync(archivo);
        using var codecProducto = SKCodec.Create(producto.Contenido);
        Assert.NotNull(codecProducto);
        Assert.Equal(1200, codecProducto.Info.Width);
        Assert.Equal(600, codecProducto.Info.Height);
    }

    [Fact]
    public async Task SucursalGaleria_Admite15MiB_Recodifica_YMantieneLimiteDeProducto()
    {
        var archivo = CrearPngConComentarios((int)ActualizarSucursalGaleriaDto.MaxBytesPorImagen);
        using var segura = await ImagenUploadSecurity.ProcesarGaleriaSucursalAsync(archivo);
        Assert.True(segura.Contenido.Length < 64 * 1024);
        Assert.Equal("image/png", segura.ContentType);
        await Assert.ThrowsAsync<BusinessRuleException>(() => ImagenUploadSecurity.ProcesarAsync(archivo));
        var exceso = CrearArchivo(new byte[ActualizarSucursalGaleriaDto.MaxBytesPorImagen + 1], "foto.png", "image/png");
        await Assert.ThrowsAsync<BusinessRuleException>(() => ImagenUploadSecurity.ProcesarGaleriaSucursalAsync(exceso));
    }

    [Theory]
    [InlineData(1200, 600, 800, 400)]
    [InlineData(600, 1200, 400, 800)]
    [InlineData(1200, 1200, 800, 800)]
    public async Task ProcesarGaleriaCategoriaAsync_MuestreoConservaProporcionColorYTransparencia(
        int ancho, int alto, int esperadoAncho, int esperadoAlto)
    {
        using var bitmap = new SKBitmap(ancho, alto, SKColorType.Rgba8888, SKAlphaType.Premul);
        using (var canvas = new SKCanvas(bitmap))
        using (var paint = new SKPaint { Color = SKColors.CornflowerBlue })
        {
            canvas.Clear(SKColors.Transparent);
            canvas.DrawRect(new SKRect(ancho / 4f, alto / 4f, ancho * 3f / 4f, alto * 3f / 4f), paint);
            canvas.Flush();
        }
        using var image = SKImage.FromBitmap(bitmap);
        using var data = image.Encode(SKEncodedImageFormat.Png, 100);
        Assert.NotNull(data);
        var archivo = CrearArchivo(data.ToArray(), "foto.png", "image/png");
        using var segura = await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(archivo);
        segura.Contenido.Position = 0;
        using var decoded = SKBitmap.Decode(segura.Contenido);
        Assert.NotNull(decoded);
        Assert.Equal(esperadoAncho, decoded.Width);
        Assert.Equal(esperadoAlto, decoded.Height);
        Assert.Equal((byte)0, decoded.GetPixel(0, 0).Alpha);
        Assert.Equal(SKColors.CornflowerBlue, decoded.GetPixel(decoded.Width / 2, decoded.Height / 2));
    }

    [Theory]
    [InlineData("png", "image/png")]
    [InlineData("jpg", "image/jpeg")]
    [InlineData("webp", "image/webp")]
    public async Task ProcesarGaleriaCategoriaAsync_MuestreoMantieneFormatoYColor(string extension, string mime)
    {
        var archivo = CrearImagen(1500, 1000, $"foto.{extension}", mime, extension);
        using var segura = await ImagenUploadSecurity.ProcesarGaleriaCategoriaAsync(archivo);
        Assert.Equal(mime, segura.ContentType);
        segura.Contenido.Position = 0;
        using var bitmap = SKBitmap.Decode(segura.Contenido);
        Assert.NotNull(bitmap);
        Assert.Equal(800, bitmap.Width);
        Assert.Equal(533, bitmap.Height);
        var centro = bitmap.GetPixel(400, 266);
        // Los formatos con pérdida pueden variar algunos niveles, no cambiar el color de fondo.
        Assert.InRange(Math.Abs(centro.Red - SKColors.CornflowerBlue.Red), 0, 8);
        Assert.InRange(Math.Abs(centro.Green - SKColors.CornflowerBlue.Green), 0, 8);
        Assert.InRange(Math.Abs(centro.Blue - SKColors.CornflowerBlue.Blue), 0, 8);
    }

    private static IFormFile CrearPngConComentarios(int longitud)
    {
        var basePng = CrearImagen(32, 24, "foto.png", "image/png", "png");
        using var original = new MemoryStream();
        basePng.CopyTo(original);
        var png = original.ToArray();
        using var salida = new MemoryStream(longitud);
        // Insertar chunks tEXt válidos antes de IEND; cada chunk incluye longitud, tipo y CRC.
        salida.Write(png.AsSpan(0, png.Length - 12));
        var restante = longitud - png.Length;
        byte[] tipo = "tEXt"u8.ToArray();
        byte[] longitudCrc = new byte[4];
        while (restante > 0)
        {
            var tamano = Math.Min(restante, 1024 * 1024);
            if (restante - tamano is > 0 and < 15)
                tamano -= 15 - (restante - tamano);
            var contenido = new byte[tamano - 12];
            contenido[0] = (byte)'Q';
            contenido[1] = 0;
            Array.Fill(contenido, (byte)'A', 2, contenido.Length - 2);
            BinaryPrimitives.WriteInt32BigEndian(longitudCrc, contenido.Length);
            salida.Write(longitudCrc);
            salida.Write(tipo);
            salida.Write(contenido);
            var crc = 0xffffffffu;
            foreach (var b in tipo) crc = ActualizarCrc(crc, b);
            foreach (var b in contenido) crc = ActualizarCrc(crc, b);
            BinaryPrimitives.WriteUInt32BigEndian(longitudCrc, ~crc);
            salida.Write(longitudCrc);
            restante -= tamano;
        }
        salida.Write(png.AsSpan(png.Length - 12));
        return CrearArchivo(salida.ToArray(), "foto.png", "image/png");
    }

    private static uint ActualizarCrc(uint crc, byte valor)
    {
        crc ^= valor;
        for (var bit = 0; bit < 8; bit++)
            crc = (crc & 1) != 0 ? (crc >> 1) ^ 0xedb88320u : crc >> 1;
        return crc;
    }

    private static IFormFile CrearImagen(int ancho, int alto, string nombre, string contentType, string extension)
    {
        using var bitmap = new SKBitmap(ancho, alto, SKColorType.Rgba8888, SKAlphaType.Premul);
        bitmap.Erase(SKColors.CornflowerBlue);
        using var image = SKImage.FromBitmap(bitmap);
        var format = extension switch
        {
            "jpg" => SKEncodedImageFormat.Jpeg,
            "webp" => SKEncodedImageFormat.Webp,
            _ => SKEncodedImageFormat.Png
        };
        using var data = image.Encode(format, 90);
        Assert.NotNull(data);
        var stream = new MemoryStream(data.ToArray());
        return new FormFile(stream, 0, stream.Length, "archivo", nombre)
        {
            Headers = new HeaderDictionary(),
            ContentType = contentType
        };
    }

    private static IFormFile CrearArchivo(byte[] bytes, string nombre, string contentType)
    {
        var stream = new MemoryStream(bytes);
        return new FormFile(stream, 0, stream.Length, "archivo", nombre)
        {
            Headers = new HeaderDictionary(),
            ContentType = contentType
        };
    }
}
