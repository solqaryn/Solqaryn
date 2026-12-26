using Microsoft.EntityFrameworkCore;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using System.Diagnostics;
using Xunit;

namespace Solqaryn.Tests;
public sealed class Geo10BaselineFactAttribute : FactAttribute
{
    public Geo10BaselineFactAttribute()
    {
        if(string.IsNullOrEmpty(Environment.GetEnvironmentVariable("QA_GEO10_BASELINE_WRITE")))
            Skip="Fixture histórico exclusivo del ensayo GEO10.";
    }
}
public sealed class QaGeo10BaselineFixture
{
    [Geo10BaselineFact,Trait("Category","Integration")]
    public async Task GEO10_exportar_fixture_legado()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var ct=CancellationToken.None;
        var dbName="test_qa_geo10_base_"+Guid.NewGuid().ToString("N");
        var opts=new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database={dbName};User=root;Password=root;",mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var db=new AppDbContext(opts);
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
            Assert.Equal("20261225202000_QaRespaldoEmpresa",(await db.Database.GetAppliedMigrationsAsync(ct)).Last());
            Assert.Equal(153L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            // El bootstrap histórico certificado genera 21 disparadores en un fixture
            // nuevo. Los 35 históricos efectivos se prueban en restauración real GEO10.
            Assert.Equal(21L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()").SingleAsync(ct));
            var target=Environment.GetEnvironmentVariable("QA_GEO10_BASELINE_WRITE") ?? throw new InvalidOperationException("Falta destino del fixture");
            Assert.True(Path.IsPathFullyQualified(target) && !File.Exists(target));
            var psi=new ProcessStartInfo("mysqldump"){RedirectStandardOutput=true,RedirectStandardError=true,UseShellExecute=false};
            foreach(var arg in new[]{"--no-defaults","--protocol=TCP","--host=127.0.0.1","--port=3306","--user=root","--single-transaction","--skip-lock-tables","--no-tablespaces","--set-gtid-purged=OFF","--triggers","--hex-blob","--skip-dump-date",dbName})psi.ArgumentList.Add(arg);
            psi.Environment["MYSQL_PWD"]="root";
            using var proc=Process.Start(psi) ?? throw new InvalidOperationException("mysqldump no inició");
            var stderr=proc.StandardError.ReadToEndAsync(ct);
            await using(var file=new FileStream(target,FileMode.CreateNew,FileAccess.Write))await proc.StandardOutput.BaseStream.CopyToAsync(file,ct);
            await proc.WaitForExitAsync(ct);
            Assert.True(proc.ExitCode==0,await stderr);
            Assert.True(new FileInfo(target).Length>0);
        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
}
