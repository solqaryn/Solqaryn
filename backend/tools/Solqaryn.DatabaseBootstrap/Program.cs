using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Infrastructure.Persistence;

var mode = (Environment.GetEnvironmentVariable("SOLQARYN_DATABASE_BOOTSTRAP_MODE") ?? "adopt").Trim().ToLowerInvariant();
if (mode is not ("fresh" or "adopt"))
    throw new InvalidOperationException("SOLQARYN_DATABASE_BOOTSTRAP_MODE must be 'fresh' or 'adopt'.");

var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
    throw new InvalidOperationException("ConnectionStrings__DefaultConnection must be supplied through the environment.");

var options = new DbContextOptionsBuilder<AppDbContext>()
    .UseMySQL(connectionString, mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations"))
    .Options;

await using var db = new AppDbContext(options);
await db.Database.OpenConnectionAsync();

static async Task<long> ScalarLongAsync(AppDbContext db, string sql)
{
    await using var command = db.Database.GetDbConnection().CreateCommand();
    command.CommandText = sql;
    return Convert.ToInt64(await command.ExecuteScalarAsync());
}

var applicationTablesBefore = await ScalarLongAsync(
    db,
    """
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_TYPE = 'BASE TABLE'
      AND TABLE_NAME <> '__EFMigrationsHistory';
    """);

if (mode == "fresh")
{
    if (applicationTablesBefore != 0)
        throw new InvalidOperationException($"Fresh bootstrap refused because {applicationTablesBefore} application tables already exist.");

    await db.Database.CloseConnectionAsync();
    var created = await db.Database.EnsureCreatedAsync();
    if (!created)
        throw new InvalidOperationException("Fresh bootstrap expected to create an empty database schema.");
    await db.Database.OpenConnectionAsync();

    await db.Database.ExecuteSqlRawAsync("""
        CREATE TABLE IF NOT EXISTS `AutomatizacionConfiguraciones` (
          `Id` int NOT NULL,
          `DiasBorradorVentaAlerta` int NOT NULL DEFAULT '2',
          `DiasBorradorCompraAlerta` int NOT NULL DEFAULT '7',
          `DiasCargaPendienteAlerta` int NOT NULL DEFAULT '1',
          `DiasMovimientoFinancieroPendienteAlerta` int NOT NULL DEFAULT '7',
          `LimiteSugerencias` int NOT NULL DEFAULT '20',
          `LimiteAutocompletado` int NOT NULL DEFAULT '10',
          `MostrarRecordatoriosDashboard` tinyint(1) NOT NULL DEFAULT '1',
          `FechaActualizacion` datetime(6) DEFAULT NULL,
          `ActualizadoPor` varchar(120) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
          PRIMARY KEY (`Id`),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Autocomplete` CHECK ((`LimiteAutocompletado` between 5 and 50)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Carga` CHECK ((`DiasCargaPendienteAlerta` between 1 and 30)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Compra` CHECK ((`DiasBorradorCompraAlerta` between 1 and 180)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Finanzas` CHECK ((`DiasMovimientoFinancieroPendienteAlerta` between 1 and 180)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Id` CHECK ((`Id` = 1)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Sugerencias` CHECK ((`LimiteSugerencias` between 5 and 100)),
          CONSTRAINT `CK_AutomatizacionConfiguraciones_Venta` CHECK ((`DiasBorradorVentaAlerta` between 1 and 90))
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
        """);

    await db.Database.ExecuteSqlRawAsync("""
        INSERT INTO `AutomatizacionConfiguraciones`
          (`Id`, `DiasBorradorVentaAlerta`, `DiasBorradorCompraAlerta`, `DiasCargaPendienteAlerta`,
           `DiasMovimientoFinancieroPendienteAlerta`, `LimiteSugerencias`, `LimiteAutocompletado`,
           `MostrarRecordatoriosDashboard`, `ActualizadoPor`)
        VALUES (1, 2, 7, 1, 7, 20, 10, 1, 'bootstrap-phase7')
        ON DUPLICATE KEY UPDATE `Id` = `Id`;
        """);

    await db.Database.ExecuteSqlRawAsync("""
        CREATE TABLE IF NOT EXISTS `SuscripcionSaaSIdempotencia` (
          `EmpresaId` int NOT NULL,
          `IdempotencyKey` varchar(160) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci NOT NULL,
          `SuscripcionId` int NOT NULL,
          `CreadoUtc` datetime(6) NOT NULL,
          PRIMARY KEY (`EmpresaId`,`IdempotencyKey`),
          UNIQUE KEY `UX_SuscripcionSaaSIdempotencia_SuscripcionId` (`SuscripcionId`),
          CONSTRAINT `FK_SuscripcionSaaSIdempotencia_Empresas_EmpresaId`
            FOREIGN KEY (`EmpresaId`) REFERENCES `Empresas` (`Id`) ON DELETE RESTRICT,
          CONSTRAINT `FK_SuscripcionSaaSIdempotencia_Suscripciones_SuscripcionId`
            FOREIGN KEY (`SuscripcionId`) REFERENCES `Suscripciones` (`Id`) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
        """);


    await CanonicalMySqlPhysicalContract.ApplyFreshBootstrapSupplementsAsync(db);
    await CanonicalMySqlPhysicalContract.VerifyAsync(db);}
else
{
    if (applicationTablesBefore < 100)
        throw new InvalidOperationException($"Adoption refused because only {applicationTablesBefore} application tables exist.");
}

var beforeAdoption = await ScalarLongAsync(
    db,
    """
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_TYPE = 'BASE TABLE'
      AND TABLE_NAME <> '__EFMigrationsHistory';
    """);

// The raw-SQL V9 gallery tables are deliberately not part of EnsureCreated.
// An existing QA database must use the separately authorized rehearsal/apply path.
var v9Pending = (await db.Database.GetPendingMigrationsAsync()).Contains(QaRegistroGaleriaSchema.MigrationId);
if (mode == "adopt" && v9Pending)
    throw new InvalidOperationException("V9 requires the authorized exact QA migration path; generic adoption is refused.");

if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCentroCostoOwnershipV10.MigrationId))
    throw new InvalidOperationException("V10 requires the authorized exact QA migration path; generic adoption is refused.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaAccountingOwnershipV11.MigrationId))
    throw new InvalidOperationException("V11 requires the authorized exact QA migration path; generic adoption is refused.");

await db.Database.CloseConnectionAsync();
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCosteoOwnership.MigrationId))
    throw new InvalidOperationException("Costeo requires the authorized exact QA migration path; generic adoption is refused.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaTrazabilidadComercialSchema.MigrationId))
    throw new InvalidOperationException("Trazabilidad comercial requiere la migración QA exacta autorizada, no adopción genérica.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains("20261220154434_QaTesoreriaP5"))
    throw new InvalidOperationException("Tesorería P5 requiere migración QA exacta autorizada, no adopción genérica.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains("20261222170500_QaIdentidadVisualEmpresa"))
    throw new InvalidOperationException("La identidad visual requiere el flujo autorizado de migración QA; no se aplica por adopción genérica.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(CanonicalMySqlPhysicalContract.CajaMovimientoIdempotenciaMigrationId))
    throw new InvalidOperationException("Movimiento manual de Caja requiere migración QA exacta autorizada, no adopción genérica.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaTemaCalendarioPhysicalContract.MigrationId))
    throw new InvalidOperationException("VIS06 requiere ensayo exacto y migración QA autorizada; no adopción genérica.");
if (mode == "adopt" && (await db.Database.GetPendingMigrationsAsync()).Contains(QaCampanasVitrinaPhysicalContract.MigrationId))
    throw new InvalidOperationException("COM01 requiere ensayo exacto y migración QA autorizada; no adopción genérica.");
await db.Database.MigrateAsync();
await db.Database.OpenConnectionAsync();

var afterAdoption = await ScalarLongAsync(
    db,
    """
    SELECT COUNT(*)
    FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_TYPE = 'BASE TABLE'
      AND TABLE_NAME <> '__EFMigrationsHistory';
    """);

var expectedDelta = mode == "fresh" && v9Pending ? 3 : 0;
if (afterAdoption != beforeAdoption + expectedDelta)
    throw new InvalidOperationException($"Oracle bootstrap physical table delta mismatch: before={beforeAdoption}, after={afterAdoption}, expected delta={expectedDelta}.");
if (mode == "fresh" && v9Pending && await ScalarLongAsync(db, """
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES
    WHERE TABLE_SCHEMA=DATABASE() AND ENGINE='InnoDB'
      AND TABLE_NAME IN ('AlmacenesGalerias','UbicacionesAlmacenGalerias','ProveedoresGalerias')
    """) != 3)
    throw new InvalidOperationException("V9 gallery tables missing after fresh bootstrap.");

var marker = await ScalarLongAsync(
    db,
    """
    SELECT COUNT(*)
    FROM __EFMigrationsHistory
    WHERE MigrationId = '20261006111818_OracleBaseline';
    """);

if (marker != 1)
    throw new InvalidOperationException($"Oracle baseline marker mismatch: {marker}.");

var pending = (await db.Database.GetPendingMigrationsAsync()).ToArray();
if (pending.Length != 0)
    throw new InvalidOperationException($"Pending Oracle migrations remain: {string.Join(",", pending)}.");

// The QA route audit requires an actual SaaS plan. Never seed it into an
// adopted schema, another CI database, or a deployed environment.
if (mode == "fresh" &&
    Environment.GetEnvironmentVariable("CI") == "true" &&
    Environment.GetEnvironmentVariable("GITHUB_REF") == "refs/heads/qa" &&
    Environment.GetEnvironmentVariable("PHASE7_API_URL") == "http://127.0.0.1:5005" &&
    Environment.GetEnvironmentVariable("E2E_TENANT_ID") == "1" &&
    !string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable("QA_RESPONSIVE_WIDTHS")) &&
    System.Text.RegularExpressions.Regex.IsMatch(connectionString,
        @"\AServer=127\.0\.0\.1;Port=3306;Database=solqaryn_qa_route_audit;User=root;Password=[^;]+;SslMode=Required;\z"))
{
    // This exact disposable QA-only gate also owns the company used by the
    // authenticated route fixtures. Provision defaults before the API starts.
    await using var fixtureTransaction = await db.Database.BeginTransactionAsync();
    if (await db.Set<Solqaryn.Domain.Entities.Empresa>().AnyAsync())
        throw new InvalidOperationException("QA route fixture expected an empty company catalogue.");
    var company = new Solqaryn.Domain.Entities.Empresa("CI Tenant 1");
    var plan = new Solqaryn.Domain.Entities.Plan("QA_ROUTE_AUDIT", "Plan de prueba QA");
    db.AddRange(company, plan);
    await db.SaveChangesAsync();
    if (company.Id != 1)
        throw new InvalidOperationException("QA route fixture company ID mismatch.");
    await QaCommercialOwnershipV3.ProvisionDefaultsAsync(db, company.Id);
    await fixtureTransaction.CommitAsync();
    if (plan.Id <= 0 || !await db.Set<Solqaryn.Domain.Entities.Plan>()
            .AsNoTracking().AnyAsync(x => x.Id == plan.Id && x.Codigo == "QA_ROUTE_AUDIT" && x.Activo))
        throw new InvalidOperationException("QA route audit plan was not persisted.");
    Console.WriteLine("QA_ROUTE_AUDIT_PLAN=PASS");
}

Console.WriteLine($"SOLQARYN_ORACLE_BOOTSTRAP=PASS mode={mode} tables={afterAdoption} pending=0");
