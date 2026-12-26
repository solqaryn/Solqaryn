using Solqaryn.Domain.Enums;
using Solqaryn.Domain.Entities;
using Microsoft.AspNetCore.Http;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace Solqaryn.Tests;

public class SeedFiscalServiceTests
{
    private static DbContextOptions<AppDbContext> CrearOpciones(string nombre) =>
        new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(nombre)
            .Options;

    internal static async Task CrearHistoricosAsync(AppDbContext db, int empresaId)
    {
        foreach(var x in new[]{(Codigo:"ISV15",Tasa:15m,Activo:true,Operacion:OperacionImpuesto.Venta),(Codigo:"ISC5",Tasa:5m,Activo:false,Operacion:OperacionImpuesto.Compra)})
        {
            var i=new Impuesto{Codigo=x.Codigo,Nombre=x.Codigo,Tasa=x.Tasa,Tipo=TipoImpuesto.Porcentaje,Activo=x.Activo,IncluidoEnPrecio=true,Operaciones=new List<ImpuestoOperacion>{new(){Operacion=x.Operacion}}};
            db.Add(i);db.Entry(i).Property("EmpresaId").CurrentValue=empresaId;
            foreach(var o in i.Operaciones)db.Entry(o).Property("EmpresaId").CurrentValue=empresaId;
        }
        await db.SaveChangesAsync();
    }

    [Fact]
    public async Task SeedDefaultsAsync_EsIdempotente_Y_NoInfiereImpuestos()
    {
        var opciones = CrearOpciones($"fiscal-seed-{Guid.NewGuid():N}");

        await using var db = new AppDbContext(opciones);
        var company = new Empresa("QA fiscal A");
        db.Add(company);
        await db.SaveChangesAsync();
        var seed = new SeedFiscalService(db);

        await seed.SeedDefaultsAsync();
        await seed.SeedDefaultsAsync();

        var impuestos = await db.Impuestos
            .Include(i => i.Operaciones)
            .OrderBy(i => i.Codigo)
            .ToListAsync();

        Assert.Empty(impuestos);
    }

    [Fact]
    public async Task SeedDefaultsAsync_EnNuevoContexto_NoSobrescribeDecisionAdministrativa()
    {
        var opciones = CrearOpciones($"fiscal-restart-{Guid.NewGuid():N}");

        await using (var primerContexto = new AppDbContext(opciones))
        {
            var empresa=new Empresa("QA fiscal");primerContexto.Add(empresa);
            await primerContexto.SaveChangesAsync();
            await CrearHistoricosAsync(primerContexto,empresa.Id);
            await new SeedFiscalService(primerContexto).SeedDefaultsAsync();

            var isv = await primerContexto.Impuestos.SingleAsync(i => i.Codigo == "ISV15");
            isv.Nombre = "ISV administrado";
            isv.Tasa = 12.3456m;
            isv.Activo = false;
            isv.IncluidoEnPrecio = false;
            isv.FechaActualizacion = DateTime.UtcNow;
            await primerContexto.SaveChangesAsync();
        }

        await using (var segundoContexto = new AppDbContext(opciones))
        {
            await new SeedFiscalService(segundoContexto).SeedDefaultsAsync();

            var isv = await segundoContexto.Impuestos.SingleAsync(i => i.Codigo == "ISV15");
            Assert.Equal("ISV administrado", isv.Nombre);
            Assert.Equal(12.3456m, isv.Tasa);
            Assert.False(isv.Activo);
            Assert.False(isv.IncluidoEnPrecio);
            Assert.Equal(2, await segundoContexto.Impuestos.CountAsync());
        }
    }

    [Fact]
    public async Task SeedDefaultsAsync_NoReactivaNiRecreaRegistroEliminadoLogicamente()
    {
        var opciones = CrearOpciones($"fiscal-delete-{Guid.NewGuid():N}");

        await using (var primerContexto = new AppDbContext(opciones))
        {
            var empresa=new Empresa("QA fiscal");primerContexto.Add(empresa);
            await primerContexto.SaveChangesAsync();
            await CrearHistoricosAsync(primerContexto,empresa.Id);
            await new SeedFiscalService(primerContexto).SeedDefaultsAsync();
            var isc = await primerContexto.Impuestos.SingleAsync(i => i.Codigo == "ISC5");
            isc.Eliminado = true;
            isc.Activo = false;
            isc.FechaEliminacion = DateTime.UtcNow;
            await primerContexto.SaveChangesAsync();
        }

        await using var segundoContexto = new AppDbContext(opciones);
        await new SeedFiscalService(segundoContexto).SeedDefaultsAsync();

        var filas = await segundoContexto.Impuestos
            .IgnoreQueryFilters()
            .Where(i => i.Codigo == "ISC5")
            .ToListAsync();
        var persistido = Assert.Single(filas);
        Assert.True(persistido.Eliminado);
        Assert.False(persistido.Activo);
        Assert.NotNull(persistido.FechaEliminacion);
    }

    [Fact]
    public async Task SeedDefaultsAsync_SeparaEmpresas_YNoAdmiteContextoHttp()
    {
        var options = CrearOpciones($"fiscal-scope-{Guid.NewGuid():N}");
        await using var db = new AppDbContext(options);
        var a = new Empresa("Fiscal A"); var b = new Empresa("Fiscal B");
        db.AddRange(a,b);
        await db.SaveChangesAsync();
        await CrearHistoricosAsync(db,a.Id);
        await new SeedFiscalService(db).SeedDefaultsAsync();
        await new SeedFiscalService(db).SeedDefaultsAsync();
        var rows = await db.Impuestos.Include(i => i.Operaciones).ToListAsync();
        Assert.Equal(2, rows.Count);
        Assert.DoesNotContain(rows,i=>(int?)db.Entry(i).Property("EmpresaId").CurrentValue==b.Id);
        foreach (var id in new[] { a.Id })
        {
            var owned = rows.Where(i => (int?)db.Entry(i).Property("EmpresaId").CurrentValue == id).ToArray();
            Assert.Equal(2, owned.Length);
            Assert.All(owned.SelectMany(i => i.Operaciones), o =>
                Assert.Equal(id, (int?)db.Entry(o).Property("EmpresaId").CurrentValue));
        }
        await using var http = new AppDbContext(options, httpContextAccessor: new HttpContextAccessor());
        await Assert.ThrowsAsync<InvalidOperationException>(() => new SeedFiscalService(http).SeedDefaultsAsync());
    }
}
