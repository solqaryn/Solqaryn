using System.Data.Common;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Moq;
using MySql.EntityFrameworkCore.Extensions;
using Solqaryn.API.Controllers;
using Solqaryn.Application.Common;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Interfaces;
using Solqaryn.Domain.Entities;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Services;
using Xunit;

namespace Solqaryn.Tests;
[Trait("Category","Integration")]
public sealed class QaStorefrontTenantAccountsMySqlTests
{
    [Fact]
    public async Task SameEmailPerTenantAndCrossCompanySessionFailsClosed()
    {
        var options=new DbContextOptionsBuilder<AppDbContext>()
            .UseMySQL($"Server=localhost;Port=3306;Database=test_qa_public_accounts_{Guid.NewGuid():N};User=root;Password=root;",
            mysql=>mysql.MigrationsAssembly("Solqaryn.Infrastructure.Migrations")).Options;
        await using var setup=new AppDbContext(options);
        try
        {
            await Phase7MySqlTestDatabase.InitializeFreshAsync(setup);
            var a=new Empresa("Public account A");var b=new Empresa("Public account B");
            setup.AddRange(a,b);await setup.SaveChangesAsync();
            await using(var tx=await setup.Database.BeginTransactionAsync())
            {
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,a.Id);
                await QaCommercialOwnershipV3.ProvisionDefaultsAsync(setup,b.Id);
                await tx.CommitAsync();
            }
            async Task<T> InTenant<T>(int tenant,string path,string? token,Func<TiendaCuentaController,IntentosAccesoService,Task<T>> action)
            {
                var ctx=new DefaultHttpContext();ctx.Items[AppDbContext.PublicStoreTenantItemKey]=tenant;
                ctx.Items[AppDbContext.PublicStoreRegistryTenantItemKey]=tenant;
                ctx.Request.Path=path;ctx.Request.Method=path.EndsWith("registrar")||path.EndsWith("login")?"POST":"GET";
                if(token is not null) ctx.Request.Headers["X-Storefront-Session"]=token;
                var access=new Mock<IHttpContextAccessor>();access.SetupGet(x=>x.HttpContext).Returns(ctx);
                await using var db=new AppDbContext(options,httpContextAccessor:access.Object);
                var tipo=await db.TipoClientes.SingleAsync(t=>t.EsPredeterminado);
                var resolver=new Mock<ITipoClientePredeterminadoResolver>();resolver.Setup(x=>x.ResolverIdPredeterminadoAsync()).ReturnsAsync(tipo.Id);
                var ctl=new TiendaCuentaController(db,resolver.Object){ControllerContext=new(){HttpContext=ctx}};
                return await action(ctl,new IntentosAccesoService(db,TimeProvider.System));
            }
            const string email="shared@example.invalid";
            async Task<string> Register(int tenant,string name,string password)
            {
                var response=await InTenant(tenant,"/tienda/cuenta/registrar",null,(c,_)=>c.Registrar(new(){Nombre=name,Correo=email,Clave=password}));
                return Assert.IsType<ApiResponse<TiendaCuentaSesionDto>>(Assert.IsType<OkObjectResult>(response).Value).Data!.Token;
            }
            var tokenA=await Register(a.Id,"Cliente A","ClaveSeguraA123!");
            var tokenB=await Register(b.Id,"Cliente B","ClaveSeguraB123!");
            Assert.NotEqual(tokenA,tokenB);
            var duplicate=await InTenant(a.Id,"/tienda/cuenta/registrar",null,(c,_)=>c.Registrar(new(){Nombre="Doble",Correo=email,Clave="ClaveSeguraC123!"}));
            Assert.IsType<ConflictObjectResult>(duplicate);
            Assert.IsType<UnauthorizedObjectResult>(await InTenant(b.Id,"/tienda/cuenta",tokenA,(c,_)=>c.Perfil()));
            Assert.IsType<UnauthorizedObjectResult>(await InTenant(a.Id,"/tienda/cuenta",tokenB,(c,_)=>c.Perfil()));
            Assert.IsType<UnauthorizedObjectResult>(await InTenant(b.Id,"/tienda/cuenta/login",null,(c,i)=>c.Login(new(){Correo=email,Clave="ClaveSeguraA123!"},i)));
            var loginA=await InTenant(a.Id,"/tienda/cuenta/login",null,(c,i)=>c.Login(new(){Correo=email,Clave="ClaveSeguraA123!"},i));
            Assert.IsType<OkObjectResult>(loginA);
            var rowA=await setup.TiendaCuentasCliente.SingleAsync(x=>x.EmpresaId==a.Id&&x.CorreoNormalizado==email);
            var rowB=await setup.TiendaCuentasCliente.SingleAsync(x=>x.EmpresaId==b.Id&&x.CorreoNormalizado==email);
            Assert.NotEqual(rowA.ClienteId,rowB.ClienteId);
            // AUTH-01 made (EmpresaId,Id) a protected alternate key. Prove both
            // EF rejection and the physical database rejection independently.
            int idA=rowA.Id;
            var error=await Assert.ThrowsAsync<InvalidOperationException>(async()=>{
                rowA.EmpresaId=b.Id;
                rowA.CorreoNormalizado="crosslink@example.invalid";
                await setup.SaveChangesAsync();
            });
            Assert.Contains("TiendaCuentaCliente.EmpresaId",error.Message);
            setup.ChangeTracker.Clear();
            await Assert.ThrowsAnyAsync<DbException>(()=>setup.Database.ExecuteSqlInterpolatedAsync(
                $"UPDATE TiendaCuentasCliente SET EmpresaId={b.Id},CorreoNormalizado={"crosslink@example.invalid"} WHERE Id={idA}"));
            var protegido=await setup.TiendaCuentasCliente.AsNoTracking().SingleAsync(x=>x.Id==idA);
            Assert.Equal(a.Id,protegido.EmpresaId);Assert.Equal(email,protegido.CorreoNormalizado);
        }
        finally{await setup.Database.EnsureDeletedAsync();}
    }
}
