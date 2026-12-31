using Microsoft.EntityFrameworkCore;

namespace Solqaryn.Infrastructure.Persistence;

/// <summary>
/// Contrato físico complementario para bases MySQL nuevas en Fase 7.
/// Preserva artefactos históricos que no forman parte del modelo EF actual
/// pero sí son invariantes funcionales del esquema canónico certificado.
/// </summary>
public static class CanonicalMySqlPhysicalContract
{
    public static async Task ApplyFreshBootstrapSupplementsAsync(
        AppDbContext db,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(db);

        await EnsureInventarioOriginBridgeAsync(db, cancellationToken);
        await QaCommercialOwnershipV1.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV2.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV3.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV4.InstallFreshPhysicalAsync(db, cancellationToken);
        await VerifyFreshCheckoutPedidoAsync(db, cancellationToken);
        await VerifyFreshFacturaPagoAsync(db, cancellationToken);
        await QaSucursalGaleriaSchema.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCentroCostoOwnershipV10.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaAccountingOwnershipV11.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCargaMasivaOwnershipV12.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaCosteoOwnership.InstallFreshPhysicalAsync(db, cancellationToken);
        await QaTrazabilidadComercialSchema.AdoptFreshPhysicalAsync(db, cancellationToken);
        await QaDevolucionProveedorPhysicalContract.AdoptFreshAsync(db, cancellationToken);
        await QaDevolucionClientePhysicalContract.AdoptFreshAsync(db, cancellationToken);
        await QaNotaCreditoClientePhysicalContract.AdoptFreshAsync(db, cancellationToken);
        await QaTesoreriaP5PhysicalContract.AdoptFreshAsync(db, cancellationToken);
        await AdoptFreshIdentidadVisualAsync(db, cancellationToken);
        await AdoptFreshPublicStoreAsync(db, cancellationToken);
        await AdoptFreshCajaMovimientoIdempotenciaAsync(db, cancellationToken);
        await AdoptFreshRevisionPlataformaAsync(db, cancellationToken);
        await AdoptFreshIdentidadDiferenciadaAsync(db,cancellationToken);
        await AdoptFreshArchivadoEmpresasPlanesAsync(db,cancellationToken);
        await AdoptFreshModalidadesRedesEmpresaAsync(db,cancellationToken);
        await AdoptFreshRespaldoEmpresaAsync(db,cancellationToken);
        await QaCatalogoGeograficoPhysicalContract.AdoptarFreshAsync(db, cancellationToken);
        await QaJerarquiaTerritorialPhysicalContract.AdoptarFreshAsync(db, cancellationToken);
        await QaTelefoniaInternacionalPhysicalContract.AdoptarFreshAsync(db, cancellationToken);
        await QaDocumentosPaisPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaMonedaBasePhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaTiposCambioPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaDireccionesPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaLocalizacionRegionalPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaFiscalRegionalPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaContactosRecuperacionPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaPoliticasIntentosPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaMotorRecuperacionPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaTemaCalendarioPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaCampanasVitrinaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaRankingVitrinaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaCajaFisicaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaCajaGaleriaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaLoteExpedientePhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaSerieExpedientePhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaActivoFijoPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaActivoCicloPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaActivoContablePhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaHistorialCategoriaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaCompraDocumentoReservaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaAud06CuentaMonedaPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaAud06LiquidacionPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await QaVerificacionContactoCorreoPhysicalContract.AdoptarFreshAsync(db,cancellationToken);
        await SeedPaymentMethodsAsync(db, cancellationToken);
        await SeedTipoClientePredeterminadoAsync(db, cancellationToken);
    }

    // EnsureCreated ya materializa el modelo vigente. Sólo adoptar el contrato
    // nuevo en un esquema inicial vacío y físicamente compatible; jamás en QA activa.
    private static async Task AdoptFreshRevisionPlataformaAsync(AppDbContext db, CancellationToken ct)
    {
        var roles = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Roles").SingleAsync(ct);
        var users = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Usuarios").SingleAsync(ct);
        var grants = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM RolPermisosRevisionPlataforma").SingleAsync(ct);
        var sessions = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM SesionesRevisionPlataforma").SingleAsync(ct);
        var keys = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA=DATABASE() AND NON_UNIQUE=0 AND SUB_PART IS NULL
             AND ((TABLE_NAME='Roles' AND INDEX_NAME='AK_Roles_Id_Ambito')
              OR (TABLE_NAME='Permisos' AND INDEX_NAME='AK_Permisos_Id_Ambito'))
             AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='Id') OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='Ambito'))
            """).SingleAsync(ct);
        var fks = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE
             WHERE TABLE_SCHEMA=DATABASE() AND
             ((TABLE_NAME='RolPermisosRevisionPlataforma' AND
              ((CONSTRAINT_NAME='FK_RolRevisionPermiso_Roles_Ambito' AND REFERENCED_TABLE_NAME='Roles'
                AND ((COLUMN_NAME='RolPlataformaId' AND REFERENCED_COLUMN_NAME='Id') OR (COLUMN_NAME='AmbitoRol' AND REFERENCED_COLUMN_NAME='Ambito')))
              OR (CONSTRAINT_NAME='FK_RolRevisionPermiso_Permisos_Ambito' AND REFERENCED_TABLE_NAME='Permisos'
                AND ((COLUMN_NAME='PermisoEmpresaId' AND REFERENCED_COLUMN_NAME='Id') OR (COLUMN_NAME='AmbitoPermiso' AND REFERENCED_COLUMN_NAME='Ambito')))))
              OR (TABLE_NAME='SesionesRevisionPlataforma' AND
              ((CONSTRAINT_NAME='FK_RevisionPlataforma_Usuarios' AND COLUMN_NAME='UsuarioId' AND REFERENCED_TABLE_NAME='Usuarios' AND REFERENCED_COLUMN_NAME='Id')
              OR (CONSTRAINT_NAME='FK_RevisionPlataforma_Empresas' AND COLUMN_NAME='EmpresaObjetivoId' AND REFERENCED_TABLE_NAME='Empresas' AND REFERENCED_COLUMN_NAME='Id'))))
            """).SingleAsync(ct);
        var checks = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
            WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
            AND ((TABLE_NAME='RolPermisosRevisionPlataforma' AND CONSTRAINT_NAME='CK_RolRevisionPermiso_Ambito')
            OR (TABLE_NAME='SesionesRevisionPlataforma' AND CONSTRAINT_NAME IN ('CK_RevisionPlataforma_Vigencia','CK_RevisionPlataforma_Motivo')))
            """).SingleAsync(ct);
        if (roles != 0 || users != 0 || grants != 0 || sessions != 0 || keys != 4 || fks != 6 || checks != 3)
            throw new InvalidOperationException("Esquema inicial de revisión de plataforma incompatible o no vacío.");
        await new Solqaryn.Infrastructure.Services.SeedPermisoService(db).SeedCatalogoPlataformaAsync();
        await db.SaveChangesAsync(ct);
        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] {"20261225044500_QaAutoridadRevisionPlataforma","10.0.12"},ct);
    }

    // EnsureCreated already built the current schema. Adopt this migration only
    // in the empty, verified fresh bootstrap; existing databases still run Up.
    private static async Task AdoptFreshRespaldoEmpresaAsync(AppDbContext db,CancellationToken ct)
    {
        var rows=await db.Database.SqlQueryRaw<long>("SELECT (SELECT COUNT(*) FROM AgendasRespaldoEmpresa)+(SELECT COUNT(*) FROM TrabajosRespaldoEmpresa) AS Value").SingleAsync(ct);
        var columns=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
            AND ((TABLE_NAME='AgendasRespaldoEmpresa' AND (
                (COLUMN_NAME IN ('EmpresaId','DiaUtc','HoraUtc') AND DATA_TYPE='int' AND IS_NULLABLE='NO') OR
                (COLUMN_NAME='Activa' AND COLUMN_TYPE='tinyint(1)' AND IS_NULLABLE='NO') OR
                (COLUMN_NAME='Version' AND CHARACTER_MAXIMUM_LENGTH=32 AND IS_NULLABLE='NO')))
            OR (TABLE_NAME='TrabajosRespaldoEmpresa' AND (
                (COLUMN_NAME IN ('Id','Version') AND CHARACTER_MAXIMUM_LENGTH=32 AND IS_NULLABLE='NO') OR
                (COLUMN_NAME IN ('EmpresaId','Estado','Intentos') AND DATA_TYPE='int' AND IS_NULLABLE='NO') OR
                (COLUMN_NAME IN ('PeriodoUtc','CreadoUtc') AND DATA_TYPE='datetime' AND IS_NULLABLE='NO') OR
                (COLUMN_NAME IN ('InicioUtc','FinalUtc','ExpiraUtc','LeaseHastaUtc','ArchivoEliminadoUtc') AND DATA_TYPE='datetime' AND IS_NULLABLE='YES') OR
                (COLUMN_NAME='Lease' AND CHARACTER_MAXIMUM_LENGTH=32 AND IS_NULLABLE='YES') OR
                (COLUMN_NAME='Bytes' AND DATA_TYPE='bigint' AND IS_NULLABLE='YES') OR
                (COLUMN_NAME='Sha256' AND CHARACTER_MAXIMUM_LENGTH=64 AND IS_NULLABLE='YES') OR
                (COLUMN_NAME IN ('CodigoError','ClaveVersion') AND CHARACTER_MAXIMUM_LENGTH=40 AND IS_NULLABLE='YES'))))
            """).SingleAsync(ct);
        var checks=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME IN ('AgendasRespaldoEmpresa','TrabajosRespaldoEmpresa') AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
            AND CONSTRAINT_NAME IN ('CK_AgendasRespaldoEmpresa_Horario','CK_TrabajosRespaldoEmpresa_Estado','CK_TrabajosRespaldoEmpresa_Lease')
            """).SingleAsync(ct);
        var unique=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME='TrabajosRespaldoEmpresa' AND INDEX_NAME='IX_TrabajosRespaldoEmpresa_EmpresaId_PeriodoUtc' AND NON_UNIQUE=0
            AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='EmpresaId') OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='PeriodoUtc'))
            """).SingleAsync(ct);
        if(rows!=0||columns!=22||checks!=3||unique!=2)throw new InvalidOperationException("Contrato inicial de respaldos incompatible o no vacío.");
        await db.Database.ExecuteSqlRawAsync("INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[]{"20261225202000_QaRespaldoEmpresa","10.0.12"},ct);
    }

    private static async Task AdoptFreshModalidadesRedesEmpresaAsync(AppDbContext db,CancellationToken ct)
    {
        var filas=await db.Database.SqlQueryRaw<long>("SELECT (SELECT COUNT(*) FROM TiendasPublicadas)+(SELECT COUNT(*) FROM ConfigEmpresas)+(SELECT COUNT(*) FROM EmpresaConfiguraciones) AS Value").SingleAsync(ct);
        var cols=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
            AND ((TABLE_NAME='TiendasPublicadas' AND COLUMN_NAME IN ('SlugAutorizado','SubdominioAutorizado','DominioPropioAutorizado','SlugHabilitado','DominioPropioHabilitado','SlugPrivadoHabilitado','SubdominioPrivadoHabilitado','DominioPropioPrivadoHabilitado') AND COLUMN_TYPE='tinyint(1)' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='0')
              OR (TABLE_NAME='TiendasPublicadas' AND COLUMN_NAME IN ('DominioProveedorVerificado','DominioProveedorPreparado') AND CHARACTER_MAXIMUM_LENGTH=32 AND IS_NULLABLE='YES')
              OR (TABLE_NAME='TiendasPublicadas' AND COLUMN_NAME='DominioDnsAcreditadoHastaUtc' AND DATA_TYPE='datetime' AND IS_NULLABLE='YES')
              OR (TABLE_NAME='ConfigEmpresas' AND COLUMN_NAME IN ('Facebook','Instagram','TikTok','SitioWeb') AND CHARACTER_MAXIMUM_LENGTH=500 AND IS_NULLABLE='YES')
              OR (TABLE_NAME='ConfigEmpresas' AND COLUMN_NAME='WhatsApp' AND CHARACTER_MAXIMUM_LENGTH=25 AND IS_NULLABLE='YES')
              OR (TABLE_NAME='EmpresaConfiguraciones' AND COLUMN_NAME='TikTok' AND CHARACTER_MAXIMUM_LENGTH=500 AND IS_NULLABLE='YES')
              OR (TABLE_NAME='Empresas' AND COLUMN_NAME='RazonSocial' AND CHARACTER_MAXIMUM_LENGTH=250 AND IS_NULLABLE='YES')
              OR (TABLE_NAME='Empresas' AND COLUMN_NAME='CorreoContacto' AND CHARACTER_MAXIMUM_LENGTH=254 AND IS_NULLABLE='YES'))
            """).SingleAsync(ct);
        if(filas!=0 || cols!=19) throw new InvalidOperationException("Contrato inicial de modalidades y redes incompatible o no vacío.");
        await db.Database.ExecuteSqlRawAsync("INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[]{"20261225200000_QaModalidadesRedesEmpresa","10.0.12"},ct);
    }

    private static async Task AdoptFreshArchivadoEmpresasPlanesAsync(AppDbContext db,CancellationToken ct)
    {
        var empresas=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Empresas").SingleAsync(ct);
        var planes=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Planes").SingleAsync(ct);
        var suscripciones=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Suscripciones").SingleAsync(ct);
        var roles=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Roles").SingleAsync(ct);
        var columnas=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('Empresas','Planes') AND COLUMN_NAME='Eliminado'
             AND COLUMN_TYPE='tinyint(1)' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='0'
            """).SingleAsync(ct);
        var checks=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
             WHERE TABLE_SCHEMA=DATABASE() AND CONSTRAINT_TYPE='CHECK' AND ENFORCED='YES'
               AND ((TABLE_NAME='Empresas' AND CONSTRAINT_NAME='CK_Empresas_Eliminado_Inactivo')
                 OR (TABLE_NAME='Planes' AND CONSTRAINT_NAME='CK_Planes_Eliminado_Inactivo'))
            """).SingleAsync(ct);
        var permiso=await db.Permisos.IgnoreQueryFilters().CountAsync(p=>
            p.Modulo==Solqaryn.Domain.Enums.ModuloSistema.ConfiguracionPlataforma &&
            p.Accion==Solqaryn.Domain.Enums.AccionPermiso.EliminarLogico &&
            p.Ambito==Solqaryn.Domain.Enums.AmbitoAutorizacion.Plataforma && p.Activo && !p.Eliminado,ct);
        if(empresas!=0 || planes!=0 || suscripciones!=0 || roles!=0 || columnas!=2 || checks!=2 || permiso!=1)
            throw new InvalidOperationException("Contrato inicial de archivado incompatible o no vacío.");
        await db.Database.ExecuteSqlRawAsync("INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[]{"20261225164000_QaArchivadoEmpresasPlanes","10.0.12"},ct);
    }

    private static async Task AdoptFreshIdentidadDiferenciadaAsync(AppDbContext db,CancellationToken ct)
    {
        var usuarios=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Usuarios").SingleAsync(ct);
        var roles=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM Roles").SingleAsync(ct);
        var conversiones=await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ConversionesIdentidadEmpresa").SingleAsync(ct);
        var propietario=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Roles' AND COLUMN_NAME='PropietarioClave'
              AND DATA_TYPE='int' AND EXTRA='VIRTUAL GENERATED' AND REPLACE(REPLACE(LOWER(GENERATION_EXPRESSION),'`',''),' ','')='coalesce(empresaid,0)'
            """).SingleAsync(ct);
        var llave=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME='Roles' AND INDEX_NAME='UX_Roles_Ambito_Propietario_Nombre' AND NON_UNIQUE=0
            AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='Ambito') OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='PropietarioClave') OR (SEQ_IN_INDEX=3 AND COLUMN_NAME='NombreNormalizado'))
            """).SingleAsync(ct);
        var vieja=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
            AND TABLE_NAME='Roles' AND INDEX_NAME='IX_Roles_NombreNormalizado'
            """).SingleAsync(ct);
        var version=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Usuarios'
            AND COLUMN_NAME='VersionSesion' AND DATA_TYPE='int' AND IS_NULLABLE='NO' AND COLUMN_DEFAULT='1'
            """).SingleAsync(ct);
        var fks=await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ConversionesIdentidadEmpresa'
            AND ((CONSTRAINT_NAME='FK_ConversionIdentidadEmpresa_Membresia' AND COLUMN_NAME='UsuarioEmpresaId' AND REFERENCED_TABLE_NAME='UsuarioEmpresas' AND REFERENCED_COLUMN_NAME='Id')
              OR (CONSTRAINT_NAME='FK_ConversionIdentidadEmpresa_Actor' AND COLUMN_NAME='AutorizadoPorUsuarioId' AND REFERENCED_TABLE_NAME='Usuarios' AND REFERENCED_COLUMN_NAME='Id'))
            """).SingleAsync(ct);
        if(usuarios!=0 || roles!=0 || conversiones!=0 || propietario!=1 || llave!=3 || vieja!=0 || version!=1 || fks!=2)
        {
            var detalle=await db.Database.SqlQueryRaw<string>("""
                SELECT CONCAT(COALESCE(EXTRA,''),'|',COALESCE(GENERATION_EXPRESSION,'')) AS Value FROM INFORMATION_SCHEMA.COLUMNS
                WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='Roles' AND COLUMN_NAME='PropietarioClave'
                """).ToListAsync(ct);
            throw new InvalidOperationException($"Contrato inicial de identidad diferenciada incompatible: usuarios={usuarios};roles={roles};conversiones={conversiones};propietario={propietario};llave={llave};vieja={vieja};version={version};fks={fks};generada={string.Join(",",detalle)}.");
        }
        await db.Database.ExecuteSqlRawAsync("INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[]{"20261225052500_QaIdentidadDiferenciada","10.0.12"},ct);
    }

    private static async Task AdoptFreshIdentidadVisualAsync(AppDbContext db, CancellationToken ct)
    {
        var exact = await db.Database.SqlQueryRaw<int>("""
            SELECT CAST(COUNT(*) AS SIGNED) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ConfigEmpresas'
              AND COLUMN_NAME='IdentidadVisualJson' AND COLUMN_TYPE='longtext'
              AND IS_NULLABLE='YES' AND COLUMN_DEFAULT IS NULL
            """).SingleAsync(ct);
        var filas = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM ConfigEmpresas").SingleAsync(ct);
        if (exact != 1 || filas != 0)
            throw new InvalidOperationException("No se reconoce identidad visual como parte de un esquema inicial no vacío o incompatible.");
        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { "20261222170500_QaIdentidadVisualEmpresa", "10.0.12" }, ct);
    }

    public const string CajaMovimientoIdempotenciaMigrationId = "20261224233000_QaCajaMovimientoIdempotencia";

    // EnsureCreated already includes the model column/index. Adopt only the exact
    // empty fresh-bootstrap shape, never an existing QA database.
    private static async Task AdoptFreshCajaMovimientoIdempotenciaAsync(AppDbContext db, CancellationToken ct)
    {
        var column = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajaMovimientos'
             AND COLUMN_NAME='ClaveIdempotencia' AND COLUMN_TYPE='varchar(36)'
             AND IS_NULLABLE='YES' AND COLUMN_DEFAULT IS NULL
            """).SingleAsync(ct);
        var keys = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajaMovimientos'
             AND INDEX_NAME='UX_CajaMovimientos_Sesion_Clave' AND NON_UNIQUE=0 AND SUB_PART IS NULL
             AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='CajaSesionId')
               OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='ClaveIdempotencia'))
            """).SingleAsync(ct);
        var keyCount = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS
             WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='CajaMovimientos'
             AND INDEX_NAME='UX_CajaMovimientos_Sesion_Clave'
            """).SingleAsync(ct);
        var movements = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM CajaMovimientos").SingleAsync(ct);
        if (column != 1 || keys != 2 || keyCount != 2 || movements != 0)
            throw new InvalidOperationException("Caja movement idempotency fresh bootstrap incompatible or nonempty.");
        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { CajaMovimientoIdempotenciaMigrationId, "10.0.12" }, ct);
    }

    public const string StorefrontAccountMigrationId = "20261223133000_QaStorefrontCuentaTenant";

    // EnsureCreated already creates P1/P3 tables from the current EF model.
    // Adopt only an empty, exact fresh schema and add the supplementary physical FK.
    private static async Task AdoptFreshPublicStoreAsync(AppDbContext db, CancellationToken ct)
    {
        var publications = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM TiendasPublicadas").SingleAsync(ct);
        var accounts = await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM TiendaCuentasCliente").SingleAsync(ct);
        var publicationColumns = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='TiendasPublicadas'
              AND COLUMN_NAME IN ('EmpresaId','Slug','Publicada','SubdominioHabilitado','DominioPropio','DesafioDns','DominioVerificadoUtc','DominioValidoHastaUtc','Principal','Version')
            """).SingleAsync(ct);
        if (publications != 0 || accounts != 0 || publicationColumns != 10)
            throw new InvalidOperationException("QA storefront fresh bootstrap incompatible or nonempty.");
        await db.Database.ExecuteSqlRawAsync("""
            ALTER TABLE TiendaCuentasCliente ADD CONSTRAINT FK_TiendaCuentasCliente_Cliente_Empresa
            FOREIGN KEY (EmpresaId,ClienteId) REFERENCES Clientes(EmpresaId,Id) ON DELETE RESTRICT
            """,ct);
        await VerifyStorefrontAccountsAsync(db, ct);
        await db.Database.ExecuteSqlRawAsync(
            "INSERT INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1}),({2},{1})",
            new object[] {"20261223001500_QaTiendaPublicacion","10.0.12",StorefrontAccountMigrationId},ct);
    }

    public static async Task VerifyStorefrontAccountsAsync(AppDbContext db, CancellationToken ct = default)
    {
        var column = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA=DATABASE()
             AND TABLE_NAME='TiendaCuentasCliente' AND COLUMN_NAME='EmpresaId' AND COLUMN_TYPE='int' AND IS_NULLABLE='NO'
            """).SingleAsync(ct);
        var keys = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
             AND TABLE_NAME='TiendaCuentasCliente' AND INDEX_NAME='UX_TiendaCuentasCliente_Empresa_Correo' AND NON_UNIQUE=0
             AND ((SEQ_IN_INDEX=1 AND COLUMN_NAME='EmpresaId') OR (SEQ_IN_INDEX=2 AND COLUMN_NAME='CorreoNormalizado'))
            """).SingleAsync(ct);
        var legacy = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
             AND TABLE_NAME='TiendaCuentasCliente' AND INDEX_NAME='UX_TiendaCuentasCliente_Correo'
            """).SingleAsync(ct);
        var edge = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.KEY_COLUMN_USAGE WHERE TABLE_SCHEMA=DATABASE()
             AND TABLE_NAME='TiendaCuentasCliente' AND CONSTRAINT_NAME='FK_TiendaCuentasCliente_Cliente_Empresa'
             AND REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='Clientes'
             AND ((ORDINAL_POSITION=1 AND COLUMN_NAME='EmpresaId' AND REFERENCED_COLUMN_NAME='EmpresaId')
               OR (ORDINAL_POSITION=2 AND COLUMN_NAME='ClienteId' AND REFERENCED_COLUMN_NAME='Id'))
            """).SingleAsync(ct);
        var mismatch = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM TiendaCuentasCliente a LEFT JOIN Clientes c ON c.Id=a.ClienteId
             WHERE c.Id IS NULL OR c.EmpresaId IS NULL OR c.EmpresaId<>a.EmpresaId
            """).SingleAsync(ct);
        if(column!=1||keys!=2||legacy!=0||edge!=2||mismatch!=0)
            throw new InvalidOperationException("QA storefront tenant account physical contract failed.");
    }

    public static async Task VerifyAsync(
        AppDbContext db,
        CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(db);
        await QaCommercialOwnershipV1.VerifyPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV2.VerifyPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV3.VerifyPhysicalAsync(db, cancellationToken);
        await QaCommercialOwnershipV4.VerifyPhysicalAsync(db, cancellationToken);
        await QaAccountingOwnershipV11.VerifyPhysicalAsync(db, cancellationToken);
        await QaCargaMasivaOwnershipV12.VerifyPhysicalAsync(db, cancellationToken);
        await QaCosteoOwnership.VerifyPhysicalAsync(db, cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaCatalogoGeograficoPhysicalContract.MigrationId))
            await QaCatalogoGeograficoPhysicalContract.VerificarAsync(db, cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaJerarquiaTerritorialPhysicalContract.MigrationId))
            await QaJerarquiaTerritorialPhysicalContract.VerificarAsync(db, cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaTelefoniaInternacionalPhysicalContract.MigrationId))
            await QaTelefoniaInternacionalPhysicalContract.VerificarAsync(db, cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaDocumentosPaisPhysicalContract.MigrationId))
            await QaDocumentosPaisPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaMonedaBasePhysicalContract.MigrationId))
            await QaMonedaBasePhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaTiposCambioPhysicalContract.MigrationId))
            await QaTiposCambioPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaDireccionesPhysicalContract.MigrationId))
            await QaDireccionesPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaLocalizacionRegionalPhysicalContract.MigrationId))
            await QaLocalizacionRegionalPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaFiscalRegionalPhysicalContract.MigrationId))
            await QaFiscalRegionalPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaContactosRecuperacionPhysicalContract.MigrationId))
            await QaContactosRecuperacionPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaPoliticasIntentosPhysicalContract.MigrationId))
            await QaPoliticasIntentosPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaMotorRecuperacionPhysicalContract.MigrationId))
            await QaMotorRecuperacionPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaTemaCalendarioPhysicalContract.MigrationId))
            await QaTemaCalendarioPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaCampanasVitrinaPhysicalContract.MigrationId))
            await QaCampanasVitrinaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaRankingVitrinaPhysicalContract.MigrationId))
            await QaRankingVitrinaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaCajaFisicaPhysicalContract.MigrationId))
            await QaCajaFisicaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaCajaGaleriaPhysicalContract.MigrationId))
            await QaCajaGaleriaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaLoteExpedientePhysicalContract.MigrationId))
            await QaLoteExpedientePhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaSerieExpedientePhysicalContract.MigrationId))
            await QaSerieExpedientePhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaActivoFijoPhysicalContract.MigrationId))
            await QaActivoFijoPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaActivoCicloPhysicalContract.MigrationId))
            await QaActivoCicloPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaActivoContablePhysicalContract.MigrationId))
            await QaActivoContablePhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaHistorialCategoriaPhysicalContract.MigrationId))
            await QaHistorialCategoriaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaCompraDocumentoReservaPhysicalContract.MigrationId))
            await QaCompraDocumentoReservaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaAud06CuentaMonedaPhysicalContract.MigrationId))
            await QaAud06CuentaMonedaPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaAud06LiquidacionPhysicalContract.MigrationId))
            await QaAud06LiquidacionPhysicalContract.VerificarAsync(db,cancellationToken);
        if ((await db.Database.GetAppliedMigrationsAsync(cancellationToken)).Contains(QaVerificacionContactoCorreoPhysicalContract.MigrationId))
            await QaVerificacionContactoCorreoPhysicalContract.VerificarAsync(db,cancellationToken);

        var triggerCount = await db.Database
            .SqlQueryRaw<long>("""
                SELECT COUNT(*) AS Value
                FROM INFORMATION_SCHEMA.TRIGGERS
                WHERE TRIGGER_SCHEMA = DATABASE()
                  AND TRIGGER_NAME IN (
                    'TR_MovimientosInventario_N06_OrigenTipado_BI',
                    'TR_MovimientosInventario_N06_OrigenTipado_BU'
                  )
                """)
            .SingleAsync(cancellationToken);

        if (triggerCount != 2)
            throw new InvalidOperationException(
                $"Canonical MySQL inventario bridge mismatch: triggers={triggerCount}.");

        var constraintCount = await db.Database
            .SqlQueryRaw<long>("""
                SELECT COUNT(*) AS Value
                FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
                WHERE CONSTRAINT_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'MovimientosInventario'
                  AND CONSTRAINT_TYPE = 'CHECK'
                  AND CONSTRAINT_NAME = 'CK_MovimientosInventario_OrigenTipado_Exclusivo_N06'
                """)
            .SingleAsync(cancellationToken);

        if (constraintCount != 1)
            throw new InvalidOperationException(
                $"Canonical MySQL inventario origin constraint mismatch: count={constraintCount}.");

        var paymentSeedCount = await db.Database
            .SqlQueryRaw<long>("""
                SELECT COUNT(*) AS Value
                FROM MetodosPago
                WHERE EmpresaId IS NULL AND CAST(Codigo AS BINARY) IN (
                    CAST('Efectivo' AS BINARY),
                    CAST('Transferencia' AS BINARY),
                    CAST('Tarjeta' AS BINARY),
                    CAST('Otro' AS BINARY)
                )
                  AND Activo = 1
                  AND Eliminado = 0
                """)
            .SingleAsync(cancellationToken);

        if (paymentSeedCount != 4)
            throw new InvalidOperationException(
                $"Canonical payment-method seed mismatch: count={paymentSeedCount}.");

        var defaultCustomerTypeSeedCount = await db.Database
            .SqlQueryRaw<long>("""
                SELECT COUNT(*) AS Value
                FROM TipoClientes
                WHERE EmpresaId IS NULL AND Codigo = 'SIN_CLASIFICAR'
                  AND EsSistema = 1
                  AND EsPredeterminado = 1
                  AND Activo = 1
                  AND Eliminado = 0
                """)
            .SingleAsync(cancellationToken);

        if (defaultCustomerTypeSeedCount != 1)
            throw new InvalidOperationException(
                $"Canonical default customer-type seed mismatch: count={defaultCustomerTypeSeedCount}.");
    }

    // EnsureCreated already materializes the current EF model. Record V6 only
    // for a newly bootstrapped schema after checking the actual contract.
    private static async Task VerifyFreshCheckoutPedidoAsync(AppDbContext db, CancellationToken ct)
    {
        var count = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='PedidosVenta' AND IS_NULLABLE='YES'
            AND ((COLUMN_NAME='CostoEnvio' AND COLUMN_TYPE='decimal(18,2)')
              OR (COLUMN_NAME='MonedaCheckout' AND COLUMN_TYPE='varchar(3)')
              OR (COLUMN_NAME='TarifaEnvioCheckout' AND COLUMN_TYPE='varchar(120)')
              OR (COLUMN_NAME='EntregaCheckoutJson' AND COLUMN_TYPE='longtext'))
            """).SingleAsync(ct);
        var check = await db.Database.SqlQueryRaw<string>("""
            SELECT c.CHECK_CLAUSE AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t
            JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA
                AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
            WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='PedidosVenta'
                AND t.CONSTRAINT_NAME='CK_PedidosVenta_Checkout_Atomico' AND t.ENFORCED='YES'
            """).SingleAsync(ct);
        static string Normalize(string value) =>
            string.Concat(value.Where(c => !char.IsWhiteSpace(c) && c != '`' && c != '(' && c != ')')).ToLowerInvariant();
        if (count != 4 || Normalize(check) != Normalize("((`CostoEnvio` IS NULL AND `MonedaCheckout` IS NULL AND `TarifaEnvioCheckout` IS NULL AND `EntregaCheckoutJson` IS NULL) OR (`CostoEnvio` IS NOT NULL AND `CostoEnvio` >= 0 AND `MonedaCheckout` IS NOT NULL AND CHAR_LENGTH(`MonedaCheckout`) = 3 AND `TarifaEnvioCheckout` IS NOT NULL AND `EntregaCheckoutJson` IS NOT NULL AND `CotizacionId` IS NULL))") ||
            await db.Set<Solqaryn.Domain.Entities.PedidoVenta>().IgnoreQueryFilters().AnyAsync(ct))
            throw new InvalidOperationException("Fresh checkout schema must match V6 and contain no orders.");
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { "20261128183000_QaCheckoutPedidoV6", "10.0.12" }, ct);
    }

    private static async Task VerifyFreshFacturaPagoAsync(AppDbContext db, CancellationToken ct)
    {
        var count = await db.Database.SqlQueryRaw<long>("""
            SELECT COUNT(*) AS Value FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='FacturaPagos' AND IS_NULLABLE='YES'
                AND COLUMN_TYPE='varchar(64)' AND COLUMN_NAME IN ('ClaveIdempotenciaHash','HuellaSolicitud')
            """).SingleAsync(ct);
        var ix = await db.Database.SqlQueryRaw<string>("""
            SELECT CONCAT(SEQ_IN_INDEX,':',COLUMN_NAME,':',NON_UNIQUE) AS Value
            FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
                AND TABLE_NAME='FacturaPagos' AND INDEX_NAME='UX_FacturaPagos_Factura_ClaveIdempotencia'
            """).ToListAsync(ct);
        var check = await db.Database.SqlQueryRaw<string>("""
            SELECT c.CHECK_CLAUSE AS Value FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS t
            JOIN INFORMATION_SCHEMA.CHECK_CONSTRAINTS c ON c.CONSTRAINT_SCHEMA=t.CONSTRAINT_SCHEMA
                AND c.CONSTRAINT_NAME=t.CONSTRAINT_NAME
            WHERE t.CONSTRAINT_SCHEMA=DATABASE() AND t.TABLE_NAME='FacturaPagos'
                AND t.CONSTRAINT_NAME='CK_FacturaPagos_Idempotencia_Atomica' AND t.ENFORCED='YES'
            """).SingleAsync(ct);
        static string Normalize(string value) =>
            string.Concat(value.Where(c => !char.IsWhiteSpace(c) && c != '`' && c != '(' && c != ')')).ToLowerInvariant();
        if (count != 2 || !ix.OrderBy(s => s).SequenceEqual(new[] { "1:FacturaId:0", "2:ClaveIdempotenciaHash:0" }) ||
            Normalize(check) != Normalize("((`ClaveIdempotenciaHash` IS NULL AND `HuellaSolicitud` IS NULL) OR (`ClaveIdempotenciaHash` IS NOT NULL AND `HuellaSolicitud` IS NOT NULL AND CHAR_LENGTH(`ClaveIdempotenciaHash`) = 64 AND CHAR_LENGTH(`HuellaSolicitud`) = 64))") ||
            await db.Set<Solqaryn.Domain.Entities.FacturaPago>().IgnoreQueryFilters().AnyAsync(ct))
            throw new InvalidOperationException("Fresh payment schema must match V7 and contain no payments.");
        await db.Database.ExecuteSqlRawAsync(
            "INSERT IGNORE INTO `__EFMigrationsHistory` (`MigrationId`,`ProductVersion`) VALUES ({0},{1})",
            new object[] { "20261128211500_QaFacturaPagoIdempotenciaV7", "10.0.12" }, ct);
    }

    private static async Task SeedTipoClientePredeterminadoAsync(
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO TipoClientes
                (Codigo, EsSistema, Nombre, NombreNormalizado, Descripcion, ColorHex,
                 Activo, Orden, EsPredeterminado, Eliminado, FechaCreacion, FechaActualizacion)
            SELECT 'SIN_CLASIFICAR', 1, 'Sin clasificar', 'SIN CLASIFICAR',
                   'Cliente sin clasificar', '#9E9E9E', 1, 0, 1, 0,
                   UTC_TIMESTAMP(6), UTC_TIMESTAMP(6)
            WHERE NOT EXISTS (
                SELECT 1
                FROM TipoClientes
                WHERE EmpresaId IS NULL AND Codigo = 'SIN_CLASIFICAR'
            );
            """,
            cancellationToken);
    }

    private static async Task SeedPaymentMethodsAsync(
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlRawAsync(
            """
            INSERT INTO MetodosPago
                (Codigo, Nombre, Tipo, Activo, RequiereReferencia, RequiereBanco,
                 PermiteCambio, Orden, Metadata, Eliminado, FechaCreacion,
                 FechaActualizacion, CreadoPorNombreUsuario, ActualizadoPorNombreUsuario)
            SELECT 'Efectivo', 'Efectivo', 'Efectivo', 1, 0, 0, 0, 10,
                   JSON_OBJECT('phase7CanonicalSeed', true, 'legacyEnum', 1), 0, UTC_TIMESTAMP(6),
                   UTC_TIMESTAMP(6), 'SOLQARYN-F7', 'SOLQARYN-F7'
             WHERE NOT EXISTS (
                 SELECT 1 FROM MetodosPago
                  WHERE EmpresaId IS NULL AND CAST(Codigo AS BINARY) = CAST('Efectivo' AS BINARY));

            INSERT INTO MetodosPago
                (Codigo, Nombre, Tipo, Activo, RequiereReferencia, RequiereBanco,
                 PermiteCambio, Orden, Metadata, Eliminado, FechaCreacion,
                 FechaActualizacion, CreadoPorNombreUsuario, ActualizadoPorNombreUsuario)
            SELECT 'Transferencia', 'Transferencia', 'Transferencia', 1, 0, 0, 0, 20,
                   JSON_OBJECT('phase7CanonicalSeed', true, 'legacyEnum', 2), 0, UTC_TIMESTAMP(6),
                   UTC_TIMESTAMP(6), 'SOLQARYN-F7', 'SOLQARYN-F7'
             WHERE NOT EXISTS (
                 SELECT 1 FROM MetodosPago
                  WHERE EmpresaId IS NULL AND CAST(Codigo AS BINARY) = CAST('Transferencia' AS BINARY));

            INSERT INTO MetodosPago
                (Codigo, Nombre, Tipo, Activo, RequiereReferencia, RequiereBanco,
                 PermiteCambio, Orden, Metadata, Eliminado, FechaCreacion,
                 FechaActualizacion, CreadoPorNombreUsuario, ActualizadoPorNombreUsuario)
            SELECT 'Tarjeta', 'Tarjeta', 'Tarjeta', 1, 0, 0, 0, 30,
                   JSON_OBJECT('phase7CanonicalSeed', true, 'legacyEnum', 3), 0, UTC_TIMESTAMP(6),
                   UTC_TIMESTAMP(6), 'SOLQARYN-F7', 'SOLQARYN-F7'
             WHERE NOT EXISTS (
                 SELECT 1 FROM MetodosPago
                  WHERE EmpresaId IS NULL AND CAST(Codigo AS BINARY) = CAST('Tarjeta' AS BINARY));

            INSERT INTO MetodosPago
                (Codigo, Nombre, Tipo, Activo, RequiereReferencia, RequiereBanco,
                 PermiteCambio, Orden, Metadata, Eliminado, FechaCreacion,
                 FechaActualizacion, CreadoPorNombreUsuario, ActualizadoPorNombreUsuario)
            SELECT 'Otro', 'Otro', 'Otro', 1, 0, 0, 0, 40,
                   JSON_OBJECT('phase7CanonicalSeed', true, 'legacyEnum', 4), 0, UTC_TIMESTAMP(6),
                   UTC_TIMESTAMP(6), 'SOLQARYN-F7', 'SOLQARYN-F7'
             WHERE NOT EXISTS (
                 SELECT 1 FROM MetodosPago
                  WHERE EmpresaId IS NULL AND CAST(Codigo AS BINARY) = CAST('Otro' AS BINARY));
            """,
            cancellationToken);
    }

    // Ambas variantes son constantes de compilación. La presencia de columnas
    // sólo selecciona el CHECK versionado; ningún dato forma parte del SQL.
    internal const string InventarioOriginCheckProveedorDdl =
        "ALTER TABLE MovimientosInventario ADD CONSTRAINT CK_MovimientosInventario_OrigenTipado_Exclusivo_N06 CHECK (" +
        QaDevolucionProveedorPhysicalContract.ExclusividadOrigen + ");";

    internal const string InventarioOriginCheckClienteDdl =
        "ALTER TABLE MovimientosInventario ADD CONSTRAINT CK_MovimientosInventario_OrigenTipado_Exclusivo_N06 CHECK (" +
        QaDevolucionClientePhysicalContract.ExclusividadOrigen + ");";

    private static async Task EnsureInventarioOriginBridgeAsync(
        AppDbContext db,
        CancellationToken cancellationToken)
    {
        await db.Database.ExecuteSqlRawAsync(
            "DROP TRIGGER IF EXISTS TR_MovimientosInventario_N06_OrigenTipado_BU;",
            cancellationToken);
        await db.Database.ExecuteSqlRawAsync(
            "DROP TRIGGER IF EXISTS TR_MovimientosInventario_N06_OrigenTipado_BI;",
            cancellationToken);

        var constraintCount = await db.Database
            .SqlQueryRaw<long>("""
                SELECT COUNT(*) AS Value
                FROM INFORMATION_SCHEMA.TABLE_CONSTRAINTS
                WHERE CONSTRAINT_SCHEMA = DATABASE()
                  AND TABLE_NAME = 'MovimientosInventario'
                  AND CONSTRAINT_TYPE = 'CHECK'
                  AND CONSTRAINT_NAME = 'CK_MovimientosInventario_OrigenTipado_Exclusivo_N06'
                """)
            .SingleAsync(cancellationToken);

        if (constraintCount > 0)
        {
            await db.Database.ExecuteSqlRawAsync(
                "ALTER TABLE MovimientosInventario DROP CHECK CK_MovimientosInventario_OrigenTipado_Exclusivo_N06;",
                cancellationToken);
        }

        await db.Database.ExecuteSqlRawAsync(
            """
            CREATE TRIGGER TR_MovimientosInventario_N06_OrigenTipado_BI
            BEFORE INSERT ON MovimientosInventario
            FOR EACH ROW
            SET
                NEW.CompraId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.CompraId WHEN CAST(NEW.ReferenciaTipo AS BINARY) IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY)) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.VentaId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.VentaId WHEN CAST(NEW.ReferenciaTipo AS BINARY) IN (CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY)) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.ConsumoInsumoId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.ConsumoInsumoId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('ConsumoInsumo' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.AjusteInventarioId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.AjusteInventarioId ELSE NULL END,
                NEW.TransferenciaInventarioId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.TransferenciaInventarioId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('TransferenciaInventario' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.RecepcionCompraId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.RecepcionCompraId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('RecepcionCompra' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END;
            """,
            cancellationToken);

        await db.Database.ExecuteSqlRawAsync(
            """
            CREATE TRIGGER TR_MovimientosInventario_N06_OrigenTipado_BU
            BEFORE UPDATE ON MovimientosInventario
            FOR EACH ROW
            SET
                NEW.CompraId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.CompraId WHEN CAST(NEW.ReferenciaTipo AS BINARY) IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY)) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.VentaId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.VentaId WHEN CAST(NEW.ReferenciaTipo AS BINARY) IN (CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY)) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.ConsumoInsumoId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.ConsumoInsumoId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('ConsumoInsumo' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.AjusteInventarioId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.AjusteInventarioId ELSE NULL END,
                NEW.TransferenciaInventarioId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.TransferenciaInventarioId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('TransferenciaInventario' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END,
                NEW.RecepcionCompraId = CASE WHEN NEW.CompraId IS NOT NULL OR NEW.VentaId IS NOT NULL OR NEW.ConsumoInsumoId IS NOT NULL OR NEW.AjusteInventarioId IS NOT NULL OR NEW.TransferenciaInventarioId IS NOT NULL OR NEW.RecepcionCompraId IS NOT NULL THEN NEW.RecepcionCompraId WHEN CAST(NEW.ReferenciaTipo AS BINARY) = CAST('RecepcionCompra' AS BINARY) THEN NEW.ReferenciaId ELSE NULL END;
            """,
            cancellationToken);

        if (await QaDevolucionProveedorPhysicalContract.TieneColumnaAsync(db, cancellationToken))
        {
            if (await QaDevolucionClientePhysicalContract.TieneColumnaAsync(db, cancellationToken))
                await db.Database.ExecuteSqlRawAsync(InventarioOriginCheckClienteDdl, cancellationToken);
            else
                await db.Database.ExecuteSqlRawAsync(InventarioOriginCheckProveedorDdl, cancellationToken);
            return;
        }

        await db.Database.ExecuteSqlRawAsync(
            """
            ALTER TABLE MovimientosInventario
            ADD CONSTRAINT CK_MovimientosInventario_OrigenTipado_Exclusivo_N06
            CHECK (
                ((CompraId IS NOT NULL) + (VentaId IS NOT NULL) + (ConsumoInsumoId IS NOT NULL) + (AjusteInventarioId IS NOT NULL) + (TransferenciaInventarioId IS NOT NULL) + (RecepcionCompraId IS NOT NULL) <= 1)
                AND
                (
                    (CAST(ReferenciaTipo AS BINARY) IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY)) AND CompraId = ReferenciaId AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                    OR (CAST(ReferenciaTipo AS BINARY) IN (CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY)) AND VentaId = ReferenciaId AND CompraId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                    OR (CAST(ReferenciaTipo AS BINARY) = CAST('ConsumoInsumo' AS BINARY) AND ConsumoInsumoId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                    OR (CAST(ReferenciaTipo AS BINARY) = CAST('AjusteInventario' AS BINARY) AND AjusteInventarioId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                    OR (CAST(ReferenciaTipo AS BINARY) = CAST('TransferenciaInventario' AS BINARY) AND TransferenciaInventarioId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND RecepcionCompraId IS NULL)
                    OR (CAST(ReferenciaTipo AS BINARY) = CAST('RecepcionCompra' AS BINARY) AND RecepcionCompraId = ReferenciaId AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL)
                    OR (CAST(Tipo AS BINARY) = CAST('Ajuste' AS BINARY) AND CAST(ReferenciaTipo AS BINARY) NOT IN (CAST('Compra' AS BINARY), CAST('CompraAnulada' AS BINARY), CAST('Venta' AS BINARY), CAST('VentaAnulada' AS BINARY), CAST('ConsumoInsumo' AS BINARY), CAST('AjusteInventario' AS BINARY), CAST('TransferenciaInventario' AS BINARY), CAST('RecepcionCompra' AS BINARY)) AND CompraId IS NULL AND VentaId IS NULL AND ConsumoInsumoId IS NULL AND AjusteInventarioId IS NULL AND TransferenciaInventarioId IS NULL AND RecepcionCompraId IS NULL)
                )
            );
            """,
            cancellationToken);
    }
}
