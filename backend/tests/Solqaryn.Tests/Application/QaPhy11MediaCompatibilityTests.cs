using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services.Media;
using Xunit;

namespace Solqaryn.Tests.Application;

public sealed class QaPhy11MediaCompatibilityTests
{
    private const string Photo = "11111111111111111111111111111111";
    private static StorageTenantContext Tenant(int empresa) =>
        StorageTenantContext.Desde(new UsuarioTenantScopeActual(19, empresa, 1, "QA", true));

    [Fact]
    public void SameIdsAcrossCompaniesAndPhysicalTypesHaveDistinctPrivateKeys()
    {
        var a=Tenant(23);var b=Tenant(24);
        Assert.Equal(23,a.EmpresaId);Assert.Equal(24,b.EmpresaId);
        var kinds=new[] {TipoRegistroGaleria.Almacen,TipoRegistroGaleria.UbicacionAlmacen,
            TipoRegistroGaleria.Proveedor,TipoRegistroGaleria.Caja,TipoRegistroGaleria.ActivoFijo};
        Assert.Equal(kinds,Enum.GetValues<TipoRegistroGaleria>());
        foreach(var tenant in new[]{a,b})
        {
            var keys=kinds.Select(t=>R2TenantMediaKey.Registro(tenant,new RegistroGaleriaClave(t,7),Photo))
                .Concat(new[]{R2TenantMediaKey.EvidenciaLote(tenant,7,7,7,Photo,"image/png"),
                    R2TenantMediaKey.EvidenciaSerie(tenant,7,7,7,Photo,"image/png"),
                    R2TenantMediaKey.ActivoDocumento(tenant,7,Photo,"image/png")}).ToArray();
            Assert.Equal(8,keys.Select(k=>k.Value).Distinct(StringComparer.Ordinal).Count());
            foreach(var key in keys)
            {
                Assert.StartsWith($"qa/v1/empresas/{tenant.EmpresaId}/privado/",key.Value);
                Assert.Equal(tenant.EmpresaId,key.TenantId);
                key.ExigirEmpresa(tenant);
                Assert.Throws<ForbiddenAccessException>(()=>key.ExigirEmpresa(tenant.EmpresaId==23?b:a));
                Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.FromVisualReference("r2:v1:"+key.Value));
            }
        }
    }

    [Fact]
    public void OnlyTypedPhysicalGallerySupportsImagesAndNoGenericOwnerOrUrl()
    {
        var a=Tenant(23);
        var caja=R2TenantMediaKey.Registro(a,new RegistroGaleriaClave(TipoRegistroGaleria.Caja,7),Photo);
        var activo=R2TenantMediaKey.Registro(a,new RegistroGaleriaClave(TipoRegistroGaleria.ActivoFijo,7),Photo);
        Assert.EndsWith($"/cajas/7/galeria/{Photo}",caja.Value);
        Assert.EndsWith($"/activos-fijos/7/galeria/{Photo}",activo.Value);
        Assert.All(new[]{caja,activo},k=>{
            Assert.True(k.PermiteMime("image/jpeg"));Assert.True(k.PermiteMime("image/png"));Assert.True(k.PermiteMime("image/webp"));
            Assert.False(k.PermiteMime("application/pdf"));Assert.False(k.PermiteMime("image/svg+xml"));
            Assert.Equal(4*1024*1024,k.MaxBytes);
        });
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.Registro(a,new RegistroGaleriaClave((TipoRegistroGaleria)6,7),Photo));
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.Registro(a,new RegistroGaleriaClave(TipoRegistroGaleria.Caja,7),"../"+Photo));
        foreach(var s in new[]{"https://foreign.example/photo.png","qa/v1/empresas/23/privado/clientes/7/galeria/"+Photo,
            "qa/v1/empresas/23/privado/usuarios/7/galeria/"+Photo,"qa/v1/empresas/23/privado/facturas/7/galeria/"+Photo})
            Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.Parse(s));
    }

    [Fact]
    public void TypedEvidenceAcceptsPdfAndImagesButNeverExecutableMime()
    {
        var a=Tenant(23);
        var docs=new[]{R2TenantMediaKey.EvidenciaLote(a,7,7,7,Photo,"application/pdf"),
            R2TenantMediaKey.EvidenciaSerie(a,7,7,7,Photo,"application/pdf"),
            R2TenantMediaKey.ActivoDocumento(a,7,Photo,"application/pdf")};
        Assert.Equal(3,docs.Select(k=>k.Value).Distinct(StringComparer.Ordinal).Count());
        Assert.All(docs,d=>{Assert.EndsWith(".pdf",d.Value);Assert.True(d.PermiteMime("application/pdf"));Assert.False(d.PermiteMime("text/html"));Assert.False(d.PermiteMime("application/x-msdownload"));Assert.Equal(10*1024*1024,d.MaxBytes);});
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.EvidenciaLote(a,0,7,7,Photo,"image/png"));
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.EvidenciaSerie(a,7,7,0,Photo,"image/png"));
        Assert.Throws<ForbiddenAccessException>(()=>R2TenantMediaKey.ActivoDocumento(a,7,Photo,"image/svg+xml"));
    }

    [Fact]
    public void TenantBackupAttachmentTypesAreClosedAndHistoricalMetadataIsPrivate()
    {
        var c=TenantBackupContract.Cargar();var q=c.Preparar(c.EsquemaEsperado(),c.MigracionBase);
        var accepted=new Dictionary<string,string>(StringComparer.Ordinal) {
            ["ActivosFijosDocumentos"]="documento-activo",["ActivosFijosGalerias"]="galeria-activo",
            ["AlmacenesGalerias"]="galeria-almacen",["CajasGalerias"]="galeria-caja",["CategoriasGalerias"]="galeria-categoria",
            ["CompraDocumentos"]="documento-compra",["Empresas"]="logo-empresa",["LotesExpedienteEvidencias"]="expediente-lote",
            ["ProductoImagenes"]="imagen-producto",["ProveedoresGalerias"]="galeria-proveedor",["SeriesExpedienteEvidencias"]="expediente-serie",
            ["SucursalesGalerias"]="galeria-sucursal",["UbicacionesAlmacenGalerias"]="galeria-ubicacion"
        };
        var attachments=q.Where(x=>x.Adjuntos is not null).ToArray();
        Assert.Equal(accepted.Count,attachments.Length);
        foreach(var item in attachments)
        {
            Assert.Equal(accepted[item.Tabla],item.Adjuntos);
            Assert.Contains("@empresa",item.Sql);
            Assert.DoesNotContain("SELECT *",item.Sql);
            Assert.DoesNotContain(item.Columnas,col=>col is "Url" or "PublicId" or "ImagenesJson" or "PendientesRetiroJson" or "PasswordHash");
        }
        foreach(var tabla in new[]{"LotesExpedienteEvidencias","SeriesExpedienteEvidencias","ActivosFijosDocumentos"})
        {
            var item=Assert.Single(q,x=>x.Tabla==tabla);
            Assert.Contains("t.Estado IN (1,3)",item.Sql);
            Assert.Contains("RetenerHastaUtc",item.Columnas);Assert.Contains("Sha256",item.Columnas);Assert.Contains("Bytes",item.Columnas);
            Assert.DoesNotContain(item.Columnas,col=>col is "ResponsableUsuarioId" or "CreadoPorUsuarioId" or "RetiradoPorUsuarioId");
        }
        Assert.DoesNotContain(attachments,x=>x.Tabla is "Clientes" or "Usuarios" or "Facturas");
    }
}
