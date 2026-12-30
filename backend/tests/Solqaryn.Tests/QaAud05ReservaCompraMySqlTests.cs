using Microsoft.AspNetCore.Http;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MySql.Data.MySqlClient;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests;

public sealed class QaAud05ReservaCompraMySqlTests
{
    private sealed record Tenant(int Empresa,int Usuario,int Compra,int Historica);
    private static IHttpContextAccessor Http(int empresa)
    {
        var ctx=new DefaultHttpContext();ctx.Items["SOLQARYN_AUTHORIZED_EMPRESA_ID"]=empresa;
        var mock=new Mock<IHttpContextAccessor>();mock.SetupGet(x=>x.HttpContext).Returns(ctx);return mock.Object;
    }
    private static StorageTenantContext Scope(Tenant t)=>StorageTenantContext.Desde(new UsuarioTenantScopeActual(t.Usuario,t.Empresa,1,"QA synthetic",true));
    private static IAuditoriaService Audit(AppDbContext db,Tenant t,IHttpContextAccessor h)
    {
        var u=new Mock<ICurrentUserService>();u.SetupGet(x=>x.UsuarioId).Returns(t.Usuario);u.SetupGet(x=>x.NombreUsuario).Returns("qa-aud05-"+t.Usuario);
        return new AuditoriaService(new AuditoriaRepository(db),u.Object,h,NullLogger<AuditoriaService>.Instance);
    }
    private static CompraDocumento Reserva(Tenant t,string op,string hash)=>
        new(){CompraId=t.Compra,NombreOriginal="qa.pdf",ContentType="application/pdf",SizeBytes=12,
            EstadoCarga=0,OperacionCarga=op,Sha256=hash,ResourceType="r2-private",CreadoPorUsuarioId=t.Usuario,
            PublicId=$"qa/v1/empresas/{t.Empresa}/privado/compras/{op}.pdf",
            Url=$"r2-private:v1:qa/v1/empresas/{t.Empresa}/privado/compras/{op}.pdf"};

    [Fact,Trait("Category","Integration")]
    public async Task ReservaDurable_ConfirmacionAuditada_Recuperacion_TenantYRetiro()
    {
        Assert.Equal("true",Environment.GetEnvironmentVariable("GITHUB_ACTIONS"));
        Assert.Equal("solqaryn/Solqaryn",Environment.GetEnvironmentVariable("GITHUB_REPOSITORY"));
        Assert.Equal("refs/heads/qa",Environment.GetEnvironmentVariable("GITHUB_REF"));
        var c=new MySqlConnectionStringBuilder("Server=127.0.0.1;Port=3306;User=root;Password=root;")
            {Database="test_qa_aud05_reserva_"+Guid.NewGuid().ToString("N")};
        var opt=new DbContextOptionsBuilder<AppDbContext>().UseMySQL(c.ConnectionString,m=>m.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        try
        {
            await using(var boot=new AppDbContext(opt)){
                await Phase7MySqlTestDatabase.InitializeFreshAsync(boot);
                await QaCompraDocumentoReservaPhysicalContract.VerificarAsync(boot);
                await QaPhy11BackupPhysicalContract.VerificarAsync(boot);
            }
            async Task<Tenant> Crear(string k)
            {
                int e,u;
                await using(var db=new AppDbContext(opt)){
                    var empresa=new Empresa("AUD05 "+k);db.Add(empresa);await db.SaveChangesAsync();e=empresa.Id;
                    var rol=new Rol{Nombre="AUD05 "+k,NombreNormalizado="AUD05-"+k,Activo=true};db.Add(rol);await db.SaveChangesAsync();
                    var actor=new Usuario{NombreUsuario="aud05-"+k,NombreCompleto="QA "+k,PasswordHash="synthetic-disabled",RolId=rol.Id};
                    db.Add(actor);await db.SaveChangesAsync();u=actor.Id;
                    db.Add(new UsuarioEmpresa(u,e,rol.Id));await db.SaveChangesAsync();
                    await using var tx=await db.Database.BeginTransactionAsync();await QaCommercialOwnershipV3.ProvisionDefaultsAsync(db,e);await tx.CommitAsync();
                }
                await using var scoped=new AppDbContext(opt,httpContextAccessor:Http(e));
                var p=new Proveedor{Nombre="QA proveedor "+k};scoped.Add(p);await scoped.SaveChangesAsync();
                var compra=new Compra{NumeroCompra="AUD05-"+k,ProveedorId=p.Id,ProveedorNombre=p.Nombre,CreadoPorUsuarioId=u,Subtotal=12,Total=12};
                var vieja=new Compra{NumeroCompra="AUD05-LEG-"+k,ProveedorId=p.Id,ProveedorNombre=p.Nombre,CreadoPorUsuarioId=u,Subtotal=12,Total=12};
                scoped.AddRange(compra,vieja);await scoped.SaveChangesAsync();
                return new(e,u,compra.Id,vieja.Id);
            }
            var a=await Crear("A");var b=await Crear("B");
            // Rehearse exact additive SQL against the known preceding disposable physical shape.
            // Nothing outside the randomly named disposable database is changed.
            await using(var upgrade=new AppDbContext(opt))
            {
                await upgrade.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_QACDR_IMMUTABLE_BU");
                await upgrade.Database.ExecuteSqlRawAsync("DROP TRIGGER TR_QACDR_PARENT_BU");
                await upgrade.Database.ExecuteSqlRawAsync("ALTER TABLE CompraDocumentos DROP CHECK CK_CompraDocumentos_ReservaCarga, DROP INDEX UX_CompraDocumentos_Empresa_OperacionCarga, DROP COLUMN EstadoCarga, DROP COLUMN OperacionCarga, DROP COLUMN Sha256");
                await upgrade.Database.ExecuteSqlRawAsync("DELETE FROM __EFMigrationsHistory WHERE MigrationId={0}",QaCompraDocumentoReservaPhysicalContract.MigrationId);
                await upgrade.Database.ExecuteSqlInterpolatedAsync(
                    $"INSERT INTO CompraDocumentos (CompraId,EmpresaId,NombreOriginal,ContentType,SizeBytes,Url,PublicId,ResourceType,Eliminado,FechaCreacion,CreadoPorUsuarioId) VALUES({a.Historica},{a.Empresa},'historico.pdf','application/pdf',12,'r2-private:v1:historico','historico','r2-private',0,UTC_TIMESTAMP(6),{a.Usuario})");
                foreach(var ddl in QaCompraDocumentoReservaPhysicalContract.Sentencias())await upgrade.Database.ExecuteSqlRawAsync(ddl);
                await upgrade.Database.ExecuteSqlRawAsync("INSERT INTO __EFMigrationsHistory(MigrationId,ProductVersion) VALUES({0},{1})",QaCompraDocumentoReservaPhysicalContract.MigrationId,"10.0.12");
                await QaCompraDocumentoReservaPhysicalContract.VerificarAsync(upgrade);
                Assert.Equal(1L,await upgrade.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM CompraDocumentos WHERE CompraId={a.Historica} AND NombreOriginal='historico.pdf' AND Url='r2-private:v1:historico' AND EstadoCarga=1 AND OperacionCarga IS NULL AND Sha256 IS NULL").SingleAsync());
            }
            var ah=Http(a.Empresa);var bh=Http(b.Empresa);
            await using var adb=new AppDbContext(opt,httpContextAccessor:ah);
            await using var bdb=new AppDbContext(opt,httpContextAccessor:bh);
            var ar=new CompraDocumentoRepository(adb,Audit(adb,a,ah));var br=new CompraDocumentoRepository(bdb,Audit(bdb,b,bh));
            var ta=Scope(a);var tb=Scope(b);var ct=CancellationToken.None;static Task Auth(CancellationToken t)=>Task.CompletedTask;
            var token=Guid.NewGuid().ToString("N");var hash=new string('A',64);
            var ra=await ar.ReservarAsync(ta,Reserva(a,token,hash),Auth,ct);
            Assert.Equal(0,ra.EstadoCarga);Assert.Equal(ra.Id,(await ar.ReservarAsync(ta,Reserva(a,token,hash),Auth,ct)).Id);
            await Assert.ThrowsAsync<ConflictException>(()=>ar.ReservarAsync(ta,Reserva(a,token,new string('B',64)),Auth,ct));
            var rb=await br.ReservarAsync(tb,Reserva(b,token,hash),Auth,ct);
            Assert.NotEqual(ra.Id,rb.Id);
            await Assert.ThrowsAsync<ForbiddenAccessException>(()=>br.ConfirmarAsync(tb,ra,(_,__)=>throw new InvalidOperationException("R2 cross tenant"),Auth,ct));
            await using(var independent=new AppDbContext(opt))
                Assert.Equal(1L,await independent.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM CompraDocumentos WHERE Id={ra.Id} AND EstadoCarga=0 AND OperacionCarga={token}").SingleAsync());
            await Assert.ThrowsAsync<InvalidOperationException>(()=>ar.ConfirmarAsync(ta,ra,(_,__)=>throw new InvalidOperationException("synthetic PUT failure"),Auth,ct));
            // Strict audit failure after upload must roll back confirmation, not the reservation.
            var badAudit=new Mock<IAuditoriaService>(MockBehavior.Strict);
            var failingRepo=new CompraDocumentoRepository(adb,badAudit.Object);
            int puts=0;Task Put(CompraDocumento row,CancellationToken _){Assert.Equal(ra.PublicId,row.PublicId);puts++;return Task.CompletedTask;}
            await Assert.ThrowsAsync<MockException>(()=>failingRepo.ConfirmarAsync(ta,ra,Put,Auth,ct));
            await using(var independent=new AppDbContext(opt))
                Assert.Equal(0,await independent.Database.SqlQuery<int>($"SELECT EstadoCarga AS Value FROM CompraDocumentos WHERE Id={ra.Id}").SingleAsync());
            var ca=await ar.ConfirmarAsync(ta,ra,Put,Auth,ct);Assert.Equal(1,ca.EstadoCarga);
            Assert.Equal(1,(await ar.ConfirmarAsync(ta,ra,Put,Auth,ct)).EstadoCarga);Assert.Equal(2,puts);
            // A different company's reservation still independently exists.
            Assert.Equal(0,(await br.GetByCompraIdAsync(b.Compra)).Single().EstadoCarga);
            await using(var independent=new AppDbContext(opt))
            {
                Assert.Equal(1L,await independent.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM RegistrosAuditoria WHERE EmpresaId={a.Empresa} AND Entidad='CompraDocumento' AND ReferenciaId={ra.Id} AND Descripcion LIKE 'Comprobante adjuntado%'").SingleAsync());
                await Assert.ThrowsAsync<MySqlException>(()=>independent.Database.ExecuteSqlInterpolatedAsync($"UPDATE Compras SET Eliminado=1 WHERE Id={a.Compra} AND EmpresaId={a.Empresa}"));
            }
            var retiro=await ar.IniciarRetiroAsync(ta,a.Compra,ca.Id,Auth,ct);
            Assert.NotNull(retiro);Assert.Equal(2,retiro.EstadoCarga);Assert.True(retiro.Eliminado);
            Assert.Single(await ar.GetByCompraIdAsync(a.Compra));
            await using(var independent=new AppDbContext(opt))
                await Assert.ThrowsAsync<MySqlException>(()=>independent.Database.ExecuteSqlInterpolatedAsync($"UPDATE Compras SET Eliminado=1 WHERE Id={a.Compra} AND EmpresaId={a.Empresa}"));
            await ar.TerminarRetiroAsync(ta,retiro,Auth,ct);await ar.TerminarRetiroAsync(ta,retiro,Auth,ct);
            Assert.Empty(await ar.GetByCompraIdAsync(a.Compra));
            var pendB=await br.IniciarRetiroAsync(tb,b.Compra,rb.Id,Auth,ct);Assert.NotNull(pendB);
            await br.TerminarRetiroAsync(tb,pendB,Auth,ct);
            await using(var independent=new AppDbContext(opt))
            {
                Assert.Equal(1L,await independent.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM RegistrosAuditoria WHERE EmpresaId={a.Empresa} AND Entidad='CompraDocumento' AND ReferenciaId={ra.Id} AND Descripcion LIKE 'Comprobante retirado%'").SingleAsync());
                Assert.Equal(1L,await independent.Database.SqlQuery<long>($"SELECT COUNT(*) AS Value FROM RegistrosAuditoria WHERE EmpresaId={a.Empresa} AND Entidad='CompraDocumento' AND ReferenciaId={ra.Id} AND Descripcion LIKE 'Retiro físico%'").SingleAsync());
                Assert.Equal(3,await independent.Database.SqlQuery<int>($"SELECT EstadoCarga AS Value FROM CompraDocumentos WHERE Id={ra.Id}").SingleAsync());
                Assert.Equal(1,await independent.Database.ExecuteSqlInterpolatedAsync($"UPDATE Compras SET Eliminado=1 WHERE Id={a.Compra} AND EmpresaId={a.Empresa}"));
                Assert.Equal(0L,await independent.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosInventario").SingleAsync());
                Assert.Equal(0L,await independent.Database.SqlQueryRaw<long>("SELECT COUNT(*) AS Value FROM MovimientosFinancieros").SingleAsync());
                await QaPhy11BackupPhysicalContract.VerificarAsync(independent);
            }
        }
        finally{await using var clean=new AppDbContext(opt);await clean.Database.EnsureDeletedAsync();}
    }
}
