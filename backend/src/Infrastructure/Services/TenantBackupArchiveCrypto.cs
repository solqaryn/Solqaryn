using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Archivo autenticado por fragmentos. La llave se deriva del tenant y del
/// UUID de trabajo, no de un nombre de archivo suministrado por el cliente.
/// No se escribe el ZIP sin cifrar en disco.</summary>
public static class TenantBackupArchiveCrypto
{
    private const int Chunk=64*1024;
    private static readonly byte[] Magic=Encoding.ASCII.GetBytes("SQBK2");
    private const int NoncePrefixSize=8,TagSize=16;
    private static byte[] Key(ReadOnlySpan<byte> master,int empresa,Guid job)
    {
        if(master.Length!=32||empresa<=0||job==Guid.Empty)throw new ArgumentException("Clave/alcance de respaldo inválido.");
        Span<byte> context=stackalloc byte[20];BinaryPrimitives.WriteInt32BigEndian(context,empresa);
        job.TryWriteBytes(context[4..]);
        return HMACSHA256.HashData(master,context);
    }
    private static (byte[] nonce,byte[] aad) Context(byte[] prefix,int empresa,Guid job,uint index,int length)
    {
        var nonce=new byte[12];prefix.CopyTo(nonce,0);BinaryPrimitives.WriteUInt32BigEndian(nonce.AsSpan(8),index);
        var aad=new byte[5+4+16+4+4+NoncePrefixSize];Magic.CopyTo(aad,0);
        BinaryPrimitives.WriteInt32BigEndian(aad.AsSpan(5),empresa);job.TryWriteBytes(aad.AsSpan(9,16));
        BinaryPrimitives.WriteUInt32BigEndian(aad.AsSpan(25),index);BinaryPrimitives.WriteInt32BigEndian(aad.AsSpan(29),length);prefix.CopyTo(aad,33);
        return(nonce,aad);
    }
    public static async Task EncryptAsync(Stream source,Stream destination,byte[] master,int empresa,Guid job,long maximumBytes,CancellationToken ct)
    {
        if(maximumBytes<=0)throw new ArgumentOutOfRangeException(nameof(maximumBytes));
        var key=Key(master,empresa,job);
        var prefix=RandomNumberGenerator.GetBytes(NoncePrefixSize);var plain=new byte[Chunk];var cipher=new byte[Chunk];var tag=new byte[TagSize];
        try
        {
            using var aes=new AesGcm(key,TagSize);
            await destination.WriteAsync(Magic,ct);await destination.WriteAsync(prefix,ct);
            uint index=0;long total=0;var lengthBytes=new byte[4];
            while(true)
            {
                int n=await source.ReadAsync(plain.AsMemory(),ct);total=checked(total+n);
                if(total>maximumBytes||index==uint.MaxValue)throw new InvalidOperationException("Cuota de respaldo excedida.");
                var (nonce,aad)=Context(prefix,empresa,job,index,n);
                aes.Encrypt(nonce,plain.AsSpan(0,n),cipher.AsSpan(0,n),tag,aad);
                BinaryPrimitives.WriteInt32BigEndian(lengthBytes,n);
                await destination.WriteAsync(lengthBytes,ct);if(n>0)await destination.WriteAsync(cipher.AsMemory(0,n),ct);
                await destination.WriteAsync(tag,ct);
                if(n==0)break;index++; // El fragmento final autenticado es obligatorio.
            }
            await destination.FlushAsync(ct);
        }
        finally{CryptographicOperations.ZeroMemory(key);CryptographicOperations.ZeroMemory(plain);CryptographicOperations.ZeroMemory(cipher);}
    }
    public static async Task ReadVerifiedAsync(Stream source,Stream destination,byte[] master,int empresa,Guid job,long maximumBytes,CancellationToken ct)
    {
        if(maximumBytes<=0)throw new ArgumentOutOfRangeException(nameof(maximumBytes));
        var key=Key(master,empresa,job);var prefix=new byte[NoncePrefixSize];var plain=new byte[Chunk];var cipher=new byte[Chunk];var tag=new byte[TagSize];var magic=new byte[Magic.Length];
        try
        {
            using var aes=new AesGcm(key,TagSize);
            await source.ReadExactlyAsync(magic,ct);if(!magic.SequenceEqual(Magic))throw new CryptographicException("Formato de respaldo desconocido.");
            await source.ReadExactlyAsync(prefix,ct);
            uint index=0;long total=0;var lengthBytes=new byte[4];
            while(true)
            {
                await source.ReadExactlyAsync(lengthBytes,ct);int n=BinaryPrimitives.ReadInt32BigEndian(lengthBytes);
                if(n<0||n>Chunk||index==uint.MaxValue||checked(total+n)>maximumBytes)throw new CryptographicException("Longitud de respaldo inválida.");
                if(n>0)await source.ReadExactlyAsync(cipher.AsMemory(0,n),ct);
                await source.ReadExactlyAsync(tag,ct);
                var (nonce,aad)=Context(prefix,empresa,job,index,n);
                aes.Decrypt(nonce,cipher.AsSpan(0,n),tag,plain.AsSpan(0,n),aad);
                if(n==0)
                {
                    if(await source.ReadAsync(cipher.AsMemory(0,1),ct)!=0)throw new CryptographicException("Archivo con contenido adicional.");
                    break;
                }
                await destination.WriteAsync(plain.AsMemory(0,n),ct);total+=n;index++;
            }
        }
        finally{CryptographicOperations.ZeroMemory(key);CryptographicOperations.ZeroMemory(plain);CryptographicOperations.ZeroMemory(cipher);}
    }
}
