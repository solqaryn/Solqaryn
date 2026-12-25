using System.Security.Cryptography;
using Solqaryn.Infrastructure.Services;
using Xunit;
namespace Solqaryn.Tests.Application;
public sealed class TenantBackupArchiveCryptoTests
{
    [Fact]
    public async Task ArchivoCifradoSoloSeLeeEnEmpresaYTrabajoCorrectos()
    {
        byte[] master=RandomNumberGenerator.GetBytes(32), data=RandomNumberGenerator.GetBytes(160000);
        var job=Guid.NewGuid();using var output=new MemoryStream();
        await TenantBackupArchiveCrypto.EncryptAsync(new MemoryStream(data),output,master,12,job,200000,default);
        var encrypted=output.ToArray();Assert.False(data.SequenceEqual(encrypted));
        using var plain=new MemoryStream();
        await TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream(encrypted),plain,master,12,job,200000,default);
        Assert.Equal(data,plain.ToArray());
        await Assert.ThrowsAnyAsync<CryptographicException>(()=>TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream(encrypted),Stream.Null,master,13,job,200000,default));
        await Assert.ThrowsAnyAsync<CryptographicException>(()=>TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream(encrypted),Stream.Null,master,12,Guid.NewGuid(),200000,default));
        encrypted[50]^=1;
        await Assert.ThrowsAnyAsync<CryptographicException>(()=>TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream(encrypted),Stream.Null,master,12,job,200000,default));
    }
    [Fact]
    public async Task TruncadoAnexoYExcesoDeCuotaSeRechazan()
    {
        var master=RandomNumberGenerator.GetBytes(32);var job=Guid.NewGuid();
        using var output=new MemoryStream();
        await TenantBackupArchiveCrypto.EncryptAsync(new MemoryStream(new byte[32]),output,master,1,job,32,default);
        var bytes=output.ToArray();
        await Assert.ThrowsAnyAsync<IOException>(()=>TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream(bytes[..^1]),Stream.Null,master,1,job,32,default));
        await Assert.ThrowsAnyAsync<CryptographicException>(()=>TenantBackupArchiveCrypto.ReadVerifiedAsync(new MemoryStream([..bytes,1]),Stream.Null,master,1,job,32,default));
        await Assert.ThrowsAnyAsync<InvalidOperationException>(()=>TenantBackupArchiveCrypto.EncryptAsync(new MemoryStream(new byte[33]),Stream.Null,master,1,job,32,default));
    }
}
