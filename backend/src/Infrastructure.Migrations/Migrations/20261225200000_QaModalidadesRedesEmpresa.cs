using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Infrastructure.Persistence;

namespace Solqaryn.Infrastructure.Migrations.Oracle;

[DbContext(typeof(AppDbContext))]
[Migration("20261225200000_QaModalidadesRedesEmpresa")]
public sealed class QaModalidadesRedesEmpresa : Migration
{
    protected override void Up(MigrationBuilder m)
    {
        foreach (var nombre in new[] { "SlugAutorizado", "SubdominioAutorizado", "DominioPropioAutorizado", "SlugHabilitado", "DominioPropioHabilitado", "SlugPrivadoHabilitado","SubdominioPrivadoHabilitado","DominioPropioPrivadoHabilitado" })
            m.AddColumn<bool>(name:nombre,table:"TiendasPublicadas",type:"tinyint(1)",nullable:false,defaultValue:false);
        m.AddColumn<string>(name:"DominioProveedorVerificado",table:"TiendasPublicadas",type:"varchar(32)",maxLength:32,nullable:true);
        m.AddColumn<string>(name:"DominioProveedorPreparado",table:"TiendasPublicadas",type:"varchar(32)",maxLength:32,nullable:true);
        m.AddColumn<DateTime>(name:"DominioDnsAcreditadoHastaUtc",table:"TiendasPublicadas",type:"datetime(6)",nullable:true);
        // Preservar exactamente la capacidad histórica (slug implícito, subdominio activo y dominio registrado).
        // El valor predeterminado de las nuevas publicaciones es no autorizado.
        m.Sql("""
            UPDATE TiendasPublicadas SET SlugAutorizado=1, SlugHabilitado=1,
                SubdominioAutorizado=SubdominioHabilitado,
                DominioPropioAutorizado=IF(DominioPropio IS NULL,0,1),
                DominioPropioHabilitado=IF(DominioPropio IS NULL,0,1),
                DominioProveedorVerificado=IF(DominioVerificadoUtc IS NULL,NULL,'vercel-qa'),
                SlugPrivadoHabilitado=Publicada,
                SubdominioPrivadoHabilitado=IF(Publicada=1 AND SubdominioHabilitado=1,1,0),
                DominioPropioPrivadoHabilitado=IF(Publicada=1 AND DominioPropio IS NOT NULL,1,0)
            """);
        m.AddColumn<string>(name:"RazonSocial",table:"Empresas",type:"varchar(250)",maxLength:250,nullable:true);
        m.AddColumn<string>(name:"CorreoContacto",table:"Empresas",type:"varchar(254)",maxLength:254,nullable:true);
        m.AddColumn<string>(name:"TikTok",table:"EmpresaConfiguraciones",type:"varchar(500)",maxLength:500,nullable:true);
        foreach (var nombre in new[] { "Facebook", "Instagram", "WhatsApp", "TikTok", "SitioWeb" })
            m.AddColumn<string>(name:nombre,table:"ConfigEmpresas",type:nombre=="WhatsApp"?"varchar(25)":"varchar(500)",maxLength:nombre=="WhatsApp"?25:500,nullable:true);
        // Preflight de migración requerido: JSON válido, formato y longitud histórica.
        // Nunca se truncan valores ni se eliminan campos desconocidos. El tema queda intacto.
        m.Sql("""
            UPDATE ConfigEmpresas SET
               Facebook = CASE WHEN JSON_TYPE(JSON_EXTRACT(IdentidadVisualJson,'$.Facebook'))='STRING' THEN JSON_UNQUOTE(JSON_EXTRACT(IdentidadVisualJson,'$.Facebook')) ELSE NULL END,
               Instagram = CASE WHEN JSON_TYPE(JSON_EXTRACT(IdentidadVisualJson,'$.Instagram'))='STRING' THEN JSON_UNQUOTE(JSON_EXTRACT(IdentidadVisualJson,'$.Instagram')) ELSE NULL END,
               WhatsApp = CASE WHEN JSON_TYPE(JSON_EXTRACT(IdentidadVisualJson,'$.WhatsApp'))='STRING' THEN JSON_UNQUOTE(JSON_EXTRACT(IdentidadVisualJson,'$.WhatsApp')) ELSE NULL END,
               TikTok = CASE WHEN JSON_TYPE(JSON_EXTRACT(IdentidadVisualJson,'$.TikTok'))='STRING' THEN JSON_UNQUOTE(JSON_EXTRACT(IdentidadVisualJson,'$.TikTok')) ELSE NULL END,
               SitioWeb = CASE WHEN JSON_TYPE(JSON_EXTRACT(IdentidadVisualJson,'$.SitioWeb'))='STRING' THEN JSON_UNQUOTE(JSON_EXTRACT(IdentidadVisualJson,'$.SitioWeb')) ELSE NULL END
             WHERE IdentidadVisualJson IS NOT NULL
            """);
        m.Sql("""
            UPDATE ConfigEmpresas SET IdentidadVisualJson=JSON_REMOVE(IdentidadVisualJson,'$.Facebook','$.Instagram','$.WhatsApp','$.TikTok','$.SitioWeb')
             WHERE IdentidadVisualJson IS NOT NULL
            """);
    }
    protected override void Down(MigrationBuilder m) => throw new NotSupportedException(
        "La reversión exige conciliación de datos y respaldo ensayado; retirar columnas perdería redes y autorizaciones.");
}
