using System.Data.Common;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using MySql.EntityFrameworkCore.Extensions;
using Moq;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;

// Synthetic runner only: no application database, no credentials used by QA services.
public sealed class TenantBackupSnapshotIsolationMySqlTests
{
    private static DbContextOptions<AppDbContext> Opciones(string baseDatos) =>
        new DbContextOptionsBuilder<AppDbContext>().UseMySQL(
            $"Server=localhost;Port=3306;Database={baseDatos};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;

    [Fact,Trait("Category","Integration")]
    public async Task Copia_semanal_aislada_A_B_con_manifiesto_integridad_y_lectura_restaurada()
    {
        var opciones=Opciones("test_qa_copia_"+Guid.NewGuid().ToString("N"));
        var restauracion=Opciones("test_qa_restaura_"+Guid.NewGuid().ToString("N"));
        try
        {
            await using var origen=new AppDbContext(opciones);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(origen);
            var a=new Empresa("QA-ARCHIVO-A"); var b=new Empresa("QA-ARCHIVO-B");
            origen.AddRange(a,b); await origen.SaveChangesAsync();
            origen.AddRange(new ConfigEmpresa(a.Id){Moneda="HNL",TikTok="https://www.tiktok.com/@qa-backup-a",SitioWeb="https://qa-backup-a.example/"},
                            new ConfigEmpresa(b.Id){Moneda="USD",TikTok="https://www.tiktok.com/@qa-backup-b",SitioWeb="https://qa-backup-b.example/"});
            await origen.SaveChangesAsync();
            var sucursalA=new Sucursal {Codigo="QA-CENTRAL",Nombre="QA-ARCHIVO-A-SUCURSAL"};sucursalA.AsignarEmpresa(a.Id);
            var sucursalB=new Sucursal {Codigo="QA-CENTRAL",Nombre="QA-ARCHIVO-B-SUCURSAL"};sucursalB.AsignarEmpresa(b.Id);
            origen.AddRange(sucursalA,sucursalB);await origen.SaveChangesAsync();
            origen.AddRange(new Almacen {SucursalId=sucursalA.Id,Codigo="QA-A-ALM",Nombre="QA-ARCHIVO-A-ALMACEN",Tipo=TipoAlmacen.Bodega},
                            new Almacen {SucursalId=sucursalB.Id,Codigo="QA-B-ALM",Nombre="QA-ARCHIVO-B-ALMACEN",Tipo=TipoAlmacen.Bodega});
            await origen.SaveChangesAsync();
            origen.AddRange(new RegistroAuditoria {EmpresaId=a.Id,AmbitoAutoridad=AmbitoAutorizacion.Empresa,NombreUsuario="Sistema (respaldo semanal)",Modulo=ModuloSistema.Configuracion,Accion=AccionPermiso.GestionarRespaldos,Descripcion="A prueba"},
                new RegistroAuditoria {EmpresaId=b.Id,AmbitoAutoridad=AmbitoAutorizacion.Empresa,NombreUsuario="Sistema",Modulo=ModuloSistema.Configuracion,Accion=AccionPermiso.Editar,Descripcion="B prueba"},
                new RegistroAuditoria {EmpresaId=a.Id,AmbitoAutoridad=AmbitoAutorizacion.Plataforma,NombreUsuario="Plataforma",Modulo=ModuloSistema.ConfiguracionPlataforma,Accion=AccionPermiso.Editar,Descripcion="Revisión global no exportable"});
            await origen.SaveChangesAsync();

            var contrato=TenantBackupContract.Cargar();
            var adjuntos=new Mock<ITenantBackupAttachmentWriter>(MockBehavior.Loose);
            adjuntos.Setup(x=>x.EscribirAsync(It.IsAny<StorageTenantContext>(),It.IsAny<TenantBackupContract.Consulta>(),
                It.IsAny<DbConnection>(),It.IsAny<DbTransaction>(),It.IsAny<ZipArchive>(),It.IsAny<long>(),It.IsAny<CancellationToken>()))
                .ReturnsAsync(Array.Empty<TenantBackupSnapshotWriter.Adjunto>());
            var escritor=new TenantBackupSnapshotWriter(contrato,adjuntos.Object);
            var ahora=DateTime.UtcNow;
            var trabajo=new TrabajoRespaldoEmpresa(a.Id,ahora);
            var lease=trabajo.Tomar(ahora,TimeSpan.FromMinutes(10));
            await using var archivo=new MemoryStream();
            var manifiesto=await escritor.EscribirZipAsync(origen.Database.GetDbConnection(),trabajo,lease,ahora,archivo,16*1024*1024,default);
            Assert.Equal(a.Id,manifiesto.EmpresaId);
            Assert.Equal("weekly",manifiesto.Frecuencia);
            Assert.DoesNotContain(manifiesto.Tablas,t=>t.Nombre=="EmpresaConfiguraciones");
            Assert.Contains(manifiesto.Tablas,t=>t.Nombre=="ConfigEmpresas"&&t.Filas==1);
            archivo.Position=0;
            using var zip=new ZipArchive(archivo,ZipArchiveMode.Read,true);
            var recuperadas=new Dictionary<string,string[]>(StringComparer.Ordinal);
            foreach(var tabla in manifiesto.Tablas)
            {
                var e=zip.GetEntry("datos/"+tabla.Nombre+".jsonl") ?? throw new InvalidOperationException("Falta tabla del manifiesto.");
                await using var memoria=new MemoryStream();
                await using(var stream=e.Open()) await stream.CopyToAsync(memoria);
                var bytes=memoria.ToArray();
                Assert.Equal(tabla.Sha256,Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant());
                var lineas=System.Text.Encoding.UTF8.GetString(bytes).Split('\n',StringSplitOptions.RemoveEmptyEntries);
                Assert.Equal(tabla.Filas,lineas.LongLength);
                Assert.All(lineas,linea=>{
                    Assert.DoesNotContain("QA-ARCHIVO-B",linea);
                    Assert.DoesNotContain("qa-backup-b",linea);
                    using var doc=JsonDocument.Parse(linea);
                    if(doc.RootElement.TryGetProperty("EmpresaId",out var id)&&id.ValueKind==JsonValueKind.Number)
                        Assert.Equal(a.Id,id.GetInt32());
                });
                recuperadas.Add(tabla.Nombre,lineas);
            }
            Assert.Single(recuperadas["Empresas"]);
            Assert.Single(recuperadas["ConfigEmpresas"]);
            Assert.Single(recuperadas["Sucursales"]);Assert.Single(recuperadas["Almacenes"]);
            Assert.Single(recuperadas["RegistrosAuditoria"]);
            Assert.Contains("GestionarRespaldos",recuperadas["RegistrosAuditoria"][0]);
            Assert.DoesNotContain("ConfiguracionPlataforma",recuperadas["RegistrosAuditoria"][0]);
            using var identidad=JsonDocument.Parse(recuperadas["ConfigEmpresas"][0]);
            Assert.Equal("HNL",identidad.RootElement.GetProperty("Moneda").GetString());

            // Restore the actual company and configuration in a SECOND independent MySQL database.
            // Remaining operational tables are verified above, not claimed to be a full live restore.
            await using var destino=new AppDbContext(restauracion);
            await Phase7MySqlTestDatabase.InitializeFreshAsync(destino);
            using var empresa=JsonDocument.Parse(recuperadas["Empresas"][0]);
            var reconstruida=new Empresa(empresa.RootElement.GetProperty("Nombre").GetString()!);
            destino.Add(reconstruida); await destino.SaveChangesAsync();
            destino.Add(new ConfigEmpresa(reconstruida.Id){
                Moneda=identidad.RootElement.GetProperty("Moneda").GetString()!,
                TikTok=identidad.RootElement.GetProperty("TikTok").GetString(),
                SitioWeb=identidad.RootElement.GetProperty("SitioWeb").GetString()});
            await destino.SaveChangesAsync();
            // Read back all authenticated rows into an isolated staging index. This is not a
            // production import; operational relationships are reconstructed below without guessing IDs.
            await destino.Database.ExecuteSqlRawAsync("CREATE TABLE RestauracionVerificada (Tabla varchar(64) NOT NULL,Ordinal bigint NOT NULL,Fila longtext NOT NULL,PRIMARY KEY(Tabla,Ordinal))");
            foreach(var (tabla,lineas) in recuperadas)
            {
                for(var ordinal=0;ordinal<lineas.Length;ordinal++)
                    await destino.Database.ExecuteSqlInterpolatedAsync($"INSERT INTO RestauracionVerificada(Tabla,Ordinal,Fila) VALUES ({tabla},{ordinal},{lineas[ordinal]})");
                var readback=await destino.Database.SqlQuery<string>($"SELECT Fila AS Value FROM RestauracionVerificada WHERE Tabla={tabla} ORDER BY Ordinal").ToListAsync();
                Assert.Equal(lineas,readback);
            }
            using var sucursal=JsonDocument.Parse(recuperadas["Sucursales"][0]);
            using var almacen=JsonDocument.Parse(recuperadas["Almacenes"][0]);
            Assert.Equal(sucursal.RootElement.GetProperty("Id").GetInt32(),almacen.RootElement.GetProperty("SucursalId").GetInt32());
            var sucursalRestaurada=new Sucursal {Codigo=sucursal.RootElement.GetProperty("Codigo").GetString()!,Nombre=sucursal.RootElement.GetProperty("Nombre").GetString()!};
            sucursalRestaurada.AsignarEmpresa(reconstruida.Id);destino.Add(sucursalRestaurada);await destino.SaveChangesAsync();
            destino.Add(new Almacen {SucursalId=sucursalRestaurada.Id,Codigo=almacen.RootElement.GetProperty("Codigo").GetString()!,Nombre=almacen.RootElement.GetProperty("Nombre").GetString()!,Tipo=TipoAlmacen.Bodega});
            await destino.SaveChangesAsync();
            destino.ChangeTracker.Clear();
            var guardada=await destino.Set<ConfigEmpresa>().AsNoTracking().SingleAsync();
            Assert.Equal("https://qa-backup-a.example/",guardada.SitioWeb);
            Assert.Equal("https://www.tiktok.com/@qa-backup-a",guardada.TikTok);
            Assert.Equal("QA-ARCHIVO-A",(await destino.Set<Empresa>().AsNoTracking().SingleAsync()).Nombre);
            var almacenRestaurado=await destino.Set<Almacen>().IgnoreQueryFilters().Include(x=>x.Sucursal).SingleAsync();
            Assert.Equal(reconstruida.Id,almacenRestaurado.Sucursal.EmpresaId);
            Assert.Equal("QA-ARCHIVO-A-ALMACEN",almacenRestaurado.Nombre);
        }
        finally
        {
            await using var a=new AppDbContext(opciones); await a.Database.EnsureDeletedAsync();
            await using var b=new AppDbContext(restauracion); await b.Database.EnsureDeletedAsync();
        }
    }
}
