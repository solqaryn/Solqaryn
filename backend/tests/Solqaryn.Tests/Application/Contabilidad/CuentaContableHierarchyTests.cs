using Microsoft.EntityFrameworkCore;
using Moq;
using Solqaryn.Application.DTOs;
using Solqaryn.Application.Exceptions;
using Solqaryn.Application.Interfaces;
using Solqaryn.Application.Services;
using Solqaryn.Domain.Entities;
using Solqaryn.Domain.Enums;
using Solqaryn.Infrastructure.Persistence;
using Solqaryn.Infrastructure.Repositories;
using Xunit;

namespace Solqaryn.Tests.Application.Contabilidad;

public sealed class CuentaContableHierarchyTests
{
    private readonly Mock<ICuentaContableRepository> _repository = new();
    private readonly Mock<IAuditoriaService> _audit = new();

    public CuentaContableHierarchyTests()
    {
        _audit.Setup(x => x.RegistrarAsync(It.IsAny<ModuloSistema>(), It.IsAny<AccionPermiso>(),
            It.IsAny<string>(), It.IsAny<int?>(), It.IsAny<string?>(), It.IsAny<object?>(),
            It.IsAny<object?>(), It.IsAny<string?>(), It.IsAny<string>(), It.IsAny<string?>()))
            .Returns(Task.CompletedTask);
        _repository.Setup(x => x.AddAsync(It.IsAny<CuentaContable>())).Returns(Task.CompletedTask);
        _repository.Setup(x => x.SaveChangesAsync()).ReturnsAsync(1);
    }

    private CuentaContableService Service => new(_repository.Object, _audit.Object);
    private static CuentaContable Account(int id, int? parent = null, string? code = null) => new()
    {
        Id = id, CuentaPadreId = parent, Codigo = code ?? id.ToString(),
        Nombre = $"Cuenta {id}", Tipo = TipoCuentaContable.Activo
    };
    private void Use(params CuentaContable[] accounts)
    {
        _repository.Setup(x => x.GetAllAsync()).ReturnsAsync(accounts.ToList());
        _repository.Setup(x => x.GetByIdAsync(It.IsAny<int>()))
            .ReturnsAsync((int id) => accounts.SingleOrDefault(x => x.Id == id));
    }

    [Fact]
    public async Task TrackedRepository_DoesNotDuplicateAnyLevelOrMutateNavigations()
    {
        await using var db = new AppDbContext(new DbContextOptionsBuilder<AppDbContext>()
            .UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);
        var root = Account(1, code: "1000");
        var child = Account(2, 1, "1100");
        var leaf = Account(3, 2, "1110");
        db.Set<CuentaContable>().AddRange(root, child, leaf);
        await db.SaveChangesAsync();
        Assert.Single(root.Subcuentas);
        Assert.Single(child.Subcuentas);
        var service = new CuentaContableService(new CuentaContableRepository(db), _audit.Object);
        for (var attempt = 0; attempt < 2; attempt++)
        {
            var result = Assert.Single(await service.GetAllAsync());
            var mappedChild = Assert.Single(result.Subcuentas);
            Assert.Equal(2, mappedChild.Id);
            Assert.Equal(3, Assert.Single(mappedChild.Subcuentas).Id);
            Assert.Single(root.Subcuentas);
            Assert.Single(child.Subcuentas);
        }
        Assert.Equal(3, Assert.Single((await service.GetByIdAsync(2))!.Subcuentas).Id);
    }

    [Fact]
    public async Task NavigationNotInFlatResult_IsNotExposed()
    {
        var root = Account(1); root.Subcuentas.Add(Account(99, 1)); Use(root);
        Assert.Empty(Assert.Single(await Service.GetAllAsync()).Subcuentas);
        Assert.Single(root.Subcuentas);
        Assert.Null(await Service.GetByIdAsync(99));
    }

    [Fact]
    public async Task SortsRootsAndChildrenIndependentlyOfRepositoryOrder()
    {
        Use(Account(3, 1, "1200"), Account(4, code: "2000"), Account(1, code: "1000"), Account(2, 1, "1100"));
        var result = await Service.GetRaicesAsync();
        Assert.Equal(new[] { 1, 4 }, result.Select(x => x.Id));
        Assert.Equal(new[] { 2, 3 }, result[0].Subcuentas.Select(x => x.Id));
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task RejectsDisconnectedCyclesBeforeFollowingNavigations(bool navigationCycle)
    {
        var a = Account(2, 3); var b = Account(3, 2);
        if (navigationCycle) { a.Subcuentas.Add(b); b.Subcuentas.Add(a); }
        Use(Account(1), a, b);
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAllAsync());
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetByIdAsync(1));
    }

    [Fact]
    public async Task RejectsSelfParentAndOrphansInsteadOfPromotingThemToRoots()
    {
        Use(Account(1, 1)); await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAllAsync());
        Use(Account(1, 99)); await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetRaicesAsync());
    }

    [Fact]
    public async Task RejectsDuplicateAndInvalidPersistedIds()
    {
        Use(Account(1), Account(1)); await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAllAsync());
        Use(Account(0)); await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAllAsync());
    }

    [Fact]
    public async Task RejectsInconsistentParentType()
    {
        var child = Account(2, 1); child.Tipo = TipoCuentaContable.Pasivo; Use(Account(1), child);
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.GetAllAsync());
    }

    [Fact]
    public async Task EmptyAndMissingAccountHaveValidDistinctResults()
    {
        Use(); Assert.Empty(await Service.GetAllAsync());
        Assert.Null(await Service.GetByIdAsync(1)); Assert.Null(await Service.GetByIdAsync(-1));
    }

    [Fact]
    public async Task DeepLookupDoesNotRecursivelyFlattenTheHierarchy()
    {
        Use(Enumerable.Range(1, 3000).Select(id => Account(id, id == 1 ? null : id - 1)).ToArray());
        var result = await Service.GetByIdAsync(3000);
        Assert.NotNull(result); Assert.Equal(3000, result.Id); Assert.Empty(result.Subcuentas);
    }

    [Fact]
    public async Task ChangingRootTypeCannotInvalidateChildrenOrMutateTrackedEntity()
    {
        var root = Account(1); Use(root, Account(2, 1));
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.UpdateAsync(1, new UpdateCuentaContableDto
        {
            Codigo = root.Codigo, Nombre = "No persistir", Tipo = TipoCuentaContable.Pasivo
        }));
        Assert.Equal(TipoCuentaContable.Activo, root.Tipo); Assert.Equal("Cuenta 1", root.Nombre);
        _repository.Verify(x => x.Update(It.IsAny<CuentaContable>()), Times.Never);
        _repository.Verify(x => x.SaveChangesAsync(), Times.Never); Assert.Empty(_audit.Invocations);
    }

    [Fact]
    public async Task MovingRootBelowDescendantIsRejectedBeforePersistence()
    {
        var root = Account(1); Use(root, Account(2, 1), Account(3, 2));
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.UpdateAsync(1, new UpdateCuentaContableDto
        {
            Codigo = root.Codigo, Nombre = root.Nombre, Tipo = root.Tipo, CuentaPadreId = 3
        }));
        Assert.Null(root.CuentaPadreId); _repository.Verify(x => x.SaveChangesAsync(), Times.Never);
    }

    [Fact]
    public async Task UpdateReturnsCompleteUniqueSubtreeFromFlatSnapshot()
    {
        var root = Account(1); var child = Account(2, 1); var leaf = Account(3, 2);
        root.Subcuentas.Add(child); child.Subcuentas.Add(leaf); Use(root, child, leaf);
        var result = await Service.UpdateAsync(1, new UpdateCuentaContableDto
        {
            Codigo = root.Codigo, Nombre = "Actualizada", Tipo = root.Tipo, Activa = true, AceptaMovimientos = true
        });
        Assert.Equal("Actualizada", result.Nombre);
        Assert.Equal(3, Assert.Single(Assert.Single(result.Subcuentas).Subcuentas).Id);
        _repository.Verify(x => x.SaveChangesAsync(), Times.Once); Assert.Single(_audit.Invocations);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public async Task CreateRejectsInvalidParentId(int parentId)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.CreateAsync(new CreateCuentaContableDto
        {
            Codigo = "1000", Nombre = "Cuenta", Tipo = TipoCuentaContable.Activo, CuentaPadreId = parentId
        }));
        _repository.Verify(x => x.AddAsync(It.IsAny<CuentaContable>()), Times.Never);
    }

    [Theory]
    [InlineData(51, 1, 0)]
    [InlineData(1, 201, 0)]
    [InlineData(1, 1, 1001)]
    public async Task CreateRejectsOversizedFieldsBeforeAnyWrite(int codeLength, int nameLength, int descriptionLength)
    {
        await Assert.ThrowsAsync<BusinessRuleException>(() => Service.CreateAsync(new CreateCuentaContableDto
        {
            Codigo = new string('1', codeLength), Nombre = new string('N', nameLength),
            Descripcion = new string('D', descriptionLength), Tipo = TipoCuentaContable.Activo
        }));
        _repository.Verify(x => x.AddAsync(It.IsAny<CuentaContable>()), Times.Never);
        _repository.Verify(x => x.SaveChangesAsync(), Times.Never);
    }
}
