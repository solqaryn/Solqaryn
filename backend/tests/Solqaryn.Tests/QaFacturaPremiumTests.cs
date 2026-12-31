using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging.Abstractions;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Infrastructure.Services;
using UglyToad.PdfPig;
using System.Reflection;
using System.Text.RegularExpressions;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaFacturaPremiumTests
{
    [Theory]
    [InlineData(FacturaFormatoPdf.A4)]
    [InlineData(FacturaFormatoPdf.Carta)]
    [InlineData(FacturaFormatoPdf.Legal)]
    [InlineData(FacturaFormatoPdf.Oficio)]
    [InlineData(FacturaFormatoPdf.A5)]
    [InlineData(FacturaFormatoPdf.Pos58)]
    [InlineData(FacturaFormatoPdf.Pos80)]
    public async Task FormatoPreservaDatosFiscalesYEnvioSoloCuandoCorresponde(FacturaFormatoPdf formato)
    {
        var servicio = new QuestPdfFacturaPerfilesService(new ConfigurationBuilder().Build(), NullLogger<QuestPdfFacturaPerfilesService>.Instance);
        var dto = new FacturaDto
        {
            Id=42, VentaId=41, NumeroVentaOrigen="V-QA-41", NumeroFactura="F-QA-42", NumeroSerieInterna="S-QA-42",
            FechaEmision=new DateTime(2026,12,31,10,0,0,DateTimeKind.Utc), Estado="Emitida", Moneda="HNL",
            EmpresaNombre="Empresa QA", EmpresaRTN="RTNQAEMISOR", ClienteNombre="Cliente QA", ClienteIdentidadORTN="RTNQACLIENTE",
            VendedorNombreUsuario="QA", MetodoPago="Efectivo", EstadoPago="Pendiente", ImporteBruto=1200, Subtotal=1200,
            Impuesto=180, ImpuestoAdicional=180, Total=1380, SaldoPendiente=1380,
            Detalles=[new FacturaDetalleDto {ProductoId=1,ProductoNombre="Bolso QA",Cantidad=2,PrecioUnitario=600,Subtotal=1200,TotalLinea=1380}]
        };
        var original = await servicio.GenerarPdfAsync(dto, formato);
        Assert.StartsWith("%PDF-", System.Text.Encoding.ASCII.GetString(original,0,5));
        var salida = Environment.GetEnvironmentVariable("QA_FACTURA_PDF_OUTPUT");
        async Task Evidencia(string caso, byte[] contenido)
        {
            if (string.IsNullOrWhiteSpace(salida)) return;
            Directory.CreateDirectory(salida);
            await File.WriteAllBytesAsync(Path.Combine(salida, $"{formato}-{caso}.pdf"), contenido);
        }
        await Evidencia("sin-envio", original);
        string Extraer(byte[] bytes) {
            using var pdf = PdfDocument.Open(bytes);
            return Regex.Replace(string.Concat(pdf.GetPages().Select(p=>p.Text)),@"\s+","").ToUpperInvariant();
        }
        var texto = Extraer(original);
        Assert.Contains("F-QA-42",texto);
        Assert.Contains("S-QA-42",texto);
        Assert.Contains("RTNQAEMISOR",texto);
        Assert.Contains("RTNQACLIENTE",texto);
        Assert.Contains("NOCONSTITUYECOMPROBANTEFISCAL",texto);
        Assert.DoesNotContain("COSTODEENVÍO", texto);
        Assert.DoesNotContain("ENVÍOEXONERADO", texto);
        dto.CostoEnvioId=4; dto.CostoEnvioNombre="CARGAQA"; dto.CostoEnvio=20; dto.Total=1400; dto.SaldoPendiente=1400;
        var conEnvio = await servicio.GenerarPdfAsync(dto,formato);
        Assert.Contains("CARGAQA", Extraer(conEnvio));
        await Evidencia("con-envio", conEnvio);
        dto.CostoEnvio=0; dto.EnvioExonerado=true; dto.Total=1380;
        var exonerado = await servicio.GenerarPdfAsync(dto,formato);
        Assert.Contains("ENVÍOEXONERADO", Extraer(exonerado));
        await Evidencia("exonerado", exonerado);
    }

    [Theory]
    [InlineData("#123456","#123456")]
    [InlineData("#000","#000000")]
    [InlineData("#aabbcc",null)]
    [InlineData("#ffffff",null)]
    public void TonoDelDocumentoRespetaContrasteSobrePapelBlanco(string entrada,string? exacto)
    {
        var metodo=typeof(QuestPdfFacturaPerfilesService).GetMethod("ColorLegibleDeDocumento",BindingFlags.Static|BindingFlags.NonPublic);
        Assert.NotNull(metodo);
        var resultado=(string?)metodo!.Invoke(null,[entrada]);
        Assert.NotNull(resultado);Assert.Matches("^#[0-9A-F]{6}$",resultado!);
        if (exacto is not null) Assert.Equal(exacto,resultado);
        var rgb=Convert.ToInt32(resultado![1..],16);
        static double L(int c){var n=c/255d;return n<=0.04045?n/12.92:Math.Pow((n+0.055)/1.055,2.4);}
        var contraste=1.05/(0.2126*L((rgb>>16)&255)+0.7152*L((rgb>>8)&255)+0.0722*L(rgb&255)+0.05);
        Assert.True(contraste>=4.5);
    }
}
