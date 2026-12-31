using Microsoft.Extensions.Configuration;
using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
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
            Detalles=[new FacturaDetalleDto {ProductoId=1,ProductoNombre="Bolso QA",ProductoCodigo="BIL-014A",VarianteSku="BIL-014A",Cantidad=2,PrecioUnitario=600,Subtotal=1200,TotalLinea=1380}]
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
        Assert.Contains("CÓDIGO:BIL-014A",texto);
        Assert.Equal(1,Regex.Matches(texto,"BIL-014A").Count);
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
        dto.ClienteIdentidadORTN=null;
        dto.EmpresaRTN=null;
        var sinRtn=Extraer(await servicio.GenerarPdfAsync(dto,formato));
        Assert.DoesNotContain("RTN:",sinRtn);
        Assert.DoesNotContain("IDENTIDAD/RTN:",sinRtn);
        Assert.Contains("NOCONSTITUYECOMPROBANTEFISCAL",sinRtn);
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

    [Fact]
    public async Task TemaLogoYAmbitoVerificadoSeConservanEnPdfDeDosEmpresas()
    {
        // Sólo memoria del proceso de pruebas y un handler sin red; ninguna mutación en QA.
        var opciones = new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase("factura-tema-" + Guid.NewGuid()).Options;
        await using (var semilla = new AppDbContext(opciones))
        {
            semilla.Set<ConfigEmpresa>().AddRange(
                new ConfigEmpresa(195) { IdentidadVisualJson = IdentidadVisualEmpresaCodec.Guardar(new IdentidadVisualEmpresaDto { Tema=new TemaVisualDto { ColorPrimario="#08665c",ColorAcento="#08665c" } }) },
                new ConfigEmpresa(202) { IdentidadVisualJson = IdentidadVisualEmpresaCodec.Guardar(new IdentidadVisualEmpresaDto { Tema=new TemaVisualDto { ColorPrimario="#7c3aed",ColorAcento="#7c3aed" } }) });
            await semilla.SaveChangesAsync();
        }
        var acceso = new HttpContextAccessor { HttpContext = new DefaultHttpContext() };
        await using var db = new AppDbContext(opciones,httpContextAccessor:acceso);
        var temas = new Mock<ITemaVisualService>();
        temas.Setup(x=>x.GetAsync()).ReturnsAsync(new TemaVisualDto {ColorPrimario="#182536",ColorAcento="#182536"});
        var repo = new Mock<ITemaCalendarioRepository>();
        repo.Setup(x=>x.ObtenerAsync(It.IsAny<int?>(),It.IsAny<CancellationToken>())).ReturnsAsync((TemaCalendario?)null);
        var resolver = new TemaCalendarioService(repo.Object,temas.Object,Mock.Of<IEmpresaConfiguracionRepository>(),Mock.Of<IUsuarioScopeService>(),Mock.Of<IPermisoService>(),Mock.Of<IAuditoriaService>(),TimeProvider.System);
        var handler = new LogoQaHandler();
        var fabrica = new Mock<IHttpClientFactory>();
        fabrica.Setup(x=>x.CreateClient(It.IsAny<string>())).Returns(()=>new HttpClient(handler,disposeHandler:false));
        var servicio = new QuestPdfFacturaService(new ConfigurationBuilder().Build(),NullLogger<QuestPdfFacturaPerfilesService>.Instance,db:db,calendario:resolver,httpClientFactory:fabrica.Object);
        var ruta = Environment.GetEnvironmentVariable("QA_FACTURA_PDF_OUTPUT");
        if(!string.IsNullOrWhiteSpace(ruta)) Directory.CreateDirectory(ruta);
        var evidencias = new List<byte[]>();
        foreach(var (id,letra) in new[]{(195,"A"),(202,"B")})
        {
            var tenant=StorageTenantContext.Desde(new UsuarioTenantScopeActual(1,id,1,"QA",false));
            var dto=new FacturaDto { Id=42, VentaId=41, NumeroVentaOrigen="V-QA-41",NumeroFactura="F-QA-42",NumeroSerieInterna="S-QA-42",
                FechaEmision=new DateTime(2026,12,31,10,0,0,DateTimeKind.Utc), Estado="Emitida", Moneda="HNL",
                EmpresaNombre="Empresa sintética "+letra, EmpresaRTN="RTNQA"+letra, EmpresaLogoUrl="https://logo-"+letra.ToLowerInvariant()+".example.test/logo.png",
                ClienteNombre="Cliente QA "+letra, VendedorNombreUsuario="QA",MetodoPago="Efectivo",EstadoPago="Pendiente",
                ImporteBruto=1200,Subtotal=1200,Impuesto=180,ImpuestoAdicional=180,Total=1380,SaldoPendiente=1380,
                Detalles=[new FacturaDetalleDto {ProductoId=1,ProductoNombre="Bolso QA",Cantidad=2,PrecioUnitario=600,Subtotal=1200,TotalLinea=1380}] };
            acceso.HttpContext!.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey]=id;
            foreach(var formato in new[]{FacturaFormatoPdf.A4,FacturaFormatoPdf.Pos80})
            {
                var bytes=await servicio.GenerarPdfAsync(tenant,dto,formato);
                using var pdf=PdfDocument.Open(bytes);
                var pagina=pdf.GetPage(1);
                Assert.Contains("RTNQA"+letra,pagina.Text);
                Assert.DoesNotContain("RTNQA"+(letra=="A"?"B":"A"),pagina.Text);
                Assert.NotEmpty(pagina.GetImages());
                evidencias.Add(bytes);
                if(!string.IsNullOrWhiteSpace(ruta)) await File.WriteAllBytesAsync(Path.Combine(ruta,$"identidad-{letra}-{formato}.pdf"),bytes);
            }
            acceso.HttpContext.Items.Clear();
            var copia = await servicio.GenerarPdfAsync(tenant,dto,FacturaFormatoPdf.A4);
            using (var pdfCopia=PdfDocument.Open(copia)) Assert.NotEmpty(pdfCopia.GetPage(1).GetImages());
            if (letra=="A")
            {
                acceso.HttpContext.Items[AppDbContext.AuthorizedCommercialReadEmpresaItemKey]=195;
                var otro=StorageTenantContext.Desde(new UsuarioTenantScopeActual(1,202,1,"QA",false));
                int descargas=handler.Solicitudes.Count;
                await Assert.ThrowsAsync<ForbiddenAccessException>(()=>servicio.GenerarPdfAsync(otro,dto,FacturaFormatoPdf.A4));
                Assert.Equal(descargas,handler.Solicitudes.Count);
                dto.Detalles=Enumerable.Range(1,65).Select(n=>new FacturaDetalleDto {ProductoId=n,ProductoNombre=$"ART-QA-{n:D3}",Cantidad=1,PrecioUnitario=600,Subtotal=600,TotalLinea=600}).ToList();
                dto.ImporteBruto=dto.Subtotal=dto.Total=dto.SaldoPendiente=39000;
                dto.Impuesto=dto.ImpuestoAdicional=0;
                var largo=await servicio.GenerarPdfAsync(tenant,dto,FacturaFormatoPdf.A4);
                using var pdfLargo=PdfDocument.Open(largo);
                Assert.True(pdfLargo.NumberOfPages>1);
                Assert.Contains("ART-QA-065",string.Concat(pdfLargo.GetPages().Select(p=>p.Text)));
                Assert.Contains("39,000.00",string.Concat(pdfLargo.GetPages().Select(p=>p.Text)));
                if(!string.IsNullOrWhiteSpace(ruta)) await File.WriteAllBytesAsync(Path.Combine(ruta,"identidad-A-larga.pdf"),largo);
            }
        }
        Assert.False(evidencias[0].SequenceEqual(evidencias[2]));
        repo.Verify(x=>x.ObtenerAsync(195,It.IsAny<CancellationToken>()),Times.AtLeastOnce);
        repo.Verify(x=>x.ObtenerAsync(202,It.IsAny<CancellationToken>()),Times.AtLeastOnce);
        Assert.Contains("logo-a.example.test",handler.Solicitudes);
        Assert.Contains("logo-b.example.test",handler.Solicitudes);
    }

    private sealed class LogoQaHandler : HttpMessageHandler
    {
        public List<string> Solicitudes { get; } = [];
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request,CancellationToken cancellationToken)
        {
            var host=request.RequestUri!.Host;
            Solicitudes.Add(host);
            var base64=host switch
            {
                "logo-a.example.test"=>"iVBORw0KGgoAAAANSUhEUgAAAFgAAAAwCAIAAAAaUCpUAAACEklEQVR4nO3ZT0iTcRzH8e+WbLWs+WeYm+aMWA6nj9sOSbJakMa0vNhBDxF58S4Ilh6ijFIw6lJXj3XIk4IiVBaVHlVaW0pQpo4ID0t5DkLp4fkwRHp4GCQ+yud12vPdd/B73mzwwCyHO64LiVj3+gBmwRDAEMAQwBDAEMAQwBDAEMAQwBDAEMAQwBDAEMAQwBDAEGAc4kbdhanevrfddz723GurrcvM2yMX00+Hio47d+zrzU3OIERDoPpmJBp7/DA6cLfxSX9H9FLE59fealJCz15PxKpqdnxEb25yBiE6L1+5/fJ5WlVFJK2qPcMvumJXRcRhsx2124feTzYpoe37enPzMwjhL/bM/vieuZxZ/FbpKRWR+oAyEZ+b/5nyFrpsOTmZBb25+WV3VotYcu12EWmuCSsnvS3hs+68/PM+/6vEJ21Bb25+BiE+p5aDZeXTXxe0y2BZeSK1cshq9Z1w1/b1ikhDoLpRCWk3rDffFwx+Go/GRx9ca3MecYiI0+G439I6OD5y7vSZuaVFbeHDwpf6yirttd58XzD4RrxJxkvyC8Y6b/3Z/FtRXCIip1xFXpdrMhnXFtSNjV9rv/1uTzK10hwM/3O+qzfwv1iy+suvMPdYwFP6bj6xewfaK9k9Wa6urx3ICsJH7AyGAIYAhgCGAIYAhgCGAIYAhgCGAIYAhgCGAIYAhoAtYmSXqlu/p8wAAAAASUVORK5CYII=",
                "logo-b.example.test"=>"iVBORw0KGgoAAAANSUhEUgAAAFgAAAAwCAIAAAAaUCpUAAACV0lEQVR4nO3Zv2sTcRjH8c/3vnfJNU36AxrSVJRUU1MRRAwYtGZw0UG76CYWEbso4uIq/gHVQcR2EXHQQXBTFHXooFQRjVoEqT/axEL9EbU2mp5XL5dz6GPqEDgLd2jL89oS7uDJm3u+HESc2PoFDFD+9QD/Cw5BOAThEIRDEA5BOAThEIRDEA5BOAThEIRDEA5BOAThEIRDEA5BVNcrNu0KZvYG7QqkivtXzNE7P+e/T/cGe483nt4zU56u1i4+Odw69cKGQLBRDJ83xkYsvwb3mkuIZEZL7w5ePPbdLDt6WPSdipSK1cKzCoDubdqDq+baLdqTG3O1620LF45+A9CelPsHImMjM34O7yWX1cju028NGmbZAWCWndtDRravAYCmi4AuctfnUj1a3Rs/jttV2/NpfeQSIpqQ718t/KB3L+1YpwTQldFeP7Q+T9ot7Yqsl6Izrd08M+vpqP5yPyP+JAQCDQJAd1aLd6nrtwea2pTERm38EZ0FUsOhc00ygBXr1HzOWj5nRDFvd6Tk5PPK/Md4ShYLtqKgbaUcPFACkMxoqZ6FELUzIrZG9g81+Tm5x1xW4+5lc+eRkB4WAPSw2HE4dO/Sj1Ub1A9vaF/ejlaSm+vshlFypqeW0iHh8kRMPLaao8rBs5GqjWhCAmjtkC1xZSJHj4BlOrNfnWhCfirY+L0ajuMAuDZg+Dy8l8Si/vILNYvYajX/dMls/t9b3JulUXKWZQXwK3YNhyAcgnAIwiEIhyAcgnAIwiEIhyAcgnAIwiEIhyAcgvwCwkunhKpycJEAAAAASUVORK5CYII=",
                _=>throw new InvalidOperationException("Destino de prueba no admitido.")
            };
            var contenido=new ByteArrayContent(Convert.FromBase64String(base64));
            contenido.Headers.ContentType=new System.Net.Http.Headers.MediaTypeHeaderValue("image/png");
            return Task.FromResult(new HttpResponseMessage(System.Net.HttpStatusCode.OK){Content=contenido});
        }
    }

    [Fact]
    public void CodigoComercialSeProyectaSoloDesdeDetalleHistorico()
    {
        var factura = new Factura {NumeroFactura="FAC-QA",Detalles=[
            new FacturaDetalle {ProductoId=10,ProductoNombre="Billetera",ProductoCodigo="BIL-A",VarianteSku="SKU-A",Cantidad=1,PrecioUnitario=120,Subtotal=120},
            new FacturaDetalle {ProductoId=11,ProductoNombre="Billetera",VarianteSku="BIL-B",Cantidad=1,PrecioUnitario=130,Subtotal=130},
            new FacturaDetalle {ProductoId=999,ProductoNombre="Billetera sin código",Cantidad=1,PrecioUnitario=140,Subtotal=140}]};
        var metodo=typeof(FacturaService).GetMethod("ToDto",BindingFlags.Static|BindingFlags.NonPublic);
        Assert.NotNull(metodo);
        var dto=Assert.IsType<FacturaDto>(metodo!.Invoke(null,[factura]));
        Assert.Equal("BIL-A",dto.Detalles[0].ProductoCodigo);
        Assert.Equal("SKU-A",dto.Detalles[0].VarianteSku);
        Assert.Equal("BIL-B",dto.Detalles[1].ProductoCodigo);
        Assert.Null(dto.Detalles[2].ProductoCodigo);
        Assert.Equal(390m,dto.Detalles.Sum(detalle=>detalle.Subtotal));
    }
    [Fact]
    public void CodigoSkuYBarraSonUnicosEnCadaEmpresaNoGlobalmente()
    {
        var opciones = new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase("codigo-tenant-model-" + Guid.NewGuid()).Options;
        using var db = new AppDbContext(opciones);
        var entidad = db.Model.FindEntityType(typeof(ProductoVariante));
        Assert.NotNull(entidad);
        var indices = entidad!.GetIndexes().Where(x=>x.IsUnique).ToList();
        foreach (var campo in new[]{"Sku","CodigoBarras"})
        {
            Assert.Contains(indices,x=>x.Properties.Select(p=>p.Name).SequenceEqual(new[]{"EmpresaUnicidad",campo}));
            Assert.DoesNotContain(indices,x=>x.Properties.Count==1 && x.Properties[0].Name==campo);
        }
    }
}
