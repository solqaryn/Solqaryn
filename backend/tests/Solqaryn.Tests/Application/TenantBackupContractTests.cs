using Solqaryn.Infrastructure.Persistence;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class TenantBackupContractTests
{
    [Fact]
    public void ManifiestoCompletoNoExportaIdentidadGlobalCredencialesNiTablasTecnicas()
    {
        var c=TenantBackupContract.Cargar();var schema=c.EsquemaEsperado();var consultas=c.Preparar(schema,c.MigracionBase);
        Assert.Equal(209,schema.Count);Assert.Equal(149,consultas.Count);
        Assert.Equal("20261231162100_QaVerificacionContactoCorreoOutbox",c.MigracionBase);
        var cajaGaleria=Assert.Single(consultas,q=>q.Tabla=="CajasGalerias");Assert.Equal("galeria-caja",cajaGaleria.Adjuntos);Assert.Equal(new[]{"CajaId","EmpresaId"},cajaGaleria.Columnas);Assert.DoesNotContain("ImagenesJson",cajaGaleria.Sql);Assert.DoesNotContain("PendientesRetiroJson",cajaGaleria.Sql);
        var tema=Assert.Single(consultas,q=>q.Tabla=="TemaCalendarios");Assert.Contains("t.EmpresaId=@empresa",tema.Sql);Assert.DoesNotContain("HistorialJson",tema.Columnas);
        foreach(var tabla in new[]{"CampanasVitrina","CampanaVitrinaProductos","CampanaVitrinaCategorias"})Assert.Contains("t.EmpresaId=@empresa",Assert.Single(consultas,q=>q.Tabla==tabla).Sql);
        var patrimonio=Assert.Single(consultas,q=>q.Tabla=="ActivosFijos");Assert.Contains("t.EmpresaId=@empresa",patrimonio.Sql);
        var fotos=Assert.Single(consultas,q=>q.Tabla=="ActivosFijosGalerias");Assert.Equal("galeria-activo",fotos.Adjuntos);Assert.Equal(new[]{"ActivoFijoId","EmpresaId"},fotos.Columnas);
        var documentos=Assert.Single(consultas,q=>q.Tabla=="ActivosFijosDocumentos");Assert.Equal("documento-activo",documentos.Adjuntos);
        Assert.Contains("t.Estado IN (1,3)",documentos.Sql);Assert.DoesNotContain("CreadoPorUsuarioId",documentos.Columnas);Assert.DoesNotContain("RetiradoPorUsuarioId",documentos.Columnas);
        var eventos=Assert.Single(consultas,q=>q.Tabla=="ActivosFijosEventos");Assert.Contains("t.EmpresaId=@empresa",eventos.Sql);
        Assert.DoesNotContain("PayloadSha256",eventos.Columnas);Assert.DoesNotContain("OperacionId",eventos.Columnas);Assert.DoesNotContain("UsuarioId",eventos.Columnas);
        Assert.Contains("FichaAnterior",eventos.Columnas);Assert.Contains("FichaNueva",eventos.Columnas);
        Assert.Contains("t.EmpresaId=@empresa",Assert.Single(consultas,q=>q.Tabla=="ActivosFijosCiclos").Sql);
        foreach(var tabla in new[]{"ActivosFijosContabilidad","ActivosFijosContabilidadEventos"})
        {
            var q=Assert.Single(consultas,x=>x.Tabla==tabla);Assert.Contains("t.EmpresaId=@empresa",q.Sql);
            Assert.DoesNotContain("UsuarioId",q.Columnas);Assert.DoesNotContain("PayloadSha256",q.Columnas);Assert.DoesNotContain("OperacionId",q.Columnas);
        }
        Assert.Contains("AsientoAdquisicionId",Assert.Single(consultas,q=>q.Tabla=="ActivosFijosContabilidad").Columnas);
        Assert.Contains("ReversionDeId",Assert.Single(consultas,q=>q.Tabla=="ActivosFijosContabilidadEventos").Columnas);
        var liquidacion=Assert.Single(consultas,q=>q.Tabla=="LiquidacionesMonetarias");
        Assert.Contains("t.EmpresaId=@empresa",liquidacion.Sql);
        foreach(var columna in new[]{"ActorId","ClaveIdempotenciaHash","HuellaSolicitud"})Assert.DoesNotContain(columna,liquidacion.Columnas);
        foreach(var columna in new[]{"TasaId","TasaRevision","FuenteId","Tasa","ImporteBase","ImporteOrigen","ImporteDestino"})Assert.Contains(columna,liquidacion.Columnas);
        var cuenta=Assert.Single(consultas,q=>q.Tabla=="CuentasBancarias");Assert.Contains("MonedaBaseAltaEspecificacionId",cuenta.Columnas);
        var movimiento=Assert.Single(consultas,q=>q.Tabla=="MovimientosFinancieros");
        Assert.Contains("LiquidacionMonetariaId",movimiento.Columnas);Assert.Contains("MontoCuenta",movimiento.Columnas);
        Assert.Equal("weekly",c.Frecuencia);
        Assert.All(consultas,q=>{Assert.Contains("@empresa",q.Sql);Assert.DoesNotContain("SELECT *",q.Sql);Assert.NotEmpty(q.Columnas);});
        foreach(var tabla in new[]{"EmpresaConfiguraciones","UsuarioRolesPlataforma","SesionesRevisionPlataforma","TiendaSesionesCliente","PoliticasIntentosGlobales","PoliticasIntentosEmpresa","UsuarioEstadoIntentos","CuentaClienteEstadoIntentos","UsuarioRecuperacionDesafios","UsuarioRecuperacionOutbox","UsuarioRecuperacionSesiones","CuentaClienteRecuperacionDesafios","CuentaClienteRecuperacionOutbox","CuentaClienteRecuperacionSesiones","UsuarioContactosRecuperacion","UsuarioDesafiosContacto","CuentaClienteContactosRecuperacion","CuentaClienteDesafiosContacto","VerificacionContactoCorreoOutbox","EnlacesPublicosFactura","MensajesOutbox","WebhooksEntrantes","Planes","FuentesCatalogoGeografico","RegionesGeograficas","Paises","PrefijosInternacionales","Idiomas","Monedas","ZonasHorarias","PaisPrefijos","PaisIdiomas","PaisMonedas","PaisZonasHorarias","NivelesDivisionAdministrativa","DivisionesAdministrativas","LocalidadesGeograficas","ReglasTelefonicasPais","RangosTelefonicosNacionales","TiposDocumentoPais","ReglasDocumentoPais","MonedaEspecificaciones","ParesTipoCambio","TiposCambioReferencia","FuentesNormativasFiscales","PerfilesFiscalesRegionales","ReglasImpuestoPerfilFiscal","ReglasDocumentoPerfilFiscal"})
            Assert.DoesNotContain(consultas,q=>q.Tabla==tabla);
        var usuario=Assert.Single(consultas,q=>q.Tabla=="Usuarios");Assert.DoesNotContain("PasswordHash",usuario.Columnas);Assert.DoesNotContain("TelefonoE164",usuario.Columnas);Assert.DoesNotContain("TelefonoReglaId",usuario.Columnas);Assert.Contains("NOT EXISTS",usuario.Sql);Assert.DoesNotContain(usuario.Columnas,x=>x.StartsWith("Documento",StringComparison.Ordinal));
        foreach(var tabla in new[]{"Clientes","Proveedores","Empresas"})
        {var q=Assert.Single(consultas,x=>x.Tabla==tabla);Assert.Contains("DocumentoCifrado",q.Columnas);Assert.Contains("DocumentoVersionClave",q.Columnas);Assert.DoesNotContain("ClaveHuella",q.Columnas); }
        var fiscal=Assert.Single(consultas,q=>q.Tabla=="Facturas");Assert.Contains("PerfilFiscalRegionalId",fiscal.Columnas);Assert.Contains("SucursalFiscalId",fiscal.Columnas);Assert.Contains("NumeroSerieInterna",fiscal.Columnas);
        var publicacion=Assert.Single(consultas,q=>q.Tabla=="TiendasPublicadas");Assert.True(publicacion.SoloReferencia);Assert.DoesNotContain("DesafioDns",publicacion.Columnas);
        var auditoria=Assert.Single(consultas,q=>q.Tabla=="RegistrosAuditoria");Assert.DoesNotContain("ValoresNuevos",auditoria.Columnas);Assert.Contains("t.AmbitoAutoridad=1",auditoria.Sql);Assert.Contains("t.OrigenAutorizacion<>4",auditoria.Sql);Assert.Contains("t.OrigenAutorizacion<>5",auditoria.Sql);
    }
    [Fact]
    public void ColumnaNuevaTablaNuevaOFaltaNoPermitenRespaldar()
    {
        var c=TenantBackupContract.Cargar();var schema=c.EsquemaEsperado().ToDictionary(x=>x.Key,x=>x.Value);
        Assert.Throws<InvalidOperationException>(()=>c.Preparar(schema,"otra-migracion"));
        schema["Usuarios"]=schema["Usuarios"].Append("NuevaCredencial").ToArray();
        Assert.Throws<InvalidOperationException>(()=>c.Preparar(schema,c.MigracionBase));
        schema=c.EsquemaEsperado().ToDictionary(x=>x.Key,x=>x.Value);schema.Add("OtraTabla",new[]{"Id"});
        Assert.Throws<InvalidOperationException>(()=>c.Preparar(schema,c.MigracionBase));
        schema=c.EsquemaEsperado().ToDictionary(x=>x.Key,x=>x.Value);schema.Remove("ConfigEmpresas");
        Assert.Throws<InvalidOperationException>(()=>c.Preparar(schema,c.MigracionBase));
    }
}
