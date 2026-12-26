using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Solqaryn.Domain.Entities;
using MySql.Data.MySqlClient;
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
            var backup=Environment.GetEnvironmentVariable("QA_GEO10_BASELINE_DUMP") ?? throw new InvalidOperationException("Falta respaldo sintético histórico");
            var name=db.Database.GetDbConnection().Database;
            await CrearVacia(name,ct);
            await EjecutarSql(name,backup,ct);
            var prev=(await db.Database.GetAppliedMigrationsAsync(ct)).ToArray();
            Assert.Equal(origen,prev.Last());
            var pending=(await db.Database.GetPendingMigrationsAsync(ct)).Where(x=>string.CompareOrdinal(x,QaFiscalRegionalPhysicalContract.MigrationId)<=0).ToArray();
            Assert.Equal(9,pending.Length);
            Assert.Equal(QaFiscalRegionalPhysicalContract.MigrationId,pending.Last());
            var columnas=await db.Database.SqlQueryRaw<string>("SELECT CONCAT(TABLE_NAME,':',COLUMN_NAME) AS Value FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME,ORDINAL_POSITION").ToListAsync(ct);
            var grupos=columnas.Select(x=>x.Split(':')).GroupBy(x=>x[0]).ToArray();
            Assert.Equal(153,grupos.Length);
            // Se distingue explícitamente fixture sintético 21 de baseline QA real 35.
            // No se elimina ninguna garantía: verificación de los 35 reales en VPS.
            var historicos=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME").ToListAsync(ct);
            Assert.Equal(21,historicos.Count);
            string[] contratoReal=[
                "TR_AlmacenesGalerias_Owner_BI","TR_AlmacenesGalerias_Owner_BU","TR_Almacenes_GaleriasOwner_BU",
                "TR_FacturaPagos_N05_MetodoSnapshot_BI","TR_FacturaPagos_N05_MetodoSnapshot_BU","TR_Facturas_N05_MetodoSnapshot_BI","TR_Facturas_N05_MetodoSnapshot_BU",
                "TR_MovimientosInventario_N06_OrigenTipado_BI","TR_MovimientosInventario_N06_OrigenTipado_BU",
                "TR_OrdenCompraDetalles_ProductoVariante_Insert","TR_OrdenCompraDetalles_ProductoVariante_Update",
                "TR_ProveedoresGalerias_Owner_BI","TR_ProveedoresGalerias_Owner_BU",
                "TR_QAC3_Almacen_Conteo_BU","TR_QAC3_ConteoDetalle_BI","TR_QAC3_ConteoDetalle_BU","TR_QAC3_Conteo_BI","TR_QAC3_Conteo_BU",
                "TR_QAC3_Galeria_BI","TR_QAC3_Galeria_BU","TR_QAC3_ImpuestoDocumento_BI","TR_QAC3_ImpuestoDocumento_BU","TR_QAC3_Sucursal_Conteo_BU",
                "TR_SolicitudCompraDetalles_ProductoVariante_Insert","TR_SolicitudCompraDetalles_ProductoVariante_Update","TR_Sucursales_GaleriasOwner_BU",
                "TR_TransferenciaInventarioDetalles_Topologia_Insert","TR_TransferenciaInventarioDetalles_Topologia_Update",
                "TR_TransferenciasInventario_AlmacenesActivos_Insert","TR_TransferenciasInventario_AlmacenesActivos_Update",
                "TR_UbicacionesAlmacenGalerias_Owner_BI","TR_UbicacionesAlmacenGalerias_Owner_BU","TR_UbicacionesAlmacen_GaleriasOwner_BU",
                "TR_UbicacionesAlmacen_NoSelf_Insert","TR_UbicacionesAlmacen_NoSelf_Update"
            ];
            Assert.Equal(35,contratoReal.Distinct().Count());
            Assert.All(historicos,t=>Assert.Contains(t,contratoReal));
            string Q(string name)
            {
                Assert.Matches("^[A-Za-z0-9_]+$",name);
                return "`"+name+"`";
            }
            async Task<Dictionary<string,string[]>> Proyeccion(AppDbContext contexto)
            {
                var result=new Dictionary<string,string[]>();
                foreach(var t in grupos.Where(x=>x.Key!="__EFMigrationsHistory"))
                {
                    var expr=string.Join(",",t.Select(x=>$"IF({Q(x[1])} IS NULL,'N',CONCAT('V',HEX(CAST({Q(x[1])} AS BINARY))))"));
                    var sql=$"SELECT SHA2(CONCAT_WS('|',{expr}),256) AS Value FROM {Q(t.Key)} ORDER BY Value";
                    result[t.Key]=(await contexto.Database.SqlQueryRaw<string>(sql).ToListAsync(ct)).ToArray();
                }
                return result;
            }
            var antes=await Proyeccion(db);
            // Exacto SQL CLI aprobado, no un segundo mecanismo de migración diferente.
            string script=Environment.GetEnvironmentVariable("QA_GEO10_SQL") ?? throw new InvalidOperationException("Falta script GEO10 exacto");
            Assert.True(Path.IsPathFullyQualified(script) && File.Exists(script));
            await EjecutarSql(name,script,ct);
            var pendientes=await EjecutarSql(name,Environment.GetEnvironmentVariable("QA_GEO10_PENDIENTES") ?? throw new InvalidOperationException("Falta inventario GEO10"),ct);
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
            var despues=await Proyeccion(db);
            Assert.All(antes,p=>Assert.Equal(p.Value,despues[p.Key]));
            var finalesTriggers=await db.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME").ToListAsync(ct);
            Assert.All(historicos,t=>Assert.Contains(t,finalesTriggers));
            Assert.Equal(76,finalesTriggers.Except(historicos).Count());
            Assert.Equal(97,finalesTriggers.Count);
            Assert.Equal(178L,await db.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
            var final=(await db.Database.GetAppliedMigrationsAsync(ct)).ToArray();
            Assert.Equal(prev.Concat(pending).OrderBy(x=>x),final.OrderBy(x=>x));
            var empresaA=await db.Database.SqlQueryRaw<int>("SELECT Id AS Value FROM Empresas WHERE Nombre='QA legado A'").SingleAsync(ct);
            Assert.Null((await db.Set<ConfigEmpresa>().IgnoreQueryFilters().SingleAsync(x=>x.EmpresaId==empresaA,ct)).PerfilFiscalRegionalId);
            Assert.Null((await db.Clientes.IgnoreQueryFilters().SingleAsync(x=>x.Nombre=="QA A",ct)).TelefonoE164);
            Assert.Null((await db.Clientes.IgnoreQueryFilters().SingleAsync(x=>x.Nombre=="QA B",ct)).PaisDireccionId);
            Assert.Equal(15m,(await db.Impuestos.IgnoreQueryFilters().SingleAsync(x=>x.Codigo=="QA_LEGADO",ct)).Tasa);
            // Restore the identical original dump into a second independent schema.
            // GEO01 explicitly forbids destructive Down; never circumvent that guard.
            var rollbackName="test_qa_geo10_"+Guid.NewGuid().ToString("N");
            await using var rollback=new AppDbContext(Opciones(rollbackName));
            try
            {
                await CrearVacia(rollbackName,ct);
                await EjecutarSql(rollbackName,backup,ct);
                var reversion=await Proyeccion(rollback);
                Assert.All(antes,p=>Assert.Equal(p.Value,reversion[p.Key]));
                Assert.Equal(prev.OrderBy(x=>x),(await rollback.Database.GetAppliedMigrationsAsync(ct)).OrderBy(x=>x));
                Assert.Equal(153L,await rollback.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE'").SingleAsync(ct));
                var restauradosTriggers=await rollback.Database.SqlQueryRaw<string>("SELECT TRIGGER_NAME AS Value FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME").ToListAsync(ct);
                Assert.Equal(historicos,restauradosTriggers);
            }
            finally{await rollback.Database.EnsureDeletedAsync(ct);}

        }
        finally{await db.Database.EnsureDeletedAsync(ct);}
    }
    private static async Task CrearVacia(string name,CancellationToken ct)
    {
        Assert.Matches("^test_qa_geo10_[a-f0-9]{32}$",name);
        await using var connection=new MySqlConnection("Server=127.0.0.1;Port=3306;User=root;Password=root;");
        await connection.OpenAsync(ct);
        await using var cmd=connection.CreateCommand();
        cmd.CommandText=$"CREATE DATABASE `{name}` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci";
        await cmd.ExecuteNonQueryAsync(ct);
    }
    private static async Task<string> EjecutarSql(string name,string inputScript,CancellationToken ct)
    {
        Assert.Matches("^test_qa_geo10_[a-f0-9]{32}$",name);
        Assert.True(Path.IsPathFullyQualified(inputScript) && File.Exists(inputScript));
        var processInfo=new ProcessStartInfo("mysql"){RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,UseShellExecute=false};
        foreach(var argument in new[]{"--no-defaults","--protocol=TCP","--host=127.0.0.1","--port=3306","--user=root","--binary-mode=1","--batch","--skip-column-names",name})processInfo.ArgumentList.Add(argument);
        processInfo.Environment["MYSQL_PWD"]="root";
        using var proc=Process.Start(processInfo) ?? throw new InvalidOperationException("Cliente MySQL no inició");
        var stdout=proc.StandardOutput.ReadToEndAsync(ct);var stderr=proc.StandardError.ReadToEndAsync(ct);
        await using(var input=File.OpenRead(inputScript)){await input.CopyToAsync(proc.StandardInput.BaseStream,ct);}
        proc.StandardInput.Close();await proc.WaitForExitAsync(ct);
        var output=await stdout;var diagnostic=await stderr;
        Assert.True(proc.ExitCode==0,diagnostic);
        return output;
    }

}
