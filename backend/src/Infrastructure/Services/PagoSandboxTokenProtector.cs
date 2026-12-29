using System.Globalization;
using System.Security.Cryptography;
using System.Text;
using Solqaryn.Domain.ValueObjects;

namespace Solqaryn.Infrastructure.Services;

/// <summary>Cifrado específico del enlace de transacción sandbox; clave externa de 256 bits.</summary>
public sealed class PagoSandboxTokenProtector:IDisposable
{
    private readonly byte[] _clave;
    private bool _disposed;
    private static readonly UTF8Encoding Utf8=new(false,true);
    public string IdClave { get; }
    public PagoSandboxTokenProtector(string idClave,ReadOnlySpan<byte> clave)
    {
        if(!PagoExternoSandbox.Identificador(idClave,64)||clave.Length!=32)throw new ArgumentException("Clave sandbox inválida.");
        _clave=clave.ToArray();IdClave=idClave;
    }
    private byte[] Aad(AlcancePagoExterno alcance,Guid intencion)
    {
        if(alcance is null||alcance.EmpresaId<=0||alcance.CuentaProveedorId==Guid.Empty||intencion==Guid.Empty)
            throw new ArgumentException("Ámbito sandbox inválido.");
        return Utf8.GetBytes($"SOLQARYN-QA-PAGO-SANDBOX|{alcance.EmpresaId.ToString(CultureInfo.InvariantCulture)}|{alcance.CuentaProveedorId:N}|{intencion:N}|{IdClave}");
    }
    public byte[] Cifrar(AlcancePagoExterno alcance,Guid intencion,string token)
    {
        ObjectDisposedException.ThrowIf(_disposed,this);
        if(!PagoExternoSandbox.Identificador(token,128))throw new ArgumentException("Token sandbox inválido.");
        var aad=Aad(alcance,intencion);var plaintext=Utf8.GetBytes(token);
        var output=new byte[1+12+16+plaintext.Length];output[0]=1;
        RandomNumberGenerator.Fill(output.AsSpan(1,12));
        try
        {
            using var aes=new AesGcm(_clave,16);
            aes.Encrypt(output.AsSpan(1,12),plaintext,output.AsSpan(29),output.AsSpan(13,16),aad);
            return output;
        }
        finally{CryptographicOperations.ZeroMemory(plaintext);}
    }

    public string Descifrar(AlcancePagoExterno alcance,Guid intencion,ReadOnlySpan<byte> sobre)
    {
        ObjectDisposedException.ThrowIf(_disposed,this);
        if(sobre.Length is <30 or >157||sobre[0]!=1)throw new CryptographicException("Sobre sandbox inválido.");
        var aad=Aad(alcance,intencion);var plaintext=new byte[sobre.Length-29];
        try
        {
            using var aes=new AesGcm(_clave,16);
            aes.Decrypt(sobre.Slice(1,12),sobre[29..],sobre.Slice(13,16),plaintext,aad);
            var token=Utf8.GetString(plaintext);
            if(!PagoExternoSandbox.Identificador(token,128))throw new CryptographicException("Token sandbox inválido.");
            return token;
        }
        finally{CryptographicOperations.ZeroMemory(plaintext);}
    }

    public void Dispose()
    {
        if(_disposed)return;
        CryptographicOperations.ZeroMemory(_clave);_disposed=true;
    }
}
