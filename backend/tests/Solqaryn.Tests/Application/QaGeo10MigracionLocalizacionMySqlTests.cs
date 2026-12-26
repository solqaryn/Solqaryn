using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using System.Diagnostics;
using Xunit;

namespace Solqaryn.Tests;
public sealed class Geo10ExactSqlFactAttribute : FactAttribute
{
    public Geo10ExactSqlFactAttribute()
    {
        if(string.IsNullOrEmpty(Environment.GetEnvironmentVariable("QA_GEO10_SQL")))
            Skip="Ensayo GEO10 específico: requiere SQL firmado del job dirigido.";
    }
}
public sealed class QaGeo10MigracionLocalizacionMySqlTests
{
    private static DbContextOptions<AppDbContext> Opciones(string dbName) => new DbContextOptionsBuilder<AppDbContext>()
        .UseMySQL($"Server=localhost;Port=3306;Database={dbName};User=root;Password=root;",
            mysql => mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
    [Geo10ExactSqlFact,Trait("Category","Integration")]
    public async Task GEO10_secuencia_completa_preserva_datos_legacy_y_reversion()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        const string origen="20261225202000_QaRespaldoEmpresa";
        var ct=CancellationToken.None;
        var opciones=Opciones("test_qa_geo10_"+Guid.NewGuid().ToString("N"));
        await using var db=new AppDbContext(opciones);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(db);
            var a=new Empresa("QA legado A");var b=new Empresa("QA legado B");db.AddRange(a,b);await db.SaveChangesAsync(ct);
            db.AddRange(new ConfigEmpresa(a.Id){Moneda="HNL",ZonaHoraria="America/Tegucigalpa"},new ConfigEmpresa(b.Id){Moneda="USD",ZonaHoraria="America/New_York"});await db.SaveChangesAsync(ct);
            var ta=new TipoCliente{Codigo="QA_LEGADO_A",Nombre="QA Legado A",NombreNormalizado="QA LEGADO A",Activo=true};
            var tb=new TipoCliente{Codigo="QA_LEGADO_B",Nombre="QA Legado B",NombreNormalizado="QA LEGADO B",Activo=true};
            db.TipoClientes.AddRange(ta,tb);
            db.Entry(ta).Property("EmpresaId").CurrentValue=a.Id;db.Entry(tb).Property("EmpresaId").CurrentValue=b.Id;
            await db.SaveChangesAsync(ct);
            var ca=new Cliente{Nombre="QA A",TipoClienteId=ta.Id,Telefono="5550001",Direccion="Dirección QA A"};
            var cb=new Cliente{Nombre="QA B",TipoClienteId=tb.Id,Telefono="5550002",Direccion="Dirección QA B"};
            db.AddRange(ca,cb);db.Entry(ca).Property("EmpresaId").CurrentValue=a.Id;db.Entry(cb).Property("EmpresaId").CurrentValue=b.Id;
            var ia=new Impuesto{Nombre="Impuesto legado QA",Codigo="QA_LEGADO",Tipo=TipoImpuesto.Porcentaje,Tasa=15m,Activo=true,IncluidoEnPrecio=true};
            db.Add(ia);db.Entry(ia).Property("EmpresaId").CurrentValue=a.Id;
            await db.SaveChangesAsync(ct);db.ChangeTracker.Clear();
            await db.Database.GetService<IMigrator>().MigrateAsync(origen,ct);
            var prev=(await db.Database.GetAppliedMigrationsAsync(ct)).ToArray();
            var pending=(await db.Database.GetPendingMigrationsAsync(ct)).ToArray();
            Assert.Equal(9,pending.Length);
            Assert.Equal(QaFiscalRegionalPhysicalContract.MigrationId,pending.Last());
            var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION").ToListAsync(ct);
            var grupos=columnas.Select(x=>x.Split(':')).GroupBy(x=>x[0]).ToArray();
            Assert.Equal(153,grupos.Length);
            Assert.Equal(35L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()").SingleAsync(ct));
            string Q(string name)
            {
                Assert.Matches("^[A-Za-z0-9_]+$",name);
                return "`"+name+"`";
            }
            async Task<Dictionary<string,string[]>> Proyeccion()
            {
                var result=new Dictionary<string,string[]>();
                foreach(var t in grupos.Where(x=>x.Key!="__EFMigrationsHistory"))
                {
                    var expr=string.Join(",",t.Select(x=>$"IF({Q(x[1])} IS NULL,'N',CONCAT('V',HEX(CAST({Q(x[1])} AS BINARY))))"));
                    var sql=$"SELECT SHA2(CONCAT_WS('|',{expr}),256) AS Value FROM {Q(t.Key)} ORDER BY Value";
                    result[t.Key]=(await db.Database.SqlQueryRaw<string>(sql).ToListAsync(ct)).ToArray();
                }
                return result;
            }
            var antes=await Proyeccion();
            // Exacto SQL CLI aprobado, no un segundo mecanismo de migración diferente.
            string script=Environment.GetEnvironmentVariable("QA_GEO10_SQL") ?? throw new InvalidOperationException("Falta script GEO10 exacto");
            Assert.True(Path.IsPathFullyQualified(script) && File.Exists(script));
            var database=db.Database.GetDbConnection().Database;
            Assert.Matches("^test_qa_geo10_[a-f0-9]{32}$",database);
            async Task<string> ExecuteSql(string inputScript)
            {
                Assert.True(Path.IsPathFullyQualified(inputScript) && File.Exists(inputScript));
                var processInfo=new ProcessStartInfo("mysql"){RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,UseShellExecute=false};
                foreach(var argument in new[]{"--no-defaults","--protocol=TCP","--host=127.0.0.1","--port=3306","--user=root","--binary-mode=1","--batch","--skip-column-names",database})processInfo.ArgumentList.Add(argument);
                processInfo.Environment["MYSQL_PWD"]="root"; // Fixture disposable GitHub, nunca credencial QA.
                using var proc=Process.Start(processInfo) ?? throw new InvalidOperationException("Cliente MySQL no inició");
                var stdout=proc.StandardOutput.ReadToEndAsync(ct);var stderr=proc.StandardError.ReadToEndAsync(ct);
                await using(var input=File.OpenRead(inputScript)){await input.CopyToAsync(proc.StandardInput.BaseStream,ct);}
                proc.StandardInput.Close();await proc.WaitForExitAsync(ct);
                var output=await stdout;var diagnostic=await stderr;
                Assert.True(proc.ExitCode==0,diagnostic);
                return output;
            }
            await ExecuteSql(script);
            var pendientes=await ExecuteSql(Environment.GetEnvironmentVariable("QA_GEO10_PENDIENTES") ?? throw new InvalidOperationException("Falta inventario GEO10"));
            Assert.Matches(@"(?m)^Clientes.Telefono\t(?:[2-9]|[1-9][0-9]+)\r?$",pendientes);
            Assert.Matches(@"(?m)^ConfigEmpresas.Moneda\t(?:[2-9]|[1-9][0-9]+)\r?$",pendientes);
            Assert.All(pendientes.Split('\n',StringSplitOptions.RemoveEmptyEntries),line=>Assert.Matches(@"^[A-Za-z.]+\t[0-9]+\r?$",line));
            await QaCatalogoGeograficoPhysicalContract.VerificarAsync(db,ct);
            await QaJerarquiaTerritorialPhysicalContract.VerificarAsync(db,ct,freshConDirecciones:true);
            await QaTelefoniaInternacionalPhysicalContract.VerificarAsync(db,ct);
            await QaDocumentosPaisPhysicalContract.VerificarAsync(db,ct);
            await QaMonedaBasePhysicalContract.VerificarAsync(db,ct);
            await QaTiposCambioPhysicalContract.VerificarAsync(db,ct);
            await QaDireccionesPhysicalContract.VerificarAsync(db,ct);
            await QaLocalizacionRegionalPhysicalContract.VerificarAsync(db,ct);
            await QaFiscalRegionalPhysicalContract.VerificarAsync(db,ct);
            Assert.False(db.Database.HasPendingModelChanges());
            var despues=await Proyeccion();
            Assert.All(antes,p=>Assert.Equal(p.Value,despues[p.Key]));
            Assert.Equal(111L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()").SingleAsync(ct));
            Assert.Equal(178L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            var final=(await db.Database.GetAppliedMigrationsAsync(ct)).ToArray();
            Assert.Equal(prev.Concat(pending).OrderBy(x=>x),final.OrderBy(x=>x));
            Assert.Null((await db.Set<ConfigEmpresa>().SingleAsync(x=>x.EmpresaId==a.Id,ct)).PerfilFiscalRegionalId);
            Assert.Null((await db.Clientes.IgnoreQueryFilters().SingleAsync(x=>x.Id==ca.Id,ct)).TelefonoE164);
            Assert.Null((await db.Clientes.IgnoreQueryFilters().SingleAsync(x=>x.Id==cb.Id,ct)).PaisDireccionId);
            Assert.Equal(15m,(await db.Impuestos.IgnoreQueryFilters().SingleAsync(x=>x.Id==ia.Id,ct)).Tasa);
            db.ChangeTracker.Clear();
            await db.Database.GetService<IMigrator>().MigrateAsync(origen,ct);
            var reversión=await Proyeccion();Assert.All(antes,p=>Assert.Equal(p.Value,reversión[p.Key]));
            Assert.Equal(prev.OrderBy(x=>x),(await db.Database.GetAppliedMigrationsAsync(ct)).OrderBy(x=>x));
        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
}
